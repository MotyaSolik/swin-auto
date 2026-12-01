'use strict';
// ---------- Миссии и подработки ----------
const GOAL_MONEY = 50000;
const near = (p, r) => { const o = playerPos(); return !!p && d2(o.x, o.y, p.x, p.y) < r * r; };
const inCarNear = (p, r, maxSp = 1e9) => !!P.car && near(p, r) && P.car.speed < maxSp;
const PL = id => World.places[id];

function spawnMissionCar(model, color, minD = 1000, maxD = 1800) {
  const o = playerPos();
  let c = spawnLaneCar(model, o.x, o.y, minD, maxD, { color, driver: model === 'gang' ? 'gang' : 'ai' });
  if (!c) c = spawnLaneCar(model, o.x, o.y, 500, 2600, { color, driver: model === 'gang' ? 'gang' : 'ai', visible: true });
  if (c) c.mission = true;
  return c;
}

function removeCar(c) { if (c) c.dead = true; }

// Маршрут гонки по перекрёсткам: чаще прямо, без разворотов назад и без повторных перекрёстков.
function raceRoute(sx, sy, n) {
  const W = World, nI = W.vx.length, nJ = W.hy.length;
  let bi = 0, bj = 0, bd = 1e18;
  for (let i = 0; i < nI; i++) for (let j = 0; j < nJ; j++) {
    const d = d2(W.nodeX(i), W.nodeY(j), sx, sy); if (d < bd) { bd = d; bi = i; bj = j; }
  }
  const can = (i, j, d) => d === 0 ? i < nI - 1 && W.segH[j][i] : d === 2 ? i > 0 && W.segH[j][i - 1] : d === 1 ? j < nJ - 1 : j > 0;
  const mv = (i, j, d) => [i + (d === 0) - (d === 2), j + (d === 1) - (d === 3)];
  const seen = new Set([bi + ',' + bj]), pts = [];
  let i = bi, j = bj, dir = -1, straight = 0;
  for (let k = 0; k < n; k++) {
    let best = null;
    for (let tries = 0; tries < 16 && !best; tries++) {
      const opts = [0, 1, 2, 3].filter(d => d !== (dir + 2) % 4 && can(i, j, d));
      if (!opts.length) break;
      const w = opts.map(d => (d === dir && straight < 2 ? 3 : 1));
      let r = Math.random() * w.reduce((a, b) => a + b, 0), d = opts[0];
      for (let q = 0; q < opts.length; q++) { r -= w[q]; if (r <= 0) { d = opts[q]; break; } }
      let [ni, nj] = mv(i, j, d);
      if (randi(0, 1) && can(ni, nj, d)) [ni, nj] = mv(ni, nj, d);   // иногда отрезок в два квартала
      if (!seen.has(ni + ',' + nj) || tries > 12) best = { ni, nj, d };
    }
    if (!best) break;
    straight = best.d === dir ? straight + 1 : 0;
    dir = best.d; i = best.ni; j = best.nj; seen.add(i + ',' + j);
    pts.push({ x: W.nodeX(i), y: W.nodeY(j) });
  }
  return pts;
}

// ---------- Сюжет ----------
const STORY = [
  {
    title: 'Первая тачка', reward: 500,
    brief: 'Ну здравствуй, поросёнок. Говорят, ты шустрый. Проверим.\nМне нужна тачка — любая, хоть корыто на колёсах. Подойди к машине, жми E, выкинь водилу — и пригони её ко мне в гараж. Только не поцарапай... сильно.',
    steps: [
      { text: 'Угони любую машину (подойди и жми E)', check: () => !!P.car },
      { text: () => P.car ? 'Пригони тачку в гараж Бекона' : 'Сядь в машину!', target: () => P.car ? PL('bacon') : null, check: () => inCarNear(PL('bacon'), 75, 160) },
    ],
    done() { const c = P.car; Game.exitCar(true); removeCar(c); HUD.say('Бекон: «Неплохо, поросёнок. Держи на корм.»', '#ff8fc0', 3.5); },
  },
  {
    title: 'Трюфельный фургон', reward: 1500, time: 260,
    brief: 'Эти клыкастые из банды «Кабаны» увели мой фургон с трюфелями. Зелёный такой Бекон-Фургон, катается по городу как ни в чём не бывало.\nВерни его. Водителя можно... вежливо попросить выйти.',
    start(m) { m.data.van = spawnMissionCar('van', '#3f8f3a'); },
    steps: [
      { text: 'Найди и угони зелёный фургон «Кабанов»', target: m => m.data.van, check: m => P.car === m.data.van,
        done() { Police.crime(0, 1); HUD.say('Кабаны настучали в ППС! Гони в гараж — там не найдут.', '#ff6b6b', 3); } },
      { text: m => P.car === m.data.van ? 'Пригони фургон в гараж Бекона' : 'Вернись в фургон!',
        target: m => P.car === m.data.van ? PL('bacon') : m.data.van,
        check: m => P.car === m.data.van && near(PL('bacon'), 90) },
    ],
    failIf: m => (!m.data.van || m.data.van.state !== 'ok' || m.data.van.dead) ? 'Фургон уничтожен! Трюфели превратились в чипсы.' : null,
    done(m) { Game.exitCar(true); removeCar(m.data.van); Police.clearWanted(); HUD.say('Бекон закрыл ворота — ППС потеряла след. «Мои трюфельки! Иди сюда, обниму... нет, не надо.»', '#ff8fc0', 4.5); },
    cleanup(m) { if (m.data.van) m.data.van.mission = false; },
  },
  {
    title: 'Знакомство с ППС', reward: 2500,
    brief: 'Патрульно-Поросячья Служба совсем распоясалась. Надо показать им, кто в хлеву хозяин.\nНабери ТРИ звезды розыска, а потом оторвись от погони.\nПодсказка: «Хрю-Покраска» перекрашивает тачку — и копы тебя не узнают.',
    steps: [
      { text: () => `Набери 3 звезды розыска (сейчас: ${Police.stars()})`, check: () => Police.stars() >= 3 },
      { text: 'Оторвись от ППС!', target: () => nearestPaint(), check: () => Police.wanted < 1 },
    ],
  },
  {
    title: 'Грязные колёса', reward: 3000,
    brief: 'Мой племянник Шкварка поспорил на МОИ деньги, что ты проедешь трассу быстрее всех.\nСадись в тачку пошустрее, езжай к старту гонки и проходи чекпоинты. Не подведи племянника. И деньги.',
    start(m) { m.data.cps = raceRoute(PL('race').x, PL('race').y, 8); m.data.ci = 0; },
    steps: [
      { text: () => P.car ? 'Езжай на старт гонки' : 'Угони машину и езжай на старт', target: () => PL('race'), check: () => inCarNear(PL('race'), 90) },
      { text: m => `Чекпоинт ${m.data.ci + 1} / ${m.data.cps.length}`, cp: true,
        start(m) { let d = 0, px = PL('race').x, py = PL('race').y; for (const c of m.data.cps) { d += dist(px, py, c.x, c.y); px = c.x; py = c.y; } m.timeLeft = d / 250 + 20; HUD.big('СТАРТ!', 'Жёлтый — сейчас, голубой — следующий', '#3fc8ff', 2.2); Sfx.jingle(true); },
        target: m => m.data.cps[m.data.ci], next: m => m.data.cps[m.data.ci + 1], check: m => raceCheck(m) },
    ],
  },
  {
    title: 'Кабаний налёт', reward: 5000, time: 300,
    brief: 'Кабаны обнаглели: три их тачки «Кабан GT» колесят по моему району.\nРазбей их в хлам. Таран — лучший аргумент. Если твоя тачка задымится — меняй на новую, их в городе полно.',
    start(m) { m.data.g = [0, 1, 2].map(() => spawnMissionCar('gang', '#2f6b2f', 900, 2200)).filter(Boolean); },
    steps: [
      { text: m => `Уничтожь тачки «Кабанов»: ${m.data.g.filter(c => c.state !== 'ok').length} / ${m.data.g.length}`,
        target: m => { const o = playerPos(); let b = null, bd = 1e18; for (const c of m.data.g) if (c.state === 'ok') { const d = d2(c.x, c.y, o.x, o.y); if (d < bd) { bd = d; b = c; } } return b; },
        check: m => m.data.g.every(c => c.state !== 'ok') },
    ],
    cleanup(m) { for (const c of m.data.g) c.mission = false; },
  },
  {
    title: 'Большая копилка', reward: 15000,
    brief: 'Последнее дело, сынок. Свинский Банк.\nПодъезжаешь, стоишь, пока мои ребята грузят мешки, и валишь. ППС будет злая, как кабан с похмелья. Оторвись от неё и привези бабки в гараж.',
    steps: [
      { text: 'Подъезжай к Свинскому Банку', target: () => PL('bank'), check: () => near(PL('bank'), 90) },
      { text: m => near(PL('bank'), 130) ? `Грузим мешки... ${Math.ceil(9 - (m.data.load || 0))} с` : 'Вернись к банку!', target: () => PL('bank'),
        check: (m, dt) => { if (near(PL('bank'), 130)) m.data.load = (m.data.load || 0) + dt; return m.data.load >= 9; },
        done() { Police.crime(0, 3); HUD.big('ТРЕВОГА!', 'Ограбление банка!', '#ff4040', 2); } },
      { text: 'Оторвись от ППС!', target: () => nearestPaint(), check: () => Police.wanted < 1 },
      { text: 'Привези бабки в гараж Бекона', target: () => PL('bacon'), check: () => near(PL('bacon'), 80) },
    ],
    done() { HUD.say('Бекон: «Ну всё, поросёнок, ты вырос. Теперь ты сам себе Бекон!»', '#ff8fc0', 4); },
  },
];

function nearestPaint() {
  const o = playerPos(), a = PL('paint1'), b = PL('paint2');
  if (!a) return b; if (!b) return a;
  return d2(o.x, o.y, a.x, a.y) < d2(o.x, o.y, b.x, b.y) ? a : b;
}

function raceCheck(m) {
  const cp = m.data.cps[m.data.ci];
  if (P.car && near(cp, 115)) {
    m.data.ci++; Sfx.click(); FX.text(cp.x, cp.y, 'ЧЕКПОИНТ!', '#3fc8ff');
    if (m.data.ci >= m.data.cps.length) return true;
  }
  return false;
}

// ---------- Подработки ----------
function taxiJob(n = 1) {
  return {
    title: 'Бомбила', side: 'taxi', reward: 0, chain: () => taxiJob(n + 1),
    start(m) {
      const o = playerPos();
      const p = World.randomRoadPoint(o.x, o.y, 500, 1600);
      const w = World.nearestTile(p.x, p.y, [TL.WALK]);
      const ped = spawnPed(w.x, w.y);
      if (ped) { ped.special = 'wait'; ped.mission = true; }
      m.data.ped = ped; m.data.n = n;
    },
    steps: [
      { text: () => P.car ? 'Подбери пассажира' : 'Нужна тачка! Угони любую', target: m => m.data.ped,
        check: m => { const p = m.data.ped; if (!p || p.state === 'down' || p.dead) { m.failMsg = 'Пассажира сбили... Плохой из тебя таксист.'; return false; } return P.car && P.car.state === 'ok' && near(p, 85) && P.car.speed < 70; },
        done(m) { m.data.ped.dead = true; Sfx.door(); const o = playerPos(); m.data.dest = World.randomRoadPoint(o.x, o.y, 900, 2400); m.data.addr = World.streetName(m.data.dest.x, m.data.dest.y); m.data.dist = dist(o.x, o.y, m.data.dest.x, m.data.dest.y); HUD.say(pick(['Пассажир: «Шеф, гони, опаздываю на свиданку!»', 'Пассажир: «Только не по лужам, я в новом пиджаке.»', 'Пассажир: «Плачу желудями... шучу, деньгами.»', 'Пассажир: «Включи Свиношансон, а?»']), '#ffd23f', 3); } },
      { text: m => P.car ? `Отвези пассажира: ${m.data.addr}` : 'Пассажир ждёт в машине... то есть вернись в машину!', target: m => m.data.dest,
        start(m) { m.timeLeft = m.data.dist / 230 + 14; },
        check: m => inCarNear(m.data.dest, 80, 120) },
    ],
    failIf: m => m.failMsg || (m.step === 1 && !P.car && m.data.leftT > 6 ? 'Ты бросил пассажира' : null),
    tick(m, dt) { if (m.step === 1 && !P.car) m.data.leftT = (m.data.leftT || 0) + dt; else m.data.leftT = 0; },
    payout(m) { return Math.round(120 + m.data.dist * 0.18 + Math.max(0, m.timeLeft) * 6); },
  };
}

function pizzaJob() {
  return {
    title: 'Пицца «Хрю-Хрю»', side: 'pizza', reward: 0, time: 150,
    brief: 'Три горячие пиццы с желудями! Развези по адресам, пока не остыли. Можно пешком, но на колёсах быстрее.',
    start(m) {
      const o = playerPos(); m.data.d = [];
      let px = o.x, py = o.y;
      for (let k = 0; k < 3; k++) { const p = World.randomRoadPoint(px, py, 600, 1500); const w = World.nearestTile(p.x, p.y, [TL.WALK]); m.data.d.push(w); px = w.x; py = w.y; }
      m.data.i = 0;
    },
    steps: [{
      text: m => `Доставь пиццу ${m.data.i + 1}/3: ${World.streetName(m.data.d[m.data.i].x, m.data.d[m.data.i].y)}`,
      target: m => m.data.d[m.data.i],
      check: m => {
        if (near(m.data.d[m.data.i], 70)) {
          const tip = randi(150, 350); P.money += tip; m.data.earn = (m.data.earn || 0) + tip;
          FX.text(m.data.d[m.data.i].x, m.data.d[m.data.i].y, '+' + fmtMoney(tip)); Sfx.cash();
          HUD.say(pick(['Клиент: «Спасибо! А где кетчуп?»', 'Клиент: «Холодная!.. Шучу, держи чаевые.»', 'Клиент: «Хрю-хрю, вкуснятина!»']), '#ff9a4a', 2.5);
          m.data.i++;
          return m.data.i >= 3;
        }
        return false;
      },
    }],
    payout(m) { return Math.round(Math.max(0, m.timeLeft) * 5); },
  };
}

function raceJob() {
  return {
    title: 'Гонка «Грязные колёса»', side: 'race', reward: 1200,
    brief: 'Восемь чекпоинтов, таймер тикает. Успеешь — получишь $1 200. Нужна машина.',
    start(m) { m.data.cps = raceRoute(PL('race').x, PL('race').y, 8); m.data.ci = 0; },
    steps: STORY[3].steps,
  };
}

function arcadeJob() {
  const first = !(G.stats.arcade > 0);
  return {
    title: 'Хрю-Прыг', side: 'arcade', reward: first ? 750 : 250,
    brief: first
      ? 'Дядь, выручай! Я двадцатый раз падаю на вилках в «Хрю-Прыг». Вот мой телефон — пройди уровень до конца! Касание экрана — прыжок, держи палец, чтобы прыгать сразу после приземления.'
      : 'Опять я застрял! Пройди ещё разок, а? Заплачу карманными.',
    start(m) { m.data.done = false; m.data.quit = false; HJ.open(() => { m.data.done = true; }, () => { m.data.quit = true; }); },
    steps: [{ text: 'Пройди уровень в «Хрю-Прыг»', check: m => m.data.done }],
    failIf: m => (m.data.quit ? 'Ты вернул телефон, не пройдя уровень' : null),
    done() { Ach.add('arcade'); HUD.say('Хрюнька: «Ура! Ты лучший! Держи мои карманные.»', '#c792ff', 4); },
  };
}

// ---------- Менеджер миссий ----------
const GIVERS = [
  { id: 'bacon', kind: 'story', name: 'Дядя Бекон', color: '#ff4fa0', letter: 'Б' },
  { id: 'taxi', kind: 'taxi', name: 'Таксопарк «Пятак»', color: '#ffd23f', letter: 'Т' },
  { id: 'pizza', kind: 'pizza', name: 'Пиццерия «Хрю-Хрю»', color: '#ff7a1a', letter: 'П' },
  { id: 'race', kind: 'race', name: 'Гонки «Грязные колёса»', color: '#3fc8ff', letter: 'Г' },
  { id: 'arcade', kind: 'arcade', name: 'Игротека «Пятачок»', color: '#a46bff', letter: 'И' },
];
const SERVICES = [
  { id: 'paint1', name: 'Хрю-Покраска', color: '#4fc94f', letter: 'К' },
  { id: 'paint2', name: 'Хрю-Покраска', color: '#4fc94f', letter: 'К' },
  { id: 'scrap', name: 'Хрюк-Утиль', color: '#bdbdad', letter: '$' },
  { id: 'home', name: 'Твой гараж', color: '#9ccc65', letter: 'Д' },
  { id: 'lawyer', name: 'Адвокат Свинкин', color: '#5b8cff', letter: 'А' },
  { id: 'gunshop', name: 'Оружейная «Хрю-Ствол»', color: '#e05545', letter: 'О' },
  { id: 'hospital', name: 'Больница', color: '#ff5252', letter: '+' },
  { id: 'police', name: 'Участок ППС', color: '#5b8cff', letter: '★' },
];

const Missions = {
  cur: null, storyIdx: 0, nextT: 0, nextDef: null, giverNear: null, serviceCd: 0,

  start(def) {
    this.cur = { def, step: 0, timeLeft: def.time || null, data: {} };
    def.start && def.start(this.cur);
    this.enterStep();
    HUD.big(def.title.toUpperCase(), def.side ? 'Подработка' : 'Миссия', '#ffd54a', 2);
    Sfx.jingle(true);
  },
  enterStep() { const s = this.cur.def.steps[this.cur.step]; s.start && s.start(this.cur); },
  step() { return this.cur ? this.cur.def.steps[this.cur.step] : null; },
  text() {
    const s = this.step(); if (!s) return null;
    return typeof s.text === 'function' ? s.text(this.cur) : s.text;
  },
  next() {   // следующая цель после текущей (для гонок)
    const s = this.step(); if (!s || !s.next) return null;
    return s.next(this.cur) || null;
  },
  target() {
    const s = this.step(); if (!s || !s.target) return null;
    const t = s.target(this.cur);
    return t && !t.dead ? t : null;
  },

  update(dt) {
    if (this.serviceCd > 0) this.serviceCd -= dt;
    if (this.nextDef) {
      this.nextT -= dt;
      if (this.nextT <= 0) { const d = this.nextDef; this.nextDef = null; if (!this.cur && P.car) this.start(d); }
    }
    const m = this.cur;
    if (!m) { this.updateGivers(); return; }
    this.giverNear = null;
    if (hit('Backspace')) { this.fail('Ты отказался от задания'); return; }
    const def = m.def;
    def.tick && def.tick(m, dt);
    if (m.timeLeft !== null) {
      m.timeLeft -= dt;
      if (m.timeLeft <= 0) { this.fail('Время вышло!'); return; }
    }
    const fr = def.failIf && def.failIf(m);
    if (fr) { this.fail(fr); return; }
    const s = this.step();
    if (s.check(m, dt)) {
      s.done && s.done(m);
      if (!s.cp) m.timeLeft = def.time ? m.timeLeft : null;
      m.step++;
      if (m.step >= def.steps.length) this.complete();
      else { Sfx.click(); this.enterStep(); }
    }
  },

  complete() {
    const m = this.cur, def = m.def;
    const pay = (def.reward || 0) + (def.payout ? def.payout(m) : 0);
    this.cur = null;
    def.done && def.done(m);
    def.cleanup && def.cleanup(m);
    P.money += pay; G.stats.missions++;
    if (def.side === 'taxi') Ach.add('taxi');
    if (def.side === 'pizza') Ach.add('pizza');
    if (def.side === 'race' || def.title === 'Грязные колёса') Ach.add('races');
    HUD.big(def.side ? 'ГОТОВО!' : 'МИССИЯ ВЫПОЛНЕНА!', pay ? '+' + fmtMoney(pay) : '', '#7CFF6B', 3);
    Sfx.jingle(true); Sfx.cash();
    if (!def.side) {
      this.storyIdx++; Ach.set('story', this.storyIdx);
      Dodo.news([null, 'У гаража Дяди Бекона замечена угнанная машина. Бекон: «Это подарок от племянника».', 'Банда «Кабанов» лишилась фургона с трюфелями. Кабаны в ярости, трюфели — в неизвестности.',
        'ППС: «Неизвестная свинка дразнила патрули и скрылась». Начальник ППС обещает разобраться.', 'Нелегальная гонка «Грязные колёса» парализовала город. Победитель неизвестен, грязь — повсюду.',
        'Разборка у Промзоны «Сало»: машины банды «Кабанов» горят. Кабаны обещают отомстить.', '⚡ ОГРАБЛЕН СВИНСКИЙ БАНК! Похищено $15 000. Подозревается свинка в золотой шляпе.'][this.storyIdx] || 'Дядя Бекон снова в деле? Источники сообщают о странной активности у гаража.', true);
      if (this.storyIdx >= STORY.length) setTimeout(() => HUD.say(`Цель: заработай ${fmtMoney(GOAL_MONEY)} и стань Главным Боровом Свинополиса!`, '#ffd54a', 6), 4200);
      const tips = ['Есть новое дело. Позвони, когда будешь готов.', 'Пора проучить ППС. Звони — расскажу.', 'Племянник Шкварка ждёт гонку. Звякни мне.',
        'Кабаны снова наглеют. Есть работа.', 'Последнее дело, сынок. Большое. Звони.'];
      const tip = tips[this.storyIdx - 1];
      if (tip) setTimeout(() => Phone.sms('Дядя Бекон', tip), 6000);
    }
    if (def.chain) { this.nextDef = def.chain(); this.nextT = 2.5; HUD.say('Следующий клиент через пару секунд... (Backspace — закончить смену)', '#ffd23f', 3); }
    Save.save();
  },

  fail(reason) {
    const m = this.cur; if (!m) return;
    this.cur = null; this.nextDef = null;
    m.def.cleanup && m.def.cleanup(m);
    if (m.data.ped && !m.data.ped.dead) m.data.ped.special = null;
    HUD.big('ПРОВАЛЕНО', reason || '', '#ff5050', 3);
    Sfx.jingle(false);
  },

  updateGivers() {
    this.giverNear = null;
    if (G.over) return;
    for (const gv of GIVERS) {
      const p = PL(gv.id);
      if (!p) continue;
      if (near(p, 70) && (!P.car || P.car.speed < 90)) { this.giverNear = gv; break; }
    }
    if (this.giverNear && hit('Enter', 'NumpadEnter')) this.openGiver(this.giverNear);
  },

  openGiver(gv) {
    if (gv.kind === 'story') {
      if (this.storyIdx < STORY.length) {
        const def = STORY[this.storyIdx];
        Game.dialog('Дядя Бекон', `Миссия ${this.storyIdx + 1}/${STORY.length}: «${def.title}»`, def.brief, `Награда: ${fmtMoney(def.reward)}`, () => this.start(def));
      } else {
        Game.dialog('Дядя Бекон', 'Свободный хряк', `У меня для тебя больше нет работы, поросёнок. Ты теперь сам себе Бекон.\nЗаработай ${fmtMoney(GOAL_MONEY)} на подработках и стань Главным Боровом Свинополиса! Таксуй, развози пиццу, гоняй, сдавай тачки на утиль.`, null, null);
      }
    } else if (gv.kind === 'taxi') {
      Game.dialog('Диспетчер Хрюня', 'Таксопарк «Пятак»', 'Работа простая: подбираешь пассажира, везёшь по адресу. Быстрее довёз — больше чаевых. Тачка любая, у нас без формальностей.\nСмена идёт, пока не нажмёшь Backspace.', 'Оплата: от $150 за поездку', () => this.start(taxiJob()));
    } else if (gv.kind === 'pizza') {
      const d = pizzaJob(); Game.dialog('Повар Окорок', d.title, d.brief, 'Оплата: чаевые + бонус за скорость', () => this.start(pizzaJob()));
    } else if (gv.kind === 'race') {
      const d = raceJob(); Game.dialog('Шкварка', d.title, d.brief, `Награда: ${fmtMoney(d.reward)}`, () => this.start(raceJob()));
    } else if (gv.kind === 'arcade') {
      const d = arcadeJob();
      Game.dialog('Племяш Хрюнька', 'Мини-игра «Хрю-Прыг»', d.brief, `Награда: ${fmtMoney(d.reward)}`, () => this.start(arcadeJob()));
    }
  },

  // Покраска, утиль, больница
  services(dt) {
    if (!P.car || this.serviceCd > 0 || G.over) return;
    const c = P.car;
    for (const id of ['paint1', 'paint2']) {
      const p = PL(id);
      if (p && near(p, 70) && c.speed < 140) {
        this.serviceCd = 6;
        if (c.state !== 'ok') { HUD.say('Горящие тачки не красим!', '#ff6b6b', 2); return; }
        if (Police.stars() >= 6) { HUD.say('Хрю-Покраска: «С радужной звездой? Нас всех посадят! Уезжай!»', '#ff6b6b', 3); return; }
        const price = Police.stars() > 0 ? 250 : 100;
        if (P.money < price) { HUD.say(`Покраска стоит ${fmtMoney(price)}. Денег нет — иди работай!`, '#ff6b6b', 2.5); return; }
        P.money -= price; c.color = pick(CAR_COLORS.filter(x => x !== c.color)); c.hp = c.m.hp; Ach.add('paints');
        const had = Police.stars() > 0; Police.clearWanted();
        HUD.big('ХРЮ-ПОКРАСКА', had ? 'Копы тебя не узнают! −' + fmtMoney(price) : 'Как новенькая! −' + fmtMoney(price), '#4fc94f', 2.5);
        Sfx.cash(); Save.save(); return;
      }
    }
    const s = PL('scrap');
    if (s && near(s, 70) && c.speed < 140) {
      this.serviceCd = 4;
      if (c.mission) { HUD.say('Эту тачку сдавать нельзя — она по делу!', '#ff6b6b', 2); return; }
      if (c.state !== 'ok') { HUD.say('Это уже не тачка, а угли.', '#ff6b6b', 2); return; }
      const v = Math.round(c.m.value * (0.3 + 0.7 * c.hp / c.m.hp) * (c.model === 'police' ? 1.5 : 1));
      Game.exitCar(true); removeCar(c);
      P.money += v; Sfx.cash(); FX.cash(P.x, P.y); Ach.add('scraps');
      HUD.big('ХРЮК-УТИЛЬ', `Сдал «${c.m.name}»: +${fmtMoney(v)}`, '#bdbdad', 2.5);
      Save.save();
    }
  },
};
