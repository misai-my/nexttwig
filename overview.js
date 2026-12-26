// Map, list or grid: a switch above the quests. The grid itself is drawn in grid.js.
// All use the same quests, so selecting, showing and hiding steps, adding steps and
// Fold all work the same way. The choice is kept with your notes, so it also syncs.
(() => {
  if (typeof renderTree !== 'function') return;

  const viewMode = () => (s.overviewView === 'list' || s.overviewView === 'grid' ? s.overviewView : 'map');

  function addSwitch() {
    const box = document.getElementById('treeContent');
    const v = document.getElementById('mapViewport');
    if (!box || !v) return;
    const mode = viewMode();

    // Fold now sits on the same row as "+ Main quest", for the map and the list alike,
    // so it leaves the floating map controls.
    const collapse = document.getElementById('collapseMap');
    const floatFold = box.querySelector('.map-zoom-fold');
    const fold = (collapse && collapse.onclick) || (floatFold && floatFold.onclick);
    if (floatFold) floatFold.remove();
    if (mode !== 'map') {
      const menu = box.querySelector('.map-view-controls');
      if (menu) menu.remove();
    }

    const group = document.createElement('div');
    group.className = 'view-switch-group';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'Show quests as');
    group.innerHTML = '<button type="button" data-view="map" aria-pressed="' + (mode === 'map') + '">Map</button>'
      + '<button type="button" data-view="list" aria-pressed="' + (mode === 'list') + '">List</button>'
      + '<button type="button" data-view="grid" aria-pressed="' + (mode === 'grid') + '">Grid</button>';
    group.querySelectorAll('[data-view]').forEach((b) => {
      b.onclick = () => {
        const next = b.dataset.view;
        if (viewMode() === next) return;
        s.overviewView = next;
        save();
        renderTree();
        try { toast('Showing your quests as a ' + next + '.'); } catch {}
      };
    });

    const items = [group];
    if (fold && mode !== 'grid') {
      const f = document.createElement('button');
      f.type = 'button';
      f.className = 'view-switch-fold';
      f.textContent = 'Fold';
      f.setAttribute('aria-label', mode === 'list' ? 'Fold the list back to the top' : 'Fold the map back to the top');
      f.onclick = fold;
      items.push(f);
    }

    const add = document.getElementById('addMainQuest');
    const row = add && add.parentElement;
    if (row) {
      row.classList.add('overview-row');
      add.after(...items);
    } else {
      const bar = document.createElement('div');
      bar.className = 'row overview-row';
      bar.append(...items);
      (v.closest('.map-frame') || v).before(bar);
    }
  }

  // ---------- Reopen where you left off (this device only) ----------
  const PLACE_KEY = 'nexttwig-place';
  try {
    const saved = JSON.parse(localStorage.getItem(PLACE_KEY) || '[]');
    if (Array.isArray(saved) && saved.length) {
      let n = s.tree;
      const path = [];
      for (const id of saved) {
        const next = n && (n.children || []).find((c) => c && c.id === id);
        if (!next) break;
        path.push(id);
        n = next;
      }
      if (path.length) {
        // eslint-disable-next-line no-global-assign
        treePath = path;
        path.slice(0, -1).forEach((id) => { mapOpen.add(id); mapHidden.delete(id); });
      }
    }
  } catch {}
  function rememberPlace() {
    try { localStorage.setItem(PLACE_KEY, JSON.stringify(treePath || [])); } catch {}
  }

  // ---------- First-time guide ----------
  // People who already had quests with steps before the tips existed don't need them.
  try {
    if (s.guideDone === undefined && !s.guideSeen && (s.tree.children || []).some((q) => (q.children || []).length)) {
      s.guideDone = true;
      save();
    }
  } catch {}

  function addGuide() {
    const box = document.getElementById('treeContent');
    if (!box || s.guideDone) return;
    if (!s.guideSeen) { s.guideSeen = true; save(); }
    const quests = s.tree.children || [];
    const steps = [
      { done: quests.length > 0, text: 'Add a main quest with "+ Main quest".' },
      { done: quests.some((q) => (q.children || []).length), text: 'Tap a quest, then add a smaller step under it.' },
      { done: !!(s.focus && s.focus.trim()) || Object.values(s.wins || {}).some((v) => Number(v) > 0), text: 'Pick a step and press "Focus on this" to start a short timer.' },
    ];
    if (steps.every((x) => x.done)) {
      s.guideDone = true;
      save();
      try { toast('You have the basics. Tips are off now.'); } catch {}
      return;
    }
    const card = document.createElement('div');
    card.className = 'first-guide';
    card.innerHTML = '<div class="first-guide-head"><strong>Getting started</strong><button type="button" class="first-guide-hide">Hide tips</button></div><ol></ol>';
    const list = card.querySelector('ol');
    steps.forEach((x) => {
      const li = document.createElement('li');
      li.className = x.done ? 'done' : '';
      li.textContent = x.text;
      if (x.done) li.setAttribute('aria-label', 'Done: ' + x.text);
      list.append(li);
    });
    card.querySelector('.first-guide-hide').onclick = () => { s.guideDone = true; save(); renderTree(); };
    box.prepend(card);
  }

  const drawOverview = renderTree;
  // eslint-disable-next-line no-global-assign
  renderTree = function () {
    const result = drawOverview.apply(this, arguments);
    try { addSwitch(); } catch {}
    try { addGuide(); } catch {}
    rememberPlace();
    return result;
  };
  renderTree();
})();
