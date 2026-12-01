'use strict';
// ---------- Светофоры на перекрёстках ----------
// Цикл 16 с: «восток-запад» зелёный 6.5 с → жёлтый 1.5 с → «север-юг» зелёный 6.5 с → жёлтый 1.5 с.
const Lights = {
  PERIOD: 16, GREEN: 6.5, YELLOW: 1.5, nodes: null,

  build() {
    const W = World, nI = W.vx.length, nJ = W.hy.length;
    this.nodes = new Map();
    for (let i = 0; i < nI; i++) for (let j = 0; j < nJ; j++) {
      const left = i > 0 && W.segH[j][i - 1], right = i < nI - 1 && W.segH[j][i], up = j > 0, down = j < nJ - 1;
      const deg = left + right + up + down;
      if (deg >= 3 && (left || right)) this.nodes.set(i + ',' + j, { i, j, off: hash2(i * 7 + 3, j * 13 + 1) * this.PERIOD });
    }
  },

  has(i, j) { if (!this.nodes) this.build(); return this.nodes.get(i + ',' + j); },

  // цвет для оси: horiz=true — едущие по горизонтали
  color(n, horiz) {
    if (this.hackT > 0) return 'r';   // хакер из Dodo: все светофоры красные
    const t = (G.time + n.off) % this.PERIOD, half = this.GREEN + this.YELLOW;
    const ewPhase = t < half, local = ewPhase ? t : t - half;
    const mine = ewPhase === horiz;
    if (!mine) return 'r';
    return local < this.GREEN ? 'g' : 'y';
  },

  // ограничение скорости ИИ перед светофором (null — ехать можно)
  limit(c, t) {
    if (t.ni === undefined) return null;
    const n = this.has(t.ni, t.nj);
    if (!n) return null;
    const d = c.ai.dir, horiz = d === 0 || d === 2, col = this.color(n, horiz);
    if (col === 'g') return null;
    const sgn = d === 0 || d === 1 ? 1 : -1;
    const center = horiz ? World.nodeX(t.ni) : World.nodeY(t.nj);
    const stop = center - sgn * (2 * T + 6);   // перед пешеходным переходом
    const front = (horiz ? c.x : c.y) + sgn * c.m.l / 2;
    const along = (stop - front) * sgn;
    if (along < -2) return null;                 // уже на перекрёстке — проезжаем
    if (col === 'y' && along < 45) return null;  // на жёлтый, если близко, успеваем
    if (along > 240) return null;
    return clamp(along * 1.6 - 6, 0, 999);
  },

  draw(g) {
    if (!this.nodes) this.build();
    const v = G.view;
    for (const n of this.nodes.values()) {
      const cx = World.nodeX(n.i), cy = World.nodeY(n.j);
      if (cx < v.x0 - 120 || cx > v.x1 + 120 || cy < v.y0 - 120 || cy > v.y1 + 120) continue;
      const ew = this.color(n, true), ns = this.color(n, false);
      const x0 = cx - T, x1 = cx + T, y0 = cy - T, y1 = cy + T;
      // стоп-линии перед зебрами
      g.fillStyle = 'rgba(245,245,245,0.85)';
      g.fillRect(x0 - T - 6, cy, 5, T);        // едущим на восток (нижняя полоса)
      g.fillRect(x1 + T + 1, y0, 5, T);        // на запад (верхняя полоса)
      g.fillRect(x0, y0 - T - 6, T, 5);        // на юг (левая полоса)
      g.fillRect(cx, y1 + T + 1, T, 5);        // на север (правая полоса)
      // светофоры на угловых тротуарах, у правой обочины каждого подъезда
      const h = T / 2;
      this.head(g, x0 - h, y1 + h, ew);
      this.head(g, x1 + h, y0 - h, ew);
      this.head(g, x0 - h, y0 - h, ns);
      this.head(g, x1 + h, y1 + h, ns);
    }
  },

  head(g, x, y, col) {
    g.fillStyle = 'rgba(0,0,0,0.3)'; rrect(g, x - 9, y - 19, 22, 42, 6); g.fill();
    g.fillStyle = '#1b1b20'; rrect(g, x - 11, y - 21, 22, 42, 6); g.fill();
    const lamps = [['r', '#ff3b3b', -11], ['y', '#ffd23f', 0], ['g', '#3dff6e', 11]];
    for (const [k, c, dy] of lamps) {
      g.fillStyle = col === k ? c : 'rgba(255,255,255,0.08)';
      g.beginPath(); g.arc(x, y + dy, 4.5, 0, TAU); g.fill();
      if (col === k) { g.globalAlpha = 0.3; g.beginPath(); g.arc(x, y + dy, 10, 0, TAU); g.fill(); g.globalAlpha = 1; }
    }
  },

};
