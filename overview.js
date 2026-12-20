// Map or list: a switch above the quests to show them as the map or as a simple list.
// Both use the same buttons, so selecting, showing and hiding steps, adding steps and
// Fold all work the same way. The choice is kept with your notes, so it also syncs.
(() => {
  if (typeof renderTree !== 'function') return;

  function addSwitch() {
    const box = document.getElementById('treeContent');
    const v = document.getElementById('mapViewport');
    if (!box || !v) return;
    const mode = s.overviewView === 'list' ? 'list' : 'map';
    const anchor = v.closest('.map-frame') || v;

    // In the list there is no map to zoom, so the old Map view menu goes and Fold moves here.
    const collapse = document.getElementById('collapseMap');
    const fold = collapse && collapse.onclick;
    if (mode === 'list') {
      const menu = box.querySelector('.map-view-controls');
      if (menu) menu.remove();
    }

    const bar = document.createElement('div');
    bar.className = 'view-switch';
    bar.innerHTML = '<div class="view-switch-group" role="group" aria-label="Show quests as">'
      + '<button type="button" data-view="map" aria-pressed="' + (mode === 'map') + '">Map</button>'
      + '<button type="button" data-view="list" aria-pressed="' + (mode === 'list') + '">List</button>'
      + '</div>';
    if (mode === 'list' && fold) {
      const f = document.createElement('button');
      f.type = 'button';
      f.className = 'view-switch-fold';
      f.textContent = 'Fold';
      f.setAttribute('aria-label', 'Fold the list back to the top');
      f.onclick = fold;
      bar.append(f);
    }
    bar.querySelectorAll('[data-view]').forEach((b) => {
      b.onclick = () => {
        const next = b.dataset.view;
        if ((s.overviewView === 'list' ? 'list' : 'map') === next) return;
        s.overviewView = next;
        save();
        renderTree();
        try { toast(next === 'list' ? 'Showing your quests as a list.' : 'Showing your quests as a map.'); } catch {}
      };
    });
    anchor.before(bar);

    // Keep the selected quest in view in the list.
    if (mode === 'list') {
      const sel = v.querySelector('.map-node.selected');
      if (sel && sel.offsetTop > v.clientHeight) v.scrollTop = sel.offsetTop - v.clientHeight / 3;
    }
  }

  const drawOverview = renderTree;
  // eslint-disable-next-line no-global-assign
  renderTree = function () {
    const result = drawOverview.apply(this, arguments);
    try { addSwitch(); } catch {}
    return result;
  };
  renderTree();
})();
