// "Add a plan": paste or choose a text plan and it is added to your quests.
// Nothing you already have is replaced. A quest with the same name gets only the steps it is missing,
// so adding the same plan twice does not make copies.
//
// The plan is plain text:
//   Goal: What you want to reach
//   Name of a main quest
//   - A step
//   - [x] A step that is already done
(() => {
  if (typeof renderTree !== 'function' || typeof commitBranchChange !== 'function') return;
  const MAX = 240;
  const key = (t) => String(t).trim().toLowerCase();

  function read(text) {
    const plan = { goal: '', quests: [] };
    let quest = null;
    for (const raw of String(text).replace(/^\uFEFF/, '').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith('```')) continue;
      const goal = line.match(/^goal:\s*(.+)$/i);
      const step = line.match(/^[-*•]\s*(?:\[( |x|X)?\]\s*)?(.+)$/);
      if (goal && !plan.goal) plan.goal = goal[1].slice(0, MAX);
      else if (step) { if (quest) quest.steps.push({ title: step[2].slice(0, MAX), done: /x/i.test(step[1] || '') }); }
      else { quest = { title: line.slice(0, MAX), steps: [] }; plan.quests.push(quest); }
    }
    return plan;
  }

  function add(plan) {
    let quests = 0, steps = 0, goalSet = false;
    const before = JSON.stringify(s.tree);
    const saved = commitBranchChange((next) => {
      const root = next.tree;
      root.children = root.children || [];
      const fresh = [];
      for (const q of plan.quests) {
        let node = [...root.children, ...fresh].find((c) => key(c.title) === key(q.title));
        if (!node) { node = { id: uid(), title: q.title, note: '', done: false, children: [] }; fresh.push(node); quests++; }
        node.children = node.children || [];
        for (const st of q.steps) {
          if (node.children.some((c) => key(c.title) === key(st.title))) continue;
          node.children.push({ id: uid(), title: st.title, note: '', done: st.done, children: [] });
          steps++;
        }
      }
      // New quests go first, so the plan fills the first page of the grid.
      root.children = [...fresh, ...root.children];
      if (plan.goal && root.title === 'Your adventure') { root.title = plan.goal; goalSet = true; }
    });
    if (!saved) return false;
    treePath = [];
    treeAdding = false;
    mapEditing = false;
    show('tree');
    if (!quests && !steps && !goalSet) { toast('Everything in this plan is already in your quests.'); return true; }
    const after = JSON.stringify(s.tree);
    toast('Plan added: ' + quests + ' new main quests and ' + steps + ' new steps.');
    clearTimeout(toastTimer);
    const box = document.getElementById('toast');
    const button = (text, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.onclick = () => { box.classList.add('hidden'); if (fn) fn(); };
      box.append(b);
    };
    button('Undo', () => {
      if (JSON.stringify(s.tree) !== after) { toast('Your quests have changed since then, so nothing was undone.'); return; }
      if (!commitBranchChange((next) => { next.tree = JSON.parse(before); })) return;
      treePath = [];
      renderTree();
      toast('Plan removed. Your quests are back to how they were.');
    });
    button('Keep it');
    return true;
  }

  const dialog = document.createElement('dialog');
  dialog.className = 'remove-branch-dialog add-plan-dialog';
  dialog.setAttribute('aria-labelledby', 'addPlanTitle');
  dialog.innerHTML = `
    <h2 id="addPlanTitle">Add a plan</h2>
    <p>It is added to your quests. Nothing you have now is replaced.</p>
    <label for="addPlanText">Paste the plan here</label>
    <textarea id="addPlanText" rows="7" placeholder="Goal: Run my first event&#10;Venue&#10;- List three places&#10;- [x] Set a budget"></textarea>
    <label for="addPlanFile">Or choose a text file</label>
    <input type="file" id="addPlanFile" class="full" accept=".txt,.md,text/plain">
    <p id="addPlanInfo" class="small" role="status"></p>
    <div class="row">
      <button type="button" id="addPlanGo" class="primary" disabled>Add to my quests</button>
      <button type="button" id="addPlanCancel">Cancel</button>
    </div>`;
  document.body.append(dialog);
  const q = (id) => document.getElementById(id);
  const check = () => {
    const text = q('addPlanText').value;
    const plan = read(text);
    const steps = plan.quests.reduce((n, x) => n + x.steps.length, 0);
    q('addPlanGo').disabled = !plan.quests.length;
    q('addPlanInfo').textContent = !text.trim() ? '' : plan.quests.length ? 'Found ' + plan.quests.length + ' main quests and ' + steps + ' steps.' : 'No quests found yet. Put each quest name on its own line.';
    return plan;
  };
  q('addPlanText').oninput = check;
  q('addPlanFile').onchange = async () => {
    const f = q('addPlanFile').files[0];
    if (!f) return;
    if (f.size > 200000) { q('addPlanInfo').textContent = 'That file is too big for a plan.'; return; }
    try { q('addPlanText').value = await f.text(); check(); } catch { q('addPlanInfo').textContent = 'That file could not be read.'; }
  };
  q('addPlanCancel').onclick = () => dialog.close();
  q('addPlanGo').onclick = () => { const plan = check(); if (plan.quests.length && add(plan)) { dialog.close(); q('addPlanText').value = ''; q('addPlanFile').value = ''; check(); } };

  const open = document.createElement('button');
  open.type = 'button';
  open.id = 'addPlan';
  open.textContent = 'Add a plan';
  open.onclick = () => dialog.showModal();
  const holder = document.createElement('div');
  holder.className = 'add-plan-row';
  holder.append(open);
  const footer = document.querySelector('footer');
  footer.insertBefore(holder, footer.querySelector('.backup-tools'));
})();
