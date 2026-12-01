'use strict';
// ---------- Машины: модели, физика, ИИ, отрисовка ----------
const MODELS = {
  compact: { name: 'Хрюндай Пятачок', l: 40, w: 22, max: 380, acc: 330, grip: 9, turn: 3.3, mass: 0.8, hp: 80, value: 350 },
  sedan: { name: 'Свиньо Седан', l: 48, w: 24, max: 430, acc: 340, grip: 9, turn: 3.0, mass: 1, hp: 100, value: 550 },
  sports: { name: 'Фаршрари 488', l: 46, w: 24, max: 610, acc: 570, grip: 10.5, turn: 3.2, mass: 0.9, hp: 85, value: 2500 },
  pickup: { name: 'Хряк-Пикап', l: 52, w: 26, max: 400, acc: 300, grip: 8.5, turn: 2.8, mass: 1.3, hp: 130, value: 600 },
  van: { name: 'Бекон-Фургон', l: 56, w: 28, max: 330, acc: 240, grip: 8, turn: 2.5, mass: 1.6, hp: 150, value: 700 },
  taxi: { name: 'Такси «Пятак»', l: 48, w: 24, max: 420, acc: 340, grip: 9, turn: 3.0, mass: 1, hp: 100, value: 600 },
  truck: { name: 'Сало-Трак', l: 74, w: 30, max: 280, acc: 170, grip: 8, turn: 2.0, mass: 2.6, hp: 230, value: 900 },
  police: { name: 'ППС «Патруль»', l: 50, w: 25, max: 490, acc: 430, grip: 10, turn: 3.1, mass: 1.25, hp: 140, value: 1500 },
  gang: { name: 'Кабан GT', l: 48, w: 25, max: 470, acc: 420, grip: 9.5, turn: 3.0, mass: 1.15, hp: 110, value: 1800 },
};
const CAR_COLORS = ['#d23c3c', '#2e6fd1', '#e8e8e8', '#26282c', '#f0c419', '#7d4ad1', '#e67e22', '#1fa37a', '#8a8f99', '#c2185b', '#6d4c41', '#00acc1', '#ff8fb1'];
const TRAFFIC_MIX = ['compact', 'compact', 'sedan', 'sedan', 'sedan', 'pickup', 'van', 'taxi', 'taxi', 'truck', 'sports'];
const RADIO = ['Хрюк FM', 'Радио «Помойка» 101.3', 'Свиношансон', 'Lo-Fi Корыто', 'Желудь-Джаз', 'Радио «Визг»', 'Бекон-Рок 88.8'];

let CAR_ID = 0;
class Car {
  constructor(model, x, y, a, color) {
    this.id = ++CAR_ID; this.model = model; this.m = MODELS[model];
    this.x = x; this.y = y; this.a = a; this.vx = 0; this.vy = 0; this.av = 0;
    this.color = color || (model === 'police' ? '#f4f4f4' : model === 'taxi' ? '#f5c518' : model === 'gang' ? '#2f6b2f' : pick(CAR_COLORS));
    this.hp = this.m.hp; this.state = 'ok'; this.burn = 0;
    this.driver = null; this.ctl = { th: 0, st: 0, hb: false };
    this.ai = null; this.knock = 0; this.siren = false; this.parked = false; this.mission = false;
    this.prevSkid = null; this.smokeT = 0; this.honk = 0; this.slip = 0; this.dead = false;
  }
  get speed() { return Math.hypot(this.vx, this.vy); }
  fwd() { return this.vx * Math.cos(this.a) + this.vy * Math.sin(this.a); }
}

function newAI(dir, road) {
  return { mode: 'traffic', dir, road, target: null, cruise: rand(150, 210), wait: 0, ignore: 0, stuck: 0, rev: 0 };
}

// ---------- Физика ----------
function carHitsWorld(c, x, y, a) {
  const ca = Math.cos(a), sa = Math.sin(a), hl = c.m.l / 2 - 1, hw = c.m.w / 2 - 1;
  const pts = [hl, hw, hl, -hw, -hl, hw, -hl, -hw, 0, hw, 0, -hw];
  for (let i = 0; i < 12; i += 2) {
    const lx = pts[i], ly = pts[i + 1];
    if (World.solid(x + lx * ca - ly * sa, y + lx * sa + ly * ca)) return true;
  }
  return false;
}

function stepCar(c, dt) {
  const m = c.m, ca = Math.cos(c.a), sa = Math.sin(c.a);
  let vf = c.vx * ca + c.vy * sa, vr = -c.vx * sa + c.vy * ca;
  let { th, st, hb } = c.ctl;
  if (c.state === 'wreck') { th = 0; st = 0; hb = true; }
  if (th > 0) {
    if (vf < -5) vf += m.acc * 2.2 * th * dt;
    else if (vf < m.max) vf += m.acc * th * dt * (1 - 0.55 * vf / m.max);
  } else if (th < 0) {
    if (vf > 5) vf += m.acc * 2.3 * th * dt;
    else if (vf > -m.max * 0.4) vf += m.acc * 0.7 * th * dt;
  }
  vf -= vf * (th === 0 ? 0.9 : 0.2) * dt;
  if (hb) vf -= vf * 1.6 * dt;
  if (Math.abs(vf) < 4 && th === 0) vf = 0;
  const grip = hb ? 1.7 : m.grip;
  c.slip = Math.max(0, (Math.abs(vr) - 70) / 120) + (hb && Math.abs(vf) > 90 ? 0.6 : 0) + (th < 0 && vf > 160 ? 0.4 : 0);
  vr *= Math.exp(-grip * dt);
  const sp = clamp(vf / 150, -1, 1);
  const turn = m.turn * (hb ? 1.4 : 1) * (1 - 0.35 * Math.min(1, Math.abs(vf) / m.max));
  const dA = st * turn * sp * dt + c.av * dt;
  c.av *= Math.exp(-3 * dt);
  c.vx = ca * vf - sa * vr; c.vy = sa * vf + ca * vr;

  // перемещение с коллизией о здания
  const na = c.a + dA;
  if (!carHitsWorld(c, c.x, c.y, na)) c.a = na; else { c.av = 0; }
  let imp = 0;
  const nx = c.x + c.vx * dt;
  if (!carHitsWorld(c, nx, c.y, c.a)) c.x = nx; else { imp = Math.max(imp, Math.abs(c.vx)); c.vx *= -0.25; c.vy *= 0.9; }
  const ny = c.y + c.vy * dt;
  if (!carHitsWorld(c, c.x, ny, c.a)) c.y = ny; else { imp = Math.max(imp, Math.abs(c.vy)); c.vy *= -0.25; c.vx *= 0.9; }
  if (imp > 0) onWallHit(c, imp);
}

function onWallHit(c, imp) {
  if (imp < 80) return;
  const fx = c.x + Math.cos(c.a) * c.m.l / 2, fy = c.y + Math.sin(c.a) * c.m.l / 2;
  FX.sparks(fx, fy, Math.min(14, imp / 25 | 0));
  damageCar(c, (imp - 80) * 0.12);
  if (c === P.car) { G.cam.shake = Math.max(G.cam.shake, imp / 40); Sfx.crash(imp / 400); }
  else if (isOnScreen(c.x, c.y, 0)) Sfx.crash(imp / 900);
}

function carCircles(c) {
  const off = c.m.l / 2 - c.m.w / 2, ca = Math.cos(c.a), sa = Math.sin(c.a);
  return [c.x + ca * off, c.y + sa * off, c.x - ca * off, c.y - sa * off];
}

function collideCars(cars) {
  const n = cars.length;
  for (let i = 0; i < n; i++) {
    const a = cars[i];
    for (let j = i + 1; j < n; j++) {
      const b = cars[j];
      const rr = (a.m.l + b.m.l) / 2;
      if (Math.abs(a.x - b.x) > rr || Math.abs(a.y - b.y) > rr) continue;
      const ca = carCircles(a), cb = carCircles(b), ra = a.m.w / 2, rb = b.m.w / 2;
      let best = null;
      for (let p = 0; p < 4; p += 2) for (let q = 0; q < 4; q += 2) {
        const dx = cb[q] - ca[p], dy = cb[q + 1] - ca[p + 1], dd = Math.hypot(dx, dy), ov = ra + rb - dd;
        if (ov > 0 && (!best || ov > best.ov))
          best = { ov, nx: dd > 0.01 ? dx / dd : 1, ny: dd > 0.01 ? dy / dd : 0, px: (ca[p] + cb[q]) / 2, py: (ca[p + 1] + cb[q + 1]) / 2 };
      }
      if (best) resolveCarPair(a, b, best);
    }
  }
}

function resolveCarPair(a, b, h) {
  const ia = 1 / a.m.mass, ib = 1 / b.m.mass, s = ia + ib, { ov, nx, ny } = h;
  const ax = a.x - nx * ov * ia / s, ay = a.y - ny * ov * ia / s;
  const bx = b.x + nx * ov * ib / s, by = b.y + ny * ov * ib / s;
  if (!carHitsWorld(a, ax, ay, a.a)) { a.x = ax; a.y = ay; }
  if (!carHitsWorld(b, bx, by, b.a)) { b.x = bx; b.y = by; }
  const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (vn >= 0) return;
  // скорости сближения до удара: кто в кого въехал
  const aIn = a.vx * nx + a.vy * ny, bIn = -(b.vx * nx + b.vy * ny);
  const J = -1.3 * vn / s;
  a.vx -= J * nx * ia; a.vy -= J * ny * ia; b.vx += J * nx * ib; b.vy += J * ny * ib;
  const rax = h.px - a.x, ray = h.py - a.y, rbx = h.px - b.x, rby = h.py - b.y;
  a.av -= (rax * J * ny - ray * J * nx) * 0.00012 * ia;
  b.av += (rbx * J * ny - rby * J * nx) * 0.00012 * ib;
  const imp = -vn;
  if (a.driver && a.driver !== 'player') a.knock = Math.max(a.knock, 0.5);
  if (b.driver && b.driver !== 'player') b.knock = Math.max(b.knock, 0.5);
  if (imp > 70) {
    const dmg = (imp - 70) * 0.09;
    // полиция бьёт машину игрока вполсилы — иначе погоня превращается в мясорубку
    const soft = c => (c === P.car && (a.driver === 'police' || b.driver === 'police')) ? 0.45 : 1;
    damageCar(a, dmg * clamp(b.m.mass / a.m.mass, 0.4, 2.5) * soft(a));
    damageCar(b, dmg * clamp(a.m.mass / b.m.mass, 0.4, 2.5) * soft(b));
    FX.sparks(h.px, h.py, Math.min(12, imp / 30 | 0));
    if (a === P.car || b === P.car) {
      const o = a === P.car ? b : a;
      G.cam.shake = Math.max(G.cam.shake, imp / 45);
      Sfx.crash(imp / 450);
      // звезда только если игрок сам въехал в патруль, а не патруль в него
      const pIn = a === P.car ? aIn : bIn, oIn = a === P.car ? bIn : aIn;
      if (o.driver === 'police' && Police.stars() === 0 && pIn > 140 && pIn > oIn * 1.5) Police.crime(0.6, 1, 'Таран ППС!');
      if (o.driver === 'gang' && o.ai && o.ai.mode !== 'chase') { o.ai.mode = 'chase'; say(o.x, o.y, pick(['Ах ты ж!', 'Кабаны не прощают!', 'Ну всё, хрюндель!'])); }
      if (o.driver === 'ai') { o.honk = 1.2; if (Math.random() < 0.4) say(o.x, o.y, pick(['Эй! Права купил?', 'Мой бампер!', 'Свинья за рулём!', 'Хрюкнутый!'])); }
    } else if (isOnScreen(h.px, h.py, 0)) Sfx.crash(imp / 1000);
  }
}

function damageCar(c, amt) {
  if (c.state === 'wreck' || amt <= 0) return;
  c.hp -= amt;
  if (c.hp <= 0 && c.state === 'ok') {
    c.state = 'burning'; c.burn = 3.3; c.hp = 0;
    if (c.driver && c.driver !== 'player') bailOut(c, true);
    if (c === P.car) HUD.say('Тачка горит! Выпрыгивай — жми E!', '#ff8a3d', 3);
  }
}

function bailOut(c, panic) {
  const ca = Math.cos(c.a), sa = Math.sin(c.a), off = c.m.w / 2 + 14;
  let x = c.x + sa * off, y = c.y - ca * off;
  if (World.solid(x, y)) { x = c.x - sa * off; y = c.y + ca * off; }
  const p = spawnPed(x, y);
  if (p) { p.flee = 3; p.state = 'flee'; p.fx = x - c.x; p.fy = y - c.y; if (panic) p.sayIt(pick(['Горим!!', 'Спасайся кто может!', 'Моя тачка!'])); }
  if (c.driver === 'police' || c.driver === 'gang') c.siren = false;
  c.driver = null;
  return p;
}

function explode(c) {
  c.state = 'wreck'; c.hp = 0; c.burn = 0; c.siren = false;
  FX.explosion(c.x, c.y); Sfx.boom();
  const o = playerPos();
  G.cam.shake = Math.max(G.cam.shake, clamp(18 - dist(c.x, c.y, o.x, o.y) / 40, 0, 18));
  if (c.driver && c.driver !== 'player') c.driver = null;
  for (const k of G.cars) {
    if (k === c) continue;
    const d = dist(k.x, k.y, c.x, c.y);
    if (d < 140) {
      damageCar(k, 55 * (1 - d / 140));
      const f = 250 * (1 - d / 140) / k.m.mass;
      k.vx += (k.x - c.x) / (d || 1) * f; k.vy += (k.y - c.y) / (d || 1) * f; k.av += rand(-3, 3);
    }
  }
  for (const p of G.peds) { const d = dist(p.x, p.y, c.x, c.y); if (d < 120) knockPed(p, (p.x - c.x) / (d || 1) * 300, (p.y - c.y) / (d || 1) * 300, null); }
  if (P.car === c) { Game.wasted('Тачка взорвалась вместе с тобой'); }
  else if (!P.car) {
    const d = dist(P.x, P.y, c.x, c.y);
    if (d < 110) { hurtPlayer(70 * (1 - d / 110), (P.x - c.x) / (d || 1) * 300, (P.y - c.y) / (d || 1) * 300); }
  }
}

// Пост-обработка: горение, дым, следы шин
function postCar(c, dt) {
  if (c.state === 'burning') {
    c.burn -= dt;
    if (Math.random() < 0.8) FX.fire(c.x + rand(-10, 10), c.y + rand(-8, 8));
    if (c.burn <= 0) explode(c);
  } else if (c.state === 'ok' && c.hp < c.m.hp * 0.35) {
    c.smokeT -= dt;
    if (c.smokeT <= 0) { c.smokeT = c.hp < c.m.hp * 0.15 ? 0.05 : 0.12; FX.smoke(c.x + Math.cos(c.a) * c.m.l * 0.35, c.y + Math.sin(c.a) * c.m.l * 0.35, c.hp < c.m.hp * 0.15); }
  } else if (c.state === 'wreck' && Math.random() < 0.1) FX.smoke(c.x, c.y, true);
  if (c.honk > 0) { c.honk -= dt; }

  // следы шин
  if (c.slip > 0.15 && c.speed > 60 && isOnScreen(c.x, c.y, 100)) {
    const ca = Math.cos(c.a), sa = Math.sin(c.a), rx = -c.m.l / 2 + 8, w = c.m.w / 2 - 3;
    const p = [c.x + rx * ca - w * sa, c.y + rx * sa + w * ca, c.x + rx * ca + w * sa, c.y + rx * sa - w * ca];
    if (c.prevSkid) { FX.skid(c.prevSkid[0], c.prevSkid[1], p[0], p[1]); FX.skid(c.prevSkid[2], c.prevSkid[3], p[2], p[3]); }
    c.prevSkid = p;
  } else c.prevSkid = null;
}

// ---------- ИИ: движение по полосам ----------
function chooseNext(c) {
  const W = World, ai = c.ai, d = ai.dir, sgn = (d === 0 || d === 1) ? 1 : -1;
  const nI = W.vx.length, nJ = W.hy.length;
  const opts = [];
  let node = -1;
  if (d === 0 || d === 2) {
    const j = ai.road, ly = W.laneY(d, j);
    if (sgn > 0) { for (let k = 0; k < nI; k++) if (W.nodeX(k) > c.x + T * 0.9) { node = k; break; } }
    else { for (let k = nI - 1; k >= 0; k--) if (W.nodeX(k) < c.x - T * 0.9) { node = k; break; } }
    if (node < 0) { ai.target = { x: c.x, y: W.laneY((d + 2) % 4, j), ndir: (d + 2) % 4, nroad: j }; return; }
    const seg = sgn > 0 ? node : node - 1;
    if (seg >= 0 && seg < nI - 1 && W.segH[j][seg]) opts.push(d, d, d);
    if (j > 0) opts.push(3);
    if (j < nJ - 1) opts.push(1);
    const nd = opts.length ? pick(opts) : (d + 2) % 4;
    if (nd === d) ai.target = { x: W.nodeX(node), y: ly, ndir: d, nroad: j };
    else if (nd === (d + 2) % 4) ai.target = { x: W.nodeX(node), y: W.laneY(nd, j), ndir: nd, nroad: j };
    else ai.target = { x: W.laneX(nd, node), y: ly, ndir: nd, nroad: node };
    ai.target.ni = node; ai.target.nj = j;
  } else {
    const i = ai.road, lx = W.laneX(d, i);
    if (sgn > 0) { for (let k = 0; k < nJ; k++) if (W.nodeY(k) > c.y + T * 0.9) { node = k; break; } }
    else { for (let k = nJ - 1; k >= 0; k--) if (W.nodeY(k) < c.y - T * 0.9) { node = k; break; } }
    if (node < 0) { ai.target = { x: W.laneX((d + 2) % 4, i), y: c.y, ndir: (d + 2) % 4, nroad: i }; return; }
    const j = node;
    if (sgn > 0 ? j < nJ - 1 : j > 0) opts.push(d, d, d);
    if (i < nI - 1 && W.segH[j][i]) opts.push(0);
    if (i > 0 && W.segH[j][i - 1]) opts.push(2);
    const nd = opts.length ? pick(opts) : (d + 2) % 4;
    if (nd === d) ai.target = { x: lx, y: W.nodeY(j), ndir: d, nroad: i };
    else if (nd === (d + 2) % 4) ai.target = { x: W.laneX(nd, i), y: W.nodeY(j), ndir: nd, nroad: i };
    else ai.target = { x: lx, y: W.laneY(nd, j), ndir: nd, nroad: j };
    ai.target.ni = i; ai.target.nj = j;
  }
}

function attachToLane(c) {
  const s = World.snapLane(c.x, c.y, c.a);
  if (!s) return false;
  if (!c.ai) c.ai = newAI(s.dir, s.road);
  c.ai.mode = 'traffic'; c.ai.dir = s.dir; c.ai.road = s.road; c.ai.stuck = 0;
  chooseNext(c);
  return true;
}

function aiTraffic(c, dt) {
  const ai = c.ai, ctl = c.ctl;
  if (c.knock > 0) { c.knock -= dt; ctl.th = 0; ctl.st = 0; ctl.hb = false; if (c.knock <= 0) { if (!attachToLane(c)) ai.lost = true; } return; }
  if (!ai.target) chooseNext(c);
  if (ai.rev > 0) { ai.rev -= dt; ctl.th = -0.7; ctl.st = -ctl.st; ctl.hb = false; return; }
  const t = ai.target, dx = t.x - c.x, dy = t.y - c.y, dd = Math.hypot(dx, dy);
  const fx = Math.cos(c.a), fy = Math.sin(c.a);
  if (dd < 14 || (dd < 46 && dx * fx + dy * fy < 0)) {
    ai.dir = t.ndir; ai.road = t.nroad; chooseNext(c); return aiTraffic(c, 0);
  }
  if (dd > 900) { if (!attachToLane(c)) ai.lost = true; }
  const want = Math.atan2(dy, dx), ad = angDiff(c.a, want);
  ctl.st = clamp(ad * 2.4, -1, 1); ctl.hb = false;
  let desired = ai.cruise;
  if (t.ndir !== ai.dir && dd < 110) desired = Math.min(desired, 75);
  if (Math.abs(ad) > 0.5) desired = Math.min(desired, 65);
  // светофор
  const lim = Lights.limit(c, t);
  ai.redStop = lim !== null && lim < 8;
  if (lim !== null) desired = Math.min(desired, lim);

  // препятствия впереди
  if (ai.ignore > 0) ai.ignore -= dt;
  else {
    const look = 44 + c.speed * 0.6;
    let block = 1e9, blocker = null;
    const chk = (ox, oy, rad, obj) => {
      const rx = ox - c.x, ry = oy - c.y;
      const al = rx * fx + ry * fy;
      if (al <= 0 || al > look + c.m.l / 2) return;
      const lat = -rx * fy + ry * fx;
      if (Math.abs(lat) < rad && al < block) { block = al; blocker = obj || null; }
    };
    for (const o of G.cars) if (o !== c && Math.abs(o.x - c.x) < 260 && Math.abs(o.y - c.y) < 260) chk(o.x, o.y, (c.m.w + o.m.w) / 2 - 2, o);
    for (const id in Net.players) {   // машины и свинки друзей в онлайне
      const np = Net.players[id];
      if (Math.abs(np.rx - c.x) > 260 || Math.abs(np.ry - c.y) > 260) continue;
      if (np.ghost) chk(np.rx, np.ry, (c.m.w + np.ghost.m.w) / 2 - 2, null); else chk(np.rx, np.ry, c.m.w / 2 + 10, null);
    }
    for (const p of G.peds) if (p.state !== 'down' && Math.abs(p.x - c.x) < 200 && Math.abs(p.y - c.y) < 200) chk(p.x, p.y, c.m.w / 2 + 8);
    if (!P.car && G.state === 'play') chk(P.x, P.y, c.m.w / 2 + 10);
    if (block < 1e9) {
      const gap = block - c.m.l / 2 - 14;
      desired = gap < 18 ? 0 : Math.min(desired, desired * gap / look);
      // стоим в очереди за машиной у светофора или в такой же очереди — это нормально, не таранить
      const queued = blocker && blocker.ai && blocker.driver && blocker.driver !== 'player' && (blocker.ai.redStop || blocker.ai.queued);
      ai.queued = c.speed < 12 && !!queued;
      if (c.speed < 12) {
        ai.waitAll = (ai.waitAll || 0) + dt;
        if (!queued) ai.wait += dt;
        if (ai.wait > 4 || ai.waitAll > 16) { ai.wait = 0; ai.waitAll = 0; ai.ignore = 1.4; c.honk = 0.6; if (isOnScreen(c.x, c.y, 0) && Math.random() < 0.5) Sfx.horn(); }
      }
    } else { ai.wait = 0; ai.waitAll = 0; ai.queued = false; }
  }
  const v = c.fwd();
  if (desired <= 0) ctl.th = v > 5 ? -1 : 0;
  else if (v < desired - 10) ctl.th = 1;
  else if (v > desired + 18) ctl.th = -1;
  else ctl.th = 0.15;
  // застрял
  ai.idle = c.speed < 5 && !ai.redStop && !ai.queued ? (ai.idle || 0) + dt : 0;
  if (ctl.th > 0 && Math.abs(v) < 8) { ai.stuck += dt; if (ai.stuck > 2.5) { ai.stuck = 0; ai.rev = 0.9; } }
  else ai.stuck = Math.max(0, ai.stuck - dt);
}

// ---------- ИИ: погоня (полиция, банды) ----------
function aiChase(c, dt) {
  const ai = c.ai, ctl = c.ctl;
  if (c.knock > 0) { c.knock -= dt * 2.5; }
  const tgt = playerPos();
  const tvx = tgt.vx || 0, tvy = tgt.vy || 0;
  const dx0 = tgt.x - c.x, dy0 = tgt.y - c.y, dd = Math.hypot(dx0, dy0);
  let tx, ty;
  ai.losT = (ai.losT || 0) - dt;
  if (ai.losT <= 0) { ai.losT = 0.25; ai.los = dd < 320 && World.los(c.x, c.y, tgt.x, tgt.y); }
  if (ai.los) { tx = tgt.x + tvx * 0.35; ty = tgt.y + tvy * 0.35; }
  else {
    const p = Police.flowTarget(c.x, c.y);
    if (p) { tx = p.x; ty = p.y; } else { tx = tgt.x; ty = tgt.y; }
  }
  if (ai.rev > 0) { ai.rev -= dt; ctl.th = -1; ctl.st = ai.revSt; ctl.hb = false; return; }
  const want = Math.atan2(ty - c.y, tx - c.x), ad = angDiff(c.a, want);
  ctl.st = clamp(ad * 2.6, -1, 1);
  const v = c.fwd();
  ctl.hb = Math.abs(ad) > 1.1 && v > 220;
  ctl.th = Math.abs(ad) > 1.5 && v > 150 ? -0.3 : 1;
  // на 1–2 звёздах патруль едет медленнее — от него реально уйти
  if (c.driver === 'police') { const cap = c.m.max * [1, 0.68, 0.78, 0.9, 1, 1, 1.05, 1.1, 1.15][Police.stars()]; if (v > cap) ctl.th = 0; }
  if (!P.car && dd < 160) ctl.th = v > 70 ? -1 : 0.3; // пешего не давим, а вяжем
  if (ctl.th > 0 && Math.abs(v) < 25) {
    ai.stuck += dt;
    if (ai.stuck > 1.1) { ai.stuck = 0; ai.rev = 0.8; ai.revSt = -Math.sign(ad || 1); }
  } else ai.stuck = Math.max(0, ai.stuck - dt * 0.5);
}

function controlCar(c, dt) {
  if (c.driver === 'player') return;
  if (!c.driver || c.state !== 'ok') { c.ctl.th = 0; c.ctl.st = 0; c.ctl.hb = c.speed < 40; return; }
  if (!c.ai) { if (!attachToLane(c)) { c.ctl.th = 0; return; } }
  if (c.ai.mode === 'chase') aiChase(c, dt); else aiTraffic(c, dt);
}

// ---------- Спавн ----------
function spawnLaneCar(model, fx, fy, minD, maxD, opts = {}) {
  for (let tries = 0; tries < 30; tries++) {
    const ang = Math.random() * TAU, r = rand(minD, maxD);
    const x = fx + Math.cos(ang) * r, y = fy + Math.sin(ang) * r;
    const tx = Math.floor(x / T), ty = Math.floor(y / T);
    if (World.type(tx, ty) !== TL.ROAD || World.isInter(tx, ty)) continue;
    let dir, road, px, py;
    const j = World.rowRoad[ty], i = World.colRoad[tx];
    if (j >= 0) { dir = Math.random() < 0.5 ? 0 : 2; road = j; py = World.laneY(dir, j); px = x; }
    else if (i >= 0) { dir = Math.random() < 0.5 ? 1 : 3; road = i; px = World.laneX(dir, i); py = y; }
    else continue;
    if (!opts.visible && isOnScreen(px, py, 260)) continue;   // с запасом: камера отъезжает на скорости
    if (G.cars.some(c => d2(c.x, c.y, px, py) < 110 * 110)) continue;
    const c = new Car(model, px, py, dir * Math.PI / 2, opts.color);
    c.driver = opts.driver || 'ai';
    c.ai = newAI(dir, road);
    if (opts.cruise) c.ai.cruise = opts.cruise;
    if (carHitsWorld(c, c.x, c.y, c.a)) continue;
    chooseNext(c);
    G.cars.push(c);
    return c;
  }
  return null;
}

// ---------- Отрисовка ----------
function drawCar(g, c) {
  const m = c.m, L = m.l, W = m.w, wreck = c.state === 'wreck';
  g.save(); g.translate(c.x, c.y); g.rotate(c.a);
  // тень
  g.fillStyle = 'rgba(0,0,0,0.32)'; rrect(g, -L / 2 + 3, -W / 2 + 4, L, W, 6); g.fill();
  // колёса
  g.fillStyle = '#111';
  const wx = L / 2 - (c.model === 'truck' ? 12 : 10);
  for (const sx of [wx, -wx]) for (const sy of [-1, 1]) g.fillRect(sx - 6, sy * (W / 2) - 3, 12, 6);
  const col = wreck ? '#2b2b2b' : c.color;
  const dark = wreck ? '#1a1a1a' : shade(c.color, -0.35);
  const glass = wreck ? '#333' : '#9cc9e8';
  const glass2 = wreck ? '#2a2a2a' : '#6f9fbf';

  if (c.model === 'truck') {
    g.fillStyle = wreck ? '#333' : '#d9d4c8'; rrect(g, -L / 2, -W / 2, L * 0.7, W, 3); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 1;
    for (let k = 1; k < 5; k++) { g.beginPath(); g.moveTo(-L / 2 + k * L * 0.14, -W / 2 + 2); g.lineTo(-L / 2 + k * L * 0.14, W / 2 - 2); g.stroke(); }
    if (!wreck) { g.fillStyle = '#e25b7a'; g.font = 'bold 9px Arial'; g.textAlign = 'center'; g.save(); g.rotate(Math.PI / 2); g.fillText('САЛО', 0, L * 0.15); g.restore(); }
    g.fillStyle = col; rrect(g, L * 0.22, -W / 2 + 1, L * 0.28, W - 2, 5); g.fill();
    g.fillStyle = glass; g.fillRect(L * 0.4, -W / 2 + 4, 5, W - 8);
  } else {
    g.fillStyle = col; rrect(g, -L / 2, -W / 2, L, W, c.model === 'van' ? 4 : 7); g.fill();
    if (c.model === 'van') {
      g.fillStyle = dark; g.fillRect(-L / 2 + 3, -W / 2 + 3, L * 0.62, W - 6);
      g.fillStyle = col; g.fillRect(-L / 2 + 5, -W / 2 + 5, L * 0.58, W - 10);
      g.fillStyle = glass; g.fillRect(L * 0.24, -W / 2 + 3, 6, W - 6);
    } else if (c.model === 'pickup') {
      g.fillStyle = dark; g.fillRect(-L / 2 + 3, -W / 2 + 3, L * 0.45, W - 6);
      g.fillStyle = '#5a4630'; g.fillRect(-L / 2 + 6, -W / 2 + 6, L * 0.38, W - 12);
      g.fillStyle = shade(c.color, -0.15); rrect(g, -L * 0.04, -W / 2 + 3, L * 0.3, W - 6, 4); g.fill();
      g.fillStyle = glass; g.fillRect(L * 0.24, -W / 2 + 4, 6, W - 8);
    } else {
      // кабина
      const cab0 = c.model === 'sports' ? -L * 0.15 : -L * 0.24, cab1 = c.model === 'sports' ? L * 0.1 : L * 0.14;
      g.fillStyle = glass; // лобовое
      g.beginPath(); g.moveTo(cab1, -W / 2 + 4); g.lineTo(cab1 + L * 0.14, -W / 2 + 6); g.lineTo(cab1 + L * 0.14, W / 2 - 6); g.lineTo(cab1, W / 2 - 4); g.closePath(); g.fill();
      g.fillStyle = glass2; g.fillRect(cab0 - L * 0.1, -W / 2 + 5, L * 0.1, W - 10); // заднее
      g.fillStyle = c.model === 'police' ? '#1d3d8f' : dark;
      rrect(g, cab0, -W / 2 + 3, cab1 - cab0, W - 6, 4); g.fill();
      if (c.model === 'sports' && !wreck) {
        g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(-L / 2, -3, L, 2); g.fillRect(-L / 2, 1, L, 2);
        g.fillStyle = '#111'; g.fillRect(-L / 2 - 2, -W / 2 + 2, 4, W - 4);
      }
      if (c.model === 'taxi' && !wreck) {
        g.fillStyle = '#111'; for (let k = 0; k < 6; k++) g.fillRect(-L / 2 + 4 + k * 6, (k % 2 ? -W / 2 : W / 2 - 3), 3, 3);
        g.fillStyle = '#fff'; g.fillRect(-4, -6, 8, 12); g.fillStyle = '#111'; g.font = 'bold 7px Arial'; g.textAlign = 'center';
        g.save(); g.rotate(Math.PI / 2); g.fillText('T', 0, 3); g.restore();
      }
      if (c.model === 'police' && !wreck) {
        g.fillStyle = '#1d3d8f'; g.fillRect(-L / 2 + 2, -W / 2, L - 4, 3); g.fillRect(-L / 2 + 2, W / 2 - 3, L - 4, 3);
        const on = c.siren && (G.time * 8 | 0) % 2;
        g.fillStyle = on ? '#ff2a2a' : '#7a1010'; g.fillRect(-4, -W / 2 + 4, 6, W / 2 - 4);
        g.fillStyle = c.siren && !on ? '#3a6aff' : '#10207a'; g.fillRect(-4, 0, 6, W / 2 - 4);
      }
      if (c.model === 'gang' && !wreck) {
        g.fillStyle = '#f3eedc';
        g.beginPath(); g.moveTo(L / 2, -W / 2 + 3); g.lineTo(L / 2 + 8, -W / 2 - 2); g.lineTo(L / 2 - 3, -W / 2 + 7); g.fill();
        g.beginPath(); g.moveTo(L / 2, W / 2 - 3); g.lineTo(L / 2 + 8, W / 2 + 2); g.lineTo(L / 2 - 3, W / 2 - 7); g.fill();
        g.fillStyle = '#b8a040'; g.fillRect(-L * 0.4, -2, L * 0.25, 4);
      }
    }
  }
  if (!wreck) {
    g.fillStyle = '#fff6b0'; g.fillRect(L / 2 - 3, -W / 2 + 2, 3, 5); g.fillRect(L / 2 - 3, W / 2 - 7, 3, 5);
    g.fillStyle = c.ctl.th < 0 && c.fwd() > 0 ? '#ff3030' : '#a01818';
    g.fillRect(-L / 2, -W / 2 + 2, 2, 5); g.fillRect(-L / 2, W / 2 - 7, 2, 5);
    const dmg = 1 - c.hp / c.m.hp;
    if (dmg > 0.2) { g.fillStyle = `rgba(0,0,0,${dmg * 0.35})`; rrect(g, -L / 2, -W / 2, L, W, 6); g.fill(); }
  } else {
    g.fillStyle = 'rgba(80,40,20,0.5)'; g.beginPath(); g.arc(0, 0, W * 0.4, 0, TAU); g.fill();
  }
  g.restore();
  // проблесковые маячки — свечение
  if (c.siren && c.model === 'police') {
    const on = (G.time * 8 | 0) % 2;
    g.fillStyle = on ? 'rgba(255,40,40,0.18)' : 'rgba(40,90,255,0.18)';
    g.beginPath(); g.arc(c.x, c.y, 46, 0, TAU); g.fill();
  }
  if (c.honk > 0 && c.driver && c.driver !== 'player' && (G.time * 6 | 0) % 2) {
    g.font = `bold 13px ${FONT}`; g.textAlign = 'center'; outlined(g, 'БИП!', c.x, c.y - 28, '#ffe14d', '#000', 3);
  }
}
