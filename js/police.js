'use strict';
// ---------- ППС: Патрульно-Поросячья Служба ----------
const COPS_BY_STAR = [0, 1, 2, 3, 5, 7, 12, 14, 16];
// Радужные звёзды: после 5 звёзд розыск копится дальше. ≈10 звёзд — 1-я радужная (6), ≈20 — 2-я (7), ≈30 — 3-я (8).
const THREATS = [
  { at: 10, level: 'национального', title: 'НАЦИОНАЛЬНОГО', ach: 'threat' },
  { at: 20, level: 'континентального', title: 'КОНТИНЕНТАЛЬНОГО', ach: 'threat2' },
  { at: 30, level: 'глобального', title: 'ГЛОБАЛЬНОГО', ach: 'threat3' },
];
const RAINBOW = 10, WANTED_CAP = 30.99;

const Police = {
  wanted: 0, calm: 0, flow: null, flowT: 0, bust: 0, spawnT: 0, seen: false, seenT: 0,

  reset() { this.wanted = 0; this.calm = 0; this.bust = 0; this.seen = false; },
  stars() {
    let n = Math.min(5, Math.floor(this.wanted));
    for (const t of THREATS) if (this.wanted >= t.at) n++;
    return n;
  },
  // прогресс к следующей радужной звезде (0..1) и её описание
  nextThreat() { return THREATS.find(t => this.wanted < t.at) || null; },
  rainbowProgress() {
    const t = this.nextThreat();
    if (!t || this.wanted < 5) return 0;
    const from = t.at === 10 ? 5 : t.at - 10;
    return clamp((this.wanted - from) / (t.at - from), 0, 1);
  },

  crime(amount, minStar = 0, msg = null) {
    const before = this.stars();
    this.wanted = Math.min(WANTED_CAP, Math.max(this.wanted + amount, minStar));
    this.calm = 0;
    const s = this.stars();
    if (s > before) {
      HUD.starPulse = 1.2;
      if (msg) HUD.say(msg, '#ff6b6b', 2);
      if (before === 0) HUD.say(pick(['ППС выехала на вызов!', 'Хрюкополиция в пути!', 'Тебя ищут копы!']), '#6bb8ff', 2.5);
      if (s >= 5) dodoFiveStars();
      if (s >= 6) this.nationalThreat(s);
      if (s >= 2 && !this.lawyerSms) { this.lawyerSms = true; setTimeout(() => Phone.sms('Адвокат Свинкин', 'Вижу, у вас проблемы с ППС. Звоните — сниму звезду за $500.'), 3000); }
    }
  },

  // радужная звезда: тревога и SMS от правительства всем в комнате (на каждом новом уровне)
  nationalThreat(s) {
    const lvl = s - 5;   // 1..3
    if ((this.threatLvl || 0) >= lvl) return;
    this.threatLvl = lvl; this.threat = true;
    const t = THREATS[lvl - 1], nick = Net.room ? Net.name : 'Свин';
    HUD.big(`${'🌈'.repeat(lvl)} УГРОЗА ${t.title} УРОВНЯ`, 'Адвокат тут бессилен. Беги и прячься!', '#ff6fa8', 4);
    Sfx.jingle(false); Sfx.tone(880, 0.5, 'square', 0.06, 440); Sfx.tone(880, 0.5, 'square', 0.06, 440, 0.6);
    setTimeout(() => Phone.sms('Правительство Свинополиса', govText(nick, lvl)), 1500);
    if (Net.room) for (const id in Net.players) Net.sendEvent(id, 'gov', { nick, lvl });
    Ach.add(t.ach);
  },

  clearWanted() {
    this.peak = 0; this.threat = false; this.threatLvl = 0; this.fiveSms = false;
    this.wanted = 0; this.calm = 0; this.bust = 0;
    for (const c of G.cars) {
      if (c.driver === 'police' && c.ai && c.ai.mode === 'chase') { c.siren = false; if (!attachToLane(c)) c.ai.lost = true; }
    }
  },

  computeFlow() {
    const N = World.N;
    if (!this.flow) { this.flow = new Int16Array(N * N); this.q = new Int32Array(N * N); }
    const f = this.flow, q = this.q; f.fill(-1);
    const o = playerPos();
    const sx = Math.floor(o.x / T), sy = Math.floor(o.y / T);
    if (World.solidT(sx, sy)) return;
    let h = 0, tl = 0; q[tl++] = sy * N + sx; f[sy * N + sx] = 0;
    while (h < tl) {
      const k = q[h++], x = k % N, y = (k / N) | 0, dv = f[k] + 1;
      for (let d = 0; d < 4; d++) {
        const nx = x + DIRV[d][0], ny = y + DIRV[d][1];
        if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        const nk = ny * N + nx;
        if (f[nk] >= 0 || World.solidT(nx, ny)) continue;
        f[nk] = dv; q[tl++] = nk;
      }
    }
  },

  flowTarget(x, y) {
    const f = this.flow, N = World.N;
    let tx = Math.floor(x / T), ty = Math.floor(y / T);
    if (!f || tx < 0 || ty < 0 || tx >= N || ty >= N || f[ty * N + tx] < 0) return null;
    for (let s = 0; s < 3; s++) {
      let best = f[ty * N + tx], bx = tx, by = ty;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = tx + dx, ny = ty + dy;
        if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        if (dx && dy && (World.solidT(tx + dx, ty) || World.solidT(tx, ty + dy))) continue;
        const v = f[ny * N + nx];
        if (v >= 0 && v < best) { best = v; bx = nx; by = ny; }
      }
      if (bx === tx && by === ty) break;
      tx = bx; ty = by;
    }
    return { x: (tx + 0.5) * T, y: (ty + 0.5) * T };
  },

  update(dt) {
    const s = this.stars(), o = playerPos();
    this.peak = Math.max(this.peak || 0, s);
    const chasers = [];
    for (const c of G.cars) {
      if (c.driver !== 'police' || c.state !== 'ok') continue;
      if (s > 0 && c.ai && c.ai.mode !== 'chase' && d2(c.x, c.y, o.x, o.y) < 1000 * 1000) { c.ai.mode = 'chase'; c.siren = true; }
      if (c.ai && c.ai.mode === 'chase') chasers.push(c);
    }
    if (s === 0) {
      if (this.wanted > 0) this.wanted = Math.max(0, this.wanted - dt * 0.03);
      if (chasers.length) this.clearWanted();
      this.bust = 0;
      return;
    }
    // подкрепление
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnT = s >= 4 ? 0.8 : 1.6;
      if (chasers.length < COPS_BY_STAR[s]) {
        const c = spawnLaneCar('police', o.x, o.y, 750, 1150, { driver: 'police' });
        if (c) { c.ai.mode = 'chase'; c.siren = true; }
      }
    }
    // поле путей до игрока
    this.flowT -= dt;
    if (this.flowT <= 0) { this.flowT = 0.4; this.computeFlow(); }

    // видят ли игрока
    this.seenT -= dt;
    if (this.seenT <= 0) {
      this.seenT = 0.3;
      this.seen = chasers.some(c => d2(c.x, c.y, o.x, o.y) < 560 * 560 && World.los(c.x, c.y, o.x, o.y));
    }
    if (this.seen) this.calm = 0;
    else {
      this.calm += dt;
      if (this.calm > (s >= 6 ? 45 : 7 + s * 2.5)) {
        this.calm = 0;
        // радужные гаснут по одной: 8 → середина 7-го уровня, 7 → 6-го, 6 → 5 звёзд
        this.wanted = s >= 8 ? 25 : s === 7 ? 15 : s === 6 ? 5.5 : s - 1;
        if (s >= 6) { this.threatLvl = s - 6; this.threat = s > 6; HUD.say('Одна радужная звезда погасла. Пока что.', '#c792ff', 3); }
        HUD.starPulse = 0.8;
        if (this.wanted < 1) { if (this.peak >= 3) Ach.add('escapes'); this.wanted = 0; this.clearWanted(); HUD.say('Оторвался! ППС потеряла след.', '#7CFF6B', 2.5); Sfx.jingle(true); }
      }
    }

    // арест
    let near = false;
    for (const c of chasers) {
      const d = dist(c.x, c.y, o.x, o.y);
      if (P.car) { if (d < 80 && P.car.speed < 40 && c.speed < 140) near = true; }
      else if (d < 75 && c.speed < 160) near = true;
    }
    if (near && !G.over) this.bust += dt; else this.bust = Math.max(0, this.bust - dt * 1.5);
    if (this.bust > (P.car ? 1.6 : 0.7)) Game.busted();
  },
};

function govText(nick, lvl) {
  const t = THREATS[clamp(lvl, 1, 3) - 1];
  const extra = lvl >= 3 ? ' Все страны мира приведены в боевую готовность.' : lvl === 2 ? ' Соседние государства закрывают границы.' : '';
  return `⚠ Внимание! Игрок «${nick}» объявлен угрозой ${t.level} уровня.${extra} Не приближайтесь, сохраняйте спокойствие, сообщайте в ППС.`;
}
