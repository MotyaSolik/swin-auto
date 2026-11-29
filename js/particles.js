'use strict';
// ---------- Частицы, следы шин, всплывающий текст ----------
const FX = {
  add(p) { if (G.parts.length < 900) G.parts.push(p); },

  smoke(x, y, dark = false) {
    this.add({ type: 'smoke', x, y, vx: rand(-12, 12), vy: rand(-12, 12), life: 0, max: rand(0.9, 1.6), size: rand(6, 10), grow: 14, c: dark ? 40 : 150 });
  },
  fire(x, y) {
    this.add({ type: 'fire', x: x + rand(-8, 8), y: y + rand(-8, 8), vx: rand(-15, 15), vy: rand(-15, 15), life: 0, max: rand(0.3, 0.6), size: rand(5, 10), grow: -6 });
  },
  sparks(x, y, n = 8) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), s = rand(80, 260);
      this.add({ type: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: rand(0.15, 0.4), size: 2 });
    }
  },
  explosion(x, y) {
    this.add({ type: 'ring', x, y, vx: 0, vy: 0, life: 0, max: 0.5, size: 10 });
    for (let i = 0; i < 26; i++) {
      const a = rand(0, TAU), s = rand(40, 240);
      this.add({ type: 'fire', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: rand(0.4, 0.9), size: rand(10, 20), grow: -10 });
    }
    for (let i = 0; i < 14; i++) this.smoke(x + rand(-20, 20), y + rand(-20, 20), true);
    for (let i = 0; i < 10; i++) {
      const a = rand(0, TAU), s = rand(120, 320);
      this.add({ type: 'debris', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: rand(0.6, 1.2), size: rand(3, 6), rot: rand(0, TAU) });
    }
  },
  text(x, y, txt, color = '#7CFF6B') {
    this.add({ type: 'text', x, y, vx: 0, vy: -40, life: 0, max: 1.4, txt, color });
  },
  cash(x, y) {
    for (let i = 0; i < 6; i++) {
      const a = rand(0, TAU), s = rand(30, 90);
      this.add({ type: 'bill', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: rand(0.6, 1.1), size: 5, rot: rand(0, TAU) });
    }
  },

  update(dt) {
    const ps = G.parts;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.life += dt;
      if (p.life >= p.max) { ps[i] = ps[ps.length - 1]; ps.pop(); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      const fr = p.type === 'text' ? 1 : Math.exp(-dt * 3);
      p.vx *= fr; p.vy *= fr;
      if (p.grow) p.size = Math.max(0.5, p.size + p.grow * dt);
      if (p.rot !== undefined) p.rot += dt * 8;
    }
  },

  draw(g, top) {
    for (const p of G.parts) {
      const isTop = p.type === 'smoke' || p.type === 'fire' || p.type === 'text' || p.type === 'ring';
      if (isTop !== top) continue;
      const k = p.life / p.max;
      switch (p.type) {
        case 'smoke':
          g.fillStyle = `rgba(${p.c},${p.c},${p.c},${0.45 * (1 - k)})`;
          g.beginPath(); g.arc(p.x, p.y, p.size, 0, TAU); g.fill(); break;
        case 'fire':
          g.fillStyle = k < 0.3 ? `rgba(255,240,140,${1 - k})` : `rgba(255,${(150 - k * 120) | 0},30,${1 - k})`;
          g.beginPath(); g.arc(p.x, p.y, p.size, 0, TAU); g.fill(); break;
        case 'spark':
          g.strokeStyle = `rgba(255,220,120,${1 - k})`; g.lineWidth = 2;
          g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); g.stroke(); break;
        case 'debris':
          g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = '#222'; g.fillRect(-p.size, -p.size / 2, p.size * 2, p.size); g.restore(); break;
        case 'bill':
          g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = '#5fbf4a'; g.fillRect(-5, -3, 10, 6);
          g.fillStyle = '#2d6b22'; g.fillRect(-1.5, -1.5, 3, 3); g.restore(); break;
        case 'ring':
          g.strokeStyle = `rgba(255,230,180,${0.8 * (1 - k)})`; g.lineWidth = 6 * (1 - k) + 1;
          g.beginPath(); g.arc(p.x, p.y, 20 + k * 150, 0, TAU); g.stroke(); break;
        case 'text':
          g.save(); g.translate(p.x, p.y); if (G.cam.rot) g.rotate(-G.cam.rot);
          g.font = `bold 18px ${FONT}`; g.textAlign = 'center'; g.globalAlpha = 1 - k * k;
          outlined(g, p.txt, 0, 0, p.color, '#000', 4); g.globalAlpha = 1; g.restore(); break;
      }
    }
  },

  skid(x1, y1, x2, y2) {
    const s = G.skids;
    s.push(x1, y1, x2, y2);
    if (s.length > 2400) s.splice(0, 4);
  },

  drawSkids(g) {
    const s = G.skids;
    if (!s.length) return;
    g.strokeStyle = 'rgba(15,15,18,0.33)'; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath();
    const v = G.view;
    for (let i = 0; i < s.length; i += 4) {
      const x = s[i], y = s[i + 1];
      if (x < v.x0 - 20 || x > v.x1 + 20 || y < v.y0 - 20 || y > v.y1 + 20) continue;
      g.moveTo(x, y); g.lineTo(s[i + 2], s[i + 3]);
    }
    g.stroke(); g.lineCap = 'butt';
  },
};
