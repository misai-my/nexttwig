// "+ Main quest" with a gentle check.
// - While the focus timer is running, ask first: add a new main quest, or park the idea as a thought.
// - Either way you keep your place: after adding (or cancelling) you can go straight back to the quest you were on.
// Works the same in every theme.
(() => {
  if (typeof renderTree !== 'function') return;

  const dialog = document.createElement('dialog');
  dialog.className = 'remove-branch-dialog quest-check-dialog';
  dialog.setAttribute('aria-labelledby', 'questCheckTitle');
  dialog.innerHTML = `
    <h2 id="questCheckTitle">You're in the middle of something</h2>
    <p id="questCheckText"></p>
    <label for="questCheckIdea">Your new idea</label>
    <input id="questCheckIdea" class="full" maxlength="240" placeholder="Name it in a few words">
    <p id="questCheckHint" class="small" hidden>Type the idea first, then park it.</p>
    <div class="row quest-check-actions">
      <button type="button" id="questCheckPark" class="primary">Park as a thought</button>
      <button type="button" id="questCheckAdd">Add as main quest</button>
      <button type="button" id="questCheckKeep">Keep focusing</button>
    </div>`;
  document.body.append(dialog);
  const $q = (id) => document.getElementById(id);

  let pendingAdd = null;

  function place() {
    try {
      const node = treeNode();
      if (treePath.length && node && node.kind !== 'adventure') return { path: treePath.slice(), title: node.title, id: node.id };
    } catch {}
    return null;
  }

  function goBack(spot) {
    try {
      treePath = spot.path;
      if (!treeNode() || treeNode().id !== spot.id) { treePath = []; }
      // Show the page of the map that holds the quest, so it is on screen again.
      try {
        let parent = s.tree;
        for (const id of treePath) {
          const kids = parent.children || [];
          const i = kids.findIndex((c) => c.id === id);
          if (i < 0) break;
          mapPages[parent.id] = Math.floor(i / 3);
          if (typeof mapOpen !== 'undefined') mapOpen.add(parent.id);
          parent = kids[i];
        }
      } catch {}
      treeAdding = false;
      mapEditing = false;
      renderTree();
    } catch {}
  }

  function hideToast() { const t = $q('toast'); if (t) t.classList.add('hidden'); }

  function offerBack(spot, message) {
    if (typeof toast === 'function') toast(message);
    if (!spot) return;
    try { clearTimeout(toastTimer); } catch {}
    const box = $q('toast');
    if (!box) return;
    const back = document.createElement('button');
    back.type = 'button';
    back.textContent = 'Back to ' + (spot.title.length > 28 ? spot.title.slice(0, 27) + '…' : spot.title);
    back.onclick = () => { hideToast(); goBack(spot); };
    const dismiss = document.createElement('button');
    dismiss.type = 'button';
    dismiss.textContent = 'Dismiss';
    dismiss.onclick = hideToast;
    box.append(back, dismiss);
  }

  function startAdd(prefill) {
    pendingAdd = place();
    treePath = [];
    treeAdding = true;
    mapEditing = false;
    renderTree();
    const title = $q('mapTitle');
    if (title) {
      if (prefill) title.value = prefill;
      title.focus();
    }
  }

  function onMainQuest() {
    let running = false;
    try { running = !!s.end; } catch {}
    if (!running) { startAdd(''); return; }
    const spot = place();
    let name = '';
    try { name = (s.focus || '').trim(); } catch {}
    if (!name && spot) name = spot.title;
    $q('questCheckText').textContent = (name ? '“' + name + '”' : 'Your focus session') + ' is still running. Park the new idea as a thought to come back to later, or add it as a main quest now.';
    $q('questCheckIdea').value = '';
    $q('questCheckHint').hidden = true;
    dialog.showModal();
    $q('questCheckIdea').focus();
  }

  $q('questCheckKeep').onclick = () => dialog.close();
  $q('questCheckPark').onclick = () => {
    const idea = $q('questCheckIdea').value.trim();
    if (!idea) { $q('questCheckHint').hidden = false; $q('questCheckIdea').focus(); return; }
    dialog.close();
    if (typeof addThought === 'function') addThought(idea);
  };
  $q('questCheckAdd').onclick = () => {
    const idea = $q('questCheckIdea').value.trim();
    dialog.close();
    startAdd(idea);
  };

  function enhance() {
    const btn = $q('addMainQuest');
    if (btn) btn.onclick = onMainQuest;
    // The map has two more ways to add a main quest: the "+ Main quest" tab under
    // "Your adventure", and "Add a main quest" when the top of the map is selected.
    try {
      const root = s.tree && s.tree.id;
      document.querySelectorAll('[data-expand-node]').forEach((b) => {
        if (root && b.dataset.expandNode === root) b.onclick = onMainQuest;
      });
      const add = $q('mapAdd');
      const cur = treeNode();
      if (add && cur && cur.kind === 'adventure') add.onclick = onMainQuest;
    } catch {}
    const form = $q('mapForm');
    if (form && pendingAdd) {
      const spot = pendingAdd;
      form.addEventListener('submit', () => {
        setTimeout(() => {
          if (pendingAdd !== spot) return;
          pendingAdd = null;
          offerBack(spot, 'Main quest added.');
        }, 0);
      });
      const cancel = $q('mapCancel');
      if (cancel) cancel.addEventListener('click', () => {
        if (pendingAdd !== spot) return;
        pendingAdd = null;
        setTimeout(() => goBack(spot), 0);
      });
    }
  }

  const drawMap = renderTree;
  // eslint-disable-next-line no-global-assign
  renderTree = function () {
    const result = drawMap.apply(this, arguments);
    try { enhance(); } catch {}
    return result;
  };
  try { enhance(); } catch {}
})();
