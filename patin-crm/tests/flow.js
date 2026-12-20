// Сквозная проверка веб-части Патинъ CRM в Chromium
const { chromium } = require('playwright');
const fs = require('fs');
const URL = process.env.PATIN_URL || 'http://127.0.0.1:8765/index.html'; // можно указать и собранный файл: file:///…/dist/patin-demo.html
const SHOTS = require('path').join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

const results = [];
let page;
const ok = (name, cond, extra) => { results.push({ name, ok: !!cond, extra }); console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined && !cond ? ' :: ' + JSON.stringify(extra) : '')); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const go = async h => { await page.evaluate(x => { location.hash = x; }, h); await wait(120); };
const text = () => page.evaluate(() => document.getElementById('app').innerText);
const fill = async (k, v, scope) => { await page.fill((scope || '') + ' [data-k="' + k + '"]', String(v)); };
const sel = async (k, v, scope) => { await page.selectOption((scope || '') + ' [data-k="' + k + '"]', v); };
const sheetSubmit = async () => { await page.click('.overlay:last-of-type form button[type=submit]'); await wait(250); };
const cashNow = () => page.evaluate(() => { const s = Cash.shift(Shops.curId()); return s ? Cash.balance(s) : null; });
const png = () => Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAVklEQVR4nO3PQQ0AIBDAMMC/5+ONAvZYFSzZnpl9sY4dSANqA2oDagNqA2oDagNqA2oDagNqA2oDagNqA2oDagNqA2oDagNqA2oDagNqA2oDagNqA2oDah8ELwJ9g8qK1wAAAABJRU5ErkJggg==', 'base64');

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1, locale: 'ru-RU' });
  page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  const expected = ['ждёт подтверждения', 'Неверный логин или пароль', 'Недостаточно прав', 'больше разрешённых'];
  page.on('console', m => { if (m.type() === 'error' && !expected.some(x => m.text().includes(x))) errors.push('console: ' + m.text()); });
  let promptAnswer = '';
  page.on('dialog', d => d.accept(promptAnswer));

  await page.goto(URL); await wait(400);
  await page.evaluate(() => { window.__prints = []; window.__files = []; Native.print = (t, h) => window.__prints.push({ t, h }); Native.saveFile = async (n, m, x) => { window.__files.push({ n, m, x }); return 'ok'; }; });

  // 1. Регистрация владельца
  ok('первый запуск — регистрация владельца', (await text()).includes('Учётная запись владельца'));
  await fill('name', 'Анна Патина'); await fill('login', 'owner@patin.test'); await fill('pass', 'secret-pass-1'); await fill('pass2', 'secret-pass-1');
  await page.click('#regForm button[type=submit]'); await wait(900);
  const code = await page.evaluate(() => (document.getElementById('recCode') || {}).textContent);
  ok('код восстановления показан', /^[A-Z0-9]{5}-[A-Z0-9]{5}$/.test(code || ''), code);
  await page.click('.overlay [data-close]'); await wait(100);
  ok('главная после регистрации', (await text()).includes('Смена закрыта'));

  // 2. Смена
  await page.click('[data-act="openShift"]'); await wait(150);
  await fill('cash', '10000', '.overlay'); await sheetSubmit();
  ok('смена открыта, в кассе 10 000', (await cashNow()) === 10000);

  // 3. Скупка
  await go('#/intake/purchase');
  await page.click('[data-act="intakeClient"]'); await wait(150);
  await page.click('.overlay [data-create]'); await wait(200);
  await fill('name', 'Сергей Иванович Петров', '.overlay'); await fill('phone', '+7 900 111-22-33', '.overlay'); await fill('series', '4510', '.overlay'); await fill('number', '123456', '.overlay'); await fill('issuedBy', 'ОВД Арбат г. Москвы', '.overlay');
  await sheetSubmit(); await wait(300);
  ok('сдатчик выбран', (await text()).includes('Сергей Иванович Петров') && (await text()).includes('паспорт внесён'));
  await page.click('[data-act="intakeAdd"]'); await wait(150);
  await fill('name', 'Самовар тульский «банка»', '.overlay'); await page.selectOption('.overlay [data-k="categoryId"]', { label: 'Самовары' }); await fill('cost', '5000', '.overlay'); await fill('price', '12000', '.overlay'); await fill('period', 'Начало XX века', '.overlay'); await fill('material', 'Латунь', '.overlay');
  await page.setInputFiles('.overlay #linePhotos', { name: 'p.png', mimeType: 'image/png', buffer: png() });
  await sheetSubmit(); await wait(400);
  await page.click('[data-act="intakeAdd"]'); await wait(150);
  await fill('name', 'Ложка серебряная', '.overlay'); await fill('cost', '2000', '.overlay'); await page.selectOption('.overlay [data-k="metalRate"]', { label: 'Серебро 875 (84)' }); await fill('metalWeight', '48', '.overlay');
  await sheetSubmit(); await wait(300);
  ok('итог скупки 7 000', (await text()).replace(/\s/g, '').includes('7000'));
  await page.click('[data-act="intakeDone"]'); await wait(500);
  ok('договор скупки создан', (await text()).includes('СК-0001'));
  ok('касса после скупки 3 000', (await cashNow()) === 3000);
  await page.click('[data-act="dealPrint"]'); await wait(300);
  let pr = await page.evaluate(() => window.__prints[window.__prints.length - 1]);
  ok('печать договора: паспорт и сумма прописью', pr && pr.h.includes('Договор купли-продажи') && pr.h.includes('4510 123456') && pr.h.includes('Семь тысяч рублей 00 копеек'), pr && pr.h.slice(0, 300));

  // 4. Карточка, штрихкод, фото
  const ids = await page.evaluate(() => Store.list('item').sort((a, b) => a.num - b.num).map(i => ({ id: i.id, inv: i.inv, st: i.status, photos: i.photos.length })));
  ok('два предмета: первый на витрине с фото, второй на оценке', ids.length === 2 && ids[0].st === 'showcase' && ids[0].photos === 1 && ids[1].st === 'appraisal', ids);
  await go('#/item/' + ids[0].id); await wait(300);
  ok('штрихкод нарисован', await page.evaluate(() => document.querySelectorAll('#bc rect').length > 5));
  ok('полное фото загружено', await page.evaluate(() => !!document.querySelector('#mainPhoto img')));
  await page.setInputFiles('#photoInp', { name: 'p2.png', mimeType: 'image/png', buffer: png() }); await wait(500);
  ok('второе фото добавлено', await page.evaluate(id => Store.get('item', id).photos.length === 2, ids[0].id));
  await page.screenshot({ path: SHOTS + '/dbg-item.png' });

  // 5. Оценка → витрина
  await go('#/item/' + ids[1].id);
  await page.click('.sticky-foot [data-act="priceItem"]'); await wait(150);
  await fill('price', '4500', '.overlay'); await sheetSubmit();
  ok('второй предмет выставлен за 4 500', await page.evaluate(id => { const i = Store.get('item', id); return i.status === 'showcase' && i.price === 4500; }, ids[1].id));

  // 6. Резерв с предоплатой → продажа
  await go('#/item/' + ids[0].id);
  await page.click('.sticky-foot [data-act="reserveItem"]'); await wait(150);
  await fill('who', 'Мария, +7 900 000-00-00', '.overlay'); await fill('prepay', '1000', '.overlay'); await sheetSubmit();
  ok('резерв: касса 4 000', (await cashNow()) === 4000);
  await page.click('.sticky-foot [data-act="sellItem"]'); await wait(250);
  ok('в чеке учтена предоплата', (await text()).includes('Предоплата по резерву'));
  await page.click('[data-act="saleDone"]'); await wait(500);
  ok('продажа проведена, касса 15 000', (await cashNow()) === 15000, await cashNow());
  const saleId = await page.evaluate(() => Store.list('deal', d => d.type === 'sale')[0].id);
  await page.click('[data-act="dealPrint"]'); await wait(200);
  pr = await page.evaluate(() => window.__prints[window.__prints.length - 1]);
  ok('товарный чек', pr.h.includes('Товарный чек') && pr.h.includes('Двенадцать тысяч рублей'));

  // 7. Возврат
  await page.click('[data-act="dealRefund"]'); await wait(150);
  await page.click('.overlay [data-ok]'); await wait(500);
  ok('возврат: касса 3 000, предмет снова на витрине', (await cashNow()) === 3000 && await page.evaluate(id => Store.get('item', id).status === 'showcase', ids[0].id), await cashNow());

  // 8. Комиссия → продажа → выплата
  await go('#/intake/commission');
  await page.click('[data-act="intakeClient"]'); await wait(150);
  await page.click('.overlay [data-create]'); await wait(200);
  await fill('name', 'Ольга Комитентова', '.overlay'); await sheetSubmit(); await wait(300);
  await page.click('[data-act="intakeAdd"]'); await wait(150);
  await fill('name', 'Ваза фарфоровая ЛФЗ', '.overlay'); await fill('price', '20000', '.overlay'); await sheetSubmit(); await wait(300);
  ok('комиссия: комитенту 70 %', (await text()).replace(/\s/g, '').includes('14000'));
  promptAnswer = '';
  await page.click('[data-act="intakeDone"]'); await wait(300);
  // подтверждение «паспорт не внесён»
  if (await page.$('.overlay [data-yes]')) { await page.click('.overlay [data-yes]'); await wait(500); }
  ok('договор комиссии создан', (await text()).includes('КМ-0001'), (await text()).slice(0, 200));
  await page.click('[data-act="dealPrint"]'); await wait(200);
  pr = await page.evaluate(() => window.__prints[window.__prints.length - 1]);
  ok('печать договора комиссии', pr.h.includes('Договор комиссии') && pr.h.includes('30 %'));
  const comId = await page.evaluate(() => Store.list('item', i => i.origin === 'commission')[0].id);
  await go('#/item/' + comId);
  await page.click('.sticky-foot [data-act="sellItem"]'); await wait(250);
  await page.click('[data-act="saleDone"]'); await wait(500);
  ok('продажа комиссионного: касса 23 000', (await cashNow()) === 23000);
  await go('#/payouts');
  ok('долг комитенту 14 000', (await text()).replace(/\s/g, '').includes('14000'));
  const comClient = await page.evaluate(() => Store.list('client', c => c.name.includes('Ольга'))[0].id);
  await go('#/client/' + comClient);
  await page.click('[data-act="payout"]'); await wait(150);
  await page.click('.overlay [data-ok]'); await wait(500);
  ok('выплата комитенту: касса 9 000', (await cashNow()) === 9000);

  // 9. Вторая точка и перемещение
  await go('#/shops');
  await page.click('.head [data-act="shopEdit"]'); await wait(150);
  await fill('name', 'Патинъ на Покровке', '.overlay'); await fill('address', 'Покровка, 10', '.overlay'); await sheetSubmit();
  await go('#/item/' + ids[1].id);
  await page.click('.sticky-foot [data-act="itemMenu"]'); await wait(150);
  await page.click('.overlay [data-act="transferItem"]'); await wait(250);
  await page.click('.overlay [data-id]'); await wait(400);
  ok('предмет перемещён на вторую точку', await page.evaluate(id => shopName(Store.get('item', id).shopId) === 'Патинъ на Покровке', ids[1].id));

  // 10. Инвентаризация по сканеру
  await go('#/inventory');
  promptAnswer = await page.evaluate(id => Items.code(Store.get('item', id)), ids[0].id);
  await page.click('[data-act="invScan"]'); await wait(300);
  ok('инвентаризация: бирка найдена', (await text()).includes('Найдены · 1'), promptAnswer);
  await page.click('[data-act="invDone"]'); await wait(150); await page.click('.overlay [data-yes]'); await wait(400);
  pr = await page.evaluate(() => window.__prints[window.__prints.length - 1]);
  ok('сличительная ведомость', pr.h.includes('Сличительная ведомость'));

  // 11. Бирки
  await go('#/items'); await wait(200);
  await page.click('[data-act="itemsMenu"]'); await wait(150); await page.click('.overlay [data-act="printTags"]'); await wait(300);
  pr = await page.evaluate(() => window.__prints[window.__prints.length - 1]);
  ok('бирки со штрихкодом', pr.t === 'Бирки' && pr.h.includes('<svg') && pr.h.includes('Самовар'), pr.h.slice(0, 200));
  await page.click('[data-act="itemsMenu"]'); await wait(150); await page.click('.overlay [data-act="exportItems"]'); await wait(300);
  let file = await page.evaluate(() => window.__files[window.__files.length - 1]);
  ok('выгрузка склада в CSV', file && file.n.endsWith('.csv') && file.x.charCodeAt(0) === 0xFEFF && file.x.includes('Самовар') && file.x.includes(';'), file && file.x.slice(0, 120));

  // 12. Отчёты
  await go('#/reports'); await wait(200);
  const rep = await page.evaluate(() => { const r = report(0, Date.now() + 1000, ''); return { revenue: r.revenue, margin: r.margin, sales: r.salesCount, refunds: r.refunds }; });
  ok('отчёт: выручка 20 000, наценка 6 000', rep.revenue === 20000 && rep.margin === 6000 && rep.sales === 2 && rep.refunds === 12000, rep);
  ok('экран отчётов открыт', (await text()).includes('Выручка за период'));
  await page.screenshot({ path: SHOTS + '/dbg-reports.png', fullPage: false });

  // 13. Касса
  await go('#/cash'); await wait(150);
  await page.click('[data-act="cashOp"][data-kind="expense"]'); await wait(150);
  await fill('amount', '500', '.overlay'); await fill('reason', 'Упаковка', '.overlay'); await sheetSubmit();
  ok('расход из кассы: 8 500', (await cashNow()) === 8500);

  // 14. Второй пользователь: заявка, подтверждение, права
  await go('#/more'); await page.click('[data-act="logout"]'); await wait(300);
  await go('#/register'); await wait(150);
  await fill('name', 'Пётр Продавцов'); await fill('login', 'seller1'); await fill('pass', 'seller-pass-1'); await fill('pass2', 'seller-pass-1'); await sel('role', 'admin');
  await page.click('#regForm button[type=submit]'); await wait(900);
  await go('#/login'); await wait(150);
  await page.evaluate(() => { App.vs.login = { mode: 'pass' }; App.render(); });
  await fill('login', 'seller1'); await fill('pass', 'seller-pass-1'); await page.click('#loginForm button[type=submit]'); await wait(900);
  ok('неподтверждённый пользователь не входит', (await text()).includes('ждёт подтверждения'), (await text()).slice(-200));
  await fill('login', 'owner@patin.test'); await fill('pass', 'secret-pass-1'); await page.click('#loginForm button[type=submit]'); await wait(900);
  ok('уведомление о заявке', await page.evaluate(() => notifications().some(n => n.t.includes('Заявка на регистрацию'))));
  await go('#/users'); await wait(150);
  const sellerId = await page.evaluate(() => Store.list('user', u => u.login === 'seller1')[0].id);
  await page.click('[data-act="userEdit"][data-id="' + sellerId + '"]'); await wait(150);
  await sel('role', 'seller', '.overlay'); await fill('pctSales', '5', '.overlay'); await sheetSubmit();
  ok('пользователь подтверждён как продавец', await page.evaluate(id => { const u = Store.get('user', id); return u.status === 'active' && u.role === 'seller' && u.pctSales === 5; }, sellerId));
  await go('#/more'); await page.click('[data-act="logout"]'); await wait(300);
  await page.evaluate(() => { App.vs.login = { mode: 'pass' }; App.render(); });
  await fill('login', 'seller1'); await fill('pass', 'wrong-pass'); await page.click('#loginForm button[type=submit]'); await wait(900);
  ok('неверный пароль отклонён', (await text()).includes('Неверный логин или пароль'));
  await fill('pass', 'seller-pass-1'); await page.click('#loginForm button[type=submit]'); await wait(900);
  ok('продавец вошёл', await page.evaluate(() => App.me && App.me.role === 'seller'));
  await go('#/item/' + ids[0].id); await wait(200);
  let t = await text();
  ok('продавец не видит закупку', !t.includes('Закупка') && !t.includes('Наценка'));
  const c1 = await page.evaluate(() => Store.list('client', c => c.name.includes('Петров'))[0].id);
  await go('#/client/' + c1); await wait(200);
  t = await text();
  ok('продавец не видит паспорт', !t.includes('4510') && t.includes('Паспортные данные видны'));
  await go('#/users'); await wait(150);
  ok('продавцу закрыты пользователи', (await text()).includes('Недостаточно прав'));
  await go('#/reports'); await wait(150);
  ok('продавцу закрыты отчёты', (await text()).includes('Недостаточно прав'));
  await go('#/more'); await wait(100);
  ok('у продавца нет раздела «Управление»', !(await text()).includes('Управление'));
  // продавец продаёт со скидкой больше разрешённой
  await go('#/item/' + ids[0].id); await page.click('.sticky-foot [data-act="sellItem"]'); await wait(250);
  await page.fill('[data-line="0"]', '9000'); await page.click('[data-act="saleDone"]'); await wait(400);
  ok('скидка сверх лимита запрещена продавцу', (await text()).includes('больше разрешённых'));
  await page.fill('[data-line="0"]', '11000'); await page.click('[data-act="saleDone"]'); await wait(500);
  ok('продажа продавцом со скидкой в пределах лимита', (await text()).includes('ПР-0003'), (await text()).slice(0, 150));
  await go('#/more'); await page.click('[data-act="logout"]'); await wait(300);

  // 15. Владелец: PIN, темы, автоблокировка
  await page.evaluate(() => { App.vs.login = { mode: 'pass' }; App.render(); });
  await fill('login', 'owner@patin.test'); await fill('pass', 'secret-pass-1'); await page.click('#loginForm button[type=submit]'); await wait(900);
  await go('#/profile'); await page.click('[data-act="setPin"]'); await wait(150); await fill('pin', '2580', '.overlay'); await sheetSubmit();
  await page.evaluate(() => { App.lastActive = Date.now() - 11 * 60000; lockCheck(); }); await wait(300);
  ok('автоблокировка → экран PIN-кода', (await text()).includes('Введите PIN-код'));
  for (const k of ['2', '5', '8', '0']) { await page.click('.pinpad [data-k="' + k + '"]'); await wait(60); }
  await wait(700);
  ok('вход по PIN-коду', await page.evaluate(() => App.me && App.me.role === 'owner'));
  await go('#/theme');
  await page.click('[data-act="themeMode"][data-m="c"]'); await wait(150);
  ok('тема «Учётная книга»', await page.evaluate(() => document.documentElement.dataset.theme === 'c'));
  await page.click('[data-act="themeMode"][data-m="a"]'); await wait(150);
  ok('тема «Кабинет»', await page.evaluate(() => document.documentElement.dataset.theme === 'a'));
  await page.click('[data-act="themeMode"][data-m="time"]'); await wait(150);
  const byTime = await page.evaluate(() => { const h = new Date().getHours(); return { theme: document.documentElement.dataset.theme, expect: h >= 7 && h < 19 ? 'c' : 'a' }; });
  ok('тема по времени суток', byTime.theme === byTime.expect, byTime);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.click('[data-act="themeMode"][data-m="system"]'); await wait(150);
  const sysLight = await page.evaluate(() => document.documentElement.dataset.theme);
  await page.emulateMedia({ colorScheme: 'dark' }); await wait(200);
  const sysDark = await page.evaluate(() => document.documentElement.dataset.theme);
  ok('тема как в телефоне (светлая → C, тёмная → A)', sysLight === 'c' && sysDark === 'a', { sysLight, sysDark });

  // 16. ИИ (ответ сервера подменён)
  const aiReqs = [];
  await page.route('https://api.anthropic.com/**', async route => {
    const req = route.request(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const body = JSON.parse(req.postData() || '{}'); aiReqs.push({ url: req.url(), headers: req.headers(), body });
    const wantsJson = body.output_config && body.output_config.format;
    const out = wantsJson ? (body.output_config.format.schema.properties.low ? { low: 9000, high: 15000, recommended: 12500, reasoning: 'Тульские самовары такого типа распространены.', check: ['Клейма фабрики'] } : { name: 'Самовар латунный «банка», Тула', period: 'Начало XX века', material: 'Латунь', condition: 'Хорошее', marks: '', description: 'Латунный самовар формы «банка».' }) : null;
    route.fulfill({ status: 200, headers: Object.assign({ 'content-type': 'application/json' }, cors), body: JSON.stringify({ id: 'msg_test', type: 'message', role: 'assistant', model: body.model, content: [{ type: 'text', text: wantsJson ? JSON.stringify(out) : 'Работает' }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } }) });
  });
  await go('#/ai'); await wait(150);
  await fill('key', 'sk-ant-test-0123456789abcdefghijklmnop'); await page.click('#aiForm button[type=submit]'); await wait(400);
  ok('ключ ИИ сохранён', (await text()).includes('Подключён'));
  await page.click('[data-act="aiTest"]'); await wait(1500);
  ok('ИИ: проверка связи', (await text()).includes('ИИ отвечает: Работает'), (await text()).slice(-150));
  const r0 = aiReqs[0] || {};
  ok('ИИ: запрос оформлен как надо', r0.url && r0.url.includes('/v1/messages') && r0.headers['authorization'] === 'Bearer sk-ant-test-0123456789abcdefghijklmnop' && /server-side-fallback-2026-07-01/.test(r0.headers['anthropic-beta']) && r0.headers['anthropic-dangerous-direct-browser-access'] === 'true' && r0.body.model === 'claude-opus-5-5' && r0.body.fallbacks === 'default' && r0.body.output_config.effort === 'low' && !('temperature' in r0.body) && !('thinking' in r0.body), r0.body && { url: r0.url, h: Object.keys(r0.headers), body: Object.assign({}, r0.body, { messages: '…' }) });
  await go('#/item/' + ids[1].id);
  await page.evaluate(() => Shops.set(Store.list('shop')[0].id));
  await page.setInputFiles('#photoInp', { name: 'p3.png', mimeType: 'image/png', buffer: png() }); await wait(500);
  await page.click('.sticky-foot [data-act="itemMenu"]'); await wait(150);
  await page.click('.overlay [data-act="aiDescribe"]'); await wait(1500);
  ok('ИИ: предложение описания в форме', await page.evaluate(() => { const el = document.querySelector('.overlay [data-k="name"]'); return el && el.value.includes('Самовар латунный'); }));
  const r1 = aiReqs[aiReqs.length - 1];
  ok('ИИ: в запросе фото и схема ответа', r1.body.messages[0].content[0].type === 'image' && r1.body.messages[0].content[0].source.media_type === 'image/jpeg' && r1.body.output_config.format.type === 'json_schema', r1.body.output_config);
  await page.click('.overlay [data-close]'); await wait(100);
  await page.click('.sticky-foot [data-act="itemMenu"]'); await wait(150);
  await page.click('.overlay [data-act="aiPrice"]'); await wait(1500);
  ok('ИИ: подсказка цены', (await text()).replace(/\s/g, '').includes('12500') && (await text()).includes('Это ориентир'));
  await page.screenshot({ path: SHOTS + '/dbg-aiprice.png' });
  await page.click('.overlay [data-close]'); await wait(100);

  // 17. Объявление
  await go('#/item/' + ids[1].id);
  await page.click('[data-act="listing"]'); await wait(200); await page.click('.overlay [data-id="Авито"]'); await wait(250);
  const lst = await page.evaluate(() => document.getElementById('lstText').value);
  ok('объявление по шаблону', lst.includes('Ложка серебряная') && lst.includes('PT-00002') && !/\{[а-я]+\}/.test(lst), lst);
  await page.click('.overlay [data-k="mark"]'); await wait(300);
  ok('отметка о публикации', await page.evaluate(id => Store.get('item', id).listings.length === 1, ids[1].id));

  // 18. Закрытие смены
  await go('#/cash'); await wait(150);
  const before = await cashNow();
  await page.click('[data-act="closeShift"]'); await wait(150); await sheetSubmit(); await wait(300);
  ok('смена закрыта', await page.evaluate(() => !Cash.shift(Shops.curId())), before);

  // 19. Резервная копия: выгрузка → порча данных → восстановление
  await go('#/backup'); await wait(100);
  await page.click('[data-act="backupExport"]'); await wait(150);
  await fill('p1', 'kopiya-1', '.overlay'); await fill('p2', 'kopiya-1', '.overlay'); await sheetSubmit(); await wait(1500);
  file = await page.evaluate(() => window.__files[window.__files.length - 1]);
  const meta = JSON.parse(file.x);
  ok('копия зашифрована (нет открытых данных)', meta.app === 'patin-crm' && meta.ct.length > 1000 && /^[A-Za-z0-9+\/=]+$/.test(meta.ct) && !file.x.includes('Петров') && !file.x.includes('паспорт') && !JSON.stringify(Object.assign({}, meta, { ct: '' })).includes('4510'), file.n + ' · вне шифротекста: ' + Object.keys(meta).join(','));
  const countBefore = await page.evaluate(() => ({ items: Store.list('item').length, deals: Store.list('deal').length, users: Store.list('user').length }));
  // имитируем другое устройство: стираем базу и ключ устройства
  await page.evaluate(async () => { await IDB.clear('rec'); await IDB.clear('blob'); await IDB.del('kv', 'deviceKey'); Crypt._dk = null; Store.data = {}; });
  await page.evaluate(async ({ x }) => { await Auth.register({ name: 'Новый', login: 'tmp-owner', pass: 'tmp-owner-1' }); const u = Auth.find('tmp-owner'); await Auth.enter(u); }, { x: 1 });
  let bad = await page.evaluate(async x => { try { await Docs.backupImport(x, 'wrong'); return 'no error'; } catch (e) { return e.message; } }, file.x);
  ok('неверный пароль копии отклонён', bad.includes('Неверный пароль'), bad);
  const imp = await page.evaluate(async x => { const r = await Docs.backupImport(x, 'kopiya-1'); Auth.logout(); return r; }, file.x); await wait(300);
  const countAfter = await page.evaluate(() => ({ items: Store.list('item').length, deals: Store.list('deal').length, users: Store.list('user').length }));
  ok('данные восстановлены из копии', JSON.stringify(countBefore) === JSON.stringify(countAfter), { countBefore, countAfter, imp });
  await page.evaluate(() => { App.vs.login = { mode: 'pass' }; App.render(); });
  await fill('login', 'owner@patin.test'); await fill('pass', 'secret-pass-1'); await page.click('#loginForm button[type=submit]'); await wait(900);
  const pd = await page.evaluate(async () => { const c = Store.list('client', x => x.name.includes('Петров'))[0]; return Clients.passport(c); });
  ok('паспорт читается после восстановления на «другом устройстве»', pd.series === '4510' && pd.number === '123456', pd);
  ok('полные фото восстановлены', await page.evaluate(async () => { const i = Store.list('item', x => x.photos.length)[0]; return !!(await Photos.data(i.photos[0].id)); }));

  // 20. Восстановление пароля владельца по коду
  await go('#/more'); await page.click('[data-act="logout"]'); await wait(300);
  await go('#/recover'); await wait(150);
  await fill('login', 'owner@patin.test'); await fill('code', code); await fill('pass', 'new-secret-2'); await page.click('#recForm button[type=submit]'); await wait(900);
  await page.evaluate(() => { App.vs.login = { mode: 'pass' }; App.render(); });
  await fill('login', 'owner@patin.test'); await fill('pass', 'new-secret-2'); await page.click('#loginForm button[type=submit]'); await wait(900);
  ok('пароль восстановлен по коду', await page.evaluate(() => App.me && App.me.role === 'owner'));

  // 21. Перезагрузка страницы: данные на месте, нужен вход
  await page.reload(); await wait(600);
  await page.evaluate(() => { window.__prints = []; Native.print = (t, h) => window.__prints.push({ t, h }); });
  ok('после перезапуска данные сохранены и требуется вход', await page.evaluate(() => !App.me && Store.list('item').length === 3));

  // Обход всех экранов на ошибки
  await page.evaluate(() => { App.vs.login = { mode: 'pass' }; App.render(); });
  await fill('login', 'owner@patin.test'); await fill('pass', 'new-secret-2'); await page.click('#loginForm button[type=submit]'); await wait(900);
  const routes = ['home', 'notes', 'items', 'deals', 'clients', 'more', 'cash', 'payouts', 'inventory', 'reports', 'users', 'shops', 'categories', 'metals', 'templates', 'settings', 'audit', 'backup', 'cloud', 'ai', 'profile', 'theme', 'sale', 'intake/purchase', 'intake/commission', 'itemedit/new', 'itemedit/' + ids[0].id];
  const broken = [];
  for (const r of routes) { await go('#/' + r); const tt = await text(); if (tt.includes('Не удалось открыть экран') || tt.trim().length < 20) broken.push(r); }
  const dealIds = await page.evaluate(() => Store.list('deal').map(d => d.id));
  for (const id of dealIds) { await go('#/deal/' + id); const tt = await text(); if (tt.includes('Не удалось открыть экран')) broken.push('deal/' + id); await page.evaluate(i => Docs.deal(Store.get('deal', i)), id); }
  ok('все экраны и документы открываются', broken.length === 0, broken);
  const docTitles = await page.evaluate(() => window.__prints ? window.__prints.map(p => p.t) : []);
  ok('документы всех видов сформированы', docTitles.length === dealIds.length && docTitles.length >= 9, docTitles);
  console.log('документы:', docTitles.join(' | '));

  ok('ошибок в консоли нет', errors.length === 0, errors.slice(0, 8));
  const failed = results.filter(r => !r.ok);
  console.log('\nИТОГО: ' + (results.length - failed.length) + ' из ' + results.length + ' проверок пройдено');
  await browser.close();
  process.exit(failed.length ? 1 : 0);
})().catch(async e => { console.error('СБОЙ СЦЕНАРИЯ:', e.message); try { await page.screenshot({ path: SHOTS + '/crash.png' }); console.log((await text()).slice(0, 600)); } catch (x) { /* нет страницы */ } process.exit(2); });
