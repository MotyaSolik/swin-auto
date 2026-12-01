'use strict';
// ---------- Онлайн: до 10 игроков в одной комнате (Firebase Realtime Database) ----------
const NET_MAX = 10;
// Список открытых комнат хранится в служебной «комнате» 0000: каждый игрок открытой комнаты
// пишет туда запись {n: название, x: код комнаты, y: 0, t}. Так подходят уже опубликованные правила базы.
const NET_LOBBY = '0000';
const NET_RATE = 1 / 8;          // отправка своего положения 8 раз в секунду
const NET_STALE = 12000;         // игрок пропал, если от него нет вестей 12 с
const NET_NAMES = ['Хряк', 'Пятачок', 'Бекончик', 'Шкварка', 'Окорок', 'Сосиска', 'Хрюндель', 'Поросёнок', 'Кабанчик', 'Сальце', 'Копытце', 'Хрюша'];
const NET_PHRASES = ['Привет! 👋', 'Погнали!', 'Жду у гаража Бекона', 'Гонка? 🏁', 'ХА-ХА 🐷', 'Помогите, копы! 🚓', 'Отстань!', 'Красиво едешь', 'Сейчас приеду', 'Пока!'];
const NET_COLORS = ['#4fc3ff', '#ffd23f', '#7CFF6B', '#ff8a3d', '#c792ff', '#ff5c7a', '#3fe0c5', '#ffffff', '#ff9ec2', '#b0e04f'];

const Net = {
  db: null, room: null, id: null, name: '', state: 'off', err: '',
  players: {}, chat: [], sendT: 0, lastSent: null, joinedAt: 0, connected: false,
  refs: [], hitCd: {}, lobby: [], lobbyT: 0, lobbyBusy: false, open: false, lobbyRef: null,

  configured() { return !!(window.SWIN_FIREBASE && window.firebase && window.firebase.initializeApp); },

  init() {
    if (this.db) return true;
    if (!this.configured()) return false;
    try {
      const app = firebase.apps && firebase.apps.length ? firebase.app() : firebase.initializeApp(window.SWIN_FIREBASE);
      this.db = app.database();
      this.db.ref('.info/connected').on('value', s => { this.connected = !!s.val(); });
    } catch (e) { this.err = String(e.message || e); return false; }
    if (!this.id) this.id = Math.random().toString(36).slice(2, 12).padEnd(10, '0');
    try { this.name = localStorage.getItem('swinauto.nick') || ''; } catch (e) { /* без хранилища */ }
    if (!this.name) this.rerollName();
    return true;
  },

  NAME_RE: /^[A-Za-zА-Яа-яЁё0-9 _.\-]{2,16}$/,
  nameError(t) { return this.NAME_RE.test(t) ? null : 'Буквы, цифры, пробел, - _ . (2–16 символов)'; },
  setName(t) {
    this.name = t;
    try { localStorage.setItem('swinauto.nick', t); } catch (e) { /* без хранилища */ }
    if (this.me) this.sendState(true);
    HUD.toast('🐷 Ник: ' + t);
  },

  rerollName() {
    this.name = pick(NET_NAMES) + '-' + randi(10, 99);
    try { localStorage.setItem('swinauto.nick', this.name); } catch (e) { /* без хранилища */ }
  },

  colorOf(id) { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0; return NET_COLORS[Math.abs(h) % NET_COLORS.length]; },

  // create=true — новая комната со случайным кодом, иначе вход по коду
  async join(code, create, open) {
    if (!this.init()) { this.state = 'error'; this.err = 'Онлайн не настроен'; return; }
    if (code === NET_LOBBY) { this.state = 'error'; this.err = 'Код 0000 занят под список комнат'; return; }
    if (this.room) this.leave();
    this.state = 'joining'; this.err = '';
    try {
      for (let attempt = 0; attempt < 6; attempt++) {
        if (create) code = String(randi(1000, 9999));
        const snap = await this.withTimeout(this.db.ref('rooms/' + code + '/players').once('value'), 8000);
        const now = Date.now(), all = snap.val() || {};
        const fresh = Object.values(all).filter(p => p && now - (p.t || 0) < 60000).length;
        if (create && fresh > 0) continue;               // код занят — пробуем другой
        if (!create && fresh === 0) { this.state = 'error'; this.err = `Комнаты ${code} нет или в ней пусто`; return; }
        if (fresh >= NET_MAX) { this.state = 'error'; this.err = `В комнате ${code} уже ${NET_MAX} игроков`; return; }
        if (!create) {   // открытая ли комната — смотрим, есть ли она в списке
          const lob = (await this.withTimeout(this.db.ref('rooms/' + NET_LOBBY + '/players').once('value'), 8000)).val() || {};
          open = Object.values(lob).some(e => e && String(e.x) === String(code));
        }
        this.enter(code, !!open);
        return;
      }
      this.state = 'error'; this.err = 'Не удалось подобрать свободный код, попробуй ещё раз';
    } catch (e) {
      this.state = 'error'; this.err = 'Нет связи с сервером: ' + (e.message || e);
    }
  },

  withTimeout(p, ms) { return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('таймаут')), ms))]); },

  enter(code, open) {
    this.open = open;
    if (open) {
      const host = this.lobby.find(r => r.code === code);
      this.lobbyRef = this.db.ref('rooms/' + NET_LOBBY + '/players/' + this.id);
      this.lobbyRef.onDisconnect().remove();
      this.lobbyRef.set({ n: host ? host.name : 'Комната ' + this.name, x: Number(code), y: 0, t: firebase.database.ServerValue.TIMESTAMP });
    }
    this.room = code; this.state = 'in'; this.players = {}; this.chat = []; this.joinedAt = Date.now();
    const base = this.db.ref('rooms/' + code);
    this.me = base.child('players/' + this.id);
    this.me.onDisconnect().remove();
    this.sendState(true);
    const pl = base.child('players');
    const onP = s => this.onPlayer(s.key, s.val());
    pl.on('child_added', onP); pl.on('child_changed', onP);
    pl.on('child_removed', s => { const p = this.players[s.key]; if (p) { HUD.toast(`🌐 ${p.n} вышел`); delete this.players[s.key]; } });
    const ch = base.child('chat').limitToLast(10);
    ch.on('child_added', s => this.onChat(s.val()));
    const ev = base.child('events').orderByChild('to').equalTo(this.id);
    ev.on('child_added', s => { this.onEvent(s.val()); s.ref.remove(); });
    this.refs = [pl, ch, ev];
    HUD.big('ОНЛАЙН', `Комната ${code}. Позови друзей!`, '#4fc3ff', 3);
    Sfx.jingle(true);
  },

  leave() {
    for (const r of this.refs) r.off();
    this.refs = [];
    if (this.me) { this.me.onDisconnect().cancel(); this.me.remove(); }
    if (this.lobbyRef) { this.lobbyRef.onDisconnect().cancel(); this.lobbyRef.remove(); this.lobbyRef = null; }
    this.me = null; this.room = null; this.state = 'off'; this.players = {}; this.chat = [];
  },

  snapshot() {
    const c = P.car, o = playerPos();
    return {
      n: this.name, x: Math.round(o.x), y: Math.round(o.y), a: +(o.a || 0).toFixed(2),
      vx: Math.round(o.vx || 0), vy: Math.round(o.vy || 0),
      car: c ? c.model : '', cc: c ? c.color : '', st: G.over ? G.over.type : (P.stun > 0 ? 'stun' : ''),
      w: Police.stars(), m: Math.floor(P.money), t: firebase.database.ServerValue.TIMESTAMP,
    };
  },

  sendState(force) {
    if (!this.me) return;
    const s = this.snapshot(), l = this.lastSent;
    const moved = !l || Math.abs(s.x - l.x) + Math.abs(s.y - l.y) > 1 || Math.abs(s.a - l.a) > 0.02 || s.car !== l.car || s.cc !== l.cc || s.st !== l.st || s.w !== l.w;
    const beat = !l || performance.now() - this.lastSentAt > 4000;
    if (!force && !moved && !beat) return;
    this.lastSent = s; this.lastSentAt = performance.now();
    this.me.set(s);
  },

  onPlayer(id, v) {
    if (!v || id === this.id) return;
    let p = this.players[id];
    if (!p) {
      p = this.players[id] = { id, rx: v.x, ry: v.y, ra: v.a || 0, ghost: null, color: this.colorOf(id), say: null, sayT: 0 };
      if (performance.now() > 1000 && Date.now() - this.joinedAt > 1500) HUD.toast(`🌐 ${v.n} в игре`);
    }
    Object.assign(p, { n: v.n, x: v.x, y: v.y, a: v.a || 0, vx: v.vx || 0, vy: v.vy || 0, car: v.car || '', cc: v.cc, st: v.st || '', w: v.w || 0, m: v.m || 0, recv: performance.now() });
    Ach.set('online', 1);
  },

  onChat(m) {
    if (!m || !m.m) return;
    this.chat.push(m); if (this.chat.length > 20) this.chat.shift();
    if (m.t && m.t < this.joinedAt - 60000) return;   // старые сообщения не озвучиваем
    const mine = m.id === this.id;
    HUD.say(`${m.n}: ${m.m}`, mine ? '#ffd54a' : this.colorOf(m.id || ''), 4);
    const p = this.players[m.id];
    if (p) { p.say = m.m; p.sayT = 3; }
    if (!mine) Sfx.tone(1180, 0.07, 'sine', 0.05);
  },

  sendChat(text) {
    if (!this.room) return;
    this.db.ref('rooms/' + this.room + '/chat').push({ id: this.id, n: this.name, m: text, t: firebase.database.ServerValue.TIMESTAMP });
  },

  sendEvent(to, k, data) {
    if (!this.room) return;
    this.db.ref('rooms/' + this.room + '/events').push(Object.assign({ to, from: this.id, n: this.name, k, t: firebase.database.ServerValue.TIMESTAMP }, data || {}));
  },

  onEvent(e) {
    if (!e) return;
    if (e.k === 'money') {
      const v = Math.floor(clamp(Number(e.v) || 0, 0, 1e6));
      if (v > 0) { P.money += v; Sfx.cash(); Phone.sms(e.n || 'Игрок', `Перевёл тебе ${fmtMoney(v)} 💸`, { fromId: e.from, color: this.colorOf(e.from || '') }); Save.save(); }
      return;
    }
    if (e.k === 'gov') {
      const nick = String(e.nick || e.n || 'Игрок').slice(0, 20);
      const lvl = clamp(Number(e.lvl) || 1, 1, 3);
      Phone.sms('Правительство Свинополиса', govText(nick, lvl));
      HUD.big('ЧРЕЗВЫЧАЙНАЯ СИТУАЦИЯ', `${nick} — угроза ${THREATS[lvl - 1].level} уровня ${'🌈'.repeat(lvl)}`, '#ff6fa8', 3.5);
      Sfx.tone(880, 0.5, 'square', 0.05, 440);
      return;
    }
    if (e.k === 'sms') { if (e.m) Phone.sms(e.n || 'Игрок', String(e.m).slice(0, 80), { fromId: e.from, color: this.colorOf(e.from || '') }); return; }
    if (G.state === 'title' || G.over) return;
    if (e.k === 'punch' && !P.car) {
      P.hp -= clamp(Number(e.dmg) || 9, 0, 50); P.hurtT = 0; P.vx = e.vx || 0; P.vy = e.vy || 0; P.stun = 0.2;
      FX.text(P.x, P.y - 22, 'БАЦ!', '#ff8a8a'); Sfx.noise(0.07, 0.3, 700); G.cam.shake = Math.max(G.cam.shake, 3);
      if (P.hp <= 0) { P.hp = 0; Game.wasted(`Тебя вырубил ${e.n}`); }
    } else if (e.k === 'shot' && !P.car) {
      const dmg = clamp(Number(e.dmg) || 0, 0, 25);
      P.hp -= dmg; P.hurtT = 0;
      FX.text(P.x, P.y - 22, e.w === 'water' ? 'ПЛЮХ!' : e.w === 'stun' ? 'БЗЗТ!' : 'ЧПОК!', e.w === 'water' ? '#7fd4ff' : '#ff8a8a');
      if (e.w === 'stun') { P.stun = STUN_PLAYER; P.vx = 0; P.vy = 0; HUD.say(`${e.n} тебя оглушил!`, '#ffe14d', 2); }
      if (P.hp <= 0) { P.hp = 0; Game.wasted(`Тебя подстрелил ${e.n}`); }
    } else if (e.k === 'run' && !P.car) {
      hurtPlayer(e.dmg || 20, e.vx || 0, e.vy || 0);
      HUD.say(`${e.n} тебя сбил!`, '#ff8a8a', 2);
      if (P.hp <= 0) Game.wasted(`Тебя переехал ${e.n}`);
    }
  },

  update(dt) {
    if (!this.room) return;
    this.sendT -= dt;
    if (this.sendT <= 0 && G.state !== 'title') { this.sendT = NET_RATE; this.sendState(false); }
    const now = performance.now();
    for (const id in this.players) {
      const p = this.players[id];
      if (now - p.recv > NET_STALE) { delete this.players[id]; continue; }
      // предсказание по скорости + плавное догоняние
      const lag = Math.min(0.3, (now - p.recv) / 1000);
      const tx = p.x + p.vx * lag, ty = p.y + p.vy * lag;
      if (Math.abs(tx - p.rx) + Math.abs(ty - p.ry) > 500) { p.rx = tx; p.ry = ty; }
      const k = 1 - Math.exp(-dt * 12);
      p.rx += (tx - p.rx) * k; p.ry += (ty - p.ry) * k;
      p.ra += angDiff(p.ra, p.a) * k;
      if (p.sayT > 0) p.sayT -= dt;
      // друг сел в машину или вышел из неё: подгоняем наш мир, чтобы машины не появлялись из воздуха
      if (p.prevCar !== undefined && p.prevCar !== p.car) {
        if (p.car && !p.prevCar) {   // сел — убираем похожую машину рядом, будто он её и угнал
          let best = null, bd = 90 * 90;
          for (const c of G.cars) { if (c === P.car || c.mission) continue; const d = d2(c.x, c.y, p.rx, p.ry); if (d < bd) { bd = d; best = c; } }
          if (best) best.dead = true;
        } else if (!p.car && p.prevCar && MODELS[p.prevCar] && p.ghost) {   // вышел — его машина остаётся стоять
          const g = p.ghost, c = new Car(p.prevCar, g.x, g.y, g.a, g.color);
          if (!carHitsWorld(c, c.x, c.y, c.a)) { c.parked = true; G.cars.push(c); }
        }
      }
      p.prevCar = p.car;
      // «призрак» машины для отрисовки и столкновений
      if (p.car && MODELS[p.car]) {
        if (!p.ghost || p.ghost.model !== p.car) { p.ghost = new Car(p.car, p.rx, p.ry, p.ra, p.cc); p.ghost.driver = 'net'; }
        const gc = p.ghost; gc.x = p.rx; gc.y = p.ry; gc.a = p.ra; gc.vx = p.vx; gc.vy = p.vy; gc.color = p.cc || gc.color; gc.hp = gc.m.hp;
      } else p.ghost = null;
    }
    for (const k in this.hitCd) if ((this.hitCd[k] -= dt) <= 0) delete this.hitCd[k];
    if (G.state === 'play') this.collide();
  },

  // столкновения с другими игроками (считает каждый у себя)
  collide() {
    for (const id in this.players) {
      const p = this.players[id];
      if (P.car && p.ghost) {
        const g = p.ghost, ovx = g.vx, ovy = g.vy, ox = g.x, oy = g.y;
        g.m = Object.assign({}, MODELS[g.model], { mass: MODELS[g.model].mass * 3 });   // чужая машина «тяжёлая»: толкает нас, а её ведёт хозяин
        collideCars([P.car, g]);
        g.m = MODELS[g.model]; g.x = ox; g.y = oy; g.vx = ovx; g.vy = ovy;
      } else if (P.car && !p.car && p.st !== 'stun') {
        const c = P.car, dx = p.rx - c.x, dy = p.ry - c.y, ca = Math.cos(c.a), sa = Math.sin(c.a);
        const lx = dx * ca + dy * sa, ly = -dx * sa + dy * ca;
        if (Math.abs(lx) < c.m.l / 2 + 8 && Math.abs(ly) < c.m.w / 2 + 8 && c.speed > 75 && !this.hitCd[id]) {
          this.hitCd[id] = 1.2;
          this.sendEvent(id, 'run', { vx: Math.round(c.vx * 0.8), vy: Math.round(c.vy * 0.8), dmg: Math.round(Math.min(60, c.speed * 0.09)) });
          FX.text(p.rx, p.ry - 20, 'БУМ!', '#ffe14d'); Sfx.oink();
        }
      }
    }
  },

  // удар кулаком по другому игроку (вызывается из playerPunch)
  punch(fx, fy, mw) {
    if (!this.room) return false;
    for (const id in this.players) {
      const p = this.players[id];
      if (p.car || this.hitCd['p' + id]) continue;
      const dx = p.rx - P.x, dy = p.ry - P.y, d = Math.hypot(dx, dy);
      if (d > 40 || d < 0.01 || (dx * fx + dy * fy) / d < 0.35) continue;
      this.hitCd['p' + id] = 0.35;
      this.sendEvent(id, 'punch', { vx: Math.round(fx * 220), vy: Math.round(fy * 220), dmg: mw ? mw.dmg : 9 });
      FX.text(p.rx, p.ry - 22, 'БАЦ!', '#ffe14d'); Sfx.noise(0.07, 0.35, 900); G.cam.shake = Math.max(G.cam.shake, 3);
      return true;
    }
    return false;
  },

  draw(g) {
    if (!this.room) return;
    for (const id in this.players) {
      const p = this.players[id];
      if (!isOnScreen(p.rx, p.ry, 80)) continue;
      if (p.ghost) drawCar(g, p.ghost);
      else drawPig(g, p.rx, p.ry, p.ra, p.color, '#ffb3c6', { walk: Math.hypot(p.vx, p.vy) > 10 ? G.time : 0, chain: true, down: p.st === 'stun' || p.st === 'wasted' });
    }
    // ники и реплики поверх
    g.textAlign = 'center';
    for (const id in this.players) {
      const p = this.players[id];
      if (!isOnScreen(p.rx, p.ry, 80)) continue;
      g.save(); g.translate(p.rx, p.ry); if (G.cam.rot) g.rotate(-G.cam.rot);
      const yy = p.ghost ? -34 : -24;
      g.font = `bold 13px ${FONT}`;
      outlined(g, (this.richest() === id ? '👑 ' : '') + p.n + (p.w >= 6 ? ' ' + '🌈'.repeat(p.w - 5) : p.w ? ' ' + '★'.repeat(p.w) : ''), 0, yy, p.color, '#000', 4);
      if (p.say && p.sayT > 0) {
        g.font = `bold 12px ${FONT}`;
        const w = g.measureText(p.say).width + 12;
        g.fillStyle = '#fff'; rrect(g, -w / 2, yy - 34, w, 18, 6); g.fill();
        g.fillStyle = '#222'; g.fillText(p.say, 0, yy - 20);
      }
      g.restore();
    }
  },

  async fetchLobby() {
    if (!this.init() || this.lobbyBusy) return;
    this.lobbyBusy = true; this.lobbyT = performance.now();
    try {
      const all = (await this.withTimeout(this.db.ref('rooms/' + NET_LOBBY + '/players').once('value'), 8000)).val() || {};
      const rooms = {};
      for (const k in all) {
        const e = all[k];
        if (!e || !e.x) continue;
        const code = String(e.x).padStart(4, '0');
        const r = rooms[code] || (rooms[code] = { code, name: e.n || 'Комната', count: 0, t: 0 });
        r.count++;
        if ((e.t || 0) < r.t || !r.t) { r.t = e.t || 0; r.name = e.n || r.name; }   // название — от того, кто зашёл первым
      }
      this.lobby = Object.values(rooms).filter(r => r.count > 0).sort((a, b) => b.count - a.count);
      this.lobbyErr = '';
    } catch (e) { this.lobbyErr = 'Нет связи с сервером'; }
    this.lobbyBusy = false;
  },

  // id самого богатого в комнате ('me' — это я)
  richest() {
    let best = 'me', bm = Math.floor(P.money);
    for (const id in this.players) if ((this.players[id].m || 0) > bm) { bm = this.players[id].m; best = id; }
    return best;
  },

  sendMoney(id, v) {
    const p = this.players[id];
    if (!p || v <= 0 || v > P.money) return false;
    P.money -= v;
    this.sendEvent(id, 'money', { v });
    Ach.add('gifts'); Sfx.cash(); Save.save();
    Phone.sms(p.n, `Ты перевёл ${fmtMoney(v)} 💸`, { mine: true, color: '#8a8296' });
    HUD.toast(`💸 ${fmtMoney(v)} → ${p.n}`);
    return true;
  },

  count() { return Object.keys(this.players).length + (this.room ? 1 : 0); },
};
