// A gentle nudge when a main quest gets long.
// After a quest passes 5 steps, adding another step shows a short note with two
// choices: make that new step its own main quest, or park it as a thought.
// It never blocks adding, and it shows once per quest each time the app is opened.
// Works the same in every theme.
(() => {
  if (typeof renderTree !== 'function') return;

  const SOFT_CAP = 5;
  const nudged = new Set();
  const $s = (id) => document.getElementById(id);

  function hideToast() { const t = $s('toast'); if (t) t.classList.add('hidden'); }

  function detach(quest, step) {
    const i = (quest.children || []).indexOf(step);
    if (i < 0) return false;
    quest.children.splice(i, 1);
    return true;
  }

  function nudge(quest, step) {
    if (typeof toast === 'function') toast('“' + quest.title + '” has ' + quest.children.length + ' steps now. To keep it light, you can move “' + step.title + '” out.');
    try { clearTimeout(toastTimer); } catch {}
    const box = $s('toast');
    if (!box) return;
    const split = document.createElement('button');
    split.type = 'button';
    split.textContent = 'Make it a main quest';
    split.onclick = () => {
      hideToast();
      if (!detach(quest, step)) return;
      s.tree.children.push(step);
      treePath = [step.id];
      treeAdding = false;
      mapEditing = false;
      save();
      renderTree();
      toast('“' + step.title + '” is now its own main quest.');
    };
    const park = document.createElement('button');
    park.type = 'button';
    park.textContent = 'Park as a thought';
    park.onclick = () => {
      hideToast();
      if (!detach(quest, step)) return;
      save();
      renderTree();
      if (typeof addThought === 'function') addThought(step.title + (step.note ? ' — ' + step.note : ''));
    };
    const keep = document.createElement('button');
    keep.type = 'button';
    keep.textContent = 'Keep it';
    keep.onclick = hideToast;
    box.append(split, park, keep);
  }

  // A folded main quest with only one step already shows that step, so opening it
  // would change nothing. Its tab adds a step instead.
  function fixSingleStepTabs() {
    document.querySelectorAll('[data-expand-node]').forEach((b) => {
      const quest = (s.tree.children || []).find((q) => q.id === b.dataset.expandNode);
      if (!quest || mapOpen.has(quest.id)) return;
      const kids = quest.children || [];
      if (kids.length !== 1 || kids[0].done) return;
      b.setAttribute('aria-label', 'Add a step to ' + quest.title);
      b.removeAttribute('aria-expanded');
      b.onclick = () => {
        treePath = [quest.id];
        treeAdding = true;
        mapEditing = false;
        renderTree();
        const title = $s('mapTitle');
        if (title) title.focus();
      };
    });
  }

  function enhance() {
    try { fixSingleStepTabs(); } catch {}
    const form = $s('mapForm');
    if (!form) return;
    let quest = null;
    try {
      const node = treeNode();
      if (!mapEditing && node && (s.tree.children || []).includes(node)) quest = node;
    } catch {}
    if (!quest) return;
    const before = (quest.children || []).length;
    form.addEventListener('submit', () => {
      setTimeout(() => {
        const kids = quest.children || [];
        if (kids.length !== before + 1 || kids.length <= SOFT_CAP || nudged.has(quest.id)) return;
        nudged.add(quest.id);
        nudge(quest, kids[kids.length - 1]);
      }, 0);
    });
  }

  // Remember which quests were left open (and which page of steps), so the map
  // looks the same after a reload. It is kept with the rest of your notes, so it
  // also syncs to your other devices when you are signed in.
  const OLD_VIEW_KEY = 'nexttwig-map-view';
  try {
    let saved = s.mapView;
    if (!saved) saved = JSON.parse(localStorage.getItem(OLD_VIEW_KEY) || 'null');
    if (saved && Array.isArray(saved.open)) {
      saved.open.forEach((id) => mapOpen.add(id));
      if (saved.pages && typeof saved.pages === 'object') Object.assign(mapPages, saved.pages);
    }
    localStorage.removeItem(OLD_VIEW_KEY);
  } catch {}
  let lastView = '';
  try { lastView = JSON.stringify(s.mapView || null); } catch {}
  // Save the view only after the person has touched the page. Saving while the
  // page loads made this copy differ from the account copy every time, so a
  // signed-in phone kept reloading.
  let touched = false;
  const markTouched = () => { touched = true; };
  document.addEventListener('pointerdown', markTouched, { capture: true });
  document.addEventListener('keydown', markTouched, { capture: true });
  const currentView = () => ({ open: Array.from(mapOpen), pages: Object.assign({}, mapPages) });
  function rememberView() {
    try {
      const view = currentView();
      const text = JSON.stringify(view);
      if (text === lastView) return;
      lastView = text;
      if (!touched) return;
      s.mapView = view;
      save();
    } catch {}
  }
  // Sync calls this when only the open and folded quests differ from the account copy,
  // so the map can follow your other device without reloading the page.
  window.nexttwigApplyView = (view) => {
    try {
      if (!view || !Array.isArray(view.open)) return;
      mapOpen.clear();
      mapOpen.add(s.tree.id);
      view.open.forEach((id) => mapOpen.add(id));
      Object.keys(mapPages).forEach((k) => delete mapPages[k]);
      if (view.pages && typeof view.pages === 'object') Object.assign(mapPages, view.pages);
      s.mapView = view;
      lastView = JSON.stringify(currentView());
      renderTree();
    } catch {}
  };

  const drawMap = renderTree;
  // eslint-disable-next-line no-global-assign
  renderTree = function () {
    const result = drawMap.apply(this, arguments);
    try { enhance(); } catch {}
    rememberView();
    return result;
  };
  renderTree();
})();
