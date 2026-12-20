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

    // Fold now sits on the same row as "+ Main quest", for the map and the list alike,
    // so it leaves the floating map controls.
    const collapse = document.getElementById('collapseMap');
    const floatFold = box.querySelector('.map-zoom-fold');
    const fold = (collapse && collapse.onclick) || (floatFold && floatFold.onclick);
    if (floatFold) floatFold.remove();
    if (mode === 'list') {
      const menu = box.querySelector('.map-view-controls');
      if (menu) menu.remove();
    }

    const group = document.createElement('div');
    group.className = 'view-switch-group';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'Show quests as');
    group.innerHTML = '<button type="button" data-view="map" aria-pressed="' + (mode === 'map') + '">Map</button>'
      + '<button type="button" data-view="list" aria-pressed="' + (mode === 'list') + '">List</button>';
    group.querySelectorAll('[data-view]').forEach((b) => {
      b.onclick = () => {
        const next = b.dataset.view;
        if ((s.overviewView === 'list' ? 'list' : 'map') === next) return;
        s.overviewView = next;
        save();
        renderTree();
        try { toast(next === 'list' ? 'Showing your quests as a list.' : 'Showing your quests as a map.'); } catch {}
      };
    });

    const items = [group];
    if (fold) {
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

  const drawOverview = renderTree;
  // eslint-disable-next-line no-global-assign
  renderTree = function () {
    const result = drawOverview.apply(this, arguments);
    try { addSwitch(); } catch {}
    return result;
  };
  renderTree();
})();
