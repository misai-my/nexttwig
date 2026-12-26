// NextTwig themes: Garden (default), Quest trail, Night sky and Sudoku.
// The choice is kept in the app's own data (s.theme), so it is saved with your notes,
// included in backups and synced to your other devices.
(() => {
  const THEMES = [
    { id: 'garden', name: 'Garden', note: 'Soft greens', swatch: ['#f6f3ea', '#6f9a5c', '#d39b3a'] },
    { id: 'trail', name: 'Quest trail', note: 'Warm and playful', swatch: ['#fbf4e7', '#2f6b4c', '#f0a33b'] },
    { id: 'night', name: 'Night sky', note: 'Dark and calm', swatch: ['#0e1c23', '#9fb7bd', '#e8c56a'] },
    { id: 'sudoku', name: 'Sudoku', note: 'Opens the 9×9 grid', swatch: ['#ffd21f', '#17150c', '#1746d1'] },
  ];
  const DEFAULT = 'garden';
  const valid = (id) => THEMES.some((t) => t.id === id);

  function storedTheme() {
    try {
      const data = JSON.parse(localStorage.getItem('steady-v1') || '{}');
      return valid(data.theme) ? data.theme : DEFAULT;
    } catch {
      return DEFAULT;
    }
  }

  function apply(id) {
    const theme = valid(id) ? id : DEFAULT;
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'night' ? '#0b171d' : theme === 'sudoku' ? '#ffd21f' : theme === 'trail' ? '#f6ebd5' : '#eaf0e4');
    return theme;
  }

  // Apply before the page paints, so there is no flash of the wrong colours.
  apply(storedTheme());

  document.addEventListener('DOMContentLoaded', () => {
    // Keep the look in step with the data whenever the app saves (restore, sync, edits).
    if (typeof save === 'function') {
      const baseSave = save;
      // eslint-disable-next-line no-global-assign
      save = function () {
        const result = baseSave.apply(this, arguments);
        try { if (typeof s === 'object' && s) apply(s.theme); } catch {}
        return result;
      };
    }

    const top = document.querySelector('main .top');
    if (!top) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'theme-btn';
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', 'themePanel');

    const panel = document.createElement('div');
    panel.id = 'themePanel';
    panel.className = 'theme-panel';
    panel.hidden = true;
    const title = document.createElement('h2');
    title.textContent = 'Choose a theme';
    const help = document.createElement('p');
    help.textContent = 'Change it any time. Your notes stay the same.';
    const list = document.createElement('div');
    list.className = 'theme-options';
    list.setAttribute('role', 'group');
    list.setAttribute('aria-label', 'Themes');
    panel.append(title, help, list);

    function current() {
      try { return valid(s.theme) ? s.theme : DEFAULT; } catch { return DEFAULT; }
    }

    function render() {
      const active = current();
      const info = THEMES.find((t) => t.id === active);
      btn.textContent = 'Theme: ' + info.name;
      list.replaceChildren();
      for (const t of THEMES) {
        const option = document.createElement('button');
        option.type = 'button';
        option.className = 'theme-option';
        option.setAttribute('aria-pressed', String(t.id === active));
        const dots = document.createElement('span');
        dots.className = 'theme-swatch';
        dots.setAttribute('aria-hidden', 'true');
        for (const c of t.swatch) {
          const dot = document.createElement('span');
          dot.style.background = c;
          dots.append(dot);
        }
        const label = document.createElement('span');
        label.className = 'theme-label';
        const name = document.createElement('strong');
        name.textContent = t.name;
        const note = document.createElement('small');
        note.textContent = t.note;
        label.append(name, note);
        option.append(dots, label);
        option.onclick = () => choose(t.id);
        list.append(option);
      }
    }

    function choose(id) {
      if (!valid(id)) return;
      try {
        s.theme = id;
        // Sudoku is made for the grid, so it opens there. Map and List still work in it.
        if (id === 'sudoku') s.overviewView = 'grid';
      } catch {}
      apply(id);
      if (typeof save === 'function') save();
      if (id === 'sudoku' && typeof renderTree === 'function') renderTree();
      render();
      if (typeof toast === 'function') toast(THEMES.find((t) => t.id === id).name + ' theme on.');
    }

    btn.onclick = () => {
      panel.hidden = !panel.hidden;
      btn.setAttribute('aria-expanded', String(!panel.hidden));
      if (!panel.hidden) render();
    };

    const holder = top.lastElementChild && top.lastElementChild !== top.firstElementChild ? top.lastElementChild : top;
    holder.insertBefore(btn, holder.querySelector('.sync-btn'));
    top.insertAdjacentElement('afterend', panel);
    render();
  });
})();
