'use strict';
// ---------- Мини-игра «Хрю-Прыг» на телефоне племяша ----------
// Поросёнок бежит сам, касание / пробел — прыжок. Вилки и бока ящиков — смерть, на ящики можно запрыгивать,
// грибы-батуты подбрасывают выше, в ямы с грязью падать нельзя.
const HJ = {
  SPEED: 7, GRAV: 48, JUMP: 14, PAD: 19.5, SIZE: 0.8, DT: 1 / 120,

  level: null, END: 0,

  build() {
    const L = [];
    const S = x => L.push({ t: 's', x, y: 0 });          // вилка на земле
    const SB = (x, y) => L.push({ t: 's', x, y });        // вилка на ящике
    const B = (x, w, h) => L.push({ t: 'b', x, w, h });   // ящик-столбик
    const Pd = x => L.push({ t: 'p', x });                 // гриб-батут
    const G = (x, w) => L.push({ t: 'g', x, w });          // яма с грязью
    // 1. разминка
    S(14); S(22); S(30); S(31); S(40); S(48); S(49);
    // 2. ящики
    B(58, 3, 1); S(66); B(68, 4, 1); SB(70, 1); B(78, 3, 1); B(84, 3, 1); S(90); S(91);
    // 3. ямы
    G(94, 2); G(101, 3); S(108); G(113, 3);
    // 4. батуты
    Pd(122); S(124); S(125); S(126); S(127); Pd(134); G(136, 5);
    // 5. лестница
    B(145, 3, 1); B(150, 3, 2); B(155, 3, 1);
    // 6. финальный рывок
    S(161); B(167, 5, 1); SB(170.5, 1); S(177); S(178); G(182, 3); S(189); Pd(195); S(197); S(198); S(199);
    B(205, 3, 1); S(211); S(212); S(219);
    this.level = L; this.END = 228;
  },

  fresh() { return { x: 0, y: 0, vy: 0, ground: true, dead: false, won: false, jumped: false }; },

  floorAt(x0, x1) {   // есть ли земля под игроком (не яма)
    for (const o of this.level) if (o.t === 'g' && x0 >= o.x - 0.05 && x1 <= o.x + o.w + 0.05) return false;
    return true;
  },

  // один шаг физики — чистая функция (её же гоняет тест-бот)
  step(s, dt, jump) {
    if (s.dead || s.won) return s;
    const W = this.SIZE;
    if (jump && s.ground) { s.vy = this.JUMP; s.ground = false; s.jumped = true; }
    const prevY = s.y;
    s.vy -= this.GRAV * dt; s.y += s.vy * dt; s.x += this.SPEED * dt;
    const x0 = s.x, x1 = s.x + W;
    // опора: земля или верх ящика
    let support = this.floorAt(x0 + 0.2, x1 - 0.2) ? 0 : -99;
    for (const o of this.level) {
      if (o.t !== 'b' || x1 <= o.x + 0.05 || x0 >= o.x + o.w - 0.05) continue;
      if (prevY >= o.h - 0.05) support = Math.max(support, o.h);
      else if (s.y < o.h - 0.1) { s.dead = true; return s; }     // в бок ящика
    }
    if (s.vy <= 0 && s.y <= support) { s.y = support; s.vy = 0; s.ground = true; }
    else if (s.y > support + 0.001) s.ground = false;
    for (const o of this.level) {
      if (o.t === 's' && x1 > o.x + 0.3 && x0 < o.x + 0.7 && s.y < o.y + 0.55 && s.y + W > o.y) { s.dead = true; return s; }
      if (o.t === 'p' && s.ground && s.y < 0.05 && x1 > o.x + 0.1 && x0 < o.x + 0.9) { s.vy = this.PAD; s.ground = false; }
    }
    if (s.y < -1.2) { s.dead = true; return s; }
    if (s.x >= this.END) s.won = true;
    return s;
  },

  // ---------- игровая обвязка ----------
  open(onWin, onQuit) {
    if (!this.level) this.build();
    this.onWin = onWin; this.onQuit = onQuit;
    this.attempts = 0; this.best = 0; this.held = false; this.prevState = G.state;
    G.state = 'minigame';
    this.restart();
    for (const k in Keys) Keys[k] = false;
  },

  restart() { this.s = this.fresh(); this.attempts++; this.deadT = 0; this.winT = 0; this.acc = 0; this.beat = 0; this.parts = []; this.rot = 0; },

  close(won) {
    G.state = 'play';
    const cb = won ? this.onWin : this.onQuit;
    this.onWin = this.onQuit = null;
    cb && cb();
  },

  exitRect() { const r = Math.max(22, Math.min(W, H) * 0.06); return { x: W - r * 2.6, y: r * 0.5, w: r * 2.1, h: r * 1.3 }; },

  pointer(x, y, down) {
    const e = this.exitRect();
    if (down && x > e.x && x < e.x + e.w && y > e.y && y < e.y + e.h) { this.close(false); return; }
    this.held = down;
  },

  update(dt) {
    if (hit('Escape', 'Backspace')) { this.close(false); return; }
    const jump = this.held || down('Space', 'ArrowUp', 'KeyW', 'Enter', 'NumpadEnter');
    const s = this.s;
    if (s.won) { this.winT += dt; if (this.winT > 2.2) this.close(true); return; }
    if (s.dead) { this.deadT += dt; this.updParts(dt); if (this.deadT > 0.9) this.restart(); return; }
    this.acc += dt;
    while (this.acc >= this.DT) {
      this.acc -= this.DT;
      const wasGround = s.ground;
      this.step(s, this.DT, jump);
      if (s.jumped) { s.jumped = false; Sfx.tone(520, 0.08, 'square', 0.04, 780); }
      if (!wasGround && s.ground) this.rot = 0;
      if (s.dead) {
        Sfx.oink(); Sfx.noise(0.2, 0.25, 600);
        for (let i = 0; i < 18; i++) { const a = rand(0, TAU), v = rand(2, 7); this.parts.push({ x: s.x + 0.4, y: s.y + 0.4, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0.8 }); }
        break;
      }
      if (s.won) { Sfx.jingle(true); break; }
    }
    if (!s.ground) this.rot += dt * 7;
    this.best = Math.max(this.best, Math.min(100, Math.floor(s.x / this.END * 100)));
    // ритм
    this.beat += dt;
    if (this.beat > 0.5) { this.beat -= 0.5; Sfx.tone(70, 0.12, 'sine', 0.08, 40); }
    this.updParts(dt);
  },

  updParts(dt) { for (const p of this.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= 20 * dt; p.t -= dt; } this.parts = this.parts.filter(p => p.t > 0); },

  draw(g) {
    const s = this.s, u = Math.max(24, H / 9);       // пикселей в «клетке»
    const camX = s.x - (W * 0.3) / u, gy = H * 0.78;  // уровень земли на экране
    const X = x => (x - camX) * u, Y = y => gy - y * u;
    // небо и фон
    const sky = g.createLinearGradient(0, 0, 0, gy);
    sky.addColorStop(0, '#ffb3d1'); sky.addColorStop(1, '#ffe0a3');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(W * 0.82, H * 0.2, u * 1.1, 0, TAU); g.fill();
    for (let i = 0; i < 6; i++) {   // облака
      const cx = ((i * 9 - camX * 0.2) % 54 + 54) % 54 * u * 0.6 - u * 2, cy = H * (0.12 + (i % 3) * 0.09);
      g.fillStyle = 'rgba(255,255,255,0.8)';
      g.beginPath(); g.arc(cx, cy, u * 0.6, 0, TAU); g.arc(cx + u * 0.6, cy - u * 0.2, u * 0.7, 0, TAU); g.arc(cx + u * 1.3, cy, u * 0.55, 0, TAU); g.fill();
    }
    for (let i = -1; i < 8; i++) {  // холмы
      const hx = i * u * 6 - ((camX * 0.5 * u) % (u * 6));
      g.fillStyle = '#9fd47a'; g.beginPath(); g.ellipse(hx, gy, u * 4, u * 2.2, 0, Math.PI, 0); g.fill();
    }
    // земля и ямы
    g.fillStyle = '#7a4a2a'; g.fillRect(0, gy, W, H - gy);
    g.fillStyle = '#5fbf3f'; g.fillRect(0, gy, W, u * 0.25);
    for (const o of this.level) if (o.t === 'g') {
      const x0 = X(o.x), x1 = X(o.x + o.w);
      if (x1 < 0 || x0 > W) continue;
      g.fillStyle = '#4a2e1a'; g.fillRect(x0, gy, x1 - x0, H - gy);
      g.fillStyle = '#6b4226'; g.fillRect(x0, gy + u * 0.5, x1 - x0, H - gy);
      g.fillStyle = 'rgba(255,255,255,0.25)'; for (let k = 0; k < o.w; k++) { g.beginPath(); g.ellipse(x0 + (k + 0.5) * u, gy + u * 0.6, u * 0.2, u * 0.06, 0, 0, TAU); g.fill(); }
    }
    // финиш
    const fx = X(this.END);
    if (fx < W + u) for (let r = 0; r < 8; r++) for (let c = 0; c < 2; c++) { g.fillStyle = (r + c) % 2 ? '#111' : '#fff'; g.fillRect(fx + c * u * 0.3, gy - (r + 1) * u * 0.4, u * 0.3, u * 0.4); }
    // препятствия
    for (const o of this.level) {
      const x = X(o.x);
      if (x < -u * 5 || x > W + u) continue;
      if (o.t === 'b') {
        for (let k = 0; k < o.h; k++) for (let j = 0; j < o.w; j++) {
          const bx = X(o.x + j), by = Y(k + 1);
          g.fillStyle = '#d9913f'; g.fillRect(bx + 1, by + 1, u - 2, u - 2);
          g.strokeStyle = '#8a5520'; g.lineWidth = Math.max(2, u * 0.08); g.strokeRect(bx + 2, by + 2, u - 4, u - 4);
          g.beginPath(); g.moveTo(bx + 4, by + 4); g.lineTo(bx + u - 4, by + u - 4); g.moveTo(bx + u - 4, by + 4); g.lineTo(bx + 4, by + u - 4); g.stroke();
        }
      } else if (o.t === 's') {   // вилка зубьями вверх
        const bx = X(o.x), by = Y(o.y);
        g.fillStyle = '#c8ccd4'; g.strokeStyle = '#6b7280'; g.lineWidth = 2;
        g.fillRect(bx + u * 0.15, by - u * 0.18, u * 0.7, u * 0.18);
        for (const k of [0.2, 0.45, 0.7]) { g.beginPath(); g.moveTo(bx + u * k, by - u * 0.18); g.lineTo(bx + u * (k + 0.05), by - u * 0.85); g.lineTo(bx + u * (k + 0.1), by - u * 0.18); g.closePath(); g.fill(); g.stroke(); }
      } else if (o.t === 'p') {   // гриб-батут
        const bx = X(o.x), by = Y(0);
        g.fillStyle = '#f5f0e0'; g.fillRect(bx + u * 0.38, by - u * 0.35, u * 0.24, u * 0.35);
        g.fillStyle = '#ffd23f'; g.beginPath(); g.ellipse(bx + u * 0.5, by - u * 0.38, u * 0.45, u * 0.22, 0, Math.PI, 0); g.fill();
        g.fillStyle = '#fff'; g.beginPath(); g.arc(bx + u * 0.35, by - u * 0.45, u * 0.05, 0, TAU); g.arc(bx + u * 0.62, by - u * 0.47, u * 0.06, 0, TAU); g.fill();
      }
    }
    // поросёнок (сжимается при приземлении и кувыркается в прыжке)
    if (!s.dead) {
      const px = X(s.x) + this.SIZE * u / 2, py = Y(s.y) - this.SIZE * u / 2, r = this.SIZE * u / 2;
      g.save(); g.translate(px, py); g.rotate(s.ground ? 0 : Math.sin(this.rot) * 0.35);
      g.fillStyle = '#ffa3bf'; g.beginPath(); g.moveTo(-r * 0.6, -r * 0.7); g.lineTo(-r * 0.25, -r * 1.25); g.lineTo(0, -r * 0.7); g.fill();
      g.beginPath(); g.moveTo(r * 0.1, -r * 0.7); g.lineTo(r * 0.4, -r * 1.25); g.lineTo(r * 0.65, -r * 0.7); g.fill();
      g.fillStyle = '#ffb8cc'; g.beginPath(); g.ellipse(0, 0, r, r * 0.85, 0, 0, TAU); g.fill();
      g.fillStyle = '#ff8fb0'; g.beginPath(); g.ellipse(r * 0.55, r * 0.1, r * 0.32, r * 0.24, 0, 0, TAU); g.fill();
      g.fillStyle = '#7a2f45'; g.beginPath(); g.arc(r * 0.47, r * 0.1, r * 0.06, 0, TAU); g.arc(r * 0.65, r * 0.1, r * 0.06, 0, TAU); g.fill();
      g.fillStyle = '#222'; g.beginPath(); g.arc(r * 0.15, -r * 0.3, r * 0.1, 0, TAU); g.fill();
      g.strokeStyle = '#ff8fb0'; g.lineWidth = r * 0.12; g.beginPath(); g.arc(-r * 1.05, 0, r * 0.18, 0, Math.PI * 1.5); g.stroke();
      g.restore();
    }
    for (const p of this.parts) { g.fillStyle = `rgba(255,150,190,${p.t})`; g.beginPath(); g.arc(X(p.x), Y(p.y), u * 0.12, 0, TAU); g.fill(); }
    // интерфейс
    const pct = Math.min(100, Math.floor(s.x / this.END * 100));
    g.fillStyle = 'rgba(0,0,0,0.35)'; rrect(g, W * 0.25, 14, W * 0.5, 14, 7); g.fill();
    g.fillStyle = '#7CFF6B'; rrect(g, W * 0.25, 14, Math.max(14, W * 0.5 * pct / 100), 14, 7); g.fill();
    g.font = `${Math.round(u * 0.42)}px ${FONT}`; g.textAlign = 'center';
    outlined(g, `${pct}%`, W / 2, 50, '#fff', '#000', 4);
    g.textAlign = 'left'; g.font = `${Math.round(u * 0.38)}px ${FONT}`;
    outlined(g, `Хрю-Прыг · попытка ${this.attempts} · рекорд ${this.best}%`, 14, H - 16, '#fff', '#3a2010', 4);
    const e = this.exitRect();
    g.fillStyle = 'rgba(0,0,0,0.45)'; rrect(g, e.x, e.y, e.w, e.h, 10); g.fill();
    g.fillStyle = '#fff'; g.font = `${Math.round(e.h * 0.42)}px ${FONT}`; g.textAlign = 'center'; g.fillText('✕ Выйти', e.x + e.w / 2, e.y + e.h * 0.65);
    if (this.attempts === 1 && s.x < 9) {
      g.font = `${Math.round(u * 0.5)}px ${FONT}`;
      outlined(g, Touch.on ? 'Касайся экрана — прыжок!' : 'Пробел / ↑ — прыжок!', W / 2, H * 0.35, '#fff', '#7a2f45', 5);
    }
    if (s.won) {
      g.font = `${Math.round(u * 1.1)}px ${FONT}`;
      outlined(g, 'УРОВЕНЬ ПРОЙДЕН!', W / 2, H * 0.42, '#ffd54a', '#7a2f45', 8);
    }
  },
};
