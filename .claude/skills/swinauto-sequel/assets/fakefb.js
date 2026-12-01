// Тестовый «Firebase»: общее хранилище между вкладками через BroadcastChannel.
(() => {
  const bc = new BroadcastChannel('fakefb');
  let store = {};
  const listeners = []; // {path, type, cb, filter}
  const split = p => p.split('/').filter(Boolean);
  const get = (p) => split(p).reduce((o, k) => (o && typeof o === 'object') ? o[k] : undefined, store);
  const TS = { '.sv': 'timestamp' };
  const fix = v => { if (v && typeof v === 'object') { if (v['.sv']) return Date.now(); const o = Array.isArray(v) ? [] : {}; for (const k in v) o[k] = fix(v[k]); return o; } return v; };
  function apply(path, val, remote) {
    const ks = split(path), parentPath = ks.slice(0, -1).join('/'), key = ks[ks.length - 1];
    let o = store; for (const k of ks.slice(0, -1)) { if (!o[k] || typeof o[k] !== 'object') o[k] = {}; o = o[k]; }
    const existed = o[key] !== undefined;
    if (val === null) delete o[key]; else o[key] = JSON.parse(JSON.stringify(val));
    for (const l of listeners.slice()) {
      if (l.path !== parentPath) continue;
      const snap = mkSnap(path, val);
      if (l.filter && val && val[l.filter.child] !== l.filter.eq) continue;
      if (val === null && existed && l.type === 'child_removed') l.cb(mkSnap(path, null));
      else if (val !== null && !existed && l.type === 'child_added') l.cb(snap);
      else if (val !== null && existed && l.type === 'child_changed') l.cb(snap);
    }
    if (!remote) bc.postMessage({ op: 'set', path, val });
  }
  bc.onmessage = e => {
    const m = e.data;
    if (m.op === 'set') apply(m.path, m.val, true);
    if (m.op === 'hello') bc.postMessage({ op: 'state', store });
    if (m.op === 'state') { for (const room in (m.store.rooms || {})) { const r = m.store.rooms[room]; for (const sec in r) for (const k in r[sec]) if (get(`rooms/${room}/${sec}/${k}`) === undefined) apply(`rooms/${room}/${sec}/${k}`, r[sec][k], true); } }
  };
  bc.postMessage({ op: 'hello' });
  function mkSnap(path, val) { return { key: split(path).pop(), val: () => (val === undefined ? null : JSON.parse(JSON.stringify(val))), ref: ref(path) }; }
  let pushN = 0;
  const disc = [];
  window.addEventListener('pagehide', () => disc.forEach(p => apply(p, null)));
  function ref(path, filter) {
    return {
      path,
      child: c => ref(path + '/' + c),
      set: v => { apply(path, fix(v)); return Promise.resolve(); },
      remove: () => { apply(path, null); return Promise.resolve(); },
      push: v => { const k = Date.now().toString(36) + (pushN++) + Math.random().toString(36).slice(2, 5); apply(path + '/' + k, fix(v)); return ref(path + '/' + k); },
      once: () => Promise.resolve(mkSnap(path, get(path))),
      on(type, cb) {
        if (path === '.info/connected') { cb({ val: () => true }); return; }
        listeners.push({ path, type, cb, filter });
        if (type === 'child_added') { const v = get(path) || {}; for (const k in v) if (!filter || v[k][filter.child] === filter.eq) cb(mkSnap(path + '/' + k, v[k])); }
      },
      off() { for (let i = listeners.length - 1; i >= 0; i--) if (listeners[i].path === path) listeners.splice(i, 1); },
      onDisconnect: () => ({ remove: () => disc.push(path), cancel: () => { const i = disc.indexOf(path); if (i >= 0) disc.splice(i, 1); } }),
      limitToLast: () => ref(path, filter),
      orderByChild: c => ({ equalTo: v => ref(path, { child: c, eq: v }) }),
    };
  }
  const db = { ref: p => ref(p) };
  const fb = { apps: [], initializeApp() { fb.apps.push(1); return { database: () => db }; }, app() { return { database: () => db }; }, database: Object.assign(() => db, { ServerValue: { TIMESTAMP: TS } }) };
  Object.defineProperty(window, 'firebase', { get: () => fb, set() {}, configurable: false });
  Object.defineProperty(window, 'SWIN_FIREBASE', { get: () => ({ databaseURL: 'fake' }), set() {}, configurable: false });
})();
