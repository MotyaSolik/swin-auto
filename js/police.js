'use strict';
// ---------- ППС: Патрульно-Поросячья Служба ----------
const COPS_BY_STAR = [0, 1, 2, 3, 5, 7, 10, 12, 14];
// Радужные звёзды: после 5 звёзд розыск копится дальше. ≈10 звёзд — 1-я радужная (6), ≈20 — 2-я (7), ≈30 — 3-я (8).
const THREATS = [
  { at: 10, level: 'регионального', title: 'РЕГИОНАЛЬНОГО', ach: 'threat' },
  { at: 20, level: 'национального', title: 'НАЦИОНАЛЬНОГО', ach: 'threat2' },
  { at: 30, level: 'глобального', title: 'ГЛОБАЛЬНОГО', ach: 'threat3' },
];
const RAINBOW = 10, WANTED_CAP = 30.99;

const Police = {
  wanted: 0, calm: 0, flow: null, flowT: 0, bust: 0, spawnT: 0, seen: false, seenT: 0,

  reset() { this.wanted = 0; this.calm = 0; this.bust = 0; this.seen = false; this.grace = 0; this.resisted = false; },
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
      if (s >= 3 && before < 3) {
        Dodo.news(`${Dodo.who()} устроила погоню в районе «${Dodo.area()}». Жителей просят не хрюкать и сидеть дома.`);
        Dodo.hint('hacker', 'Неизвестный номер', 'Камеры ППС видят тебя. Могу ослепить. За деньги. Dodo: 4040');
      }
      if (s === 5 && before < 5) Dodo.news(`В Свинополисе объявлен план «Перехват». ${Dodo.who()} разыскивается по всему городу.`);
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
    const who = Net.room ? nick : 'Свинка в золотой шляпе';
    Dodo.news([
      `Правительство: ${who} — угроза регионального уровня. Все выезды из города перекрыты, желуди подорожали.`,
      `${who} — угроза национального уровня! Президент Свинополиса прервал отпуск и вылетел на совещание.`,
      `${who} — ГЛОБАЛЬНАЯ угроза. ООН (Объединённые Окорока Наций) созывает экстренную сессию.`,
    ][lvl - 1], true);
  },

  // минус один уровень розыска (радужные — по одной)
  dropLevel() {
    const s = this.stars();
    this.wanted = s >= 8 ? 25 : s === 7 ? 15 : s === 6 ? 5.5 : s - 1;
    if (s >= 6) { this.threatLvl = s - 6; this.threat = s > 6; }
    this.calm = 0; HUD.starPulse = 0.8;
  },

  clearWanted() {
    this.peak = 0; this.threat = false; this.threatLvl = 0; this.fiveSms = false; this.blind = 0;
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
    let foot = 0;
    for (const p of G.peds) if (p.cop && !p.dead) foot++;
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
      if (chasers.length + foot < COPS_BY_STAR[s]) {
        const c = spawnLaneCar('police', o.x, o.y, 750, 1150, { driver: 'police' });
        if (c) { c.ai.mode = 'chase'; c.siren = true; }
      }
    }
    // копы выходят из машин с рогатками, если игрок рядом и машине не догнать
    for (const c of chasers) {
      c.exitT = (c.exitT || 0) - dt;
      if (c.exitT > 0 || c.speed > 70) continue;
      const d = dist(c.x, c.y, o.x, o.y);
      if (d < 300 && (!P.car || P.car.speed < 90) && foot < (s >= 4 ? 3 : 2)) { copExit(c); foot++; }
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
    if (this.blind > 0) { this.blind -= dt; this.seen = false; }   // хакер ослепил камеры
    if (this.seen) this.calm = 0;
    else {
      this.calm += dt;
      if (this.calm > (s >= 6 ? 45 : 7 + s * 2.5)) {
        this.calm = 0;
        // радужные гаснут по одной: 8 → середина 7-го уровня, 7 → 6-го, 6 → 5 звёзд
        this.dropLevel();
        if (s >= 6) HUD.say('Одна радужная звезда погасла. Пока что.', '#c792ff', 3);
        if (this.wanted < 1) { if (this.peak >= 3) { Ach.add('escapes'); Dodo.news(pick(['ППС упустила подозреваемого. Начальник ППС ушёл в отпуск от стыда.', 'Погоня окончена: подозреваемый растворился в городе. ППС: «Мы его почти поймали».'])); } this.wanted = 0; this.clearWanted(); HUD.say('Оторвался! ППС потеряла след.', '#7CFF6B', 2.5); Sfx.jingle(true); }
      }
    }

    // арест
    let near = false;
    for (const c of chasers) {
      const d = dist(c.x, c.y, o.x, o.y);
      if (P.car) { if (d < 80 && P.car.speed < 40 && c.speed < 140) near = true; }
      else if (d < 75 && c.speed < 160) near = true;
    }
    if (!P.car) for (const p of G.peds) if (p.cop && p.state !== 'down' && d2(p.x, p.y, o.x, o.y) < 30 * 30) near = true;
    if (this.grace > 0) { this.grace -= dt; near = false; }
    if (near && !G.over) this.bust += dt; else { this.bust = Math.max(0, this.bust - dt * 1.5); if (!this.bust) this.resisted = false; }
    if (this.bust > 0.05 && hit('KeyF')) this.resist();
    if (this.bust > this.bustMax()) Game.busted();
  },
  bustMax() { return P.car ? 2.2 : 1.6; },

  // кнопка «СОПРОТИВЛЯТЬСЯ»: жми часто — вырвешься, но розыск растёт
  resist() {
    if (G.over) return;
    if (!this.resisted) { this.resisted = true; this.crime(0.5, 0, 'Сопротивление при аресте!'); }
    else this.wanted = Math.min(WANTED_CAP, this.wanted + 0.04);
    this.bust -= 0.28;
    G.cam.shake = Math.max(G.cam.shake, 3);
    const o = playerPos();
    FX.text(o.x + rand(-14, 14), o.y - 26, pick(['РРРА!', 'ПУСТИ!', 'ХРЯ!', 'НЕ ВОЗЬМЁШЬ!']), '#ffb347');
    Sfx.noise(0.06, 0.3, 800);
    if (this.bust > 0) return;
    // вырвался: копы рядом отлетают, пару секунд не схватят
    this.bust = 0; this.resisted = false; this.grace = 2.2;
    for (const p of G.peds) if (p.cop && p.state !== 'down' && d2(p.x, p.y, o.x, o.y) < 60 * 60) {
      const l = dist(p.x, p.y, o.x, o.y) || 1;
      p.state = 'down'; p.downT = 1.6; p.vx = (p.x - o.x) / l * 220; p.vy = (p.y - o.y) / l * 220; p.spin = rand(-8, 8);
    }
    HUD.say('Вырвался! Беги!', '#7CFF6B', 2); Sfx.jingle(true);
  },
};

function govText(nick, lvl) {
  const t = THREATS[clamp(lvl, 1, 3) - 1];
  const extra = lvl >= 3 ? ' Все страны мира приведены в боевую готовность.' : lvl === 2 ? ' По всей стране объявлено чрезвычайное положение.' : lvl === 1 ? ' Все выезды из Свинополиса перекрыты.' : '';
  return `⚠ Внимание! Игрок «${nick}» объявлен угрозой ${t.level} уровня.${extra} Не приближайтесь, сохраняйте спокойствие, сообщайте в ППС.`;
}

// ---------- Пешие копы с рогатками ----------
function copExit(c) {
  const ca = Math.cos(c.a), sa = Math.sin(c.a);
  for (const side of [1, -1]) {
    const x = c.x - sa * side * (c.m.w / 2 + 12), y = c.y + ca * side * (c.m.w / 2 + 12);
    if (World.solid(x, y)) continue;
    const p = new Ped(x, y);
    p.cop = c; p.shirt = '#1d3d8f'; p.hat = '#14285e'; p.skin = '#f4b6c2';
    p.hp = p.maxHp = 130; p.speed = 120; p.shootT = rand(0.6, 1.2); p.a = c.a;
    G.peds.push(p);
    c.driver = null; c.copCar = true; c.copOut = p; c.ctl.th = 0;
    if (Math.random() < 0.7) p.sayIt(pick(['Стоять, ППС!', 'Руки за пятачок!', 'Ни с места, хрюндель!', 'Ты задержан!']));
    Sfx.door();
    return p;
  }
  c.exitT = 2;
  return null;
}

function copBack(p) {   // коп вернулся в машину
  const c = p.cop;
  p.dead = true;
  c.copOut = null; c.driver = 'police'; c.exitT = 4;
  if (!c.ai && !attachToLane(c)) return;
  if (c.ai) { c.ai.mode = Police.stars() > 0 ? 'chase' : c.ai.mode; c.siren = Police.stars() > 0; }
}

function updateCop(p, dt) {
  const c = p.cop, o = playerPos();
  if (p.punchT > 0) p.punchT -= dt;
  if (p.hpShow > 0) p.hpShow -= dt;
  if (p.hitT > 0) { p.hitT -= dt; moveBody(p, p.vx * dt, p.vy * dt, 7); const f = Math.exp(-dt * 8); p.vx *= f; p.vy *= f; return; }
  // машину угнали или разбили — коп становится обычным прохожим в форме
  if (!c || c.dead || c.state !== 'ok' || c.driver) { p.cop = null; p.state = 'walk'; p.speed = 45; p.tx = p.x; p.ty = p.y; if (c) c.copOut = null; return; }
  const d = dist(p.x, p.y, o.x, o.y), stars = Police.stars();
  const back = stars === 0 || G.over || (P.car && (d > 420 || P.car.speed > 160)) || d > 700;
  let tx = o.x, ty = o.y, sp = p.speed;
  if (back) {
    tx = c.x; ty = c.y;
    if (dist(p.x, p.y, c.x, c.y) < c.m.l / 2 + 16) { copBack(p); return; }
  } else {
    const los = World.los(p.x, p.y, o.x, o.y);
    if (!los) { const f = Police.flowTarget(p.x, p.y); if (f) { tx = f.x; ty = f.y; } }
    // стреляет из рогатки с 2 звёзд (на одной — просто бежит вязать)
    p.shootT -= dt;
    if (stars >= 2 && los && d < 360 && d > 28 && p.shootT <= 0) {
      p.shootT = rand(1.4, 2.0) / Math.min(1.3, 1 + (stars - 2) * 0.05);
      const a = Math.atan2(o.y - p.y, o.x - p.x) + rand(-0.14, 0.14);   // мажут, особенно издалека
      Weapons.shots.push({ x: p.x + Math.cos(a) * 12, y: p.y + Math.sin(a) * 12, vx: Math.cos(a) * 640, vy: Math.sin(a) * 640,
        life: 420 / 640, id: 'sling', dmg: 5, enemy: true, ox: p.x, oy: p.y });
      p.punchT = 0.15;
      if (isOnScreen(p.x, p.y, 0)) Sfx.tone(650, 0.06, 'triangle', 0.04, 200);
    }
    if (d < 22 || (stars >= 2 && los && d < 170 && d > 60)) sp = d < 22 ? 0 : 50;   // держит дистанцию для выстрела
  }
  const dx = tx - p.x, dy = ty - p.y, dd = Math.hypot(dx, dy) || 1;
  p.a = Math.atan2(o.y - p.y, o.x - p.x);
  if (back) p.a = Math.atan2(dy, dx);
  if (sp > 0) {
    const ox = p.x, oy = p.y;
    moveBody(p, dx / dd * sp * dt, dy / dd * sp * dt, 7);
    p.t += dt * (Math.abs(p.x - ox) + Math.abs(p.y - oy) > 0.1 ? 1 : 0);
  }
}
