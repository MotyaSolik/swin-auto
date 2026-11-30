'use strict';
// ---------- Оружие: рогатка, водяной пистолет, глушитель; магазин «Хрю-Ствол» ----------
const WEAPONS = {
  fist: { name: 'Кулаки', icon: '👊', price: 0 },
  sling: { name: 'Рогатка', icon: '🎯', price: 300, dmg: 20, cd: 0.55, speed: 720, range: 430, spread: 0.02 },
  water: { name: 'Водяной пистолет', icon: '🔫', price: 500, dmg: 5, cd: 0.09, speed: 520, range: 270, spread: 0.12 },
};
const SILENCER_PRICE = 800, SILENCER_MINUS = 10;
const WEAPON_ORDER = ['fist', 'sling', 'water'];

const Weapons = {
  cd: 0, shots: [],

  data() { if (!G.weapons) G.weapons = { owned: {}, silencer: false, cur: 'fist' }; return G.weapons; },
  cur() { const w = this.data(); return w.owned[w.cur] || w.cur === 'fist' ? w.cur : 'fist'; },
  silOn() { const w = this.data(); return w.silencer && !w.silencerOff; },
  silenced() { return this.silOn() && this.cur() !== 'fist'; },
  damage(id) { const base = WEAPONS[id].dmg; return this.silOn() ? Math.max(1, base - SILENCER_MINUS) : base; },
  label() { const id = this.cur(); return WEAPONS[id].icon + ' ' + WEAPONS[id].name + (this.silenced() ? ' 🔇' : ''); },

  cycle(dir = 1) {
    const w = this.data(), have = WEAPON_ORDER.filter(id => id === 'fist' || w.owned[id]);
    const i = have.indexOf(this.cur());
    w.cur = have[(i + dir + have.length) % have.length];
    HUD.toast(this.label()); Sfx.click();
  },
  select(id) { const w = this.data(); if (id === 'fist' || w.owned[id]) { w.cur = id; HUD.toast(this.label()); Sfx.click(); } },

  // атака текущим оружием (кнопка УДАР / Q)
  attack() {
    const id = this.cur();
    if (id === 'fist') { playerPunch(); return; }
    if (this.cd > 0 || P.stun > 0 || P.car || G.over) return;
    const W2 = WEAPONS[id];
    this.cd = W2.cd;
    // автоприцел: ближайшая цель в конусе ±35° перед свинкой
    let ang = P.a, best = null, bd = 1e9;
    const consider = (x, y, ref) => {
      const dx = x - P.x, dy = y - P.y, d = Math.hypot(dx, dy);
      if (d < 10 || d > W2.range) return;
      if (Math.abs(angDiff(P.a, Math.atan2(dy, dx))) > 0.6) return;
      if (d < bd && World.los(P.x, P.y, x, y)) { bd = d; best = { x, y, ref }; }
    };
    for (const p of G.peds) if (p.state !== 'down' && !p.dead) consider(p.x, p.y, p);
    for (const pid in Net.players) { const np = Net.players[pid]; if (!np.car) consider(np.rx, np.ry, pid); }
    if (best) { ang = Math.atan2(best.y - P.y, best.x - P.x); P.a = ang; }
    ang += rand(-W2.spread, W2.spread);
    const sil = this.silenced();
    this.shots.push({ x: P.x + Math.cos(ang) * 12, y: P.y + Math.sin(ang) * 12, vx: Math.cos(ang) * W2.speed, vy: Math.sin(ang) * W2.speed,
      life: W2.range / W2.speed, id, dmg: this.damage(id), sil });
    P.punchT = 0.12;
    if (id === 'sling') { if (sil) Sfx.tone(300, 0.05, 'sine', 0.02); else { Sfx.tone(700, 0.06, 'triangle', 0.05, 220); this.alarm(); } }
    else Sfx.noise(0.05, sil ? 0.04 : 0.1, 2400, 'highpass');
  },

  // громкий выстрел пугает прохожих рядом
  alarm() {
    for (const p of G.peds) if (p.state === 'walk' && !p.angry && d2(p.x, p.y, P.x, P.y) < 170 * 170 && Math.random() < 0.5) {
      p.state = 'flee'; p.flee = 2; p.fx = p.x - P.x; p.fy = p.y - P.y;
    }
  },

  update(dt) {
    if (this.cd > 0) this.cd -= dt;
    for (const s of this.shots) {
      s.life -= dt;
      const nx = s.x + s.vx * dt, ny = s.y + s.vy * dt;
      if (World.solid(nx, ny)) { s.life = 0; if (s.id === 'water') FX.add({ type: 'smoke', x: s.x, y: s.y, vx: 0, vy: 0, life: 0, max: 0.3, size: 4, grow: 10, c: 200 }); continue; }
      s.x = nx; s.y = ny;
      if (s.id === 'water' && Math.random() < 0.3) FX.add({ type: 'spark', x: s.x, y: s.y, vx: s.vx * 0.1, vy: s.vy * 0.1, life: 0, max: 0.15, size: 2 });
      // прохожие
      for (const p of G.peds) {
        if (p.state === 'down' || p.dead || d2(p.x, p.y, s.x, s.y) > 13 * 13) continue;
        const l = Math.hypot(s.vx, s.vy) || 1, push = s.id === 'water' ? 60 : 160;
        hitPed(p, s.dmg, s.vx / l * push, s.vy / l * push, true, { silent: s.sil, water: s.id === 'water' });
        s.life = 0; break;
      }
      if (s.life <= 0) continue;
      // игроки онлайн
      for (const pid in Net.players) {
        const np = Net.players[pid];
        if (np.car || d2(np.rx, np.ry, s.x, s.y) > 14 * 14) continue;
        Net.sendEvent(pid, 'shot', { dmg: s.dmg, w: s.id });
        FX.text(np.rx, np.ry - 22, s.id === 'water' ? 'ПЛЮХ!' : 'ЧПОК!', s.id === 'water' ? '#7fd4ff' : '#ffe14d');
        s.life = 0; break;
      }
      if (s.life <= 0) continue;
      // машины: камешек звякает, вода брызгает
      for (const c of G.cars) {
        if (d2(c.x, c.y, s.x, s.y) > (c.m.l / 2) * (c.m.l / 2)) continue;
        const ca = Math.cos(c.a), sa = Math.sin(c.a), dx = s.x - c.x, dy = s.y - c.y;
        if (Math.abs(dx * ca + dy * sa) < c.m.l / 2 && Math.abs(-dx * sa + dy * ca) < c.m.w / 2) {
          if (s.id === 'sling') { FX.sparks(s.x, s.y, 3); damageCar(c, 1); if (isOnScreen(s.x, s.y, 0)) Sfx.tone(1500, 0.04, 'square', 0.03); }
          s.life = 0; break;
        }
      }
    }
    this.shots = this.shots.filter(s => s.life > 0);
  },

  draw(g) {
    for (const s of this.shots) {
      if (s.id === 'sling') { g.fillStyle = '#8a8580'; g.beginPath(); g.arc(s.x, s.y, 3.5, 0, TAU); g.fill(); }
      else { g.fillStyle = 'rgba(110,190,255,0.85)'; g.beginPath(); g.ellipse(s.x, s.y, 4, 2.5, Math.atan2(s.vy, s.vx), 0, TAU); g.fill(); }
    }
  },

  // оружие в копытце игрока (рисуется поверх свинки)
  drawHeld(g) {
    const id = this.cur();
    if (id === 'fist' || P.car || P.stun > 0) return;
    g.save(); g.translate(P.x, P.y); g.rotate(P.a); g.scale(1.3, 1.3);
    if (id === 'sling') {
      g.strokeStyle = '#7a4a22'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(6, -6); g.lineTo(10, -6); g.moveTo(10, -6); g.lineTo(13, -9); g.moveTo(10, -6); g.lineTo(13, -3); g.stroke();
    } else {
      g.fillStyle = '#3fbf6a'; g.fillRect(6, -8, 9, 4); g.fillStyle = '#ffd23f'; g.fillRect(6, -6, 3, 4);
      if (this.silOn()) { g.fillStyle = '#222'; g.fillRect(14.5, -7.5, 4, 3); }
    }
    if (id === 'sling' && this.silOn()) { g.fillStyle = '#222'; g.fillRect(12, -7, 3, 2); }
    g.restore();
  },
};

// ---------- Магазин «Хрю-Ствол» ----------
const Shop = {
  place() { return World.places.gunshop; },
  near() { const p = this.place(); return !!p && near(p, 80) && !P.car; },
  open() { G.state = 'shop'; G.click = null; Menu.id = ''; Sfx.click(); },
  close() { G.state = 'play'; },
  buy(id, price) {
    if (P.money < price) return;
    P.money -= price; Sfx.cash();
    const w = Weapons.data();
    if (id === 'silencer') { w.silencer = true; HUD.big('ГЛУШИТЕЛЬ', `Тихо, но слабее: −${SILENCER_MINUS} к урону`, '#c0392b', 2.5); }
    else { w.owned[id] = true; w.cur = id; HUD.big(WEAPONS[id].name.toUpperCase(), `Урон ${WEAPONS[id].dmg}. Стреляй кнопкой УДАР`, '#c0392b', 2.5); }
    Save.save();
  },
  items() {
    const w = Weapons.data(), it = [];
    for (const id of ['sling', 'water']) {
      const W2 = WEAPONS[id];
      if (w.owned[id]) it.push({ label: `${W2.icon} ${W2.name} — куплено`, sub: `Урон ${Weapons.damage(id)}${w.silencer ? ' (с глушителем)' : ''} · нажми, чтобы взять в руки`, act: () => { Weapons.select(id); this.close(); } });
      else it.push({ label: `${W2.icon} ${W2.name} — ${fmtMoney(W2.price)}`, sub: id === 'sling' ? 'Урон 20 · медленно, но далеко' : 'Урон 5 · брызгает очень часто', disabled: P.money < W2.price, accent: true, act: () => this.buy(id, W2.price) });
    }
    if (w.silencer) {
      it.push({ label: `🔇 Глушитель — ${w.silencerOff ? 'снят' : 'надет'}`, sub: w.silencerOff ? 'Нажми, чтобы надеть' : 'Нажми, чтобы снять', act: () => { w.silencerOff = !w.silencerOff; } });
    } else {
      it.push({ label: `🔇 Глушитель — ${fmtMoney(SILENCER_PRICE)}`, sub: `Выстрелы тихие и без розыска, но урон −${SILENCER_MINUS}`, disabled: P.money < SILENCER_PRICE || !(w.owned.sling || w.owned.water), accent: true, act: () => this.buy('silencer', SILENCER_PRICE) });
    }
    it.push({ label: '‹ Уйти', act: () => this.close() });
    return it;
  },
  update() { if (hit('Escape', 'Backspace')) { this.close(); return; } Menu.run('shop', this.items(), this.menuY()); },
  menuY() { return clamp(H * 0.2, 60, 150); },
  draw(g) {
    g.fillStyle = 'rgba(20,6,6,0.8)'; g.fillRect(0, 0, W, H);
    const s = clamp(H / 700, 0.6, 1.2), y0 = this.menuY();
    g.textAlign = 'center'; g.font = `${Math.round(30 * s + 6)}px ${FONT}`;
    outlined(g, 'ХРЮ-СТВОЛ', W / 2, y0 - 14 * s, '#ff6b5a', '#000', 6);
    Menu.draw(g, this.items(), y0);
  },
};
