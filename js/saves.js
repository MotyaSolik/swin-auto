'use strict';
// ---------- Сохранения и меню ----------
const SLOTS = ['auto', '1', '2', '3'];
const slotName = s => s === 'auto' ? 'Автосохранение' : 'Слот ' + s;

const Save = {
  data: null,   // последнее автосохранение
  key: s => 'swinauto.slot.' + s,

  read(slot) {
    try { const s = localStorage.getItem(this.key(slot)); return s ? JSON.parse(s) : null; } catch (e) { return null; }
  },

  load() {
    // перенос старого сохранения (только деньги и сюжет) в автосохранение
    try {
      const old = localStorage.getItem('swinauto.save.v1');
      if (old && !localStorage.getItem(this.key('auto'))) {
        const o = JSON.parse(old);
        localStorage.setItem(this.key('auto'), JSON.stringify({ v: 2, time: Date.now(), money: o.money || 0, story: o.story || 0, won: !!o.won, stats: o.stats || { missions: 0 } }));
      }
    } catch (e) { /* без хранилища */ }
    this.data = this.read('auto');
  },

  snapshot() {
    const o = playerPos(), c = P.car && P.car.state === 'ok' ? P.car : null;
    return {
      v: 2, time: Date.now(), money: Math.floor(P.money), story: Missions.storyIdx, won: G.won, stats: G.stats,
      x: Math.round(o.x), y: Math.round(o.y), a: +(o.a || 0).toFixed(3), hp: Math.round(P.hp), armor: Math.round(P.armor || 0),
      car: c ? { model: c.model, color: c.color, hp: Math.round(c.hp) } : null,
      cam: G.camMode, msgs: Phone.msgs.slice(0, 15), garage: G.garage, ach: G.ach, dodo: G.dodo, weapons: G.weapons,
      district: DISTRICTS[World.districtAt(o.x / T, o.y / T)].name,
    };
  },

  save(slot = 'auto') {
    if (G.state === 'title' || G.over) return false;
    try {
      const d = this.snapshot();
      localStorage.setItem(this.key(slot), JSON.stringify(d));
      if (slot === 'auto') this.data = d;
      return true;
    } catch (e) { return false; }
  },

  any() { return SLOTS.some(s => this.read(s)); },

  describe(d) {
    if (!d) return 'пусто';
    const t = new Date(d.time || 0);
    const when = `${t.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })} ${t.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`;
    return `${fmtMoney(d.money || 0)} · миссия ${Math.min((d.story || 0) + 1, STORY.length)}/${STORY.length}${d.district ? ' · ' + d.district : ''} · ${when}`;
  },
};

// ---------- Универсальное меню (палец, мышь, клавиатура) ----------
const Menu = {
  sel: 0, id: '',

  rects(items, y0) {
    const bw = Math.min(480, W - 32), bh = clamp(H * 0.088, 34, 54), gap = bh * 0.18, x = (W - bw) / 2;
    return items.map((it, i) => Object.assign({}, it, { x, y: y0 + i * (bh + gap), w: bw, h: bh }));
  },

  run(id, items, y0) {
    if (id !== this.id) { this.id = id; this.sel = 0; }
    if (!items.length) return;
    this.sel = Math.min(this.sel, items.length - 1);
    const R = this.rects(items, y0);
    const c = G.click; G.click = null;
    if (c) {
      const b = R.find(r => c.x > r.x && c.x < r.x + r.w && c.y > r.y && c.y < r.y + r.h);
      if (b && !b.disabled) { this.sel = R.indexOf(b); Sfx.click(); b.act(); }
      return;
    }
    if (hit('ArrowDown', 'KeyS')) this.sel = (this.sel + 1) % R.length;
    if (hit('ArrowUp', 'KeyW')) this.sel = (this.sel - 1 + R.length) % R.length;
    if (hit('Enter', 'NumpadEnter', 'Space') && !R[this.sel].disabled) { Sfx.click(); R[this.sel].act(); }
  },

  draw(g, items, y0) {
    const R = this.rects(items, y0);
    R.forEach((b, i) => {
      const sel = i === this.sel && !Touch.on;
      g.globalAlpha = b.disabled ? 0.45 : 1;
      g.fillStyle = b.accent ? 'rgba(80,60,10,0.92)' : 'rgba(34,28,42,0.92)'; rrect(g, b.x, b.y, b.w, b.h, 12); g.fill();
      g.lineWidth = sel ? 4 : 2; g.strokeStyle = sel ? '#fff' : (b.accent ? '#ffd54a' : '#ff8fc0'); g.stroke();
      g.textAlign = 'left'; g.fillStyle = '#fff';
      if (b.sub) {
        g.font = `${Math.round(b.h * 0.36)}px ${FONT}`; g.fillText(b.label, b.x + 16, b.y + b.h * 0.45);
        g.font = `${Math.round(b.h * 0.25)}px ${FONT}`; g.fillStyle = '#c9bfd6';
        let sub = b.sub; while (g.measureText(sub).width > b.w - 30 && sub.length > 8) sub = sub.slice(0, -2);
        g.fillText(sub === b.sub ? sub : sub + '…', b.x + 16, b.y + b.h * 0.82);
      } else {
        g.font = `${Math.round(b.h * 0.4)}px ${FONT}`; g.fillText(b.label, b.x + 16, b.y + b.h * 0.64);
      }
      if (b.hint && !Touch.on) { g.textAlign = 'right'; g.fillStyle = '#8a8296'; g.font = `${Math.round(b.h * 0.3)}px ${FONT}`; g.fillText(b.hint, b.x + b.w - 14, b.y + b.h * 0.62); }
      g.globalAlpha = 1;
    });
    return R.length ? R[R.length - 1].y + R[R.length - 1].h : y0;
  },
};

// ---------- Титульный экран ----------

function titleItems() {
  const auto = Save.read('auto');
  if (G.titleMenu === 'load') {
    const it = SLOTS.map(s => ({ s, d: Save.read(s) })).filter(o => o.d)
      .map(o => ({ label: '📂 ' + slotName(o.s), sub: Save.describe(o.d), act: () => Game.start(o.d) }));
    it.push({ label: '‹ Назад', act: () => { G.titleMenu = 'main'; } });
    return it;
  }
  if (G.titleMenu === 'confirm') {
    return [
      { label: '🐷 Да, начать заново', sub: 'Автосохранение перезапишется, слоты 1–3 останутся', accent: true, act: () => Game.start(null) },
      { label: '‹ Отмена', act: () => { G.titleMenu = 'main'; } },
    ];
  }
  const it = [];
  if (auto) it.push({ label: '▶ Продолжить', sub: Save.describe(auto), accent: true, act: () => Game.start(auto) });
  it.push({ label: '🐷 Новая игра', act: () => { if (auto) G.titleMenu = 'confirm'; else Game.start(null); } });
  if (SLOTS.some(s => s !== 'auto' && Save.read(s))) it.push({ label: '📂 Загрузить', act: () => { G.titleMenu = 'load'; } });
  return it;
}

function titleMenuY() { return Math.max(H * 0.47, 150); }

function updateTitle() {
  if (hit('Escape', 'Backspace') && G.titleMenu !== 'main') { G.titleMenu = 'main'; return; }
  Menu.run('title-' + G.titleMenu, titleItems(), titleMenuY());
}

function drawTitle(g) {
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, 'rgba(20,5,15,0.55)'); gr.addColorStop(1, 'rgba(20,5,15,0.88)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const s = clamp(Math.min(W / 900, H / 650), 0.45, 1.4);
  HUD.pigFace(g, W / 2, H * 0.13, 0.9 * s);
  logo(g, W / 2, H * 0.29, 100 * s);
  g.textAlign = 'center';
  g.font = `${Math.max(13, 20 * s)}px ${FONT}`;
  outlined(g, 'Город Свинополис. Угоняй. Хрюкай. Богатей.', W / 2, H * 0.29 + 72 * s, '#ffe7a3', '#000', 5);
  const bottom = Menu.draw(g, titleItems(), titleMenuY());
  if (!Touch.on && bottom < H - 90) {
    g.font = `${15 * Math.min(1, s + 0.2)}px ${FONT}`; g.textAlign = 'center';
    ['↑↓ и Enter — выбор в меню',
      'WASD — ходить и рулить · Пробел — ручник · E — сесть/выйти · Q — удар · T — телефон · M — карта · Esc — пауза']
      .forEach((l, i) => outlined(g, l, W / 2, H - 58 + i * 22, '#ddd', '#000', 4));
  }
  g.font = `${Math.max(12, 14 * s)}px ${FONT}`; g.textAlign = 'center';
  outlined(g, 'Разработано ' + STUDIO, W / 2, H - 10, '#ffd54a', '#000', 4);
}

// ---------- Пауза ----------

function pauseItems() {
  if (G.pauseMenu === 'save') {
    const it = ['1', '2', '3'].map(s => ({
      label: '💾 ' + slotName(s), sub: Save.read(s) ? 'Перезаписать: ' + Save.describe(Save.read(s)) : 'пусто',
      act: () => {
        const ok = Save.save(s); Save.save('auto');
        HUD.toast(ok ? `💾 Сохранено: ${slotName(s)}${Missions.cur ? ' (текущее задание не сохраняется)' : ''}` : '⚠ Не удалось сохранить');
        G.pauseMenu = 'main';
      },
    }));
    it.push({ label: '‹ Назад', act: () => { G.pauseMenu = 'main'; } });
    return it;
  }
  if (G.pauseMenu === 'controls') return Controls.items();
  if (G.pauseMenu === 'load') {
    const it = SLOTS.map(s => ({ s, d: Save.read(s) })).filter(o => o.d)
      .map(o => ({ label: '📂 ' + slotName(o.s), sub: Save.describe(o.d), act: () => Game.start(o.d) }));
    if (!it.length) it.push({ label: 'Сохранений пока нет', disabled: true, act() {} });
    it.push({ label: '‹ Назад', act: () => { G.pauseMenu = 'main'; } });
    return it;
  }
  return [
    { label: '▶  Продолжить', hint: 'Esc', act: () => { G.state = 'play'; } },
    { label: '💾  Сохранить игру', act: () => { G.pauseMenu = 'save'; } },
    { label: '📂  Загрузить', act: () => { G.pauseMenu = 'load'; } },
    { label: '🎮  Управление', act: () => { G.pauseMenu = 'controls'; } },
    { label: `🎥  Камера: ${G.camMode === 'locked' ? 'над машиной' : 'карта'}`, hint: 'V', act: () => Game.toggleCam() },
    { label: `${Sfx.on ? '🔊' : '🔇'}  Звук: ${Sfx.on ? 'вкл' : 'выкл'}`, hint: 'N', act: () => Sfx.toggle() },
    { label: Updater.label(), hint: 'U', accent: true, act: () => Game.checkUpdate() },
  ];
}

function pauseMenuY() { return clamp(H * 0.16, 52, 140); }

function updatePause() {
  if (hit('Escape', 'KeyP', 'Backspace')) { if (G.pauseMenu === 'main') G.state = 'play'; else G.pauseMenu = 'main'; return; }
  if (G.pauseMenu === 'main') {
    if (hit('KeyV')) { Game.toggleCam(); return; }
    if (hit('KeyN')) { Sfx.toggle(); return; }
    if (hit('KeyU')) { Game.checkUpdate(); return; }
  }
  Menu.run('pause-' + G.pauseMenu, pauseItems(), pauseMenuY());
}

function drawPause(g) {
  g.fillStyle = 'rgba(10,6,12,0.8)'; g.fillRect(0, 0, W, H);
  const s = clamp(H / 700, 0.6, 1.2), y0 = pauseMenuY();
  const title = { main: 'ПАУЗА', save: 'СОХРАНИТЬ В СЛОТ', load: 'ЗАГРУЗИТЬ ИГРУ', controls: 'УПРАВЛЕНИЕ' }[G.pauseMenu];
  g.textAlign = 'center'; g.font = `${Math.round(30 * s + 6)}px ${FONT}`;
  outlined(g, title, W / 2, y0 - 14 * s, '#ff8fc0', '#000', 6);
  let y = Menu.draw(g, pauseItems(), y0) + 22 * s;
  g.textAlign = 'center'; g.font = `${Math.round(14 * s + 3)}px ${FONT}`;
  if (G.pauseMenu === 'main') {
    const um = Updater.message();
    if (um) for (const l of wrapText(g, um, Math.min(480, W - 32))) { outlined(g, l, W / 2, y, '#ffd54a', '#000', 4); y += 20 * s + 4; }
    if (y < H - 8) outlined(g, `${appVersion()} · © ${STUDIO}`, W / 2, y, '#bbb', '#000', 4);
  } else if (G.pauseMenu === 'save' && Missions.cur && y < H - 8) {
    outlined(g, 'Сейчас идёт задание — оно не сохранится, придётся взять заново.', W / 2, y, '#ffd54a', '#000', 4);
  }
}

// автосохранение при сворачивании и закрытии
document.addEventListener('visibilitychange', () => { if (document.hidden) Save.save(); });
window.addEventListener('pagehide', () => Save.save());
