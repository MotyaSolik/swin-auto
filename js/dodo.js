'use strict';
// ---------- Мессенджер Dodo (Dodo squad) и тайный контакт адвоката ----------
const DODO_LAWYER = '4343';
const DODO_USERS = { [DODO_LAWYER]: { name: 'Адвокат Свинкин', face: '#5b8cff' } };
const DODO_QUICK = ['ППС', 'Сколько стоит?', 'Привет'];

const Dodo = {
  data() { if (!G.dodo) G.dodo = { knows: false, chats: {} }; return G.dodo; },

  // игрок узнал ID адвоката
  learn(how) {
    const d = this.data();
    if (d.knows) return;
    d.knows = true;
    if (how) HUD.toast('🦤 Dodo ID адвоката: ' + DODO_LAWYER);
    Save.save();
  },

  addById(id) {
    const u = DODO_USERS[id];
    if (!u) { HUD.toast('🦤 Пользователь с ID ' + id + ' не найден'); return false; }
    const d = this.data();
    if (!d.chats[id]) d.chats[id] = { name: u.name, face: u.face, msgs: [{ me: false, text: 'Слушаю. Если проблемы с ППС — напишите «ППС».', t: Date.now() }] };
    Phone.chatId = id; Phone.screen = 'dodoChat'; Phone.sel = 0;
    Sfx.click();
    return true;
  },

  unread() { const d = this.data(); let n = 0; for (const id in d.chats) n += d.chats[id].unread || 0; return n; },

  send(id, text) {
    const c = this.data().chats[id];
    if (!c) return;
    c.msgs.push({ me: true, text, t: Date.now() });
    if (c.msgs.length > 40) c.msgs.shift();
    Sfx.tone(980, 0.05, 'sine', 0.04);
    setTimeout(() => this.reply(id, text), 1100);
  },

  answer(id, text) {
    const c = this.data().chats[id];
    c.msgs.push({ me: false, text, t: Date.now() });
    if (c.msgs.length > 40) c.msgs.shift();
    if (!(G.state === 'phone' && Phone.screen === 'dodoChat' && Phone.chatId === id)) { c.unread = (c.unread || 0) + 1; HUD.toast('🦤 Dodo: ' + c.name); }
    Sfx.tone(1320, 0.07, 'sine', 0.05); Sfx.tone(1760, 0.1, 'sine', 0.05, null, 0.08);
    Save.save();
  },

  reply(id, text) {
    if (id !== DODO_LAWYER) return;
    const t = text.trim().toLowerCase(), price = Missions.cur ? 500 : 350;
    if (t === 'ппс') {
      const s = Police.stars();
      if (s === 0) return this.answer(id, 'Вас никто не ищет. Пока что.');
      if (s >= 6) return this.answer(id, `Радужная звезда? Нет-нет-нет. Это угроза ${THREATS[s - 6].level} уровня, я в это не лезу. Прячьтесь.`);
      if (P.money < price) return this.answer(id, `Нужно ${fmtMoney(price)}. Пополните счёт и пишите.`);
      P.money -= price; Sfx.cash();
      if (s - 1 <= 0) Police.clearWanted(); else { Police.wanted = s - 1; Police.calm = 0; }
      return this.answer(id, `Готово, договорился. Звёзд: ${Math.max(0, s - 1)}. −${fmtMoney(price)}`);
    }
    if (t.includes('сколько') || t.includes('цена') || t.includes('стоит')) return this.answer(id, 'Одна звезда — $350. Если вы на деле — $500: риск, понимаете ли.');
    if (t.includes('привет') || t.includes('здрав')) return this.answer(id, 'Здравствуйте. Ближе к делу: «ППС» — и я сниму звезду.');
    return this.answer(id, 'Пишите по делу: «ППС» — сниму звезду розыска.');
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
