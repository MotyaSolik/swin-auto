'use strict';
// ---------- Интерфейс ----------
const HUD = {
  bigMsg: null, subs: [], toasts: [], area: null, starPulse: 0, shownMoney: 0, hintText: null, hintT: 0,

  big(text, sub, color = '#fff', dur = 2.5) { this.bigMsg = { text, sub, color, t: dur, max: dur }; },
  say(text, color = '#fff', dur = 3) { this.subs.push({ text, color, t: dur }); if (this.subs.length > 3) this.subs.shift(); },
  toast(text) { this.toasts.push({ text, t: 2.5 }); if (this.toasts.length > 3) this.toasts.shift(); },
  hint(text) { this.hintText = text; this.hintT = 0.3; },
  setArea(name) { if (!this.area || this.area.name !== name) this.area = { name, t: 3.5 }; },

  update(dt) {
    if (this.bigMsg && (this.bigMsg.t -= dt) <= 0) this.bigMsg = null;
    for (const s of this.subs) s.t -= dt; this.subs = this.subs.filter(s => s.t > 0);
    for (const s of this.toasts) s.t -= dt; this.toasts = this.toasts.filter(s => s.t > 0);
    if (this.area) this.area.t -= dt;
    if (this.starPulse > 0) this.starPulse -= dt;
    if (this.hintT > 0) this.hintT -= dt; else this.hintText = null;
    this.shownMoney += (P.money - this.shownMoney) * Math.min(1, dt * 6);
    if (Math.abs(P.money - this.shownMoney) < 1) this.shownMoney = P.money;
    for (const b of G.bubbles) b.t -= dt;
    G.bubbles = G.bubbles.filter(b => b.t > 0);
  },

  star(g, x, y, r, fill, stroke) {
    g.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = stroke; g.lineWidth = 2.5; g.stroke();
  },

  draw(g) {
    const Wd = W, Hd = H, sc = clamp(Math.min(Wd / 1100, Hd / 700), 0.65, 1.3);
    g.save(); g.scale(sc, sc);
    const w = Wd / sc, h = Hd / sc;

    // деньги
    g.textAlign = 'right'; g.font = `36px ${FONT}`;
    outlined(g, fmtMoney(this.shownMoney), w - 20, 46, P.money >= GOAL_MONEY ? '#ffd54a' : '#9dff8a', '#000', 6);
    // звёзды
    const s = Police.stars();
    for (let i = 0; i < 5; i++) {
      const on = i < s;
      const flash = on && (!Police.seen) && (G.time * 3 | 0) % 2;
      const pulse = this.starPulse > 0 && on ? 1 + Math.sin(this.starPulse * 20) * 0.25 : 1;
      this.star(g, w - 32 - (4 - i) * 34, 80, 13 * pulse, on ? (flash ? '#8a7a2a' : '#ffd54a') : 'rgba(0,0,0,0.35)', on ? '#5a3d00' : 'rgba(255,255,255,0.35)');
    }
    // радужные звёзды (до трёх) слева от обычных и шкала к следующей
    const nR = Math.max(0, s - 5), rx0 = w - 32 - 4 * 34 - 54;
    for (let i = 0; i < nR; i++) {
      const hue = (G.time * 160 + i * 120) % 360, r = 30 + Math.sin(G.time * 6 + i) * 3, sx = rx0 - i * 64, sy = 80;
      g.save();
      g.shadowColor = `hsl(${hue},100%,60%)`; g.shadowBlur = 18;
      const gr = g.createLinearGradient(sx - r, sy - r, sx + r, sy + r);
      for (let k = 0; k <= 6; k++) gr.addColorStop(k / 6, `hsl(${(hue + k * 60) % 360},100%,60%)`);
      this.star(g, sx, sy, r, gr, '#fff');
      g.restore();
    }
    if (Police.rainbowProgress() > 0) {
      const k = Police.rainbowProgress(), nt = Police.nextThreat(), bw = 34 * 5 - 8, bx = w - 32 - 4 * 34 - 13, by = 98;
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(bx, by, bw, 6);
      const gr = g.createLinearGradient(bx, 0, bx + bw, 0);
      for (let q = 0; q <= 6; q++) gr.addColorStop(q / 6, `hsl(${(G.time * 120 + q * 60) % 360},100%,60%)`);
      g.fillStyle = gr; g.fillRect(bx, by, bw * k, 6);
      g.font = `14px ${FONT}`; g.textAlign = 'right';   // подпись слева от звёзд, чтобы не налезать на кнопки
      const name = { 10: 'регион.', 20: 'нац.', 30: 'глобальная' }[nt.at];
      outlined(g, `🌈 ${name} угроза ${Math.floor(k * 100)}%`, (nR ? rx0 - (nR - 1) * 64 - 40 : w - 32 - 4 * 34 - 22), 86, '#fff', '#000', 3);
    }
    if (Phone.unread && !Touch.on) {
      g.font = `17px ${FONT}`; g.textAlign = 'right';
      outlined(g, `📱 ${Phone.unread} SMS · T`, w - 20, Police.bust > 0.05 ? 146 : 118, (G.time * 2 | 0) % 2 ? '#fff' : '#ffd54a', '#000', 4);
    }
    if (Police.bust > 0.05) {
      g.font = `18px ${FONT}`; g.textAlign = 'right';
      outlined(g, Touch.on ? 'ВЯЖУТ!' : 'ВЯЖУТ! Жми F — сопротивляйся', w - 20, 118, (G.time * 8 | 0) % 2 ? '#ff4040' : '#fff', '#000', 4);
    }

    // район / тосты
    g.textAlign = 'left';
    const tx = Touch.on ? (this.mmR() * 2 + 34) / sc : 20;
    if (this.area && this.area.t > 0) {
      g.globalAlpha = clamp(this.area.t, 0, 1);
      g.font = `26px ${FONT}`; outlined(g, this.area.name, tx, 42, '#ffe7a3', '#000', 6);
      g.globalAlpha = 1;
    }
    if (Net.room) {
      g.font = `15px ${FONT}`;
      outlined(g, `🌐 ${Net.room} · ${Net.count()}/${NET_MAX}${Net.connected ? '' : ' · нет связи'}`, tx, 66 + this.toasts.length * 24 + 12, Net.connected ? '#4fc3ff' : '#ff8a8a', '#000', 4);
    }
    this.toasts.forEach((t, i) => {
      g.globalAlpha = clamp(t.t, 0, 1); g.font = `17px ${FONT}`;
      outlined(g, t.text, tx, 74 + i * 24, '#fff', '#000', 4); g.globalAlpha = 1;
    });

    // задание
    const mt = Missions.text();
    if (mt) {
      g.font = `19px ${FONT}`; g.textAlign = 'center';
      const tw = g.measureText(mt).width + 40;
      g.fillStyle = 'rgba(0,0,0,0.55)'; rrect(g, w / 2 - tw / 2, 14, tw, 36, 12); g.fill();
      g.fillStyle = '#ffd54a'; g.fillText(mt, w / 2, 39);
      const tl = Missions.cur && Missions.cur.timeLeft;
      if (tl !== null && tl !== undefined) {
        const sec = Math.max(0, Math.ceil(tl)), txt = `⏱ ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
        g.font = `24px ${FONT}`;
        outlined(g, txt, w / 2, 80, sec <= 10 && (G.time * 4 | 0) % 2 ? '#ff5050' : '#fff', '#000', 5);
      }
    }

    // подсказки
    let prompt = null;
    if (!G.over) {
      if (Missions.giverNear) prompt = `${Touch.on ? "[OK]" : "[Enter]"} ${Missions.giverNear.name}`;
      else if (Shop.near()) prompt = `${Touch.on ? '[OK]' : '[Enter]'} Оружейная «Хрю-Ствол»`;
      else if (Garage.near()) prompt = `${Touch.on ? '[OK]' : '[Enter]'} ${G.garage.owned ? 'Твой гараж' : 'Гараж продаётся — ' + fmtMoney(Garage.PRICE)}`;
      else if (!P.car) { const c = Game.nearestCar(); if (c) prompt = `${Touch.on ? "[СЕСТЬ]" : "[E]"} Сесть: ${c.m.name}${c.driver ? ' (угон!)' : ''}`; }
    }
    if (this.hintText) prompt = this.hintText;
    if (prompt) {
      g.font = `18px ${FONT}`; g.textAlign = 'center';
      const tw = g.measureText(prompt).width + 30;
      g.fillStyle = 'rgba(0,0,0,0.6)'; rrect(g, w / 2 - tw / 2, h - 150, tw, 32, 10); g.fill();
      g.fillStyle = '#fff'; g.fillText(prompt, w / 2, h - 128);
    }

    // субтитры
    g.textAlign = 'center';
    this.subs.forEach((s, i) => {
      g.globalAlpha = clamp(s.t * 2, 0, 1); g.font = `19px ${FONT}`;
      const lines = wrapText(g, s.text, Touch.on && P.car ? Math.max(220, w - 2 * (Math.min(W, H) * 0.5 + 40) / sc) : Math.min(760, w - 300));
      lines.forEach((ln, k) => outlined(g, ln, w / 2, h - 95 + (i - this.subs.length + 1) * 30 - (lines.length - 1 - k) * 24, s.color, '#000', 5));
      g.globalAlpha = 1;
    });

    // большое сообщение
    if (this.bigMsg) {
      const m = this.bigMsg, k = m.max - m.t, a = clamp(Math.min(k * 4, m.t * 2), 0, 1);
      const scl = 1 + Math.max(0, 0.3 - k) * 1.5;
      g.globalAlpha = a; g.textAlign = 'center';
      g.save(); g.translate(w / 2, h * 0.33); g.scale(scl, scl);
      g.font = `54px ${FONT}`; outlined(g, m.text, 0, 0, m.color, '#000', 9);
      if (m.sub) { g.font = `24px ${FONT}`; outlined(g, m.sub, 0, 42, '#fff', '#000', 6); }
      g.restore(); g.globalAlpha = 1;
    }

    // здоровье / машина / скорость
    if (Touch.on) this.drawStatus(g, 24 / sc, (this.mmR() * 2 + 52) / sc);
    else this.drawStatus(g, w - 230, h - 70);
    g.restore();

    this.drawMinimap(g);
    this.drawEdgeArrow(g);
  },

  mmR() { return Math.round(clamp(Math.min(W, H) * (Touch.on ? 0.13 : 0.14), 56, 105)); },

  drawStatus(g, x, y) {
    g.fillStyle = 'rgba(0,0,0,0.5)'; rrect(g, x - 10, y - 14, 230, P.car ? 70 : 40, 12); g.fill();
    g.font = `16px ${FONT}`; g.textAlign = 'left';
    g.fillStyle = '#ff6b8a'; g.fillText('♥', x, y + 6);
    if (!P.car && Weapons.cur() !== 'fist') { g.font = `14px ${FONT}`; g.fillStyle = '#fff'; g.fillText(Weapons.label(), x, y + 30); g.font = `16px ${FONT}`; }
    g.fillStyle = '#333'; g.fillRect(x + 22, y - 6, 150, 12);
    g.fillStyle = P.hp > 30 ? '#ff5c7a' : '#ff2020'; g.fillRect(x + 22, y - 6, 150 * P.hp / 100, 12);
    if (P.armor > 0) { g.fillStyle = '#7fb2ff'; g.fillRect(x + 22, y - 10, 150 * P.armor / 100, 4); }
    if (P.car) {
      const c = P.car, r = clamp(c.hp / c.m.hp, 0, 1);
      g.fillStyle = '#ddd'; g.fillText('🚗', x - 2, y + 34);
      g.fillStyle = '#333'; g.fillRect(x + 22, y + 22, 150, 12);
      g.fillStyle = c.state !== 'ok' ? '#ff5a00' : r > 0.35 ? '#5fd36a' : '#ffb020'; g.fillRect(x + 22, y + 22, 150 * r, 12);
      g.font = `15px ${FONT}`; g.fillStyle = '#fff'; g.textAlign = 'right';
      g.fillText(`${Math.round(Math.abs(c.fwd()) * 0.36)} км/ч`, x + 214, y + 34);
    }
  },

  drawMinimap(g) {
    const R = this.mmR(), cx = 14 + R, cy = Touch.on ? 14 + R : H - 14 - R;
    const o = playerPos(), sc = 2.4 / T, mm = World.minimap, ms = mm.width / (World.N * T);
    g.save();
    g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fillStyle = '#2b78bd'; g.fill(); g.clip();
    if (G.cam.rot) { g.translate(cx, cy); g.rotate(G.cam.rot); g.translate(-cx, -cy); }
    const hw = R / sc;
    const sx = (o.x - hw) * ms, sy = (o.y - hw) * ms, sw = 2 * hw * ms;
    // обрезка источника под границы карты
    const x0 = Math.max(0, sx), y0 = Math.max(0, sy), x1 = Math.min(mm.width, sx + sw), y1 = Math.min(mm.height, sy + sw);
    if (x1 > x0 && y1 > y0) {
      const k = 2 * R / sw;
      g.drawImage(mm, x0, y0, x1 - x0, y1 - y0, cx - R + (x0 - sx) * k, cy - R + (y0 - sy) * k, (x1 - x0) * k, (y1 - y0) * k);
    }
    const blip = (x, y, color, letter, clampEdge, size = 7) => {
      let bx = (x - o.x) * sc, by = (y - o.y) * sc;
      const d = Math.hypot(bx, by);
      if (d > R - 8) { if (!clampEdge) return; bx = bx / d * (R - 8); by = by / d * (R - 8); }
      g.fillStyle = color; g.beginPath(); g.arc(cx + bx, cy + by, size, 0, TAU); g.fill();
      g.strokeStyle = '#000'; g.lineWidth = 1.5; g.stroke();
      if (letter) { g.fillStyle = '#000'; g.font = `bold ${size + 3}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(letter, cx + bx, cy + by + 0.5); g.textBaseline = 'alphabetic'; }
    };
    for (const sv of SERVICES) { const p = World.places[sv.id]; if (p) blip(p.x, p.y, sv.color, sv.letter, false, 6); }
    if (!Missions.cur) for (const gv of GIVERS) { const p = World.places[gv.id]; if (p) blip(p.x, p.y, gv.color, gv.letter, gv.kind === 'story' && Missions.storyIdx < STORY.length); }
    for (const id in Net.players) { const p = Net.players[id]; blip(p.rx, p.ry, p.color, (p.n || '?')[0], true, 6); }
    for (const c of G.cars) if (c.siren) blip(c.x, c.y, (G.time * 6 | 0) % 2 ? '#ff3030' : '#3060ff', null, false, 4);
    const tg = navTarget(), tn = Missions.next();
    if (tg && tn) {   // линия «текущий → следующий» чекпоинт
      const toM = q => [cx + (q.x - o.x) * sc, cy + (q.y - o.y) * sc];
      const [ax, ay] = toM(tg), [bx, by] = toM(tn);
      g.strokeStyle = 'rgba(127,212,255,0.9)'; g.lineWidth = 2.5; g.setLineDash([5, 4]);
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); g.setLineDash([]);
      blip(tn.x, tn.y, '#7fd4ff', null, true, 5);
    }
    if (tg) blip(tg.x, tg.y, '#ffd54a', null, true, (G.time * 4 | 0) % 2 ? 7 : 5);
    g.restore();
    g.strokeStyle = '#111'; g.lineWidth = 5; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.stroke();
    g.strokeStyle = '#ffb3c6'; g.lineWidth = 2; g.stroke();
    // игрок
    g.save(); g.translate(cx, cy); g.rotate((P.car ? P.car.a : P.a) + G.cam.rot);
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(9, 0); g.lineTo(-6, -6); g.lineTo(-3, 0); g.lineTo(-6, 6); g.closePath(); g.fill();
    g.strokeStyle = '#000'; g.lineWidth = 1.5; g.stroke(); g.restore();
  },

  drawEdgeArrow(g) {
    const tg = navTarget();
    if (!tg || G.over) return;
    const sp = worldToScreen(tg.x, tg.y), sx = sp.x, sy = sp.y;
    const m = 50;
    if (sx > m && sx < W - m && sy > m && sy < H - m) return;
    const ang = Math.atan2(sy - H / 2, sx - W / 2);
    const k = Math.min((W / 2 - m) / Math.abs(Math.cos(ang) || 1e-6), (H / 2 - m) / Math.abs(Math.sin(ang) || 1e-6));
    const x = W / 2 + Math.cos(ang) * k, y = H / 2 + Math.sin(ang) * k;
    g.save(); g.translate(x, y); g.rotate(ang);
    g.fillStyle = '#ffd54a'; g.strokeStyle = '#000'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(18, 0); g.lineTo(-10, -14); g.lineTo(-4, 0); g.lineTo(-10, 14); g.closePath(); g.fill(); g.stroke();
    g.restore();
    const o = playerPos();
    g.font = `14px ${FONT}`; g.textAlign = 'center';
    outlined(g, Math.round(dist(o.x, o.y, tg.x, tg.y) / 8) + ' м', x - Math.cos(ang) * 30, y - Math.sin(ang) * 30 + 5, '#ffd54a', '#000', 4);
  },

  drawBigMap(g) {
    g.fillStyle = 'rgba(10,10,20,0.92)'; g.fillRect(0, 0, W, H);
    const S = Math.min(W - 300 > 400 ? W - 300 : W - 40, H - 80), x0 = 20 + (W - 300 > 400 ? 0 : 0), y0 = (H - S) / 2;
    const mx = W - 300 > 400 ? 30 : (W - S) / 2;
    g.imageSmoothingEnabled = false;
    g.drawImage(World.minimap, mx, y0, S, S);
    g.imageSmoothingEnabled = true;
    const k = S / (World.N * T);
    const pin = (x, y, color, letter, r = 9) => {
      g.fillStyle = color; g.beginPath(); g.arc(mx + x * k, y0 + y * k, r, 0, TAU); g.fill();
      g.strokeStyle = '#000'; g.lineWidth = 2; g.stroke();
      if (letter) { g.fillStyle = '#000'; g.font = `bold ${r + 4}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(letter, mx + x * k, y0 + y * k + 1); g.textBaseline = 'alphabetic'; }
    };
    for (const sv of SERVICES) { const p = World.places[sv.id]; if (p) pin(p.x, p.y, sv.color, sv.letter); }
    for (const gv of GIVERS) { const p = World.places[gv.id]; if (p) pin(p.x, p.y, gv.color, gv.letter, 11); }
    const tg = navTarget(); if (tg) pin(tg.x, tg.y, '#ffd54a', '!', 10);
    const o = playerPos();
    g.save(); g.translate(mx + o.x * k, y0 + o.y * k); g.rotate(P.car ? P.car.a : P.a);
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(12, 0); g.lineTo(-8, -8); g.lineTo(-4, 0); g.lineTo(-8, 8); g.closePath(); g.fill(); g.strokeStyle = '#000'; g.stroke(); g.restore();
    g.font = `28px ${FONT}`; g.textAlign = 'center';
    outlined(g, 'КАРТА СВИНОПОЛИСА', mx + S / 2, y0 - 10 > 30 ? y0 - 12 : 34, '#ffb3c6', '#000', 6);
    if (W - 300 > 400) {
      let ly = y0 + 20; const lx = mx + S + 30;
      g.textAlign = 'left'; g.font = `17px ${FONT}`;
      for (const it of [...GIVERS.map(x => [x.color, x.letter, x.name]), ...SERVICES.filter(s => s.id !== 'paint2').map(x => [x.color, x.letter, x.name]), ['#ffd54a', '!', 'Цель задания']]) {
        g.fillStyle = it[0]; g.beginPath(); g.arc(lx + 10, ly - 6, 10, 0, TAU); g.fill();
        g.fillStyle = '#000'; g.font = 'bold 13px Arial'; g.textAlign = 'center'; g.fillText(it[1], lx + 10, ly - 1);
        g.font = `17px ${FONT}`; g.textAlign = 'left'; g.fillStyle = '#fff'; g.fillText(it[2], lx + 30, ly);
        ly += 32;
      }
      g.fillStyle = '#aaa'; g.font = `15px ${FONT}`; g.fillText('M — закрыть карту', lx, ly + 20);
    }
  },

  pigFace(g, x, y, s) {
    g.save(); g.translate(x, y); g.scale(s, s);
    g.fillStyle = '#f4a6b8';
    g.beginPath(); g.moveTo(-30, -18); g.lineTo(-38, -46); g.lineTo(-10, -32); g.fill();
    g.beginPath(); g.moveTo(30, -18); g.lineTo(38, -46); g.lineTo(10, -32); g.fill();
    g.beginPath(); g.arc(0, 0, 36, 0, TAU); g.fill();
    g.fillStyle = '#e0849b'; g.beginPath(); g.ellipse(0, 10, 16, 11, 0, 0, TAU); g.fill();
    g.fillStyle = '#7a2f45'; g.beginPath(); g.ellipse(-6, 10, 3, 5, 0, 0, TAU); g.ellipse(6, 10, 3, 5, 0, 0, TAU); g.fill();
    g.fillStyle = '#111'; g.fillRect(-26, -16, 22, 10); g.fillRect(4, -16, 22, 10); g.fillRect(-4, -14, 8, 3);
    g.fillStyle = '#c9a227'; g.fillRect(-24, -44, 48, 12); g.fillRect(-16, -60, 32, 18);
    g.restore();
  },

  drawDialog(g, d) {
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, 0, W, H);
    const w = Math.min(720, W - 30), x = (W - w) / 2;
    g.font = `18px ${FONT}`;
    const lines = wrapText(g, d.text, w - 60);
    const h = 150 + lines.length * 26 + (d.extra ? 30 : 0), y = Math.max(10, (H - h) / 2);
    g.fillStyle = '#1d1a22'; rrect(g, x, y, w, h, 18); g.fill();
    g.strokeStyle = '#ff8fc0'; g.lineWidth = 3; g.stroke();
    this.pigFace(g, x + 60, y + 62, 0.8);
    g.textAlign = 'left';
    g.font = `26px ${FONT}`; g.fillStyle = '#ff8fc0'; g.fillText(d.who, x + 115, y + 52);
    g.font = `17px ${FONT}`; g.fillStyle = '#ffd54a'; g.fillText(d.title, x + 115, y + 80);
    g.font = `18px ${FONT}`; g.fillStyle = '#eee';
    lines.forEach((l, i) => g.fillText(l, x + 30, y + 128 + i * 26));
    let by = y + 128 + lines.length * 26;
    if (d.extra) { g.fillStyle = '#9dff8a'; g.fillText(d.extra, x + 30, by + 4); by += 30; }
    g.textAlign = 'center'; g.font = `18px ${FONT}`;
    g.fillStyle = '#fff';
    const yes = Touch.on ? 'Коснись — берусь!' : '[Enter] Берусь!', no = Touch.on ? 'Коснись слева внизу — не сейчас' : '[Esc] Не сейчас';
    g.fillText(d.onAccept ? `${yes}      ${no}` : (Touch.on ? 'Коснись — понял' : '[Enter] Понял'), x + w / 2, by + 8);
  },
};
