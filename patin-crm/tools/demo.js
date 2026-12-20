'use strict';
/* Патинъ CRM — добавка только для пробной версии в браузере (в APK не входит).
   1. Если браузер не даёт постоянное хранилище, данные держатся в памяти вкладки.
   2. На экранах входа появляется кнопка «учебные данные» и ссылка «стереть всё». */

const Demo = {
  LOGIN: 'demo', PASS: 'patin-demo-1', SELLER: 'prodavec', SELLER_PASS: 'patin-demo-2',
  memory: false,

  /* запасное хранилище в памяти: тот же набор действий, что у IDB */
  useMemory() {
    const m = { rec: new Map(), blob: new Map(), kv: new Map() };
    Demo.memory = true;
    IDB.all = async s => Array.from(m[s].values());
    IDB.get = async (s, k) => m[s].get(k);
    IDB.put = async (s, v, k) => { m[s].set(k === undefined ? v.id : k, v); };
    IDB.del = async (s, k) => { m[s].delete(k); };
    IDB.clear = async s => { m[s].clear(); };
    IDB.putMany = async (s, arr) => { arr.forEach(v => m[s].set(v.id, v)); };
  },

  /* картинка-заглушка вместо фотографии предмета */
  pic(c1, c2) {
    return new Promise(res => {
      const c = document.createElement('canvas'); c.width = 900; c.height = 700;
      const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 900, 700);
      g.addColorStop(0, c1); g.addColorStop(1, c2); x.fillStyle = g; x.fillRect(0, 0, 900, 700);
      x.fillStyle = 'rgba(255,255,255,.16)'; x.beginPath(); x.ellipse(450, 360, 190, 240, 0, 0, 7); x.fill();
      x.fillStyle = 'rgba(255,255,255,.8)'; x.font = '34px sans-serif'; x.textAlign = 'center'; x.fillText('фото для примера', 450, 660);
      c.toBlob(b => res(new File([b], 'primer.jpg', { type: 'image/jpeg' })), 'image/jpeg', 0.9);
    });
  },

  async seed() {
    const ph = async (a, b) => [await Photos.add(await Demo.pic(a, b))];
    const r = await Auth.register({ name: 'Анна Патина', login: Demo.LOGIN, pass: Demo.PASS });
    await Auth.enter(r.user);
    const cfg = Cfg.get();
    Cfg.save({
      legal: { name: 'ИП Патина Анна Сергеевна (учебные данные)', inn: '000000000000', ogrn: '', city: 'Москва', phone: '+7 000 000-00-00', address: 'ул. Примерная, 1' },
      metalRates: cfg.metalRates.map(m => Object.assign({}, m, { rate: m.metal === 'Серебро' ? 95 : m.metal === 'Золото' ? 6200 : 2900 }))
    });
    const shop = Shops.cur();
    await Cash.open(shop.id, 40000);
    const cat = n => { const c = Store.list('category', x => x.name === n)[0]; return c ? c.id : Store.list('category')[0].id; };
    const silver = (Cfg.get().metalRates.filter(m => m.metal === 'Серебро')[0] || {}).id;
    const c1 = await Clients.save({ name: 'Петров Сергей Иванович', phone: '+7 900 000-00-01' }, { series: '0000', number: '000001', issuedBy: 'учебные данные' });
    const c2 = await Clients.save({ name: 'Комитентова Ольга Павловна', phone: '+7 900 000-00-02' }, null);
    await Deals.purchase({ clientId: c1.id, method: 'cash', lines: [
      { name: 'Самовар тульский «банка»', categoryId: cat('Самовары'), cost: 8000, price: 18500, toShowcase: true, period: 'Начало XX века', material: 'Латунь', condition: 'Хорошее', marks: 'Клеймо фабрики бр. Шемариных', place: 'Витрина 1', description: 'Латунный самовар формы «банка», объём около 5 литров. Родные ручки и кран, клеймо читается.', photos: await ph('#7a5a2e', '#2b1e10') },
      { name: 'Подстаканник серебряный', categoryId: cat('Серебро'), cost: 4200, price: 9800, toShowcase: true, period: '1950-е', material: 'Серебро', condition: 'Отличное', metal: silver ? { rateId: silver, weight: 96 } : undefined, place: 'Витрина 2', photos: await ph('#8d99a6', '#2a3138') },
      { name: 'Статуэтка «Балерина», ЛФЗ', categoryId: cat('Фарфор и керамика'), cost: 2500, price: 0, period: '1960-е', material: 'Фарфор', photos: await ph('#c9b8a0', '#5d4a3a') }] });
    await Deals.commission({ clientId: c2.id, pct: 30, until: dayStart() + 5 * DAY, lines: [
      { name: 'Часы каминные, бронза', categoryId: cat('Часы'), price: 64000, period: 'XIX век', material: 'Бронза', condition: 'Хорошее', place: 'Зал', photos: await ph('#6b5a1e', '#1d1a0c') },
      { name: 'Икона «Николай Чудотворец»', categoryId: cat('Иконы'), price: 38000, period: 'Конец XIX века', material: 'Дерево, темпера', photos: await ph('#7b3b1e', '#24110a') }] });
    const items = Store.list('item').sort((a, b) => a.num - b.num);
    await Deals.reserve(items[1].id, { who: 'Мария, +7 900 000-00-03', until: dayStart() + DAY, prepay: 2000, method: 'cash' });
    await Deals.sale({ lines: [{ itemId: items[4].id, price: 38000 }], method: 'card', clientId: null });
    const old = Items.create({ name: 'Альбом открыток, 48 шт.', categoryId: cat('Книги и документы'), price: 3200, status: 'showcase', origin: 'own' });
    old.showcaseAt = Date.now() - 100 * DAY; Items.hist(old, 'Заведён вручную'); Store.save('item', old);
    items[0].expertise.push({ id: uid(), ts: Date.now(), docNo: '14', expert: 'Анна Патина', verdict: 'confirmed', text: 'Клеймо соответствует периоду, следов перепайки нет' });
    items[0].provenance.push({ id: uid(), owner: 'Семья Петровых', period: '1930–2020-е', text: 'Со слов сдатчика' });
    Store.save('item', items[0]);
    Store.save('shop', { name: 'Патинъ на Арбате', address: 'ул. Примерная, 2', phone: '' });
    /* продавец с подтверждённой учётной записью — чтобы посмотреть ограничения роли */
    const s = await Auth.register({ name: 'Пётр Продавцов', login: Demo.SELLER, pass: Demo.SELLER_PASS, role: 'seller' });
    Store.save('user', Object.assign(s.user, { status: 'active', role: 'seller', pctSales: 5 }));
    await Store.flush();
  },

  async start(btn) {
    btn.disabled = true; btn.textContent = 'Заполняю…';
    try {
      await Demo.seed();
      App.go('#/home', false, () => Sheet.open({
        title: 'Учебный магазин готов',
        html: '<p>Вы вошли как владелец. Данные выдуманы — их можно менять и удалять.</p>' +
          kv([['Владелец', Demo.LOGIN + ' / ' + Demo.PASS], ['Продавец', Demo.SELLER + ' / ' + Demo.SELLER_PASS]]) +
          '<p class="muted small">Под продавцом видно, как роль скрывает закупочные цены, паспорта и управление. Выйти из учётной записи: раздел «Ещё», кнопка «Выйти» внизу.</p>' +
          '<button class="btn pri block" data-ok>Понятно</button>',
        mount(body, ov) { $('[data-ok]', body).onclick = () => Sheet.close(ov); }
      }));
    } catch (e) { console.error(e); btn.disabled = false; btn.textContent = 'Открыть с учебными данными'; toast('Не удалось заполнить: ' + (e && e.message ? e.message : e), true); }
  },

  async wipe() {
    if (!(await confirmDlg('Стереть все данные пробной версии в этом браузере? Вернуть их будет нельзя.', 'Стереть', true))) return;
    await IDB.clear('rec'); await IDB.clear('blob'); await IDB.clear('kv');
    location.hash = ''; location.reload();
  },

  /* блок на экранах входа и регистрации */
  decorate() {
    const body = $('.auth-body');
    if (!body || App.me || $('#demoBox', body)) return;
    const none = !Store.list('user').length;
    const box = document.createElement('div');
    box.id = 'demoBox'; box.className = 'note';
    box.innerHTML = '<b>Пробная версия в браузере.</b> ' +
      (Demo.memory ? 'Этот браузер не разрешил постоянное хранилище: данные пропадут, когда вы закроете вкладку. ' : 'Данные хранятся в этом браузере на этом устройстве. ') +
      'Сканер заменён вводом кода, отпечаток недоступен.' +
      (none ? '<button type="button" class="btn block" id="demoSeed" style="margin-top:12px">Открыть с учебными данными</button>'
            : '<br>Учебный вход: ' + Demo.LOGIN + ' / ' + Demo.PASS + '. <a href="#" id="demoWipe">Стереть все данные</a>');
    /* на пустой базе кнопка учебных данных — первое, что видно; дальше блок уходит вниз */
    if (none) body.insertBefore(box, body.firstChild); else body.appendChild(box);
    const seed = $('#demoSeed', box); if (seed) seed.onclick = () => Demo.start(seed);
    const wipe = $('#demoWipe', box); if (wipe) wipe.onclick = e => { e.preventDefault(); Demo.wipe(); };
  }
};

/* без шифрования браузера пароли и паспорта не защитить — честно сообщаем и не запускаемся */
Demo.blocked = !(window.crypto && window.crypto.subtle);

(function () {
  const open = IDB.open;
  IDB.open = async function () {
    if (Demo.blocked) throw new Error('Этот браузер открыл файл в режиме без шифрования. Откройте файл на компьютере в Chrome, Edge или Firefox.');
    try { if (!window.indexedDB) throw new Error('нет IndexedDB'); await open(); } catch (e) { console.warn('Постоянное хранилище недоступно, данные только в памяти вкладки', e); Demo.useMemory(); }
  };
  const render = App.render;
  App.render = function () { const r = render.apply(App, arguments); try { Demo.decorate(); } catch (e) { console.error(e); } return r; };
})();
