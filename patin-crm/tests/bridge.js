// Проверка веб-половины моста: оболочка подменена объектом, который ведёт себя по тому же договору
const { chromium } = require('playwright');
const wait = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, total = 0;
const ok = (c, name) => { total++; if (c) pass++; console.log((c ? 'ok   ' : 'FAIL ') + name); };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 412, height: 892 }, locale: 'ru-RU' });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    const log = window.__native = { calls: [], files: {}, saved: null, dark: true, bars: null, printed: null, shared: null };
    const answer = (cb, v) => setTimeout(() => window.PatinBridge.resolve(cb, v), 5);
    window.PatinNative = {
      scan(cb) { log.calls.push('scan'); answer(cb, 'PT000001'); },
      biometricAvailable(cb) { answer(cb, true); },
      biometric(cb, title) { log.calls.push('bio:' + title); answer(cb, true); },
      fileBegin(cb, name, mime) { const t = 'f' + (Object.keys(log.files).length + 1); log.files[t] = { name, mime, b64: [] }; answer(cb, t); },
      fileChunk(t, b64) { log.files[t].b64.push(b64); },
      fileEnd(cb, t) { const f = log.files[t]; const bin = f.b64.map(x => atob(x)).join(''); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); log.saved = { name: f.name, mime: f.mime, chunks: f.b64.length, text: new TextDecoder().decode(bytes) }; answer(cb, 'ok'); },
      share(title, text) { log.shared = { title, text }; },
      print(title, html) { log.printed = { title, len: html.length }; },
      setBars(a, b, d) { log.bars = [a, b, d]; },
      isSystemDark() { return log.dark; }
    };
  });
  await page.goto('http://127.0.0.1:8765/index.html'); await wait(500);
  ok(await page.evaluate(() => Native.has === true), 'веб-часть видит оболочку');
  ok(await page.evaluate(() => Array.isArray(__native.bars) && /^#/.test(__native.bars[0])), 'цвета системных панелей переданы при запуске');
  ok(await page.evaluate(async () => (await Native.scan()) === 'PT000001'), 'сканер: код возвращается в веб-часть');
  ok(await page.evaluate(async () => (await Native.biometricAvailable()) === true && (await Native.biometric('Вход')) === true && __native.calls.indexOf('bio:Вход') >= 0), 'отпечаток: вызов и ответ');
  const r = await page.evaluate(async () => {
    let big = ''; for (let i = 0; i < 9000; i++) big += 'Строка ' + i + ' — самовар «банка», 18 500 ₽; ёЁъЪ\n';
    const res = await Native.saveFile('проверка.csv', 'text/csv', big);
    return { res, same: __native.saved.text === big, chunks: __native.saved.chunks, name: __native.saved.name, bytes: new TextEncoder().encode(big).length };
  });
  ok(r.res === 'ok' && r.same && r.chunks > 1, 'файл из ' + r.chunks + ' кусков (' + r.bytes + ' байт) собирается без искажений');
  ok(await page.evaluate(async () => { await Theme.set({ mode: 'system', day: '07:00', night: '19:00' }); return document.documentElement.dataset.theme; }) === 'a', 'тема «как в телефоне»: тёмная → «Кабинет»');
  ok(await page.evaluate(() => { __native.dark = false; PatinBridge.setSystemDark(false); return document.documentElement.dataset.theme; }) === 'c', 'телефон переключили на светлую → «Учётная книга»');
  ok(await page.evaluate(() => __native.bars[0] === '#111111' && __native.bars[1] === '#FFFFFF'), 'панели перекрашены под светлую тему');
  ok(await page.evaluate(() => { Native.print('Проба', '<h1>Проба</h1>'); return __native.printed && __native.printed.title === 'Проба' && __native.printed.len > 200; }), 'печать уходит в оболочку целой страницей');
  ok(await page.evaluate(() => { Native.share('текст объявления', 'Заголовок'); return __native.shared.text === 'текст объявления' && __native.shared.title === 'Заголовок'; }), '«Поделиться» уходит в оболочку');
  ok(await page.evaluate(() => PatinBridge.back() === false), 'кнопка «Назад» на экране входа не перехвачена (приложение сворачивается)');
  ok(errors.length === 0, 'ошибок на странице нет' + (errors.length ? ': ' + errors.join(' | ') : ''));
  console.log('ИТОГО: ' + pass + ' из ' + total);
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
