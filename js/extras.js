'use strict';
// ---------- Достижения, свой гараж, настройки управления ----------

// ---------- Достижения ----------
const ACH = [
  { id: 'car', name: 'Первая тачка', desc: 'Сесть в любую машину', stat: 'cars', goal: 1, reward: 100 },
  { id: 'jack', name: 'Угонщик', desc: 'Угнать 10 машин с водителем', stat: 'jacks', goal: 10, reward: 500 },
  { id: 'peds', name: 'Кегельбан', desc: 'Сбить машиной 50 прохожих', stat: 'peds', goal: 50, reward: 500 },
  { id: 'ko', name: 'Боксёр', desc: 'Нокаутировать 20 прохожих', stat: 'kos', goal: 20, reward: 500 },
  { id: 'stars5', name: 'Враг народа', desc: 'Получить 5 звёзд розыска', stat: 'maxstars', goal: 5, reward: 1000 },
  { id: 'threat', name: 'Национальная угроза', desc: 'Зажечь первую радужную звезду', stat: 'threat', goal: 1, reward: 3000 },
  { id: 'threat2', name: 'Континентальная угроза', desc: 'Зажечь вторую радужную звезду', stat: 'threat2', goal: 1, reward: 5000 },
  { id: 'threat3', name: 'Глобальная угроза', desc: 'Зажечь третью радужную звезду', stat: 'threat3', goal: 1, reward: 10000 },
  { id: 'prank', name: 'Телефонный террорист', desc: 'Сообщить в ППС о ложном теракте', stat: 'prank', goal: 1, reward: 100 },
  { id: 'escape', name: 'Неуловимый', desc: 'Оторваться от погони с 3+ звёздами', stat: 'escapes', goal: 1, reward: 700 },
  { id: 'paint', name: 'Новый образ', desc: 'Перекраситься в Хрю-Покраске', stat: 'paints', goal: 1, reward: 150 },
  { id: 'scrap', name: 'Металлолом', desc: 'Сдать 5 машин в Хрюк-Утиль', stat: 'scraps', goal: 5, reward: 400 },
  { id: 'taxi', name: 'Шеф, гони!', desc: 'Сделать 10 поездок на такси', stat: 'taxi', goal: 10, reward: 800 },
  { id: 'pizza', name: 'Пиццамен', desc: 'Развезти заказ пиццы', stat: 'pizza', goal: 1, reward: 300 },
  { id: 'race', name: 'Гонщик', desc: 'Выиграть 3 гонки', stat: 'races', goal: 3, reward: 800 },
  { id: 'hj', name: 'Хрю-Прыгун', desc: 'Пройти уровень «Хрю-Прыг»', stat: 'arcade', goal: 1, reward: 300 },
  { id: 'story', name: 'Сам себе Бекон', desc: 'Пройти сюжет Дяди Бекона', stat: 'story', goal: 6, reward: 2000 },
  { id: 'speed', name: 'Ракета', desc: 'Разогнаться до 200 км/ч', stat: 'topspeed', goal: 200, reward: 400 },
  { id: 'drift', name: 'Король дрифта', desc: 'Дрифтовать 4 секунды подряд', stat: 'drift', goal: 4, reward: 400 },
  { id: 'garage', name: 'Домовладелец', desc: 'Купить свой гараж', stat: 'garages', goal: 1, reward: 300 },
  { id: 'collector', name: 'Коллекционер', desc: 'Заполнить все 4 места в гараже', stat: 'garagefull', goal: 4, reward: 1000 },
  { id: 'online', name: 'Компанейский', desc: 'Сыграть в одной комнате с другом', stat: 'online', goal: 1, reward: 200 },
  { id: 'gift', name: 'Щедрый', desc: 'Перевести деньги другому игроку', stat: 'gifts', goal: 1, reward: 200 },
  { id: 'rich', name: 'Главный Боров', desc: `Накопить ${fmtMoney(50000)}`, stat: 'money', goal: 50000, reward: 5000 },
];

const Ach = {
  drift: 0, t: 0,
  add(stat, n = 1) { G.stats[stat] = (G.stats[stat] || 0) + n; this.check(); },
  set(stat, v) { if ((G.stats[stat] || 0) < v) { G.stats[stat] = v; this.check(); } },
  check() {
    if (!G.ach || G.state === 'title') return;
    for (const a of ACH) if (!G.ach[a.id] && (G.stats[a.stat] || 0) >= a.goal) this.unlock(a);
  },
  unlock(a) {
    G.ach[a.id] = Date.now();
    P.money += a.reward;
    HUD.big('🏆 ' + a.name, `${a.desc} · +${fmtMoney(a.reward)}`, '#ffd54a', 3.2);
    Sfx.jingle(true); Sfx.cash();
    Save.save();
  },
  count() { return ACH.filter(a => G.ach && G.ach[a.id]).length; },
  tick(dt) {
    if (G.state !== 'play') return;
    const c = P.car;
    if (c && c.state === 'ok') {
      this.set('topspeed', Math.floor(Math.abs(c.fwd()) * 0.36));
      if (c.slip > 0.45 && c.speed > 160) { this.drift += dt; this.set('drift', Math.floor(this.drift)); } else this.drift = 0;
    } else this.drift = 0;
    this.t -= dt;
    if (this.t <= 0) { this.t = 1; this.set('money', Math.floor(P.money)); this.set('maxstars', Police.stars()); }
  },
};

// ---------- Свой гараж ----------
const Garage = {
  PRICE: 2000, SLOTS: 4,
  place() { return World.places.home; },
  near() { const p = this.place(); return !!p && near(p, 85) && (!P.car || P.car.speed < 110); },

  open() { G.state = 'garage'; G.click = null; Menu.id = ''; Sfx.click(); },
  close() { G.state = 'play'; },

  items() {
    const g = G.garage, it = [];
    if (!g.owned) {
      it.push({ label: `🏠 Купить гараж — ${fmtMoney(this.PRICE)}`, sub: P.money >= this.PRICE ? `${this.SLOTS} места, машины в нём чинятся и сохраняются` : 'Не хватает денег', disabled: P.money < this.PRICE, accent: true,
        act: () => { P.money -= this.PRICE; g.owned = true; Ach.add('garages'); Sfx.cash(); HUD.big('ГАРАЖ ТВОЙ!', 'Заезжай и ставь тачки', '#9ccc65', 2.5); Save.save(); } });
    } else {
      const c = P.car;
      if (c) {
        const bad = c.state !== 'ok' ? 'Горящую тачку не пустят' : c.mission ? 'Эта тачка нужна для задания' : g.cars.length >= this.SLOTS ? 'Все места заняты' : null;
        it.push({ label: `🅿 Поставить «${c.m.name}»`, sub: bad || `Мест занято ${g.cars.length}/${this.SLOTS}. В гараже её починят`, disabled: !!bad, accent: true, act: () => this.store() });
      }
      g.cars.forEach((sc, i) => it.push({
        label: `🚗 Забрать «${MODELS[sc.model] ? MODELS[sc.model].name : sc.model}»`, sub: P.car ? 'Сначала выйди из машины или поставь её' : 'Выедет из ворот', disabled: !!P.car,
        act: () => this.take(i),
      }));
      if (!g.cars.length && !c) it.push({ label: 'Гараж пуст', sub: 'Заезжай на машине и жми OK', disabled: true, act() {} });
    }
    it.push({ label: '‹ Закрыть', act: () => this.close() });
    return it;
  },

  store() {
    const c = P.car, g = G.garage;
    g.cars.push({ model: c.model, color: c.color });
    Game.exitCar(true); c.dead = true;
    Ach.set('garagefull', g.cars.length);
    HUD.toast(`🅿 «${c.m.name}» в гараже`); Sfx.door(); Save.save();
    this.close();
  },

  take(i) {
    const g = G.garage, sc = g.cars[i], p = this.place();
    const s = World.snapLane(p.x, p.y, 0) || { x: p.x, y: p.y, dir: 0 };
    const c = new Car(sc.model, s.x, s.y, (s.dir || 0) * Math.PI / 2, sc.color);
    for (const o of G.cars) if (o.driver !== 'player' && d2(o.x, o.y, c.x, c.y) < 80 * 80) o.dead = true;
    G.cars.push(c);
    g.cars.splice(i, 1);
    P.x = c.x; P.y = c.y;
    Game.enterCar(c); Save.save();
    this.close();
  },

  update() {
    if (hit('Escape', 'Backspace')) { this.close(); return; }
    Menu.run('garage', this.items(), this.menuY());
  },
  menuY() { return clamp(H * 0.2, 60, 150); },
  draw(g) {
    g.fillStyle = 'rgba(10,14,8,0.78)'; g.fillRect(0, 0, W, H);
    const s = clamp(H / 700, 0.6, 1.2), y0 = this.menuY();
    g.textAlign = 'center'; g.font = `${Math.round(30 * s + 6)}px ${FONT}`;
    outlined(g, G.garage.owned ? `ТВОЙ ГАРАЖ · ${G.garage.cars.length}/${this.SLOTS}` : 'ГАРАЖ ПРОДАЁТСЯ', W / 2, y0 - 14 * s, '#9ccc65', '#000', 6);
    Menu.draw(g, this.items(), y0);
  },
};

// ---------- Настройки сенсорного управления ----------
const Controls = {
  size: 1, sens: 1, mode: 'wheel',
  SIZES: [0.85, 1, 1.15], SIZE_N: ['маленькие', 'средние', 'большие'],
  SENS: [1.9, 1.4, 1.0], SENS_N: ['низкая', 'средняя', 'высокая'],
  load() {
    try { const o = JSON.parse(localStorage.getItem('swinauto.controls') || '{}'); Object.assign(this, { size: o.size ?? 1, sens: o.sens ?? 1, mode: o.mode || 'wheel' }); } catch (e) { /* по умолчанию */ }
  },
  save() { try { localStorage.setItem('swinauto.controls', JSON.stringify({ size: this.size, sens: this.sens, mode: this.mode })); } catch (e) { /* без хранилища */ } },
  k() { return this.SIZES[this.size]; },
  steerDiv() { return this.SENS[this.sens]; },
  items() {
    return [
      { label: `🔘 Кнопки и руль: ${this.SIZE_N[this.size]}`, act: () => { this.size = (this.size + 1) % 3; this.save(); } },
      { label: `🎯 Чувствительность руля: ${this.SENS_N[this.sens]}`, act: () => { this.sens = (this.sens + 1) % 3; this.save(); } },
      { label: `🕹 Поворот: ${this.mode === 'wheel' ? 'руль-колесо' : 'кнопки ◀ ▶'}`, act: () => { this.mode = this.mode === 'wheel' ? 'buttons' : 'wheel'; this.save(); } },
      { label: '‹ Назад', act: () => { G.pauseMenu = 'main'; } },
    ];
  },
};
Controls.load();
