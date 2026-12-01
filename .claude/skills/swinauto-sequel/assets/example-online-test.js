const { chromium, devices } = require('playwright');
const fs = require('fs');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ ...devices['Pixel 7 landscape'] });
  await ctx.addInitScript({ content: fs.readFileSync(__dirname + '/fakefb.js', 'utf8') });
  const A = await ctx.newPage(), B = await ctx.newPage();
  for (const [n, p] of [['A', A], ['B', B]]) p.on('pageerror', e => { if (!/modularAPIs/.test(e.message)) errs.push(n + ': ' + e.message); });
  for (const p of [A, B]) { await p.goto('file://' + require('path').resolve(process.argv[2] || 'index.html') + ''); await p.waitForTimeout(300); await p.evaluate(() => { Touch.on = true; Game.start(null); Net.init(); }); }
  const step = (p, n = 30) => p.evaluate(n => { for (let i = 0; i < n; i++) { update(1 / 60); for (const k in Pressed) delete Pressed[k]; } }, n);
  await A.evaluate(() => { Net.name = 'Матвей'; Net.join(null, true, false); }); await A.waitForTimeout(400);
  const code = await A.evaluate(() => Net.room);
  await B.evaluate(c => { Net.name = 'Саня'; Net.join(c, false); }, code); await B.waitForTimeout(500);
  // копим до 7.5
  await A.evaluate(() => { P.money = 9000; Police.crime(0, 5); for (let i = 0; i < 5; i++) Police.crime(0.5); });
  await A.waitForTimeout(300);
  console.log('A wanted', await A.evaluate(() => [Police.wanted.toFixed(2), Police.stars(), Police.rainbowProgress().toFixed(2)]));
  await A.screenshot({ path: 'rainbow_progress.png' });
  // до радуги
  await A.evaluate(() => { for (let i = 0; i < 6; i++) Police.crime(0.5); });
  await A.waitForTimeout(2200);
  console.log('A stars', await A.evaluate(() => [Police.stars(), Police.threat, Phone.msgs[0] && Phone.msgs[0].from, !!G.ach.threat]));
  await A.screenshot({ path: 'rainbow.png' });
  await B.waitForTimeout(300);
  console.log('B gov', await B.evaluate(() => (Phone.msgs.find(m => m.from.includes('Правительство')) || {}).text)); console.log('A gov', await A.evaluate(() => (Phone.msgs.find(m => m.from.includes('Правительство')) || {}).text));
  await B.screenshot({ path: 'gov_sms.png' });
  // адвокат и покраска
  await A.evaluate(() => { G.dodo.chats['4343'] = { name: 'Адвокат Свинкин', face: '#5b8cff', msgs: [] }; Dodo.send('4343', 'ппс'); });
  await A.waitForTimeout(1300);
  console.log('dodo', await A.evaluate(() => [G.dodo.chats['4343'].msgs.slice(-1)[0].text, Police.stars(), P.money]));
  console.log('call', await A.evaluate(() => PHONE_CONTACTS.find(c => c.name.includes('Свинкин')).lawyerCall()));
  // спадание: 45 с без свидетелей
  await A.evaluate(() => { for (const c of G.cars) if (c.driver === 'police') c.dead = true; Police.seen = false; Police.calm = 44.5; });
  await A.evaluate(() => { for (let i = 0; i < 60; i++) { Police.seen = false; Police.seenT = 1; Police.update(1 / 60); } });
  console.log('after hide', await A.evaluate(() => [Police.wanted.toFixed(2), Police.stars()]));
  console.log('ERR', errs); await b.close();
})();
