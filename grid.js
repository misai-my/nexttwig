// Grid view: your quests laid out like a sudoku, 9 by 9.
// The center square is your main goal. The 8 squares around it are main quests, and each
// quest has its own 3 by 3 block with its steps around it.
// It reads and changes the same quests as Map and List, so nothing is copied or moved.
// On a phone you see a small picture of the whole grid, plus one block big enough to read.
(() => {
  if (typeof renderTree !== 'function') return;

  const RING = [0, 1, 2, 3, 5, 6, 7, 8]; // the squares around the center of a block
  const PER = 8;
  const pages = {}; // which 8 are showing, by parent id
  let lastPlace = null;
  const el = (id) => document.getElementById(id);
  const kids = (n) => (n && Array.isArray(n.children) ? n.children : []);
  const pageCount = (n) => Math.max(1, Math.ceil(kids(n).length / PER));
  const pageOf = (n) => Math.min(pages[n.id] || 0, pageCount(n) - 1);
  const shown = (n) => kids(n).slice(pageOf(n) * PER, pageOf(n) * PER + PER);

  function go(path, adding) {
    treePath = path;
    treeAdding = !!adding;
    mapEditing = false;
    renderTree();
    if (adding && el('mapTitle')) el('mapTitle').focus();
  }
  function addTo(parent, path) {
    if (parent.kind === 'adventure') { if (el('addMainQuest')) el('addMainQuest').click(); }
    else go(path, true);
  }

  // One square. "node" is a quest or step, or nothing for an empty square.
  function square(node, path, opts) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'grid-cell' + (opts.center ? ' center' : '') + (node && node.done ? ' done' : '');
    const on = node && node.id === opts.selected;
    b.setAttribute('aria-pressed', String(!!on));
    const text = document.createElement('span');
    text.textContent = node.title;
    b.append(text);
    const inside = kids(node);
    if (!opts.center && inside.length) {
      const c = document.createElement('small');
      c.textContent = inside.filter((k) => k.done).length + '/' + inside.length;
      b.append(c);
    }
    b.setAttribute('aria-label', node.title + (node.done ? ', done' : '') + (inside.length ? ', ' + inside.length + (inside.length === 1 ? ' step' : ' steps') + ' inside' : ''));
    b.onclick = () => go(path);
    return b;
  }
  function empty(parent, path, first) {
    if (!first) { const d = document.createElement('div'); d.className = 'grid-cell blank'; return d; }
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'grid-cell add';
    b.textContent = '+';
    b.setAttribute('aria-label', parent.kind === 'adventure' ? 'Add a main quest' : 'Add a step to ' + parent.title);
    b.onclick = () => addTo(parent, path);
    return b;
  }

  // A 3 by 3 block with "parent" in the middle.
  function block(parent, path, selected) {
    const box = document.createElement('div');
    box.className = 'grid-block';
    if (!parent) { for (let i = 0; i < 9; i++) box.append(empty(null, null, false)); return box; }
    const list = shown(parent);
    for (let i = 0; i < 9; i++) {
      if (i === 4) { box.append(square(parent, path, { center: true, selected })); continue; }
      const k = RING.indexOf(i);
      const node = list[k];
      box.append(node ? square(node, [...path, node.id], { selected }) : empty(parent, path, k === list.length));
    }
    return box;
  }

  function pager(parent, word) {
    if (pageCount(parent) < 2) return null;
    const row = document.createElement('div');
    row.className = 'row grid-pager';
    const p = pageOf(parent), total = kids(parent).length;
    const make = (text, to, off) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.disabled = off;
      b.onclick = () => { pages[parent.id] = to; renderTree(); };
      return b;
    };
    const label = document.createElement('span');
    label.className = 'small muted';
    label.textContent = word + ' ' + (p * PER + 1) + ' to ' + Math.min(total, p * PER + PER) + ' of ' + total;
    row.append(make('← Previous 8', p - 1, p === 0), label, make('Next 8 →', p + 1, p >= pageCount(parent) - 1));
    return row;
  }

  function draw() {
    const old = el('mapViewport');
    if (!old) return;
    const root = s.tree;
    const chain = [root];
    for (const id of treePath) { const n = kids(chain[chain.length - 1]).find((c) => c.id === id); if (!n) break; chain.push(n); }
    const current = chain[chain.length - 1];

    // Turn to the page that holds the selected square, but only when the selection moves,
    // so the Previous and Next buttons can still look elsewhere.
    const place = chain.map((n) => n.id).join('/');
    if (place !== lastPlace) {
      lastPlace = place;
      for (let i = 1; i < chain.length; i++) pages[chain[i - 1].id] = Math.floor(kids(chain[i - 1]).indexOf(chain[i]) / PER);
    }

    // The block to read up close: the selected quest, or the parent of a step with nothing inside.
    let depth = chain.length - 1;
    if (depth > 1 && !kids(current).length && !treeAdding) depth -= 1;
    const focus = chain[depth];
    const focusPath = treePath.slice(0, depth);
    const quests = shown(root);

    const wrap = document.createElement('div');
    wrap.className = 'quest-grid' + (depth > 1 ? ' deep' : '');

    // The whole grid with words, for wide screens.
    const full = document.createElement('div');
    full.className = 'grid-full';
    full.setAttribute('role', 'group');
    full.setAttribute('aria-label', 'All your quests as a 9 by 9 grid');
    // A step deeper than the grid shows lights up the square it sits under.
    const lit = chain[Math.min(chain.length - 1, 2)].id;
    for (let i = 0; i < 9; i++) {
      const q = i === 4 ? root : quests[RING.indexOf(i)];
      full.append(block(q, i === 4 || !q ? [] : [q.id], lit));
    }

    // The small picture, for phones: tap a block to open it.
    const top = document.createElement('div');
    top.className = 'grid-top';
    const mini = document.createElement('div');
    mini.className = 'grid-mini';
    mini.setAttribute('role', 'group');
    mini.setAttribute('aria-label', 'Whole grid, tap a block to open it');
    const openId = depth ? chain[1].id : root.id;
    for (let i = 0; i < 9; i++) {
      const q = i === 4 ? root : quests[RING.indexOf(i)];
      const b = document.createElement('button');
      b.type = 'button';
      b.disabled = !q;
      b.setAttribute('aria-label', q ? 'Open ' + q.title : 'Empty block');
      b.setAttribute('aria-pressed', String(!!q && q.id === openId));
      const list = q ? shown(q) : [];
      for (let c = 0; c < 9; c++) {
        const n = c === 4 ? q : list[RING.indexOf(c)];
        const dot = document.createElement('i');
        dot.className = (n ? 'on' : '') + (n && n.done ? ' done' : '') + (c === 4 && q ? ' center' : '');
        b.append(dot);
      }
      if (q) b.onclick = () => go(i === 4 ? [] : [q.id]);
      mini.append(b);
    }
    const side = document.createElement('div');
    side.className = 'grid-side';
    const done = kids(focus).filter((n) => n.done).length;
    const big = document.createElement('strong');
    big.textContent = done + ' of ' + kids(focus).length;
    const what = document.createElement('span');
    what.textContent = focus.kind === 'adventure' ? 'main quests done' : 'steps done in ' + focus.title;
    side.append(big, what);

    const near = document.createElement('div');
    near.className = 'grid-near';
    if (depth > 0) {
      const up = document.createElement('button');
      up.type = 'button';
      up.className = 'grid-up';
      up.textContent = '← ' + (depth === 1 ? 'All quests' : chain[depth - 1].title);
      up.onclick = () => go(treePath.slice(0, depth - 1));
      (depth > 1 ? near : side).append(up);
    }
    const close = block(focus, focusPath, current.id);
    close.setAttribute('role', 'group');
    close.setAttribute('aria-label', 'Steps of ' + focus.title);
    near.append(close);
    top.append(mini, side);
    wrap.append(full, top, near);
    const p1 = pager(root, 'Quests');
    const p2 = depth ? pager(focus, 'Steps') : null;
    if (p1) wrap.append(p1);
    if (p2) wrap.append(p2);
    (old.closest('.map-frame') || old).replaceWith(wrap);

    // The center square is your main goal, so let people name it here.
    const edit = el('mapEdit');
    if (edit && current.kind === 'adventure') {
      edit.classList.remove('hidden');
      edit.textContent = 'Name your main goal';
      const holder = document.createElement('div');
      holder.className = 'grid-goal';
      holder.append(edit);
      const panel = document.querySelector('.map-selection');
      if (panel) panel.before(holder);
      const label = document.querySelector('label[for="mapTitle"]');
      if (mapEditing && label) label.textContent = 'Your main goal';
    }
  }

  const drawBefore = renderTree;
  // eslint-disable-next-line no-global-assign
  renderTree = function () {
    const result = drawBefore.apply(this, arguments);
    if (s.overviewView === 'grid') { try { draw(); } catch (e) { console.error(e); } }
    return result;
  };
  renderTree();
})();
