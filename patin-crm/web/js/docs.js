'use strict';
/* Патинъ CRM — документы для печати, бирки, выгрузки в Excel (CSV), резервная копия */

/* сумма прописью: «Двенадцать тысяч пятьсот рублей 00 копеек» */
function rubWords(n) {
  n = Math.round((n || 0) * 100) / 100;
  const rub = Math.floor(n), kop = Math.round((n - rub) * 100);
  if (rub >= 1e9) return fmtNum(n) + ' руб.';
  const ones = ['', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять', 'десять', 'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать', 'пятнадцать', 'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать'];
  const onesF = ['', 'одна', 'две'];
  const tens = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто'];
  const hund = ['', 'сто', 'двести', 'триста', 'четыреста', 'пятьсот', 'шестьсот', 'семьсот', 'восемьсот', 'девятьсот'];
  const tri = (x, fem) => {
    const w = [hund[Math.floor(x / 100)]], r = x % 100, one = o => (fem && o > 0 && o < 3 ? onesF[o] : ones[o]);
    if (r < 20) w.push(one(r)); else { w.push(tens[Math.floor(r / 10)]); w.push(one(r % 10)); }
    return w.filter(Boolean).join(' ');
  };
  const mil = Math.floor(rub / 1e6), th = Math.floor(rub / 1000) % 1000, un = rub % 1000, parts = [];
  if (mil) parts.push(tri(mil) + ' ' + plural(mil, 'миллион', 'миллиона', 'миллионов'));
  if (th) parts.push(tri(th, true) + ' ' + plural(th, 'тысяча', 'тысячи', 'тысяч'));
  if (un || !parts.length) parts.push(un ? tri(un) : 'ноль');
  const s = parts.join(' ');
  return s.charAt(0).toUpperCase() + s.slice(1) + ' ' + plural(rub, 'рубль', 'рубля', 'рублей') + ' ' + pad2(kop) + ' ' + plural(kop, 'копейка', 'копейки', 'копеек');
}

const Docs = {
  shop() {
    const s = Cfg.get(), l = s.legal || {};
    return { name: l.name || 'Магазин «' + s.shopName + '»', req: [l.inn ? 'ИНН ' + l.inn : '', l.ogrn ? 'ОГРН ' + l.ogrn : '', l.address || '', l.phone ? 'тел. ' + l.phone : ''].filter(Boolean).join(', '), city: l.city || '', brand: s.shopName };
  },
  async person(clientId) {
    const c = Store.get('client', clientId);
    if (!c) return { name: '________________________', pass: '' };
    let p = {};
    if (can('passport')) { try { p = await Clients.passport(c); } catch (e) { p = {}; } }
    const pass = p.series || p.number
      ? 'паспорт ' + [p.series, p.number].filter(Boolean).join(' ') + (p.issuedBy ? ', выдан ' + p.issuedBy : '') + (p.issuedAt ? ' ' + fmtDate(p.issuedAt) : '') + (p.code ? ', код подразделения ' + p.code : '') + (p.birth ? ', дата рождения ' + fmtDate(p.birth) : '') + (p.address ? ', зарегистрирован(а) по адресу: ' + p.address : '')
      : 'паспорт ____________________________________________________________';
    return { name: c.name, pass, phone: c.phone || '' };
  },
  head(title, d, sh) {
    return '<h1>' + esc(title) + ' № ' + esc(d.no) + '</h1><div class="sign" style="margin:0 0 4mm"><div>' + (sh.city ? 'г. ' + esc(sh.city) : '') + '</div><div class="r">' + fmtDate(d.ts) + '</div></div>';
  },
  /* таблица предметов; cols: какие столбцы показывать */
  table(d, o) {
    o = o || {};
    const rows = d.lines.map((l, n) => {
      const it = Store.map('item').get(l.itemId) || {};
      const about = o.details ? [it.period, it.material, it.condition ? 'состояние: ' + it.condition.toLowerCase() : '', it.marks ? 'клейма: ' + it.marks : '', Items.metalLabel(it)].filter(Boolean).join('; ') : '';
      return '<tr><td class="c">' + (n + 1) + '</td><td>' + esc(l.inv) + '</td><td>' + esc(l.name) + (about ? '<br><span class="small">' + esc(about) + '</span>' : '') + '</td>' + (o.noSum ? '' : '<td class="r">' + fmtNum(l.sum) + '</td>') + '</tr>';
    }).join('');
    return '<table><tr><th class="c" style="width:8mm">№</th><th style="width:26mm">Инв. №</th><th>Наименование</th>' + (o.noSum ? '' : '<th class="r" style="width:30mm">' + esc(o.sumLabel || 'Сумма, ₽') + '</th>') + '</tr>' + rows +
      (o.noSum || o.noTotal ? '' : '<tr><th colspan="3" class="r">Итого</th><th class="r">' + fmtNum(d.total) + '</th></tr>') + '</table>';
  },
  signs(a, b) { return '<div class="sign"><div><div class="small">' + esc(a[0]) + '</div><div class="line"></div><div class="small">' + esc(a[1] || '') + '</div></div><div><div class="small">' + esc(b[0]) + '</div><div class="line"></div><div class="small">' + esc(b[1] || '') + '</div></div></div>'; },
  foot() { return '<p class="small" style="margin-top:6mm">Документ сформирован в программе учёта. Не является кассовым чеком.</p>'; },

  async deal(d) {
    if (!d) return;
    const sh = Docs.shop(), who = d.clientId ? await Docs.person(d.clientId) : null, staff = userName(d.uid), m = DEAL[d.type];
    const pay = d.method ? METHOD[d.method].toLowerCase() : '';
    let h = '';
    if (d.type === 'purchase') {
      h = Docs.head('Договор купли-продажи', d, sh) +
        '<p><b>' + esc(who.name) + '</b>, ' + esc(who.pass) + ', именуемый(ая) в дальнейшем «Продавец», с одной стороны, и <b>' + esc(sh.name) + '</b>' + (sh.req ? ' (' + esc(sh.req) + ')' : '') + ', именуемый в дальнейшем «Покупатель», с другой стороны, заключили настоящий договор о нижеследующем.</p>' +
        '<p>1. Продавец передаёт в собственность Покупателя, а Покупатель принимает и оплачивает следующее имущество:</p>' + Docs.table(d, { details: true }) +
        '<p>2. Общая цена имущества составляет ' + fmtNum(d.total) + ' руб. (' + esc(rubWords(d.total)) + '). Оплата произведена полностью при подписании договора, способ оплаты: ' + esc(pay) + '. Продавец деньги получил, претензий по расчётам не имеет.</p>' +
        '<p>3. Продавец заверяет, что имущество принадлежит ему на праве собственности, получено законным путём, не заложено, не находится под арестом или в розыске и свободно от прав третьих лиц.</p>' +
        '<p>4. Право собственности на имущество переходит к Покупателю в момент подписания договора. Имущество передано, Покупатель с его состоянием ознакомлен.</p>' +
        Docs.signs(['Продавец', who.name], ['Покупатель', staff]);
    } else if (d.type === 'commission') {
      h = Docs.head('Договор комиссии', d, sh) +
        '<p><b>' + esc(who.name) + '</b>, ' + esc(who.pass) + ', именуемый(ая) в дальнейшем «Комитент», с одной стороны, и <b>' + esc(sh.name) + '</b>' + (sh.req ? ' (' + esc(sh.req) + ')' : '') + ', именуемый в дальнейшем «Комиссионер», с другой стороны, заключили настоящий договор о нижеследующем.</p>' +
        '<p>1. Комиссионер обязуется по поручению Комитента за вознаграждение продать от своего имени, но за счёт Комитента следующее имущество по ценам не ниже указанных:</p>' + Docs.table(d, { details: true, sumLabel: 'Цена продажи, ₽' }) +
        '<p>2. Вознаграждение Комиссионера составляет ' + fmtNum(d.pct) + ' % от цены продажи каждого предмета и удерживается из вырученной суммы. Остальное выплачивается Комитенту после продажи предмета по его обращению.</p>' +
        '<p>3. Срок действия договора — до ' + fmtDate(d.until) + '. Если имущество не продано в этот срок, Комитент забирает его либо стороны согласуют новый срок или цену.</p>' +
        '<p>4. Имущество остаётся собственностью Комитента до момента продажи. Снижение цены допускается только по согласованию с Комитентом.</p>' +
        '<p>5. Комитент заверяет, что имущество принадлежит ему на праве собственности, получено законным путём, не заложено, не находится под арестом или в розыске и свободно от прав третьих лиц.</p>' +
        Docs.signs(['Комитент (имущество сдал)', who.name], ['Комиссионер (имущество принял)', staff]);
    } else if (d.type === 'sale') {
      h = '<p class="c"><b>' + esc(sh.name) + '</b>' + (sh.req ? '<br><span class="small">' + esc(sh.req) + '</span>' : '') + '</p>' + Docs.head('Товарный чек', d, sh) + Docs.table(d) +
        '<p>Всего: ' + fmtNum(d.total) + ' руб. (' + esc(rubWords(d.total)) + ').' + (d.prepaid ? ' Из них предоплата по резерву ' + fmtNum(d.prepaid) + ' руб.' : '') + ' Оплата: ' + esc(pay) + '.</p>' +
        (who ? '<p>Покупатель: ' + esc(who.name) + '.</p>' : '') +
        '<p class="small">Товар осмотрен покупателем, его состояние, следы бытования и реставрации покупателю известны. Предметы старины являются товаром, бывшим в употреблении.</p>' +
        Docs.signs(['Продавец', staff], ['Покупатель', who ? who.name : '']) + Docs.foot();
    } else if (d.type === 'reserve' || d.type === 'unreserve') {
      const back = d.type === 'unreserve';
      h = '<p class="c"><b>' + esc(sh.name) + '</b></p>' + Docs.head(back ? 'Расписка о возврате предоплаты' : 'Расписка о получении предоплаты', d, sh) + Docs.table(d, { sumLabel: 'Предоплата, ₽', noTotal: true }) +
        '<p>' + (back ? 'Покупателю возвращена предоплата' : 'От покупателя получена предоплата') + ' в размере ' + fmtNum(d.total) + ' руб. (' + esc(rubWords(d.total)) + ')' + (pay ? ', способ оплаты: ' + esc(pay) : '') + '.' + (!back && d.until ? ' Предмет удерживается для покупателя до ' + fmtDate(d.until) + ' включительно.' : '') + '</p>' +
        Docs.signs(['Продавец', staff], ['Покупатель', who ? who.name : '']) + Docs.foot();
    } else if (d.type === 'refund') {
      h = '<p class="c"><b>' + esc(sh.name) + '</b></p>' + Docs.head('Акт возврата товара', d, sh) + Docs.table(d) +
        '<p>Покупатель вернул указанный товар, продавец вернул покупателю ' + fmtNum(d.total) + ' руб. (' + esc(rubWords(d.total)) + '), способ возврата: ' + esc(pay) + '. Стороны претензий друг к другу не имеют.</p>' +
        Docs.signs(['Продавец (товар принял, деньги выдал)', staff], ['Покупатель (товар сдал, деньги получил)', who ? who.name : '']);
    } else if (d.type === 'payout') {
      h = Docs.head('Отчёт комиссионера и акт выплаты', d, sh) +
        '<p>Комиссионер <b>' + esc(sh.name) + '</b> сообщает Комитенту <b>' + esc(who.name) + '</b>, что следующее имущество продано, и выплачивает причитающуюся сумму за вычетом комиссионного вознаграждения:</p>' + Docs.table(d, { sumLabel: 'К выплате, ₽' }) +
        '<p>Выплачено ' + fmtNum(d.total) + ' руб. (' + esc(rubWords(d.total)) + '), способ оплаты: ' + esc(pay) + '. Комитент деньги получил, с отчётом согласен, претензий не имеет.</p>' +
        Docs.signs(['Комиссионер', staff], ['Комитент', who.name]);
    } else if (d.type === 'creturn') {
      h = Docs.head('Акт возврата имущества комитенту', d, sh) +
        '<p>Комиссионер <b>' + esc(sh.name) + '</b> вернул, а Комитент <b>' + esc(who.name) + '</b> принял следующее имущество, не проданное по договору комиссии:</p>' + Docs.table(d, { noSum: true, details: true }) +
        '<p>Имущество возвращено в том же состоянии, в каком было принято. Комитент претензий не имеет.</p>' + Docs.signs(['Комиссионер', staff], ['Комитент', who.name]);
    } else if (d.type === 'transfer') {
      h = '<p class="c"><b>' + esc(sh.name) + '</b></p>' + Docs.head('Накладная на внутреннее перемещение', d, sh) +
        '<p>Откуда: ' + esc(shopName(d.fromShopId)) + '. Куда: ' + esc(shopName(d.toShopId)) + '.</p>' + Docs.table(d, { noSum: true }) + Docs.signs(['Отпустил', staff], ['Принял', '']);
    } else {
      h = '<p class="c"><b>' + esc(sh.name) + '</b></p>' + Docs.head('Акт списания', d, sh) + Docs.table(d, can('cost') ? { sumLabel: 'Закупка, ₽', noTotal: true } : { noSum: true }) +
        '<p>Причина списания: ' + esc(d.note || '—') + '.</p>' + Docs.signs(['Составил', staff], ['Утвердил', '']);
    }
    Native.print(m[0] + ' ' + d.no, h);
  },

  barcode(code) {
    try {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      JsBarcode(svg, code, { format: 'CODE128', displayValue: false, margin: 0, height: 40, width: 2 });
      svg.setAttribute('preserveAspectRatio', 'none');
      return svg.outerHTML;
    } catch (e) { return ''; }
  },
  tags(items) {
    const brand = Cfg.get().shopName;
    const h = '<div class="tags">' + items.filter(Boolean).map(i => '<div class="tag"><div class="m">' + esc(brand) + ' · ' + esc(i.inv) + '</div><div class="n">' + esc(i.name) + '</div><div class="p">' + (i.price ? fmtNum(i.price) + ' ₽' : '') + '</div>' + Docs.barcode(Items.code(i)) + '<div class="m">' + esc([i.period, i.material, Items.metalLabel(i)].filter(Boolean).join(' · ')) + '</div></div>').join('') + '</div>';
    Native.print('Бирки', h);
  },
  inventory(rec) {
    const sh = Docs.shop(), missing = rec.missing.map(id => Store.map('item').get(id)).filter(Boolean);
    const h = '<p class="c"><b>' + esc(sh.name) + '</b></p><h1>Сличительная ведомость</h1><div class="sign" style="margin:0 0 4mm"><div>' + esc(shopName(rec.shopId)) + '</div><div class="r">' + fmtDT(rec.ts) + '</div></div>' +
      '<p>По учёту числится предметов: ' + rec.total + '. Найдено: ' + rec.found + '. Не найдено: ' + missing.length + '.' + (rec.unknown && rec.unknown.length ? ' Считаны неизвестные коды: ' + esc(rec.unknown.join(', ')) + '.' : '') + '</p>' +
      (missing.length ? '<h2>Не найдены</h2><table><tr><th class="c" style="width:8mm">№</th><th style="width:26mm">Инв. №</th><th>Наименование</th><th>Место</th><th class="r" style="width:26mm">Цена, ₽</th></tr>' + missing.map((i, n) => '<tr><td class="c">' + (n + 1) + '</td><td>' + esc(i.inv) + '</td><td>' + esc(i.name) + '</td><td>' + esc(i.place || '') + '</td><td class="r">' + (i.price ? fmtNum(i.price) : '') + '</td></tr>').join('') + '</table>' : '<p>Расхождений нет.</p>') +
      Docs.signs(['Сверку провёл', userName(rec.uid)], ['Проверил', '']);
    Native.print('Инвентаризация', h);
  },

  /* ---------- CSV для Excel: разделитель «;», кодировка UTF-8 с BOM ---------- */
  csv(rows) {
    const cell = v => {
      let s = v === null || v === undefined ? '' : typeof v === 'number' ? String(Math.round(v * 100) / 100).replace('.', ',') : String(v);
      if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; // чтобы Excel не принял текст за формулу
      return /[";\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    return '\ufeff' + rows.map(r => r.map(cell).join(';')).join('\r\n');
  },
  async save(name, rows) { const r = await Native.saveFile(name + '-' + isoDate(Date.now()) + '.csv', 'text/csv', Docs.csv(rows)); toast(r ? 'Файл сохранён' : 'Файл не сохранён', !r); },
  csvItems(items) {
    const cost = can('cost');
    const head = ['Инв. №', 'Название', 'Категория', 'Статус', 'Происхождение', 'Точка', 'Место', 'Период', 'Материал', 'Состояние', 'Клейма', 'Драгметалл', 'Вес, г'].concat(cost ? ['Закупка'] : [], ['Цена', 'Поступил', 'Продан', 'Цена продажи']);
    const rows = items.map(i => [i.inv, i.name, catName(i.categoryId), ST[i.status], ORIGIN[i.origin], shopName(i.shopId), i.place || '', i.period || '', i.material || '', i.condition || '', i.marks || '', Items.metalLabel(i), i.metal && i.metal.weight ? i.metal.weight : ''].concat(cost ? [i.cost || 0] : [], [i.price || 0, fmtDate(i.createdAt), i.sold ? fmtDate(i.sold.ts) : '', i.sold ? i.sold.price : '']));
    return Docs.save('patin-sklad', [head].concat(rows));
  },
  csvSales(from, to, shopId) {
    const rows = [['Дата', 'Документ', '№', 'Точка', 'Сотрудник', 'Инв. №', 'Название', 'Категория', 'Сумма', 'Наценка', 'Оплата', 'Покупатель']];
    Store.list('deal', d => (d.type === 'sale' || d.type === 'refund') && d.ts >= from && d.ts < to && (!shopId || d.shopId === shopId)).sort(by(d => d.ts)).forEach(d => {
      const k = d.type === 'sale' ? 1 : -1;
      d.lines.forEach(l => rows.push([fmtDT(d.ts), DEAL[d.type][0], d.no, shopName(d.shopId), userName(d.uid), l.inv, l.name, catName(l.catId), l.sum * k, (l.margin || 0) * k, METHOD[d.method] || '', d.clientId ? clientName(d.clientId) : '']));
    });
    return Docs.save('patin-prodazhi', rows);
  },
  csvReport(from, to, shopId) {
    const r = report(from, to, shopId), sr = stockReport(shopId);
    const rows = [['Отчёт', Cfg.get().shopName], ['Период', fmtDate(from) + ' — ' + fmtDate(to - 1)], ['Точка', shopId ? shopName(shopId) : 'Все точки'], [],
      ['Выручка', r.revenue], ['Наценка (валовая прибыль)', r.margin], ['Средний чек', r.avg], ['Продаж', r.salesCount], ['Продано предметов', r.soldItems], ['Возвраты', r.refunds], ['Скупок', r.purchasesCount], ['Скуплено на', r.purchases], ['Договоров комиссии', r.commissionIn], [],
      ['Категория', 'Продано, шт.', 'Выручка', 'Наценка']];
    Object.keys(r.byCat).forEach(id => rows.push([catName(id), r.byCat[id].n, r.byCat[id].revenue, r.byCat[id].margin]));
    rows.push([], ['Сотрудник', 'Роль', 'Продаж', 'Выручка', 'Наценка', 'Начислено', 'Выплачено', 'К выплате']);
    r.salary.forEach(x => rows.push([x.u.name, ROLES[x.u.role], x.deals, x.revenue, x.margin, x.accrued, x.paid, Math.max(0, x.accrued - x.paid)]));
    rows.push([], ['Склад сейчас'], ['Предметов в наличии', sr.count], ['Вложено по закупке', sr.cost], ['По ценам продажи', sr.price], ['Долг перед комитентами', sr.payoutDue], ['Залежалых', sr.stale.length]);
    return Docs.save('patin-otchet', rows);
  },

  /* ---------- Резервная копия: всё содержимое базы, зашифрованное паролем ---------- */
  async backupExport(pass, withPhotos) {
    need('admin');
    await Store.flush();
    const recs = [];
    for (const t of Object.keys(Store.data)) {
      for (const r of Store.data[t].values()) {
        if (t === 'client' && r.pd) {
          /* паспорт зашифрован ключом этого устройства — в копию кладём его под паролем копии */
          const c = clone(r); delete c.pd;
          try { c.pdPlain = await Crypt.decJson(r.pd); } catch (e) { c.pdPlain = null; }
          recs.push(c);
        } else recs.push(r);
      }
    }
    const payload = { recs, blobs: withPhotos ? await IDB.all('blob') : null };
    const salt = Crypt.rand(16), key = await Crypt.passKey(pass, salt), enc = await Crypt.encJson(payload, key);
    const file = JSON.stringify({ app: 'patin-crm', v: 1, ts: Date.now(), shop: Cfg.get().shopName, photos: !!withPhotos, salt: Crypt.b64(salt), iv: enc.iv, ct: enc.ct });
    const r = await Native.saveFile('patin-kopiya-' + isoDate(Date.now()) + '.patin', 'application/octet-stream', file);
    if (!r) return false;
    await KV.set('lastBackup', Date.now()); audit('Создана резервная копия' + (withPhotos ? ' с фотографиями' : ' без фотографий')); await Store.flush();
    return true;
  },
  async backupImport(text, pass) {
    need('admin');
    let f;
    try { f = JSON.parse(text); } catch (e) { throw new Error('Это не файл резервной копии'); }
    if (!f || f.app !== 'patin-crm' || !f.salt || !f.ct) throw new Error('Это не файл резервной копии');
    if (f.v !== 1) throw new Error('Копия сделана в более новой версии приложения');
    let payload;
    try { payload = await Crypt.decJson({ iv: f.iv, ct: f.ct }, await Crypt.passKey(pass, Crypt.unb64(f.salt))); } catch (e) { throw new Error('Неверный пароль или файл повреждён'); }
    if (!payload || !Array.isArray(payload.recs) || !payload.recs.some(r => r.t === 'user' && r.role === 'owner')) throw new Error('В копии нет данных');
    for (const r of payload.recs) {
      if (r.t === 'client' && 'pdPlain' in r) { r.pd = r.pdPlain ? await Crypt.encJson(r.pdPlain) : null; r.hasPassport = !!r.pd; delete r.pdPlain; }
    }
    await Store.flush();
    await IDB.clear('rec'); await IDB.putMany('rec', payload.recs);
    if (payload.blobs) { await IDB.clear('blob'); await IDB.putMany('blob', payload.blobs); }
    await Store.load(); await KV.set('session', null);
    Store.save('audit', { ts: Date.now(), uid: null, text: 'Данные восстановлены из резервной копии от ' + fmtDT(f.ts) }); await Store.flush();
    return { n: payload.recs.length };
  }
};
