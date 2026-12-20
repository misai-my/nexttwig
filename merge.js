// NextTwig merge: when two devices both changed your notes before they synced,
// keep both sets of changes instead of letting the last device win.
//
// It compares each device's copy with the copy both devices last agreed on (the "base"):
// - something changed on one device only: that change is kept;
// - something changed on both: this device's change is kept;
// - something added on either device: it is kept;
// - something deleted on one device: it stays deleted, unless the other device changed it,
//   then it is kept, so no note is ever lost by accident.
(function (root) {
  const LISTS = ['thoughts', 'events', 'reflections', 'removedBranches'];
  const SKIP = new Set(['tree', 'wins', 'notified', ...LISTS]);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

  // When the two copies have never met (no base), settings follow the account copy,
  // while quests, thoughts and plans from both are kept.
  let firstMeeting = false;

  // Three-way choice for one value.
  function pick(b, l, r) {
    if (same(l, r)) return l;
    if (firstMeeting) return r === undefined ? l : r;
    if (same(l, b)) return r; // only the other device changed it
    return l; // this device changed it (or both did): keep this device's
  }

  function mergeFields(b, l, r, skip) {
    const out = {};
    const keys = new Set([...Object.keys(l || {}), ...Object.keys(r || {})]);
    for (const k of keys) {
      if (skip && skip.has(k)) continue;
      const inL = l && k in l, inR = r && k in r, inB = b && k in b;
      if (inL && inR) out[k] = pick(b && b[k], l[k], r[k]);
      else if (inL) { if (!(inB && same(b[k], l[k]))) out[k] = l[k]; }
      else if (inR) { if (!(inB && same(b[k], r[k]))) out[k] = r[k]; }
    }
    return out;
  }

  // Lists of items with ids (thoughts, events, ...).
  function mergeList(b, l, r) {
    b = Array.isArray(b) ? b : []; l = Array.isArray(l) ? l : []; r = Array.isArray(r) ? r : [];
    const key = (x) => (x && x.id != null ? 'id:' + x.id : 'raw:' + JSON.stringify(x));
    const mb = new Map(b.map((x) => [key(x), x]));
    const ml = new Map(l.map((x) => [key(x), x]));
    const mr = new Map(r.map((x) => [key(x), x]));
    const result = (k) => {
      const x = ml.get(k), y = mr.get(k), z = mb.get(k);
      if (x !== undefined && y !== undefined) return isObj(x) && isObj(y) ? mergeFields(z, x, y) : pick(z, x, y);
      const only = x !== undefined ? x : y;
      return z !== undefined && same(z, only) ? undefined : only; // deleted on the other device, unchanged here
    };
    const order = [...ml.keys()];
    const remoteKeys = [...mr.keys()];
    remoteKeys.forEach((k, i) => {
      if (order.includes(k)) return;
      const prev = remoteKeys.slice(0, i).reverse().find((x) => order.includes(x));
      order.splice(prev ? order.indexOf(prev) + 1 : 0, 0, k);
    });
    const out = [];
    for (const k of order) { const v = result(k); if (v !== undefined) out.push(v); }
    return out;
  }

  // The quest tree.
  function index(tree) {
    const map = new Map();
    const walk = (n, parent, depth) => {
      if (!isObj(n) || depth > 80) return;
      const id = n.id;
      if (id == null || map.has(id)) return;
      map.set(id, { node: n, parent, order: (n.children || []).map((c) => c && c.id) });
      (Array.isArray(n.children) ? n.children : []).forEach((c) => walk(c, id, depth + 1));
    };
    walk(tree, null, 0);
    return map;
  }
  const own = (n) => { const o = Object.assign({}, n); delete o.children; return o; };

  function mergeTree(bt, lt, rt) {
    if (!isObj(lt)) return rt;
    if (!isObj(rt)) return lt;
    // Both devices may have made their own "Your adventure" top before they first synced.
    const rootId = lt.id;
    const alias = (id) => (id === rt.id || (bt && id === bt.id) ? rootId : id);
    const remap = (tree) => {
      const copy = JSON.parse(JSON.stringify(tree));
      copy.id = rootId;
      return copy;
    };
    const B = index(isObj(bt) ? remap(bt) : null), L = index(lt), R = index(remap(rt));
    const ids = new Set([...L.keys(), ...R.keys()]);
    const changedFrom = (side, id) => {
      const b = B.get(id);
      if (!b) return true;
      return !same(own(side.get(id).node), own(b.node)) || side.get(id).parent !== b.parent;
    };
    // Which nodes stay.
    const keep = new Set();
    for (const id of ids) {
      const inL = L.has(id), inR = R.has(id), inB = B.has(id);
      if (inL && inR) keep.add(id);
      else if (inL) { if (!inB || changedFrom(L, id)) keep.add(id); }
      else if (inR) { if (!inB || changedFrom(R, id)) keep.add(id); }
    }
    keep.add(rootId);
    // A quest kept because the other device changed it keeps its steps too.
    const addKids = (side, id) => {
      const kids = side.get(id) ? side.get(id).order : [];
      kids.forEach((k) => { if (k != null && side.has(k) && !keep.has(k)) { keep.add(k); addKids(side, k); } });
    };
    for (const id of [...keep]) {
      if (L.has(id) && !R.has(id)) addKids(L, id);
      else if (R.has(id) && !L.has(id)) addKids(R, id);
    }
    // Fields and parents.
    const nodes = new Map();
    const parentOf = new Map();
    for (const id of keep) {
      const l = L.get(id), r = R.get(id), b = B.get(id);
      let fields;
      if (l && r) fields = mergeFields(b && own(b.node), own(l.node), own(r.node));
      else fields = own((l || r).node);
      nodes.set(id, Object.assign(fields, { id, children: [] }));
      if (id === rootId) continue;
      let p;
      if (l && r) p = pick(b && b.parent, l.parent, r.parent);
      else p = (l || r).parent;
      p = alias(p);
      if (!keep.has(p)) {
        const other = l && r ? (p === l.parent ? r.parent : l.parent) : null;
        p = other != null && keep.has(alias(other)) ? alias(other) : rootId;
      }
      parentOf.set(id, p);
    }
    // No loops: anything that would sit inside itself goes to the top.
    for (const id of parentOf.keys()) {
      const seen = new Set([id]);
      let p = parentOf.get(id);
      while (p != null && p !== rootId) {
        if (seen.has(p)) { parentOf.set(id, rootId); break; }
        seen.add(p);
        p = parentOf.get(p);
      }
    }
    // Order children: this device's order first, then the other device's new ones in their place.
    const kidsOf = new Map();
    for (const [id, p] of parentOf) { if (!kidsOf.has(p)) kidsOf.set(p, []); kidsOf.get(p).push(id); }
    for (const [p, kids] of kidsOf) {
      const set = new Set(kids);
      const lo = (L.get(p) ? L.get(p).order : []).filter((k) => set.has(k));
      const ro = (R.get(p) ? R.get(p).order : []).map(alias).filter((k) => set.has(k));
      const order = [...lo];
      ro.forEach((k, i) => {
        if (order.includes(k)) return;
        const prev = ro.slice(0, i).reverse().find((x) => order.includes(x));
        order.splice(prev ? order.indexOf(prev) + 1 : 0, 0, k);
      });
      kids.forEach((k) => { if (!order.includes(k)) order.push(k); });
      nodes.get(p).children = order.map((k) => nodes.get(k));
    }
    return nodes.get(rootId);
  }

  function mergeWins(b, l, r) {
    const out = {};
    b = isObj(b) ? b : {}; l = isObj(l) ? l : {}; r = isObj(r) ? r : {};
    for (const d of new Set([...Object.keys(l), ...Object.keys(r)])) {
      const bv = Number(b[d]) || 0, lv = Number(l[d]) || 0, rv = Number(r[d]) || 0;
      // Steps finished on each device since the base are added together.
      out[d] = Math.max(lv, rv, lv + rv - bv);
    }
    return out;
  }

  function merge(base, local, remote) {
    firstMeeting = !isObj(base);
    base = isObj(base) ? base : {};
    local = isObj(local) ? local : {};
    remote = isObj(remote) ? remote : {};
    const out = mergeFields(base, local, remote, SKIP);
    for (const k of LISTS) if (k in local || k in remote) out[k] = mergeList(base[k], local[k], remote[k]);
    if ('wins' in local || 'wins' in remote) out.wins = mergeWins(base.wins, local.wins, remote.wins);
    if ('notified' in local || 'notified' in remote) out.notified = [...new Set([...(local.notified || []), ...(remote.notified || [])])];
    if (local.tree || remote.tree) out.tree = mergeTree(base.tree, local.tree, remote.tree);
    return out;
  }

  root.nexttwigMerge = merge;
  if (typeof module !== 'undefined' && module.exports) module.exports = merge;
})(typeof window !== 'undefined' ? window : globalThis);
