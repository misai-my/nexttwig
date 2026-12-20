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

  function enhance() {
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
  // looks the same after a reload. Kept on this device only.
  const VIEW_KEY = 'nexttwig-map-view';
  try {
    const saved = JSON.parse(localStorage.getItem(VIEW_KEY) || 'null');
    if (saved && Array.isArray(saved.open)) {
      saved.open.forEach((id) => mapOpen.add(id));
      if (saved.pages && typeof saved.pages === 'object') Object.assign(mapPages, saved.pages);
    }
  } catch {}
  let lastView = '';
  function rememberView() {
    try {
      const view = JSON.stringify({ open: Array.from(mapOpen), pages: mapPages });
      if (view === lastView) return;
      lastView = view;
      localStorage.setItem(VIEW_KEY, view);
    } catch {}
  }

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
