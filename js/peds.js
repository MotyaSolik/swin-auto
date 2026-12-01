'use strict';
// ---------- Пешеходы-свинки и игрок пешком ----------
const SAY_HIT = ['Хрю!', 'Мой пятачок!', 'Напишу в Свинсовет!', 'Уииии!', 'Смотри куда прёшь!', 'Мама!', 'Моя причёска!', 'Я на больничный!', 'Ай, копытце!'];
const SAY_JACK = ['Свинство!', 'Эй, это моё корыто!', 'Полиция! Угоняют!', 'Ну и хрюн с ней...', 'Я её только помыл!', 'Кредит не выплачен!'];
const SAY_FLEE = ['А-а-а!', 'Псих за рулём!', 'Разбегайся!', 'Хрю-у-у!'];
const SAY_PUNCHED = ['Ай!', 'За что?!', 'Мой пятачок!', 'Хрюк!', 'Полиция!', 'Больно же!'];
const SAY_ANGRY = ['Ах ты ж!', 'Ну держись, хрюндель!', 'Щас получишь!', 'Ты чё, бессмертный?', 'Иди сюда!'];
const SAY_KO = ['Хрр...', 'Мама, я в домике...', 'Зззз...', 'Пятачок... отвалился...'];
const SHIRTS = ['#e74c3c', '#3498db', '#2ecc71', '#9b59b6', '#f1c40f', '#1abc9c', '#e67e22', '#ecf0f1', '#34495e', '#ff6fa8', '#8d6e63'];
const SKINS = ['#f7a8b8', '#f4b6c2', '#eb9fb0', '#f9c0cb', '#e892a6', '#d8a090'];

function say(x, y, text, follow) {
  G.bubbles.push({ x, y, text, t: 2.2, o: follow || null });
  if (G.bubbles.length > 14) G.bubbles.shift();
}

class Ped {
  constructor(x, y) {
    this.x = x; this.y = y; this.a = rand(0, TAU); this.dir = randi(0, 3);
    this.speed = rand(32, 52); this.state = 'walk';
    this.shirt = pick(SHIRTS); this.skin = pick(SKINS);
    this.t = Math.random() * 10; this.vx = 0; this.vy = 0; this.spin = 0; this.downT = 0;
    this.flee = 0; this.fx = 0; this.fy = 0; this.tx = x; this.ty = y; this.off = rand(-14, 14);
    this.hat = Math.random() < 0.25 ? pick(['#222', '#c0392b', '#2c3e50', '#f5f5f5', '#d4a017']) : null;
    this.special = null; this.dead = false;
    this.hp = this.maxHp = randi(70, 110); this.hpShow = 0; this.ko = false;
    this.angry = 0; this.atkCd = 0; this.hitT = 0; this.punchT = 0;
  }
  sayIt(text) { say(this.x, this.y, text, this); }
}

function spawnPed(x, y) {
  if (G.peds.length > 90) return null;
  const p = new Ped(x, y);
  G.peds.push(p);
  return p;
}

function pedChoose(p) {
  const tx = Math.floor(p.x / T), ty = Math.floor(p.y / T);
  const here = World.type(tx, ty);
  const [fdx, fdy] = DIRV[p.dir];
  // переход дороги
  if (here !== TL.ROAD && World.type(tx + fdx, ty + fdy) === TL.ROAD && Math.random() < 0.22) {
    for (let k = 2; k <= 4; k++) {
      const t = World.type(tx + fdx * k, ty + fdy * k);
      if (t === TL.ROAD) continue;
      if (PED_OK[t]) { p.tx = (tx + fdx * k + 0.5) * T + (fdy ? p.off : 0); p.ty = (ty + fdy * k + 0.5) * T + (fdx ? p.off : 0); return; }
      break;
    }
  }
  const opts = [];
  for (let d = 0; d < 4; d++) {
    const t = World.type(tx + DIRV[d][0], ty + DIRV[d][1]);
    if (PED_OK[t] || (here === TL.ROAD && t === TL.ROAD)) opts.push(d);
  }
  let d;
  if (opts.includes(p.dir) && Math.random() < 0.78) d = p.dir;
  else {
    const nr = opts.filter(o => o !== (p.dir + 2) % 4);
    d = nr.length ? pick(nr) : opts.length ? opts[0] : (p.dir + 2) % 4;
  }
  p.dir = d;
  const [dx, dy] = DIRV[d];
  p.tx = (tx + dx + 0.5) * T + (dy ? p.off : 0);
  p.ty = (ty + dy + 0.5) * T + (dx ? p.off : 0);
}

function moveBody(o, dx, dy, r) {
  if (!World.solid(o.x + dx + Math.sign(dx) * r, o.y) && !World.solid(o.x + dx, o.y + r * 0.7) && !World.solid(o.x + dx, o.y - r * 0.7)) o.x += dx;
  else if (o.vx !== undefined) o.vx *= -0.3;
  if (!World.solid(o.x, o.y + dy + Math.sign(dy) * r) && !World.solid(o.x + r * 0.7, o.y + dy) && !World.solid(o.x - r * 0.7, o.y + dy)) o.y += dy;
  else if (o.vy !== undefined) o.vy *= -0.3;
}

function updatePed(p, dt) {
  p.t += dt;
  if (p.state === 'down') {
    moveBody(p, p.vx * dt, p.vy * dt, 7);
    const f = Math.exp(-dt * 3.5); p.vx *= f; p.vy *= f;
    p.a += p.spin * dt; p.spin *= f;
    p.downT -= dt;
    if (p.downT <= 0) {
      if (p.ko) { p.dead = true; if (p.cop) p.cop.copOut = null; return; }   // нокаутированный тихо уползает домой
      p.state = 'flee'; p.flee = 2; p.fx = rand(-1, 1); p.fy = rand(-1, 1);
    }
    return;
  }
  if (p.cop) { updateCop(p, dt); return; }
  if (p.hpShow > 0) p.hpShow -= dt;
  if (p.atkCd > 0) p.atkCd -= dt;
  if (p.punchT > 0) p.punchT -= dt;
  if (p.hitT > 0) {   // отлетает после удара
    p.hitT -= dt;
    moveBody(p, p.vx * dt, p.vy * dt, 7);
    const f = Math.exp(-dt * 8); p.vx *= f; p.vy *= f;
    return;
  }
  if (p.angry > 0) { pedFight(p, dt); return; }
  if (p.special === 'wait') { p.a += Math.sin(p.t * 3) * dt; return; }
  // реакция на лихача
  if (P.car && p.state === 'walk') {
    const c = P.car;
    if (c.speed > 200 && d2(c.x, c.y, p.x, p.y) < 120 * 120) {
      p.state = 'flee'; p.flee = 2.2; p.fx = p.x - c.x; p.fy = p.y - c.y;
      if (Math.random() < 0.25) p.sayIt(pick(SAY_FLEE));
    }
  }
  if (p.state === 'flee') {
    p.flee -= dt;
    const l = Math.hypot(p.fx, p.fy) || 1;
    const s = 135 * dt, ox = p.x, oy = p.y;
    moveBody(p, p.fx / l * s, p.fy / l * s, 7);
    if (Math.abs(p.x - ox) + Math.abs(p.y - oy) < s * 0.3) { const a = rand(0, TAU); p.fx = Math.cos(a); p.fy = Math.sin(a); }
    p.a = Math.atan2(p.fy, p.fx);
    if (p.flee <= 0) {
      p.state = 'walk';
      p.tx = (Math.floor(p.x / T) + 0.5) * T; p.ty = (Math.floor(p.y / T) + 0.5) * T;
      if (World.solid(p.tx, p.ty)) { p.tx = p.x; p.ty = p.y; }
    }
    return;
  }
  const dx = p.tx - p.x, dy = p.ty - p.y, dd = Math.hypot(dx, dy);
  if (dd < 3) { pedChoose(p); return; }
  const s = Math.min(dd, p.speed * dt);
  p.x += dx / dd * s; p.y += dy / dd * s;
  p.a = Math.atan2(dy, dx);
}

function knockPed(p, vx, vy, byCar) {
  if (p.state === 'down') { p.vx += vx * 0.3; p.vy += vy * 0.3; return; }
  const dmg = clamp(Math.hypot(vx, vy) * 0.28, 20, 120);
  p.hp -= dmg; p.hpShow = 3; p.angry = 0;
  p.state = 'down'; p.downT = rand(2.5, 4); p.vx = vx + rand(-40, 40); p.vy = vy + rand(-40, 40); p.spin = rand(-14, 14);
  p.special = null;
  if (p.hp <= 0) setKO(p);
  if (isOnScreen(p.x, p.y, 0)) Sfx.oink();
  if (Math.random() < 0.6) p.sayIt(pick(SAY_HIT));
  if (p.cop && byCar && byCar === P.car) { Police.crime(1.5, 2, 'Сбил полицейского!'); p.sayIt(pick(['Офицер ранен!', 'Нападение на ППС!'])); }
  else if (byCar && byCar === P.car) {
    Ach.add('peds');
    const nearCop = G.cars.some(k => k.driver === 'police' && d2(k.x, k.y, p.x, p.y) < 450 * 450);
    Police.crime(nearCop ? 0.9 : 0.45, 1, nearCop ? 'ППС всё видела!' : null);
    if (Math.random() < 0.45) {
      const m = randi(5, 40); P.money += m; FX.cash(p.x, p.y); FX.text(p.x, p.y - 20, '+' + fmtMoney(m)); Sfx.cash();
    }
  }
}

function setKO(p) {
  p.hp = 0; p.ko = true; p.state = 'down'; p.downT = rand(9, 12); p.angry = 0;
  if (Math.random() < 0.7) say(p.x, p.y, pick(SAY_KO), p);
}

function nearCopTo(x, y) { return G.cars.some(k => k.driver === 'police' && k.state === 'ok' && d2(k.x, k.y, x, y) < 450 * 450); }

// Удар игрока кулаком (или оружием ближнего боя: чесалка)
function playerPunch(mw) {
  if (P.punchCd > 0 || P.stun > 0 || P.car || G.over) return;
  P.punchCd = mw ? mw.cd : 0.38; P.punchT = mw ? 0.25 : 0.18;
  const reach = mw ? mw.reach : 38;
  const fx = Math.cos(P.a), fy = Math.sin(P.a);
  let best = null, bd = 1e9;
  for (const p of G.peds) {
    if (p.state === 'down' || p.dead) continue;
    const dx = p.x - P.x, dy = p.y - P.y, d = Math.hypot(dx, dy);
    if (d > reach || d < 0.01) continue;
    if ((dx * fx + dy * fy) / d < 0.35) continue;   // только тех, кто впереди
    if (d < bd) { bd = d; best = p; }
  }
  if (!best) { if (!Net.punch(fx, fy, mw)) Sfx.tone(mw ? 180 : 260, 0.08, 'triangle', 0.04, 140); return; }
  if (mw) { hitPed(best, mw.dmg, fx * 300, fy * 300, true, { scratch: true }); return; }
  hitPed(best, randi(22, 34), fx * 230, fy * 230, true);
}

// Урон пешеходу кулаком (от игрока или от другой свинки)
// opts: { silent — без розыска (глушитель), water — водяной пистолет }
function hitPed(p, dmg, vx, vy, byPlayer, opts = {}) {
  p.hp -= dmg; p.hpShow = 3; p.special = null;
  if (opts.water) { FX.text(p.x, p.y - 22, pick(['ПЛЮХ!', 'БРЫЗЬ!', 'ХЛЮП!']), '#7fd4ff'); Sfx.noise(0.06, 0.12, 2000, 'highpass'); }
  else if (opts.stun) { FX.text(p.x, p.y - 22, 'БЗЗТ!', '#ffe14d'); FX.sparks(p.x, p.y, 6); }
  else if (opts.scratch) { FX.text(p.x, p.y - 22, pick(['ЧЕСЬ!', 'ШКРЯБ!', 'ХРЯСЬ!']), '#ffb347'); Sfx.noise(0.1, 0.4, 1400); Sfx.tone(110, 0.12, 'square', 0.07, 60); }
  else { FX.text(p.x, p.y - 22, pick(['БАЦ!', 'ХРЯСЬ!', 'БУМ!', 'ПЫЩ!']), '#ffe14d'); Sfx.noise(0.07, 0.35, 900); Sfx.tone(140, 0.1, 'square', 0.06, 70); }
  if (byPlayer && !opts.water) G.cam.shake = Math.max(G.cam.shake, 3);
  if (p.cop) {   // драка с ППС: звёзды всегда, глушитель не спасает
    if (byPlayer) Police.crime(p.hp <= 0 ? 1.5 : opts.water ? 0.25 : 0.7, 2, p.hp <= 0 ? 'Полицейский в нокауте!' : 'Нападение на ППС!');
    if (p.hp <= 0) { p.vx = vx * 1.4; p.vy = vy * 1.4; p.spin = rand(-10, 10); setKO(p); Sfx.oink(); if (byPlayer) Ach.add('kos'); return; }
    if (opts.stun) { p.state = 'down'; p.downT = STUN_PED * 0.6; p.vx = vx * 0.3; p.vy = vy * 0.3; p.spin = rand(-4, 4); return; }
    p.vx = vx * 0.5; p.vy = vy * 0.5; p.hitT = 0.15;
    if (Math.random() < 0.3) p.sayIt(pick(['Сопротивление при аресте!', 'Ах ты ж!', 'Вызываю подкрепление!', 'Это статья!']));
    return;
  }
  const cop = byPlayer && !opts.silent && nearCopTo(p.x, p.y);
  if (opts.silent) byPlayer = byPlayer && 'quiet';
  if (p.hp <= 0) {
    p.vx = vx * 1.4; p.vy = vy * 1.4; p.spin = rand(-10, 10);
    setKO(p); Sfx.oink();
    if (byPlayer) Ach.add('kos');
    if (byPlayer) {
      const m = randi(10, 60); P.money += m; FX.cash(p.x, p.y); FX.text(p.x, p.y - 40, '+' + fmtMoney(m)); Sfx.cash();
      if (byPlayer !== 'quiet') Police.crime(cop ? 1 : 0.4, cop ? 1 : 0, cop ? 'Драка на глазах у ППС!' : null);
    }
    return;
  }
  if (opts.stun) {   // оглушён: лежит со звёздочками, потом встаёт и убегает
    p.state = 'down'; p.downT = STUN_PED; p.vx = vx * 0.3; p.vy = vy * 0.3; p.spin = rand(-4, 4); p.angry = 0;
    if (Math.random() < 0.6) p.sayIt(pick(['Бзз...', 'Искры из глаз!', 'Ой-ой-ой...']));
    if (byPlayer && byPlayer !== 'quiet') Police.crime(cop ? 0.6 : 0.15, cop ? 1 : 0, cop ? 'ППС видит драку!' : null);
    return;
  }
  p.vx = vx; p.vy = vy; p.hitT = 0.25; p.state = 'walk';
  if (byPlayer) {
    if (byPlayer !== 'quiet') Police.crime(cop ? 0.6 : 0.12, cop ? 1 : 0, cop ? 'ППС видит драку!' : null);
    if (p.angry > 0 || Math.random() < (opts.water ? 0.2 : 0.35)) { p.angry = 9; if (Math.random() < 0.7) p.sayIt(pick(opts.water ? ['Я мокрый!', 'Ну всё, хрюндель!', 'Мой пиджак!'] : SAY_ANGRY)); }
    else { p.state = 'flee'; p.flee = 3; p.fx = vx; p.fy = vy; if (Math.random() < 0.7) p.sayIt(pick(opts.water ? ['Фу, мокро!', 'Я только высох!', 'Хрю-у!'] : SAY_PUNCHED)); }
  }
}

// Разозлённая свинка лезет в драку
function pedFight(p, dt) {
  p.angry -= dt;
  if (P.car || G.over || G.state !== 'play') { p.angry = 0; p.state = 'flee'; p.flee = 2; p.fx = p.x - P.x; p.fy = p.y - P.y; return; }
  const dx = P.x - p.x, dy = P.y - p.y, d = Math.hypot(dx, dy) || 1;
  p.a = Math.atan2(dy, dx);
  if (d > 600) { p.angry = 0; return; }
  if (d > 24) moveBody(p, dx / d * 115 * dt, dy / d * 115 * dt, 7);
  else if (p.atkCd <= 0) {
    p.atkCd = rand(0.7, 1.1); p.punchT = 0.18;
    if (P.stun <= 0) {
      takeHit(randi(5, 9));
      P.vx = dx / d * 160; P.vy = dy / d * 160; P.stun = 0.15;
      FX.text(P.x, P.y - 22, pick(['ТЫЦ!', 'БАЦ!']), '#ff8a8a'); Sfx.noise(0.07, 0.3, 700);
      G.cam.shake = Math.max(G.cam.shake, 2.5);
      if (P.hp <= 0) { P.hp = 0; Game.wasted('Тебя отпинали свинки'); }
    }
  }
}

function drawHpBar(g, p) {
  if (p.hpShow <= 0 || p.ko) return;
  g.save(); g.translate(p.x, p.y); if (G.cam.rot) g.rotate(-G.cam.rot);
  g.globalAlpha = Math.min(1, p.hpShow * 2);
  const w = 26, k = clamp(p.hp / p.maxHp, 0, 1);
  g.fillStyle = 'rgba(0,0,0,0.7)'; g.fillRect(-w / 2 - 1, -24, w + 2, 6);
  g.fillStyle = k > 0.5 ? '#5fd36a' : k > 0.25 ? '#ffb020' : '#ff4040'; g.fillRect(-w / 2, -23, w * k, 4);
  if (p.angry > 0) { g.font = `bold 13px ${FONT}`; g.textAlign = 'center'; outlined(g, '💢', 0, -28, '#ff4040', '#000', 2); }
  g.restore();
}

// урон игроку: бронежилет забирает на себя 75% каждого удара, пока не кончится
function takeHit(dmg) {
  if (P.armor > 0) { const a = Math.min(P.armor, dmg * 0.75); P.armor -= a; dmg -= a; if (P.armor <= 0.5) { P.armor = 0; HUD.say('Бронежилет развалился!', '#7fb2ff', 2); } }
  P.hp -= dmg; P.hurtT = 0;
}

function hurtPlayer(dmg, vx, vy) {
  if (G.over) return;
  takeHit(dmg); P.stun = 1.1; P.vx = vx; P.vy = vy; P.hurtT = 0;
  Sfx.oink();
  if (P.hp <= 0) { P.hp = 0; Game.wasted('Тебя переехали'); }
}

// Столкновение «тело — машина» (пешеходы и игрок пешком)
function bodyVsCars(b, isPlayer) {
  for (const c of G.cars) {
    const dx = b.x - c.x, dy = b.y - c.y, R = c.m.l / 2 + 12;
    if (dx * dx + dy * dy > R * R) continue;
    const ca = Math.cos(c.a), sa = Math.sin(c.a);
    const lx = dx * ca + dy * sa, ly = -dx * sa + dy * ca, hl = c.m.l / 2 + 7, hw = c.m.w / 2 + 7;
    if (Math.abs(lx) >= hl || Math.abs(ly) >= hw) continue;
    const sp = c.speed;
    if (sp > 75 && c.state !== 'wreck') {
      if (isPlayer) { if (P.stun <= 0) hurtPlayer(sp * (c.driver === 'police' ? 0.04 : 0.09), c.vx * 0.8, c.vy * 0.8); }
      else if (b.state !== 'down') knockPed(b, c.vx * 0.85, c.vy * 0.85, c);
    }
    const px = hl - Math.abs(lx), py = hw - Math.abs(ly);
    let nlx = 0, nly = 0;
    if (px < py) nlx = Math.sign(lx || 1) * px; else nly = Math.sign(ly || 1) * py;
    const wx = nlx * ca - nly * sa, wy = nlx * sa + nly * ca;
    if (!World.solid(b.x + wx, b.y + wy)) { b.x += wx; b.y += wy; }
  }
}

// ---------- Отрисовка ----------
function drawPig(g, x, y, a, shirt, skin, opts = {}) {
  g.save(); g.translate(x, y); g.rotate(a);
  const s = opts.scale || 1.3; g.scale(s, s);
  if (opts.down) {
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(2, 3, 13, 8, 0, 0, TAU); g.fill();
    g.fillStyle = shirt; g.beginPath(); g.ellipse(-3, 0, 10, 7, 0, 0, TAU); g.fill();
    g.fillStyle = skin; g.beginPath(); g.arc(8, 0, 6, 0, TAU); g.fill();
    g.fillStyle = skin; g.fillRect(-14, -6, 5, 3); g.fillRect(-14, 3, 5, 3);
    g.fillStyle = shade(skin.length === 7 ? skin : '#f7a8b8', -0.2); g.beginPath(); g.ellipse(13, 0, 2.5, 3.5, 0, 0, TAU); g.fill();
    g.restore(); return;
  }
  const bob = opts.walk ? Math.sin(opts.walk * 12) * 1.2 : 0;
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(2, 3, 9, 10, 0, 0, TAU); g.fill();
  // руки/копытца
  g.fillStyle = skin;
  if (opts.punch) { g.fillStyle = shade(skin, -0.05); g.fillRect(2, -8, 11, 4); g.fillStyle = skin; g.beginPath(); g.arc(14, -6, 3.6, 0, TAU); g.fill(); }
  else { g.beginPath(); g.arc(1 + bob, -9, 3, 0, TAU); g.fill(); }
  g.beginPath(); g.arc(1 - bob, 9, 3, 0, TAU); g.fill();
  // плечи
  g.fillStyle = shirt; g.beginPath(); g.ellipse(-1, 0, 6, 9, 0, 0, TAU); g.fill();
  if (opts.chain) { g.strokeStyle = '#ffd54a'; g.lineWidth = 1.5; g.beginPath(); g.arc(1, 0, 6, -1.2, 1.2); g.stroke(); }
  // голова
  g.fillStyle = skin; g.beginPath(); g.arc(1, 0, 6, 0, TAU); g.fill();
  // уши
  g.fillStyle = shade(skin, -0.12);
  g.beginPath(); g.moveTo(-2, -4); g.lineTo(-6, -8); g.lineTo(1, -6); g.fill();
  g.beginPath(); g.moveTo(-2, 4); g.lineTo(-6, 8); g.lineTo(1, 6); g.fill();
  if (opts.hat) { g.fillStyle = opts.hat; g.beginPath(); g.arc(0, 0, 4.5, 0, TAU); g.fill(); }
  if (opts.shades) { g.fillStyle = '#111'; g.fillRect(3, -4, 2.5, 8); }
  // пятачок
  g.fillStyle = shade(skin, -0.2); g.beginPath(); g.ellipse(7.5, 0, 2.2, 3.2, 0, 0, TAU); g.fill();
  g.fillStyle = '#7a3a4a'; g.fillRect(7.5, -1.6, 1, 1); g.fillRect(7.5, 0.8, 1, 1);
  g.restore();
}

function drawPed(g, p) {
  if (p.state === 'down') {
    if (p.ko && p.downT < 1) g.globalAlpha = Math.max(0, p.downT);
    drawPig(g, p.x, p.y, p.a, p.shirt, p.skin, { down: true });
    g.globalAlpha = 1;
    if (p.vx * p.vx + p.vy * p.vy < 400) {
      g.fillStyle = '#ffe14d';
      for (let k = 0; k < 3; k++) {
        const a = G.time * 4 + k * TAU / 3;
        g.beginPath(); g.arc(p.x + Math.cos(a) * 10, p.y - 12 + Math.sin(a) * 4, 2, 0, TAU); g.fill();
      }
    }
    return;
  }
  drawPig(g, p.x, p.y, p.a, p.shirt, p.skin, { walk: p.state !== 'idle' ? p.t * (p.state === 'flee' || p.angry > 0 ? 1.8 : 1) : 0, hat: p.hat, punch: p.punchT > 0 && !p.cop });
  if (p.cop) {   // рогатка в копытце и жетон
    g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.scale(1.3, 1.3);
    g.strokeStyle = '#7a4a22'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(6, -6); g.lineTo(10, -6); g.moveTo(10, -6); g.lineTo(13, -9); g.moveTo(10, -6); g.lineTo(13, -3); g.stroke();
    g.fillStyle = '#ffd54a'; g.beginPath(); g.arc(-2, 3, 1.6, 0, TAU); g.fill();
    g.restore();
  }
  drawHpBar(g, p);
  if (p.special === 'wait') {
    const k = Math.sin(G.time * 8) > 0;
    g.font = `bold 14px ${FONT}`; g.textAlign = 'center'; outlined(g, k ? '✋' : 'Такси!', p.x, p.y - 18, '#ffd23f', '#000', 3);
  }
}

function drawPlayerFoot(g) {
  if (P.stun > 0) drawPig(g, P.x, P.y, P.a + G.time * 10, '#1b1b1b', '#ffb3c6', { down: true });
  else { drawPig(g, P.x, P.y, P.a, '#1b1b1b', '#ffb3c6', { walk: P.walkT, chain: true, shades: true, hat: '#c9a227', punch: P.punchT > 0 && Weapons.cur() === 'fist' }); Weapons.drawHeld(g); }
}

function drawBubbles(g) {
  g.font = `bold 12px ${FONT}`; g.textAlign = 'center';
  for (const b of G.bubbles) {
    const x = b.o ? b.o.x : b.x, y = (b.o ? b.o.y : b.y) - 26;
    const w = g.measureText(b.text).width + 12;
    g.save(); g.translate(x, y + 26); if (G.cam.rot) g.rotate(-G.cam.rot); g.translate(-x, -y - 26);
    g.globalAlpha = Math.min(1, b.t * 2);
    g.fillStyle = '#fff'; rrect(g, x - w / 2, y - 14, w, 18, 6); g.fill();
    g.beginPath(); g.moveTo(x - 4, y + 4); g.lineTo(x + 4, y + 4); g.lineTo(x, y + 9); g.fill();
    g.fillStyle = '#222'; g.fillText(b.text, x, y);
    g.globalAlpha = 1; g.restore();
  }
}
