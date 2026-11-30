'use strict';
// ---------- Отрисовка мира ----------
const Render = {
  chunks: new Map(), CH: 8,

  getChunk(cx, cy) {
    const key = cx + ',' + cy;
    let c = this.chunks.get(key);
    if (c) { this.chunks.delete(key); this.chunks.set(key, c); return c; }
    const S = this.CH * T;
    c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d');
    for (let ty = 0; ty < this.CH; ty++) for (let tx = 0; tx < this.CH; tx++)
      this.drawTile(g, cx * this.CH + tx, cy * this.CH + ty, tx * T, ty * T);
    this.chunks.set(key, c);
    if (this.chunks.size > 42) this.chunks.delete(this.chunks.keys().next().value);
    return c;
  },

  drawTile(g, tx, ty, px, py) {
    const W = World, t = W.type(tx, ty), h = hash2(tx, ty);
    switch (t) {
      case TL.GRASS: case TL.PARK: {
        g.fillStyle = t === TL.PARK ? (h < 0.5 ? '#62ab50' : '#66b054') : (h < 0.5 ? '#5a9a49' : '#5e9f4c');
        g.fillRect(px, py, T, T);
        g.fillStyle = 'rgba(25,70,20,0.28)';
        for (let k = 0; k < 6; k++) g.fillRect(px + hash2(tx * 7 + k, ty * 3) * 60, py + hash2(tx * 5, ty * 11 + k) * 60, 3, 2);
        if (t === TL.PARK && h > 0.72) {
          const cols = ['#ffd54a', '#ff7aa8', '#ffffff', '#b38cff'];
          for (let k = 0; k < 4; k++) { g.fillStyle = cols[k]; g.beginPath(); g.arc(px + 8 + hash2(tx + k, ty * 9) * 48, py + 8 + hash2(tx * 9, ty + k) * 48, 2.2, 0, TAU); g.fill(); }
        }
        break;
      }
      case TL.WALK: {
        g.fillStyle = h < 0.5 ? '#a8a7a1' : '#a3a29c'; g.fillRect(px, py, T, T);
        g.strokeStyle = 'rgba(0,0,0,0.09)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(px + 32, py); g.lineTo(px + 32, py + T); g.moveTo(px, py + 32); g.lineTo(px + T, py + 32);
        g.rect(px + 0.5, py + 0.5, T - 1, T - 1); g.stroke();
        g.fillStyle = '#d4d3cc';
        if (W.type(tx + 1, ty) === TL.ROAD) g.fillRect(px + T - 4, py, 4, T);
        if (W.type(tx - 1, ty) === TL.ROAD) g.fillRect(px, py, 4, T);
        if (W.type(tx, ty + 1) === TL.ROAD) g.fillRect(px, py + T - 4, T, 4);
        if (W.type(tx, ty - 1) === TL.ROAD) g.fillRect(px, py, T, 4);
        break;
      }
      case TL.ROAD: {
        g.fillStyle = '#3e3e46'; g.fillRect(px, py, T, T);
        g.fillStyle = 'rgba(255,255,255,0.025)';
        if (h > 0.6) g.fillRect(px + h * 30, py + hash2(ty, tx) * 30, 20, 14);
        if (h < 0.1) { g.fillStyle = 'rgba(0,0,0,0.18)'; g.beginPath(); g.ellipse(px + 32, py + 32, 9, 6, h * 20, 0, TAU); g.fill(); }
        const j = W.rowRoad[ty], i = W.colRoad[tx];
        if (j >= 0 && i >= 0) break; // перекрёсток
        g.fillStyle = '#e9c94a';
        if (j >= 0) {
          const top = ty === W.hy[j];
          if (W.isInter(tx - 1, ty) || W.isInter(tx + 1, ty)) {
            g.fillStyle = 'rgba(240,240,240,0.85)';
            for (let k = 0; k < 5; k++) g.fillRect(px + 14, py + 4 + k * 12, 36, 7);
          } else {
            g.fillRect(px + 10, top ? py + T - 2 : py, 28, 2);
            g.fillStyle = 'rgba(240,240,240,0.6)'; g.fillRect(px, top ? py + 4 : py + T - 6, T, 2);
          }
        } else if (i >= 0) {
          const left = tx === W.vx[i];
          if (W.isInter(tx, ty - 1) || W.isInter(tx, ty + 1)) {
            g.fillStyle = 'rgba(240,240,240,0.85)';
            for (let k = 0; k < 5; k++) g.fillRect(px + 4 + k * 12, py + 14, 7, 36);
          } else {
            g.fillRect(left ? px + T - 2 : px, py + 10, 2, 28);
            g.fillStyle = 'rgba(240,240,240,0.6)'; g.fillRect(left ? px + 4 : px + T - 6, py, 2, T);
          }
        }
        break;
      }
      case TL.LOT: {
        g.fillStyle = '#4c4c54'; g.fillRect(px, py, T, T);
        if (W.stall[ty * W.N + tx]) { g.fillStyle = 'rgba(240,240,240,0.7)'; g.fillRect(px, py + 6, 2, 52); g.fillRect(px + 31, py + 6, 2, 52); }
        break;
      }
      case TL.SAND: {
        g.fillStyle = '#e4d29b'; g.fillRect(px, py, T, T);
        g.fillStyle = 'rgba(150,120,60,0.25)';
        for (let k = 0; k < 10; k++) g.fillRect(px + hash2(tx + k, ty) * 62, py + hash2(tx, ty + k * 3) * 62, 2, 2);
        if (h > 0.8) { g.fillStyle = '#ff6fa8'; g.beginPath(); g.arc(px + 32, py + 32, 12, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(px + 32, py + 32, 12, 0, Math.PI / 2); g.lineTo(px + 32, py + 32); g.fill(); g.beginPath(); g.arc(px + 32, py + 32, 12, Math.PI, Math.PI * 1.5); g.lineTo(px + 32, py + 32); g.fill(); }
        break;
      }
      case TL.BUILD: g.fillStyle = '#26262b'; g.fillRect(px, py, T, T); break;
      case TL.WATER: break;
    }
    if (t !== TL.BUILD && t !== TL.WATER) {
      g.fillStyle = 'rgba(0,0,0,0.22)';
      if (W.type(tx - 1, ty) === TL.BUILD) g.fillRect(px, py, 14, T);
      if (W.type(tx, ty - 1) === TL.BUILD) g.fillRect(px, py, T, 14);
    }
  },

  drawGround(g) {
    const v = G.view, S = this.CH * T, nC = World.N / this.CH;
    // вода
    const wx0 = (World.L + 1) * T;
    if (v.x1 > wx0) {
      g.fillStyle = '#2b78bd'; g.fillRect(Math.max(v.x0, wx0), v.y0, v.x1 - Math.max(v.x0, wx0), v.y1 - v.y0);
      g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 2;
      g.beginPath();
      const tx0 = Math.max(World.L + 1, Math.floor(v.x0 / T)), tx1 = Math.floor(v.x1 / T), ty0 = Math.floor(v.y0 / T), ty1 = Math.floor(v.y1 / T);
      for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
        const h = hash2(tx, ty), ox = Math.sin(G.time * 1.4 + h * TAU) * 8;
        const x = tx * T + 16 + ox, y = ty * T + 10 + h * 40;
        g.moveTo(x, y); g.quadraticCurveTo(x + 8, y - 5, x + 16, y);
      }
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 4;
      g.beginPath();
      for (let y = Math.floor(v.y0 / 16) * 16; y < v.y1; y += 16) {
        const x = wx0 + 3 + Math.sin(G.time * 2 + y * 0.05) * 3;
        if (y === Math.floor(v.y0 / 16) * 16) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
    const cx0 = clamp(Math.floor(v.x0 / S), 0, nC - 1), cx1 = clamp(Math.floor(v.x1 / S), 0, nC - 1);
    const cy0 = clamp(Math.floor(v.y0 / S), 0, nC - 1), cy1 = clamp(Math.floor(v.y1 / S), 0, nC - 1);
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++)
      g.drawImage(this.getChunk(cx, cy), cx * S, cy * S, S + 1, S + 1);
    // фонтаны
    for (const d of World.decor) {
      if (d.x < v.x0 - 60 || d.x > v.x1 + 60 || d.y < v.y0 - 60 || d.y > v.y1 + 60) continue;
      g.fillStyle = '#c9c6bb'; g.beginPath(); g.arc(d.x, d.y, 24, 0, TAU); g.fill();
      g.fillStyle = '#4a9be0'; g.beginPath(); g.arc(d.x, d.y, 19, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.7)';
      for (let k = 0; k < 6; k++) { const a = G.time * 2 + k; const r = 6 + (G.time * 12 + k * 3) % 12; g.beginPath(); g.arc(d.x + Math.cos(a) * r * 0.6, d.y + Math.sin(a) * r * 0.6, 1.6, 0, TAU); g.fill(); }
      g.fillStyle = '#ff9ec2'; g.beginPath(); g.arc(d.x, d.y, 5, 0, TAU); g.fill();
    }
  },

  drawTrees(g) {
    const v = G.view;
    for (const t of World.trees) {
      if (t.x < v.x0 - 40 || t.x > v.x1 + 40 || t.y < v.y0 - 40 || t.y > v.y1 + 40) continue;
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.arc(t.x + 6, t.y + 7, t.r, 0, TAU); g.fill();
      g.fillStyle = t.c < 0.5 ? '#2f7a33' : '#3a8a3a'; g.beginPath(); g.arc(t.x, t.y, t.r, 0, TAU); g.fill();
      g.fillStyle = t.c < 0.5 ? '#43993f' : '#52a84a'; g.beginPath(); g.arc(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.6, 0, TAU); g.fill();
    }
  },

  drawBuildings(g) {
    const v = G.view, cx = G.cam.x, cy = G.cam.y;
    for (const b of World.buildings) {
      const x0 = b.x * T, y0 = b.y * T, x1 = x0 + b.w * T, y1 = y0 + b.h * T;
      if (x1 < v.x0 - 80 || x0 > v.x1 + 80 || y1 < v.y0 - 80 || y0 > v.y1 + 80) continue;
      const k = 1 + b.hgt * 0.03;
      const rx0 = cx + (x0 - cx) * k, ry0 = cy + (y0 - cy) * k, rx1 = cx + (x1 - cx) * k, ry1 = cy + (y1 - cy) * k;
      const floors = Math.max(1, Math.round(b.hgt * 3));
      const wall = (ax, ay, bx, by, cx2, cy2, dx, dy, col) => {
        g.fillStyle = col;
        g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.lineTo(cx2, cy2); g.lineTo(dx, dy); g.closePath(); g.fill();
        g.strokeStyle = b.d === 0 ? 'rgba(170,210,240,0.45)' : 'rgba(255,240,200,0.28)'; g.lineWidth = 3;
        g.setLineDash([7, 6]);
        g.beginPath();
        for (let f = 1; f <= floors; f++) {
          const q = (f - 0.5) / floors;
          g.moveTo(lerp(ax, dx, q), lerp(ay, dy, q)); g.lineTo(lerp(bx, cx2, q), lerp(by, cy2, q));
        }
        g.stroke(); g.setLineDash([]);
      };
      if (cy < y0) wall(x0, y0, x1, y0, rx1, ry0, rx0, ry0, shade(b.wall, 0.12));
      if (cy > y1) wall(x0, y1, x1, y1, rx1, ry1, rx0, ry1, shade(b.wall, -0.15));
      if (cx < x0) wall(x0, y0, x0, y1, rx0, ry1, rx0, ry0, shade(b.wall, 0.02));
      if (cx > x1) wall(x1, y0, x1, y1, rx1, ry1, rx1, ry0, shade(b.wall, -0.08));
      // крыша
      const rw = rx1 - rx0, rh = ry1 - ry0;
      g.fillStyle = b.roof; g.fillRect(rx0, ry0, rw, rh);
      g.strokeStyle = shade(b.roof, -0.25); g.lineWidth = 4; g.strokeRect(rx0 + 2, ry0 + 2, rw - 4, rh - 4);
      g.strokeStyle = shade(b.roof, 0.2); g.lineWidth = 1; g.strokeRect(rx0 + 5, ry0 + 5, rw - 10, rh - 10);
      // детали крыши
      const R = mulberry32(b.seed);
      const n = 1 + Math.floor(R() * Math.min(4, b.w * b.h / 3));
      for (let i = 0; i < n; i++) {
        const w = 10 + R() * 14, h = 8 + R() * 12;
        const px = rx0 + 10 + R() * Math.max(1, rw - 20 - w), py = ry0 + 10 + R() * Math.max(1, rh - 20 - h);
        if (b.label && Math.abs(py + h / 2 - (ry0 + rh / 2)) < 18) continue;
        g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(px + 3, py + 3, w, h);
        g.fillStyle = shade(b.roof, 0.18); g.fillRect(px, py, w, h);
        g.strokeStyle = shade(b.roof, -0.3); g.lineWidth = 1; g.strokeRect(px + 0.5, py + 0.5, w - 1, h - 1);
        if (R() < 0.5) { g.beginPath(); g.arc(px + w / 2, py + h / 2, Math.min(w, h) * 0.3, 0, TAU); g.stroke(); }
      }
      if (b.d === 0 && b.w * b.h >= 12 && !b.label && R() < 0.5) {
        const hx = rx0 + rw / 2, hy = ry0 + rh / 2;
        g.strokeStyle = '#ffd54a'; g.lineWidth = 3; g.beginPath(); g.arc(hx, hy, 22, 0, TAU); g.stroke();
        g.fillStyle = '#ffd54a'; g.font = `24px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', hx, hy + 1); g.textBaseline = 'alphabetic';
      }
      if (b.label) {
        const fs = Math.min(18, rw / (b.label.length * 0.62));
        g.font = `${fs}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
        outlined(g, b.label, rx0 + rw / 2, ry0 + rh / 2, '#fff', 'rgba(0,0,0,0.75)', 4);
        g.textBaseline = 'alphabetic';
      }
    }
  },

  marker(g, x, y, color, r = 46, label = null) {
    const p = 0.5 + 0.5 * Math.sin(G.time * 4);
    g.fillStyle = color; g.globalAlpha = 0.18 + p * 0.1;
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    g.globalAlpha = 0.9; g.strokeStyle = color; g.lineWidth = 4;
    g.beginPath(); g.arc(x, y, r - 2 - p * 5, 0, TAU); g.stroke();
    g.globalAlpha = 1;
    if (label) {
      g.save(); g.translate(x, y); if (G.cam.rot) g.rotate(-G.cam.rot);
      g.font = `22px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      outlined(g, label, 0, 0, color, '#000', 5); g.textBaseline = 'alphabetic'; g.restore();
    }
  },

  // стрелка на чекпоинте: куда ехать дальше
  turnArrow(g, x, y, ang) {
    g.save(); g.translate(x, y); g.rotate(ang);
    const p = 0.6 + 0.4 * Math.sin(G.time * 6);
    g.globalAlpha = 0.85;
    g.fillStyle = '#7fd4ff'; g.strokeStyle = '#0b3a55'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(14 + p * 8, 0); g.lineTo(-6 + p * 8, -14); g.lineTo(-6 + p * 8, -6); g.lineTo(-22 + p * 8, -6);
    g.lineTo(-22 + p * 8, 6); g.lineTo(-6 + p * 8, 6); g.lineTo(-6 + p * 8, 14); g.closePath(); g.fill(); g.stroke();
    g.globalAlpha = 1; g.restore();
  },

  arrow(g, x, y, color) {
    const b = Math.sin(G.time * 5) * 6;
    g.save(); g.translate(x, y); if (G.cam.rot) g.rotate(-G.cam.rot); g.translate(0, -58 + b);
    g.fillStyle = 'rgba(0,0,0,0.4)'; g.beginPath(); g.moveTo(-14 + 3, -10 + 3); g.lineTo(14 + 3, -10 + 3); g.lineTo(3, 10 + 3); g.fill();
    g.fillStyle = color; g.beginPath(); g.moveTo(-14, -10); g.lineTo(14, -10); g.lineTo(0, 10); g.closePath(); g.fill();
    g.strokeStyle = '#000'; g.lineWidth = 2; g.stroke();
    g.restore();
  },
};
