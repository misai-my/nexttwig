// NextTwig sync: sign in by email link, then keep this device's notes
// in step with your other devices through Supabase.
// The browser copy (localStorage 'steady-v1') stays as the offline cache,
// and Export / Restore backup keep working as before.
(() => {
  const SUPABASE_URL = 'https://dbfyiaftjochyafateup.supabase.co';
  // Publishable key: safe to ship in the page. Each row is locked to its owner by row level security.
  const SUPABASE_KEY = 'sb_publishable_XN5tytjbpxSBPhE4-t3WHg_cnT5-pCX';
  const STATE_KEY = 'steady-v1';
  const META_KEY = 'nexttwig-sync-v1';
  const BEFORE_KEY = 'steady-v1-before-sync';
  // The copy this device and the account last agreed on. Merging two devices' changes compares against it.
  const BASE_KEY = 'steady-v1-base';
  const TABLE = 'user_state';
  const SAVE_DELAY = 1500;

  const rawSet = Storage.prototype.setItem;
  let client = null;
  let user = null;
  let pushTimer = null;
  let pushing = false;
  let applying = false;
  let changeSeq = 0;

  const readMeta = () => { try { return JSON.parse(localStorage.getItem(META_KEY) || '{}'); } catch { return {}; } };
  const writeMeta = (m) => { try { rawSet.call(localStorage, META_KEY, JSON.stringify(m)); } catch {} };
  const localState = () => { try { return JSON.parse(localStorage.getItem(STATE_KEY) || '{}'); } catch { return {}; } };
  const say = (t) => { try { if (typeof toast === 'function') toast(t); } catch {} };
  const readBase = () => { try { const t = localStorage.getItem(BASE_KEY); return t ? JSON.parse(t) : null; } catch { return null; } };
  const writeBase = (d) => { try { rawSet.call(localStorage, BASE_KEY, JSON.stringify(d || {})); } catch { try { localStorage.removeItem(BASE_KEY); } catch {} } };
  const sameTime = (a, b) => !!a && !!b && new Date(a).getTime() === new Date(b).getTime();
  const hasContent = (d) => !!d && ((d.tree && Array.isArray(d.tree.children) && d.tree.children.length) || (d.thoughts || []).length || (d.events || []).length || (d.reflections || []).length);
  const mergeStates = (base, local, remote) => (typeof window.nexttwigMerge === 'function' ? window.nexttwigMerge(base, local, remote) : remote);

  // Put merged notes on screen without reloading, so nothing typed in the meantime is lost.
  function showLocal(data) {
    applying = true;
    try { rawSet.call(localStorage, STATE_KEY, JSON.stringify(data)); } finally { applying = false; }
    try {
      // eslint-disable-next-line no-global-assign
      s = (typeof cleanState === 'function') ? cleanState(data) : data;
      if (typeof hydrate === 'function') hydrate();
      if (typeof render === 'function') render();
      if (typeof renderTree === 'function') renderTree();
      return true;
    } catch {
      if (!reloadingTooOften()) location.reload();
      return false;
    }
  }

  // ---------- UI ----------
  const style = document.createElement('style');
  style.textContent = `
    .sync-btn { margin-left: 8px; font-size: 12px; padding: 4px 10px; border-radius: 999px; border: 1px solid #c7d5be; background: #f4f7ef; color: #3f5f3a; cursor: pointer; min-height: 30px; }
    .sync-btn.on { background: #e1ecd8; border-color: #8baa74; }
    .sync-panel { margin: 12px 0 4px; padding: 16px 18px; border: 1px solid #d0ddc6; border-radius: 14px; background: #fffef9; }
    .sync-panel h2 { font-size: 18px; margin: 0 0 6px; }
    .sync-panel p { margin: 6px 0; font-size: 14px; color: #5a6c5d; }
    .sync-panel form { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 10px; }
    .sync-panel input[type=email] { flex: 1 1 220px; min-height: 42px; }
    .sync-panel .row-end { display: flex; gap: 8px; justify-content: flex-end; margin-top: 10px; flex-wrap: wrap; }
  `;
  document.head.appendChild(style);

  const top = document.querySelector('main .top');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'sync-btn';
  btn.textContent = 'Sign in to sync';
  if (top) {
    const holder = document.createElement('span');
    const pill = top.querySelector('.pill');
    if (pill) { holder.appendChild(pill); }
    holder.appendChild(btn);
    top.appendChild(holder);
  }

  const panel = document.createElement('div');
  panel.className = 'sync-panel';
  panel.hidden = true;
  if (top) top.insertAdjacentElement('afterend', panel);
  btn.onclick = () => { panel.hidden = !panel.hidden; if (!panel.hidden) renderPanel(); };

  // Only the footer's opening sentence changes; its backup and removed-branch tools stay untouched.
  const footer = document.querySelector('main footer');
  let footerNote = null;
  let footerText = '';
  if (footer) {
    const first = footer.firstChild;
    footerNote = document.createElement('span');
    if (first && first.nodeType === Node.TEXT_NODE) {
      footerText = first.textContent;
      footer.replaceChild(footerNote, first);
    } else {
      footer.prepend(footerNote);
    }
    footerNote.textContent = footerText;
  }

  function renderButton() {
    btn.classList.toggle('on', !!user);
    btn.textContent = user ? (pushing ? 'Syncing…' : 'Synced') : 'Sign in to sync';
    if (footerNote) footerNote.textContent = user
      ? 'Your notes sync to your account and stay in this browser for offline use. Export a backup to keep an extra copy. NextTwig is a planning and reflection tool.'
      : footerText;
  }

  function renderPanel(message) {
    panel.innerHTML = '';
    const h = document.createElement('h2');
    const p = document.createElement('p');
    if (!client) {
      h.textContent = 'Sync is unavailable';
      p.textContent = 'The sign-in service could not load. Check your connection and reload the page. Your notes are still saved in this browser.';
      panel.append(h, p);
      return;
    }
    if (user) {
      h.textContent = 'Synced';
      p.textContent = `Signed in as ${user.email}. Changes save to your account a moment after you make them, and show up on your other devices when you open NextTwig there.`;
      const row = document.createElement('div');
      row.className = 'row-end';
      const now = document.createElement('button');
      now.type = 'button';
      now.textContent = 'Sync now';
      now.onclick = async () => { await pull(true); await pushNow(); renderPanel('Up to date.'); };
      const out = document.createElement('button');
      out.type = 'button';
      out.textContent = 'Sign out';
      out.onclick = async () => {
        await pushNow();
        await client.auth.signOut();
        user = null;
        writeMeta({});
        renderButton();
        renderPanel('Signed out. Your notes stay in this browser.');
      };
      row.append(now, out);
      panel.append(h, p);
      if (message) { const m = document.createElement('p'); m.textContent = message; panel.append(m); }
      panel.append(row);
      return;
    }
    h.textContent = 'Sign in to sync your devices';
    p.textContent = 'Type your email and we\'ll send you a sign-in link. Open the link on this same device, and your notes will sync across every device you sign in on.';
    const form = document.createElement('form');
    const input = document.createElement('input');
    input.type = 'email';
    input.required = true;
    input.placeholder = 'you@example.com';
    input.autocomplete = 'email';
    input.className = 'full';
    input.setAttribute('aria-label', 'Email');
    const send = document.createElement('button');
    send.className = 'primary';
    send.textContent = 'Send sign-in link';
    form.append(input, send);
    form.onsubmit = async (e) => {
      e.preventDefault();
      send.disabled = true;
      send.textContent = 'Sending…';
      const redirect = location.origin + location.pathname;
      const { error } = await client.auth.signInWithOtp({ email: input.value.trim(), options: { emailRedirectTo: redirect } });
      send.disabled = false;
      send.textContent = 'Send sign-in link';
      if (error) renderPanel(`That didn't go through: ${error.message}`);
      else renderPanel('Check your email and tap the sign-in link. It opens NextTwig here and signs you in.');
    };
    // On the iPhone Home Screen app, the email link opens Safari instead of the app.
    // So the app can also take the link pasted in.
    const pasteHelp = document.createElement('p');
    pasteHelp.textContent = 'Using NextTwig from your Home Screen? In the email, press and hold the sign-in link, tap Copy, then paste it here. Don\'t tap the link itself.';
    const pasteForm = document.createElement('form');
    const pasteInput = document.createElement('input');
    pasteInput.type = 'url';
    pasteInput.required = true;
    pasteInput.placeholder = 'Paste the sign-in link';
    pasteInput.className = 'full';
    pasteInput.setAttribute('aria-label', 'Sign-in link from the email');
    const pasteBtn = document.createElement('button');
    pasteBtn.textContent = 'Sign in with link';
    pasteForm.append(pasteInput, pasteBtn);
    pasteForm.onsubmit = async (e) => {
      e.preventDefault();
      let url;
      try { url = new URL(pasteInput.value.trim()); } catch { renderPanel('That doesn\'t look like the sign-in link. Copy the whole link from the email and try again.'); return; }
      const hashParams = new URLSearchParams(url.hash.replace(/^#/, ''));
      pasteBtn.disabled = true;
      pasteBtn.textContent = 'Signing in…';
      let error = null;
      if (hashParams.get('access_token') && hashParams.get('refresh_token')) {
        ({ error } = await client.auth.setSession({ access_token: hashParams.get('access_token'), refresh_token: hashParams.get('refresh_token') }));
      } else {
        const tokenHash = url.searchParams.get('token_hash') || url.searchParams.get('token');
        const type = url.searchParams.get('type') || 'magiclink';
        if (!tokenHash) error = { message: 'no code in the link' };
        else {
          ({ error } = await client.auth.verifyOtp({ token_hash: tokenHash, type }));
          if (error && type !== 'email') ({ error } = await client.auth.verifyOtp({ token_hash: tokenHash, type: 'email' }));
        }
      }
      pasteBtn.disabled = false;
      pasteBtn.textContent = 'Sign in with link';
      if (error) renderPanel('That link didn\'t work. Links work once and expire after a while, so send a new one and paste it here without tapping it.');
      else renderPanel();
    };
    panel.append(h, p, form, pasteHelp, pasteForm);
    if (message) { const m = document.createElement('p'); m.textContent = message; panel.append(m); }
  }

  // ---------- sync ----------
  // Watch every save of the app's state, from app.js and branches.js alike.
  Storage.prototype.setItem = function (k, v) {
    rawSet.call(this, k, v);
    if (this === localStorage && k === STATE_KEY && !applying) {
      const m = readMeta();
      m.dirty = true;
      writeMeta(m);
      changeSeq++;
      schedulePush();
    }
  };

  function schedulePush() {
    if (!user) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(pushNow, SAVE_DELAY);
  }

  async function pushNow() {
    clearTimeout(pushTimer);
    if (!user || !client || pushing) return;
    const m = readMeta();
    if (!m.dirty) return;
    if (!navigator.onLine) return;
    pushing = true;
    renderButton();
    try {
      const seq = changeSeq;
      const before = localState();
      let toSend = before;
      let merged = false;
      // If another device synced since this one last did, merge both sets of changes first.
      const { data: row, error: readError } = await client.from(TABLE).select('data, updated_at').eq('user_id', user.id).maybeSingle();
      if (readError) throw readError;
      const sameUser = m.userId === user.id;
      if (row && row.data && JSON.stringify(row.data) !== JSON.stringify(before) && (!sameUser || !sameTime(row.updated_at, m.lastSyncedAt))) {
        toSend = mergeStates(sameUser ? readBase() : null, before, row.data);
        merged = true;
      }
      const updated = new Date().toISOString();
      const { error } = await client.from(TABLE).upsert({ user_id: user.id, data: toSend, updated_at: updated });
      if (error) throw error;
      writeBase(toSend);
      const after = readMeta();
      after.lastSyncedAt = updated;
      after.userId = user.id;
      if (merged) {
        try { rawSet.call(localStorage, BEFORE_KEY, JSON.stringify(before)); } catch {}
        if (seq === changeSeq) {
          after.dirty = false;
          writeMeta(after);
          if (JSON.stringify(toSend) !== JSON.stringify(before)) { showLocal(toSend); say('Synced. Changes from your other device were added.'); }
        } else {
          // Edited again while syncing: keep those edits on top of the merged copy and send again.
          const again = mergeStates(before, localState(), toSend);
          after.dirty = true;
          writeMeta(after);
          showLocal(again);
          schedulePush();
        }
      } else {
        if (seq === changeSeq) after.dirty = false;
        writeMeta(after);
        if (seq !== changeSeq) schedulePush();
      }
    } catch {
      say('Could not sync just now. Your notes are safe in this browser and will sync later.');
    } finally {
      pushing = false;
      renderButton();
    }
  }

  // Safety net: never reload more than twice in 30 seconds, whatever the reason.
  function reloadingTooOften() {
    try {
      const now = Date.now();
      const times = JSON.parse(sessionStorage.getItem('nexttwig-sync-reloads') || '[]').filter((t) => now - t < 30000);
      if (times.length >= 2) return true;
      times.push(now);
      sessionStorage.setItem('nexttwig-sync-reloads', JSON.stringify(times));
    } catch {}
    return false;
  }

  function applyRemote(data, updatedAt) {
    if (reloadingTooOften()) return false;
    try { rawSet.call(localStorage, BEFORE_KEY, localStorage.getItem(STATE_KEY) || '{}'); } catch {}
    applying = true;
    try { rawSet.call(localStorage, STATE_KEY, JSON.stringify(data || {})); } finally { applying = false; }
    writeBase(data || {});
    writeMeta({ userId: user.id, lastSyncedAt: updatedAt, dirty: false });
    location.reload();
    return true;
  }

  // Bring this device up to date. Returns true if the page is reloading.
  async function pull(manual) {
    if (!user || !client) return false;
    const { data: row, error } = await client.from(TABLE).select('data, updated_at').eq('user_id', user.id).maybeSingle();
    if (error) { if (manual) say('Could not reach your account just now.'); return false; }
    const m = readMeta();
    const sameUser = m.userId === user.id;
    if (!row) {
      // First device for this account: upload what is here.
      writeMeta({ ...m, userId: user.id, dirty: true });
      await pushNow();
      return false;
    }
    const remoteData = row.data || {};
    const local = localState();
    const remoteJson = JSON.stringify(remoteData);
    const localJson = JSON.stringify(local);
    if (remoteJson === localJson) {
      writeBase(remoteData);
      writeMeta({ userId: user.id, lastSyncedAt: row.updated_at, dirty: false });
      return false;
    }
    // Which quests are open or folded is only how the map looks. When that is the
    // only difference, never reload the page for it.
    const withoutView = (o) => { const c = Object.assign({}, o); delete c.mapView; return JSON.stringify(c); };
    if (withoutView(remoteData) === withoutView(local)) {
      if (sameUser && m.dirty) { await pushNow(); return false; }
      if (remoteData.mapView) {
        applying = true;
        try { rawSet.call(localStorage, STATE_KEY, JSON.stringify(Object.assign({}, local, { mapView: remoteData.mapView }))); } finally { applying = false; }
        try { if (typeof window.nexttwigApplyView === 'function') window.nexttwigApplyView(remoteData.mapView); } catch {}
      }
      writeMeta({ userId: user.id, lastSyncedAt: row.updated_at, dirty: false });
      return false;
    }
    if (!sameUser && hasContent(local)) {
      // First sign-in on a device that already has notes: keep the notes from both.
      writeMeta({ ...m, dirty: true });
      await pushNow();
      return false;
    }
    if (!sameUser || !m.dirty) {
      // New device, or no local edits since the last sync: take the account copy.
      // The old browser copy is kept under 'steady-v1-before-sync' just in case.
      return applyRemote(row.data, row.updated_at);
    }
    // This device has edits made since the last sync (for example offline): merge and send them up.
    await pushNow();
    return false;
  }

  async function start() {
    if (!window.supabase || !window.supabase.createClient) { renderButton(); return; }
    client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { flowType: 'implicit', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
    const { data } = await client.auth.getSession();
    user = data.session ? data.session.user : null;
    renderButton();
    if (user) {
      if (location.hash.includes('access_token')) history.replaceState(null, '', location.pathname + location.search);
      await pull(false);
    }
    client.auth.onAuthStateChange(async (event, session) => {
      const was = user;
      user = session ? session.user : null;
      renderButton();
      if (event === 'SIGNED_IN' && user && (!was || was.id !== user.id)) {
        if (location.hash.includes('access_token')) history.replaceState(null, '', location.pathname + location.search);
        say('Signed in. Syncing your notes…');
        const reloading = await pull(false);
        if (!reloading) say('Your notes are synced.');
      }
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') pushNow();
    else if (user) { const m = readMeta(); if (m.dirty) pushNow(); else pull(false); }
  });
  window.addEventListener('online', () => pushNow());
  window.addEventListener('pagehide', () => pushNow());

  renderButton();
  start().catch(() => renderButton());
})();
