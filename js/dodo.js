'use strict';
// ---------- Мессенджер Dodo: адвокат, хакер, барыга, канал новостей и друзья ----------
const DODO_LAWYER = '4343', DODO_HACKER = '4040', DODO_DEALER = '7777', DODO_NEWS = '1000';
const DODO_USERS = {
  [DODO_LAWYER]: { name: 'Адвокат Свинкин', face: '#5b8cff', hello: 'Слушаю. Если проблемы с ППС — напишите «ППС».', quick: ['ППС', 'Сколько стоит?', 'Привет'] },
  [DODO_HACKER]: { name: 'Пятачок404 💻', face: '#3fe0c5', hello: 'h3ll0. Пр4йс: «Камеры» $1 500, «Светофоры» $800, «Радуга» $15 000.', quick: ['Камеры', 'Светофоры', 'Радуга', 'Прайс'] },
  [DODO_DEALER]: { name: 'Кабан-Логистик 📦', face: '#3f8f3f', hello: 'Доставка стволов в любую точку и заказы на тачки. Пиши «Оружие» или «Заказ».', quick: ['Оружие', 'Рогатка', 'Водяной', 'Глушитель', 'Чесалка', 'Бронежилет', 'Заказ', 'Отмена заказа'] },
  [DODO_NEWS]: { name: '📢 Хрю-Новости', face: '#ff4fa0', channel: true, hello: 'Канал новостей Свинополиса. Подписка оформлена автоматически.' },
};
const DODO_QUICK = DODO_USERS[DODO_LAWYER].quick;
// цены барыги: дороже магазина, зато с доставкой
const DEALER_GOODS = [
  { id: 'sling', re: /рогат/, price: 450 }, { id: 'water', re: /вод/, price: 750 }, { id: 'stun', re: /глуш/, price: 1200 },
  { id: 'scratch', re: /чесал/, price: 1500 }, { id: 'armor', re: /брон/, price: 1800 },
];
const ORDER_MODELS = ['compact', 'sedan', 'sedan', 'sports', 'pickup', 'van', 'taxi', 'truck'];

const Dodo = {
  newsT: 0, fillerT: 200, listening: false,

  data() { if (!G.dodo) G.dodo = { knows: false, chats: {} }; return G.dodo; },

  // свой Dodo ID — один на телефон (не зависит от сохранения), чтобы друзья всегда могли написать
  myId() {
    if (this._my) return this._my;
    let id = null;
    try { id = localStorage.getItem('swinauto.dodoId'); } catch (e) { /* без хранилища */ }
    if (!/^\d{4}$/.test(id || '') || DODO_USERS[id]) {
      do id = String(randi(1100, 9899)); while (DODO_USERS[id]);
      try { localStorage.setItem('swinauto.dodoId', id); } catch (e) { /* без хранилища */ }
    }
    return (this._my = id);
  },

  // игрок узнал ID адвоката
  learn(how) {
    const d = this.data();
    if (d.knows) return;
    d.knows = true;
    if (how) HUD.toast('🦤 Dodo ID адвоката: ' + DODO_LAWYER);
    Save.save();
  },

  // разовая подсказка: незнакомец пишет SMS со своим Dodo ID
  hint(key, from, text, delay = 2500) {
    const d = this.data(); d.hints = d.hints || {};
    if (d.hints[key]) return;
    d.hints[key] = true;
    setTimeout(() => { if (G.state !== 'title') Phone.sms(from, text); }, delay);
  },

  chat(id) {
    const d = this.data(), u = DODO_USERS[id];
    if (!d.chats[id] && u) d.chats[id] = { name: u.name, face: u.face, channel: !!u.channel, msgs: [{ me: false, text: u.hello, t: Date.now() }] };
    return d.chats[id];
  },

  addById(id) {
    const d = this.data();
    if (id === this.myId()) { HUD.toast('🦤 Это твой собственный ID'); return false; }
    if (!DODO_USERS[id]) {
      if (!Net.configured()) { HUD.toast('🦤 Пользователь с ID ' + id + ' не найден'); return false; }
      if (!d.chats[id]) d.chats[id] = { friend: true, name: 'Игрок · ' + id, face: Net.colorOf(id), msgs: [{ me: false, text: 'Чат создан. Если такой ID есть, игрок получит твои сообщения — даже если он сейчас не в игре.', t: Date.now() }] };
      this.listen();
    } else this.chat(id);
    Phone.chatId = id; Phone.screen = 'dodoChat'; Phone.sel = 0;
    Sfx.click();
    return true;
  },

  quick(id) { const c = this.data().chats[id], u = DODO_USERS[id]; return c && c.friend ? NET_PHRASES : u && u.quick ? u.quick : DODO_QUICK; },

  unread() { const d = this.data(); let n = 0; for (const id in d.chats) n += d.chats[id].unread || 0; return n; },

  send(id, text) {
    const c = this.data().chats[id];
    if (!c || c.channel) return;
    c.msgs.push({ me: true, text, t: Date.now() });
    if (c.msgs.length > 40) c.msgs.shift();
    Sfx.tone(980, 0.05, 'sine', 0.04);
    if (c.friend) { this.sendFriend(id, text); return; }
    setTimeout(() => this.reply(id, text), 1100);
  },

  answer(id, text) {
    const c = this.data().chats[id] || this.chat(id);
    if (!c) return;
    c.msgs.push({ me: false, text, t: Date.now() });
    if (c.msgs.length > 40) c.msgs.shift();
    if (!(G.state === 'phone' && Phone.screen === 'dodoChat' && Phone.chatId === id)) { c.unread = (c.unread || 0) + 1; HUD.toast('🦤 Dodo: ' + c.name); }
    Sfx.tone(1320, 0.07, 'sine', 0.05); Sfx.tone(1760, 0.1, 'sine', 0.05, null, 0.08);
    Save.save();
  },

  pay(id, price, what) {
    if (P.money < price) { this.answer(id, `${what} стоит ${fmtMoney(price)}. Денег не хватает.`); return false; }
    P.money -= price; Sfx.cash();
    return true;
  },

  reply(id, text) {
    const t = text.trim().toLowerCase();
    if (id === DODO_LAWYER) return this.replyLawyer(id, t);
    if (id === DODO_HACKER) return this.replyHacker(id, t);
    if (id === DODO_DEALER) return this.replyDealer(id, t);
  },

  replyLawyer(id, t) {
    const price = Missions.cur ? 500 : 350;
    if (t === 'ппс') {
      const s = Police.stars();
      if (s === 0) return this.answer(id, 'Вас никто не ищет. Пока что.');
      if (s >= 6) return this.answer(id, `Радужная звезда? Нет-нет-нет. Это угроза ${THREATS[s - 6].level} уровня, я в это не лезу. Говорят, есть один хакер...`);
      if (P.money < price) return this.answer(id, `Нужно ${fmtMoney(price)}. Пополните счёт и пишите.`);
      P.money -= price; Sfx.cash();
      if (s - 1 <= 0) Police.clearWanted(); else { Police.wanted = s - 1; Police.calm = 0; }
      return this.answer(id, `Готово, договорился. Звёзд: ${Math.max(0, s - 1)}. −${fmtMoney(price)}`);
    }
    if (t.includes('сколько') || t.includes('цена') || t.includes('стоит')) return this.answer(id, 'Одна звезда — $350. Если вы на деле — $500: риск, понимаете ли.');
    if (t.includes('привет') || t.includes('здрав')) return this.answer(id, 'Здравствуйте. Ближе к делу: «ППС» — и я сниму звезду.');
    return this.answer(id, 'Пишите по делу: «ППС» — сниму звезду розыска.');
  },

  // хакер: ослепить камеры, сломать светофоры, стереть радужную звезду
  replyHacker(id, t) {
    const s = Police.stars();
    if (t.includes('камер')) {
      if (!s) return this.answer(id, 'Т3бя никто не ищ3т. Камеры и так спят.');
      if (!this.pay(id, 1500, 'Взлом камер')) return;
      Police.blind = 20;
      HUD.say('💻 Камеры ППС ослеплены на 20 с — прячься!', '#3fe0c5', 3);
      return this.answer(id, 'Г0т0в0. Камеры ППС слепые 20 секунд. Если копы тебя не видят — звёзды гаснут. −$1 500');
    }
    if (t.includes('светофор')) {
      if (!this.pay(id, 800, 'Взлом светофоров')) return;
      Lights.hackT = 30;
      HUD.say('💻 Все светофоры красные: город встал!', '#3fe0c5', 3);
      return this.answer(id, 'Вс3 св3тоф0ры красные на 30 с. Город стоит, а ты — едешь. −$800');
    }
    if (t.includes('радуг')) {
      if (s < 6) return this.answer(id, 'Радужной звезды нет. Приходи, когда станешь угрозой.');
      if (!this.pay(id, 15000, 'Радужная звезда')) return;
      Police.dropLevel();
      HUD.say('💻 Хакер стёр одну радужную звезду!', '#c792ff', 3);
      return this.answer(id, 'Взл0мал базу правительства. Одна радужная звезда стёрта. Мы не знакомы. −$15 000');
    }
    if (t.includes('прайс') || t.includes('цен') || t.includes('сколько') || t.includes('привет')) return this.answer(id, DODO_USERS[DODO_HACKER].hello);
    return this.answer(id, 'н3 п0нял. Пиши: «Камеры», «Светофоры» или «Радуга».');
  },

  // барыга: доставка оружия и заказы на угон
  replyDealer(id, t) {
    const d = this.data(), w = Weapons.data();
    const g = DEALER_GOODS.find(x => x.re.test(t));
    if (g) {
      const name = g.id === 'armor' ? 'Бронежилет' : WEAPONS[g.id].name;
      if (g.id === 'armor' ? (P.armor || 0) >= 100 : w.owned[g.id]) return this.answer(id, `«${name}» у тебя уже есть. Второй не продам — палево.`);
      if (!this.pay(id, g.price, `«${name}»`)) return;
      this.answer(id, `Оплачено ${fmtMoney(g.price)}. Курьер на скутере уже едет.`);
      setTimeout(() => {
        if (G.state === 'title') return;
        if (g.id === 'armor') P.armor = 100; else { w.owned[g.id] = true; w.cur = g.id; }
        HUD.big('📦 ДОСТАВКА', `${name} — прямо в копытца`, '#7CFF6B', 2.5); Sfx.door();
        this.answer(id, '📦 Доставлено. Мы не знакомы.');
      }, 4000);
      return;
    }
    if (t.includes('оруж') || t.includes('прайс') || t.includes('цен') || t.includes('привет')) {
      return this.answer(id, 'В наличии: ' + DEALER_GOODS.map(x => `${x.id === 'armor' ? 'бронежилет' : WEAPONS[x.id].name.toLowerCase()} ${fmtMoney(x.price)}`).join(', ') + '. Пиши название.');
    }
    if (t.includes('отмен')) {
      if (!d.order) return this.answer(id, 'У тебя нет заказа.');
      d.order = null; if (Phone.waypoint && Phone.waypoint.dealer) Phone.waypoint = null;
      return this.answer(id, 'Заказ отменён. Жаль, клиент ждал.');
    }
    if (t.includes('заказ')) {
      if (d.order) return this.answer(id, `Заказ уже есть: «${MODELS[d.order.model].name}» на точку (метка в GPS), плачу ${fmtMoney(d.order.pay)}.`);
      const o = playerPos(), model = pick(ORDER_MODELS), p = World.randomRoadPoint(o.x, o.y, 900, 1700);
      if (!p) return this.answer(id, 'Сейчас заказов нет. Пиши позже.');
      d.order = { model, x: p.x, y: p.y, pay: Math.round(MODELS[model].value * 2 + 300) };
      Phone.waypoint = { x: p.x, y: p.y, name: 'Точка Кабан-Логистик', dealer: true };
      return this.answer(id, `Нужен «${MODELS[model].name}». Угони и пригони на точку (метка в GPS). Плачу ${fmtMoney(d.order.pay)}, если целый.`);
    }
    return this.answer(id, 'Пиши по делу: «Оружие» или «Заказ».');
  },

  // ---------- Друзья: сообщения через служебную комнату 0000 (её правила уже опубликованы) ----------
  listen() {
    if (this.listening || !Net.init()) return;
    this.listening = true;
    const ref = Net.db.ref('rooms/' + NET_LOBBY + '/events').orderByChild('to').equalTo('d' + this.myId());
    ref.on('child_added', s => { const v = s.val(); s.ref.remove(); this.onFriend(v); });
  },

  sendFriend(id, text) {
    if (!Net.init()) { this.answer(id, '⚠ Нет связи с сервером Dodo.'); return; }
    this.listen();
    Net.db.ref('rooms/' + NET_LOBBY + '/events').push({ to: 'd' + id, k: 'dodo', t: firebase.database.ServerValue.TIMESTAMP, m: String(text).slice(0, 80), n: Net.name, f: this.myId() });
  },

  onFriend(v) {
    if (!v || v.k !== 'dodo') return;
    const f = String(v.f || '').replace(/\D/g, '').slice(0, 4);
    if (f.length !== 4 || DODO_USERS[f]) return;
    const d = this.data(), nick = String(v.n || 'Игрок').slice(0, 16);
    if (!d.chats[f]) d.chats[f] = { friend: true, face: Net.colorOf(f), msgs: [] };
    d.chats[f].name = `${nick} · ${f}`;
    if (G.state === 'title') return;
    this.answer(f, String(v.m || '').slice(0, 80));
  },

  // ---------- Канал «Хрю-Новости» ----------
  who() {
    const w = Weapons.cur();
    const extra = { sling: ' с рогаткой', water: ' с водяным пистолетом', stun: ' с глушителем', scratch: ' с чесалкой для спины' }[w] || '';
    return 'Свинка в золотой шляпе' + (P.car ? ` на «${P.car.m.name}»` : extra);
  },
  area() { const o = playerPos(); return DISTRICTS[World.districtAt(o.x / T, o.y / T)].name; },

  // important — без ограничения частоты
  news(text, important) {
    if (G.state === 'title' || (!important && this.newsT > 0)) return;
    this.newsT = 35;
    this.answer(DODO_NEWS, '📰 ' + text);
  },

  tick(dt) {
    if (this.newsT > 0) this.newsT -= dt;
    if (Lights.hackT > 0) Lights.hackT -= dt;
    // фоновые новости города раз в несколько минут
    this.fillerT -= dt;
    if (this.fillerT <= 0) {
      this.fillerT = rand(200, 320);
      this.news(pick([
        'Цены на желуди выросли на 3%. Свинсовет призывает не паниковать и не хрюкать.',
        'В районе «Грязные Лужи» нашли самую грязную лужу года. Жители гордятся.',
        'Дядя Бекон опроверг слухи о своей связи с криминалом: «Я просто люблю гаражи».',
        'ППС закупила 40 новых рогаток. Старые отдадут в детский сад.',
        'Хрю-Покраска объявила скидки: «Перекрасим даже вашу совесть».',
        'Учёные выяснили: 9 из 10 свинок любят грязь. Десятая врёт.',
        'На Пятачковом Пляже снова видели кабанов. Пляж не закрыт, кабаны тоже.',
        'В Игротеке «Пятачок» новый рекорд в «Хрю-Прыг». Рекордсмен просит не звонить маме.',
        'Таксопарк «Пятак» ищет водителей. Требования: копыта и смелость.',
      ]));
    }
    // заказ барыги: пригнал нужную тачку на точку
    const d = this.data(), o = d.order, c = P.car;
    if (o && c && c.state === 'ok' && c.model === o.model && !c.mission && c.speed < 90 && d2(c.x, c.y, o.x, o.y) < 110 * 110) {
      const k = clamp(c.hp / c.m.hp, 0.4, 1), pay = Math.round(o.pay * k);
      d.order = null; if (Phone.waypoint && Phone.waypoint.dealer) Phone.waypoint = null;
      Game.exitCar(true); c.dead = true;
      P.money += pay; Sfx.cash(); FX.cash(P.x, P.y);
      HUD.big('ЗАКАЗ ВЫПОЛНЕН', `Кабан-Логистик платит ${fmtMoney(pay)}`, '#7CFF6B', 3);
      this.answer(DODO_DEALER, k < 1 ? `Помятая, но берём. ${fmtMoney(pay)}. Пиши «Заказ», если ещё хочешь.` : `Красота! ${fmtMoney(pay)} твои. Пиши «Заказ», если ещё хочешь.`);
      Save.save();
    }
  },

  // визитка в конторе
  visit() {
    const p = World.places.lawyer;
    if (!p || this.data().knows || G.state !== 'play' || G.over || !near(p, 80)) return;
    Game.dialog('Адвокат Свинкин', 'Контора «Свинкин и партнёры»',
      'А, клиент! Звонить мне во время дел бесполезно — я не беру трубку, мало ли кто слушает. Пишите в Dodo: «Добавить чат → По ID».\nМой ID: 4343. Сообщение «ППС» — и звезда розыска исчезнет. $350, а если вы на деле — $500.',
      'Dodo ID: 4343', () => {});
    this.learn(true);
  },
};

// SMS адвоката при 5 звёздах
function dodoFiveStars() {
  if (Police.fiveSms) return;
  Police.fiveSms = true;
  setTimeout(() => { Phone.sms('Адвокат Свинкин', 'Вижу, 5 уровень розыска. Если что звони. 4343.'); Dodo.learn(false); }, 2000);
}
