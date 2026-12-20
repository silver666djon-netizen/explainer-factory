'use strict';
/* Патинъ CRM — склад: список, карточка предмета, правка, фото, экспертиза, объявления, инвентаризация */

const CONDITIONS = ['Отличное', 'Хорошее', 'Удовлетворительное', 'Требует реставрации'];
const stBadge = i => '<span class="badge ' + (i.status === 'showcase' ? 'on' : i.status === 'reserved' ? 'warn' : i.status === 'sold' ? 'dark' : '') + '">' + ST[i.status] + '</span>';
const thumb = i => '<span class="thumb">' + (i.photos && i.photos[0] ? '<img src="' + i.photos[0].thumb + '" alt="">' : icon('camera')) + '</span>';
const itemRow = (i, extra) => row({ go: '#/item/' + i.id, left: thumb(i), t: i.name, s: i.inv + ' · ' + catName(i.categoryId) + (i.place ? ' · ' + i.place : '') + (extra || ''), right: '<span class="right"><span class="num">' + (i.price ? fmtNum(i.price) : '—') + '</span><br>' + stBadge(i) + '</span>' });

function itemFields(mode) {
  const rates = Cfg.get().metalRates || [];
  const cats = Store.list('category').sort(by(c => c.ord || 0));
  const f = [{ k: 'name', label: 'Название', req: true, ph: 'Например: Самовар тульский «банка»' }, { k: 'categoryId', label: 'Категория', type: 'select', empty: 'Без категории', opts: cats.map(c => [c.id, c.name]) }];
  if (mode === 'purchase') f.push({ k: 'cost', label: 'Сумма скупки, ₽', type: 'money', req: true, half: true }, { k: 'price', label: 'Цена продажи, ₽', type: 'money', half: true, hint: 'Можно назначить позже' });
  else if (mode === 'commission') f.push({ k: 'price', label: 'Цена продажи, ₽', type: 'money', req: true });
  else { if (can('price')) f.push({ k: 'price', label: 'Цена продажи, ₽', type: 'money', half: true }); if (can('admin')) f.push({ k: 'cost', label: 'Закупка, ₽', type: 'money', half: true, keepZero: true }); }
  f.push({ k: 'period', label: 'Период', ph: 'Начало XX века', half: true }, { k: 'material', label: 'Материал', ph: 'Латунь', half: true },
    { k: 'condition', label: 'Состояние', type: 'select', empty: 'Не указано', opts: CONDITIONS.map(c => [c, c]), half: true }, { k: 'place', label: 'Место хранения', ph: 'Витрина 3, полка 2', half: true },
    { k: 'marks', label: 'Клейма и подписи' },
    { k: 'metalRate', label: 'Драгметалл и проба', type: 'select', empty: 'Нет', opts: rates.map(r => [r.id, r.metal + ' ' + r.probe]), half: true }, { k: 'metalWeight', label: 'Вес, г', type: 'number', half: true },
    { k: 'description', label: 'Описание', type: 'textarea', rows: 4 });
  return f;
}
const itemToForm = i => Object.assign({}, i, { metalRate: i.metal ? i.metal.rateId : '', metalWeight: i.metal ? i.metal.weight : 0 });
const formToItem = v => { const o = Object.assign({}, v); o.metal = v.metalRate ? { rateId: v.metalRate, weight: v.metalWeight || 0 } : null; delete o.metalRate; delete o.metalWeight; return o; };
/* подсказка «стоимость металла» под полями веса */
function metalHint(root) {
  const upd = () => {
    const rate = (Cfg.get().metalRates || []).find(r => r.id === ($('[data-k=metalRate]', root) || {}).value), w = num(($('[data-k=metalWeight]', root) || {}).value);
    let el = $('#metalHint', root);
    if (!el) { el = document.createElement('div'); el.id = 'metalHint'; el.className = 'note'; const wEl = $('[data-k=metalWeight]', root); if (wEl) wEl.closest('.grid2').after(el); }
    if (rate && w > 0) { el.hidden = false; el.textContent = rate.rate > 0 ? 'Стоимость металла по курсу: ' + money(rate.rate * w) + ' (' + fmtNum(rate.rate) + ' ₽ за грамм)' : 'Цена за грамм для «' + rate.metal + ' ' + rate.probe + '» не задана — укажите её в разделе «Драгметаллы»'; }
    else el.hidden = true;
  };
  ['metalRate', 'metalWeight'].forEach(k => { const el = $('[data-k=' + k + ']', root); if (el) el.addEventListener('input', upd); });
  upd();
}

Routes.items = () => {
  const st = App.state('items', { q: '', status: 'stock', shop: 'cur', cat: '' });
  const multi = Shops.allowed().length > 1;
  const chips = [['stock', 'В наличии'], ['showcase', 'Витрина'], ['appraisal', 'Оценка'], ['reserved', 'Резерв'], ['commission', 'Комиссия'], ['sold', 'Проданы'], ['all', 'Все']];
  const filt = i => {
    if (st.shop === 'cur' ? i.shopId !== Shops.curId() : Shops.ids().indexOf(i.shopId) < 0) return false;
    if (st.cat && i.categoryId !== st.cat) return false;
    if (st.status === 'stock') return IN_STOCK.indexOf(i.status) >= 0;
    if (st.status === 'commission') return i.origin === 'commission' && IN_STOCK.indexOf(i.status) >= 0;
    if (st.status === 'all') return true;
    return i.status === st.status;
  };
  const list = () => {
    const arr = Items.search(st.q, filt).sort(by(i => i.num, -1));
    st.ids = arr.map(i => i.id);
    return (arr.length ? '<p class="lbl">Найдено: ' + arr.length + ' · на сумму ' + money(sum(arr, i => i.price || 0)) + '</p><div class="list">' + arr.slice(0, 150).map(i => itemRow(i)).join('') + '</div>' + (arr.length > 150 ? '<p class="muted small">Показаны первые 150. Уточните поиск.</p>' : '') : empty(st.q ? 'Ничего не найдено' : 'Здесь пока пусто', can('intake') ? '<button class="btn" data-act="go" data-to="#/intake/purchase">Оформить скупку</button>' : ''));
  };
  const cats = Store.list('category').sort(by(c => c.ord || 0));
  return {
    title: 'Склад', sub: st.shop === 'cur' ? shopName(Shops.curId()) : 'Все точки', nav: 'items',
    actions: '<button class="ibtn" data-act="scanOpen" aria-label="Сканировать бирку">' + icon('scan') + '</button><button class="ibtn" data-act="itemsMenu" aria-label="Действия со списком">' + icon('more') + '</button>',
    html: '<div class="search"><input class="inp" type="search" id="itemQ" placeholder="Название, инв. №, клеймо" aria-label="Поиск по складу" value="' + esc(st.q) + '"></div>' +
      '<div class="chips">' + chips.map(c => '<button class="chip' + (st.status === c[0] ? ' on' : '') + '" data-act="itemsFilter" data-s="' + c[0] + '">' + c[1] + '</button>').join('') + '</div>' +
      '<div class="grid2">' + (multi ? '<select class="inp" id="itemShop" aria-label="Точка"><option value="cur"' + (st.shop === 'cur' ? ' selected' : '') + '>' + esc(shopName(Shops.curId())) + '</option><option value="all"' + (st.shop === 'all' ? ' selected' : '') + '>Все точки</option></select>' : '') +
      '<select class="inp" id="itemCat" aria-label="Категория"><option value="">Все категории</option>' + cats.map(c => '<option value="' + c.id + '"' + (st.cat === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select></div>' +
      '<div id="itemList" class="sec">' + list() + '</div>',
    after(root) {
      $('#itemQ', root).addEventListener('input', e => { st.q = e.target.value; $('#itemList', root).innerHTML = list(); });
      $('#itemCat', root).addEventListener('change', e => { st.cat = e.target.value; $('#itemList', root).innerHTML = list(); });
      const sh = $('#itemShop', root); if (sh) sh.addEventListener('change', e => { st.shop = e.target.value; App.refresh(); });
    }
  };
};
Act.itemsFilter = d => { App.state('items').status = d.s; App.refresh(); };
Act.itemsMenu = () => {
  const st = App.state('items');
  Sheet.open({
    title: 'Действия со списком',
    html: '<div class="list">' + (can('editItem') ? row({ act: 'go', data: ' data-to="#/itemedit/new"', left: icon('plus'), t: 'Новый предмет', s: 'Собственная вещь магазина, без скупки' }) : '') +
      row({ act: 'printTags', left: icon('print'), t: 'Печать бирок', s: 'Для предметов в текущем списке (до 60)' }) +
      (can('reports') ? row({ act: 'exportItems', left: icon('save'), t: 'Выгрузить список в Excel', s: 'Файл CSV' }) : '') + '</div>',
    mount(body, ov) { body.addEventListener('click', () => setTimeout(() => Sheet.close(ov), 0)); }
  });
};
Act.printTags = () => { const ids = (App.state('items').ids || []).slice(0, 60); const arr = ids.map(id => Store.get('item', id)).filter(i => i && i.price > 0); if (!arr.length) { toast('В списке нет предметов с ценой', true); return; } Docs.tags(arr); };
Act.exportItems = () => { need('reports'); Docs.csvItems((App.state('items').ids || []).map(id => Store.get('item', id)).filter(Boolean)); };

/* ---------- Карточка предмета ---------- */
Routes.item = id => {
  const i = Store.get('item', id);
  if (!i) return { title: 'Предмет', back: true, html: empty('Предмет не найден') };
  const st = App.state('item:' + id, { photo: 0 });
  if (st.photo >= i.photos.length) st.photo = 0;
  const cost = can('cost'), client = Store.get('client', i.clientId);
  const mv = Items.metalValue(i);
  let prices;
  if (i.origin === 'commission') prices = '<div class="cells"><div><span class="lbl">Цена</span><span class="num accent">' + fmtNum(i.price) + '</span></div><div><span class="lbl">Наше, ' + ((i.com && i.com.pct) || 0) + ' %</span><span class="num">' + fmtNum(Items.margin(i)) + '</span></div><div><span class="lbl">Комитенту</span><span class="num">' + fmtNum(i.price - Items.margin(i)) + '</span></div></div>';
  else if (cost) prices = '<div class="cells"><div><span class="lbl">Закупка</span><span class="num">' + fmtNum(i.cost) + '</span></div><div><span class="lbl">Цена</span><span class="num accent">' + (i.price ? fmtNum(i.price) : '—') + '</span></div><div><span class="lbl">Наценка</span><span class="num">' + (i.price && i.cost ? signed(Math.round((i.price - i.cost) / i.cost * 100)) + ' %' : '—') + '</span></div></div>';
  else prices = '<div class="card hl"><span class="lbl">Цена</span><span class="big accent">' + (i.price ? money(i.price) : 'не назначена') + '</span></div>';
  const res = i.status === 'reserved' && i.reserve ? '<div class="card hl"><div class="rowx between"><span class="lbl">Резерв до ' + fmtDate(i.reserve.until) + '</span>' + (i.reserve.prepay ? '<span class="num">предоплата ' + money(i.reserve.prepay) + '</span>' : '') + '</div><div>' + esc(i.reserve.who || clientName(i.reserve.clientId)) + '</div></div>' : '';
  const soldInfo = i.status === 'sold' && i.sold ? '<div class="card"><span class="lbl">Продан ' + fmtDT(i.sold.ts) + '</span><div class="rowx between"><span>' + esc(userName(i.sold.uid)) + '</span><span class="num">' + money(i.sold.price) + '</span></div>' + (i.payout ? '<div class="rowx between"><span class="muted">Комитенту ' + (i.payout.paid ? 'выплачено' : 'к выплате') + '</span><span class="num ' + (i.payout.paid ? '' : 'accent') + '">' + money(i.payout.due) + '</span></div>' : '') + '<button class="btn sm" data-act="go" data-to="#/deal/' + i.sold.dealId + '">Открыть чек</button></div>' : '';
  const exp = (i.expertise || []).map(x => '<div class="row"><span class="grow"><span class="t">' + esc(VERDICT[x.verdict] || '') + (x.docNo ? ' · № ' + esc(x.docNo) : '') + '</span><span class="s">' + fmtDate(x.ts) + ' · ' + esc(x.expert) + (x.text ? ' — ' + esc(x.text) : '') + '</span></span>' + (can('expertise') ? '<button class="ibtn" data-act="expDel" data-id="' + i.id + '" data-x="' + x.id + '" aria-label="Удалить заключение">' + icon('trash', 'sm') + '</button>' : '') + '</div>').join('');
  const prov = (i.provenance || []).map(x => '<div class="row"><span class="grow"><span class="t">' + esc(x.owner) + '</span><span class="s">' + esc(x.period) + (x.text ? ' — ' + esc(x.text) : '') + '</span></span>' + (can('expertise') ? '<button class="ibtn" data-act="provDel" data-id="' + i.id + '" data-x="' + x.id + '" aria-label="Удалить запись">' + icon('trash', 'sm') + '</button>' : '') + '</div>').join('');
  const lst = (i.listings || []).map(l => '<div class="row"><span class="grow"><span class="t">' + esc(l.platform) + '</span><span class="s">' + fmtDate(l.ts) + (l.url ? ' · ' + esc(l.url) : '') + '</span></span><button class="ibtn" data-act="listingDel" data-id="' + i.id + '" data-x="' + l.id + '" aria-label="Убрать отметку">' + icon('trash', 'sm') + '</button></div>').join('');
  const foot = [];
  if (i.status === 'showcase' || i.status === 'reserved') { if (can('sale')) foot.push('<button class="btn pri" data-act="sellItem" data-id="' + i.id + '">Продать</button>'); }
  if (i.status === 'showcase' && can('sale')) foot.push('<button class="btn" data-act="reserveItem" data-id="' + i.id + '">Резерв</button>');
  if (i.status === 'reserved' && can('sale')) foot.push('<button class="btn" data-act="unreserveItem" data-id="' + i.id + '">Снять резерв</button>');
  if (i.status === 'appraisal' && can('price')) foot.push('<button class="btn pri" data-act="priceItem" data-id="' + i.id + '">На витрину</button>');
  foot.push('<button class="btn" data-act="itemMenu" data-id="' + i.id + '" aria-label="Другие действия">' + icon('more') + '</button>');
  return {
    title: i.inv, sub: shopName(i.shopId), back: true,
    actions: can('editItem') ? '<button class="ibtn" data-act="go" data-to="#/itemedit/' + i.id + '" aria-label="Изменить">' + icon('edit') + '</button>' : '',
    html: '<div class="tagbox"><div style="padding:12px 14px;display:flex;flex-direction:column;gap:8px;min-width:0"><span class="lbl">Инв. №</span><span class="inv">' + esc(i.inv) + '</span><div class="bcwrap"><svg class="bc" id="bc" role="img" aria-label="Штрихкод ' + esc(Items.code(i)) + '"></svg></div></div>' +
      '<label class="ibtn" style="width:72px;height:auto;border-left:var(--bw) solid var(--strong);border-radius:0;flex-direction:column;gap:4px;font-size:11px" aria-label="Добавить фото">' + icon('camera') + '<span class="lbl">Фото</span><input type="file" accept="image/*" multiple hidden id="photoInp"></label></div>' +
      (i.photos.length ? '<div class="photo" id="mainPhoto">' + icon('camera') + '</div><div class="photos">' + i.photos.map((p, n) => '<button class="pt' + (n === st.photo ? ' on' : '') + '" data-act="photoSel" data-id="' + i.id + '" data-n="' + n + '" aria-label="Фото ' + (n + 1) + '"><img src="' + p.thumb + '" alt=""></button>').join('') + (can('editItem') ? '<button class="pt" data-act="photoDel" data-id="' + i.id + '" aria-label="Удалить выбранное фото">' + icon('trash') + '</button>' : '') + '</div>' : '') +
      '<div class="sec"><h2 class="h2" style="text-transform:none;font-size:21px;letter-spacing:0">' + esc(i.name) + '</h2><div class="rowx wrap">' + stBadge(i) + '<span class="badge">' + ORIGIN[i.origin] + '</span>' + (i.place ? '<span class="badge">' + esc(i.place) + '</span>' : '') + '</div></div>' +
      prices + res + soldInfo +
      kv([['Категория', catName(i.categoryId)], ['Период', i.period], ['Материал', i.material], ['Состояние', i.condition], ['Клейма', i.marks], ['Драгметалл', Items.metalLabel(i)], mv ? ['Стоимость металла', money(mv)] : null,
        i.origin === 'commission' && i.com ? ['Срок комиссии', 'до ' + fmtDate(i.com.until)] : null,
        client ? [i.origin === 'commission' ? 'Комитент' : 'Сдатчик', '<a href="#/client/' + client.id + '">' + esc(client.name) + '</a>', true] : null, ['Поступил', fmtDate(i.createdAt)]]) +
      (i.description ? '<p style="white-space:pre-wrap">' + esc(i.description) + '</p>' : '') +
      sec('Экспертиза', exp ? '<div class="list">' + exp + '</div>' : '<p class="muted small">Заключений пока нет</p>', can('expertise') ? '<a href="#" data-act="expAdd" data-id="' + i.id + '">Добавить</a>' : '') +
      sec('Провенанс', prov ? '<div class="list">' + prov + '</div>' : '<p class="muted small">История владения не записана</p>', can('expertise') ? '<a href="#" data-act="provAdd" data-id="' + i.id + '">Добавить</a>' : '') +
      sec('Объявления', lst ? '<div class="list">' + lst + '</div>' : '<p class="muted small">Нигде не опубликовано</p>', '<a href="#" data-act="listing" data-id="' + i.id + '">Составить</a>') +
      sec('История', '<div class="list">' + (i.history || []).slice().reverse().map(h => '<div class="row" style="min-height:0"><span class="lbl" style="width:76px;flex-shrink:0">' + fmtShort(h.ts) + ' ' + fmtTime(h.ts) + '</span><span class="grow"><span class="t" style="font-weight:400;font-size:14px">' + esc(h.text) + '</span><span class="s">' + esc(userName(h.uid)) + '</span></span></div>').join('') + '</div>') +
      '<div class="sticky-foot">' + foot.join('') + '</div>',
    after(root) {
      try { JsBarcode($('#bc', root), Items.code(i), { format: 'CODE128', displayValue: false, margin: 0, height: 34, width: 1.5 }); } catch (e) { /* штрихкод не построен */ }
      const mp = $('#mainPhoto', root);
      if (mp && i.photos[st.photo]) Photos.data(i.photos[st.photo].id).then(d => { if (d && mp.isConnected) mp.innerHTML = '<img src="' + d + '" alt="Фото предмета">'; });
      $('#photoInp', root).addEventListener('change', async e => {
        const files = Array.from(e.target.files || []); if (!files.length) return;
        try { for (const f of files) i.photos.push(await Photos.add(f)); Store.save('item', i); await Store.flush(); toast('Фото добавлено'); } catch (err) { fail(err); }
        App.refresh();
      });
    }
  };
};
Act.photoSel = d => { App.state('item:' + d.id).photo = +d.n; App.refresh(); };
Act.photoDel = async d => {
  const i = Store.get('item', d.id), st = App.state('item:' + d.id), p = i.photos[st.photo]; if (!p) return;
  if (!(await confirmDlg('Удалить выбранное фото?', 'Удалить', true))) return;
  i.photos.splice(st.photo, 1); st.photo = 0; Store.save('item', i); await Store.flush(); await Photos.remove(p.id); App.refresh();
};
Act.itemMenu = d => {
  const i = Store.get('item', d.id), inStock = IN_STOCK.indexOf(i.status) >= 0, multi = Store.list('shop').length > 1;
  const r = (act, ic, t, s) => row({ act, data: ' data-id="' + i.id + '"', left: icon(ic), t, s });
  Sheet.open({
    title: i.inv,
    html: '<div class="list">' + r('printTag', 'print', 'Печать бирки', 'Название, цена и штрихкод') + r('listing', 'doc', 'Объявление', 'Текст для Авито, Мешка, сайта') +
      (AI.ready() && can('editItem') ? r('aiDescribe', 'ai', 'ИИ: описание по фото', 'Предложит название и описание') + r('aiPrice', 'ai', 'ИИ: подсказка цены', 'Оценочная вилка, не заменяет эксперта') : '') +
      (inStock && can('price') ? r('priceItem', 'tag', i.status === 'appraisal' ? 'Назначить цену и выставить' : 'Изменить цену', i.price ? 'Сейчас ' + money(i.price) : 'Цена не назначена') : '') +
      (inStock && can('manage') && multi ? r('transferItem', 'move', 'Переместить на другую точку', 'Сейчас: ' + shopName(i.shopId)) : '') +
      (inStock && i.origin === 'commission' && can('manage') ? r('returnOwner', 'hand', 'Вернуть владельцу', 'Снять с комиссии') : '') +
      (inStock && can('manage') ? r('writeoffItem', 'trash', 'Списать', 'Утрата, бой, брак') : '') + '</div>',
    mount(body, ov) { body.addEventListener('click', e => { if (e.target.closest('[data-act]')) setTimeout(() => Sheet.close(ov), 0); }); }
  });
};
Act.printTag = d => Docs.tags([Store.get('item', d.id)]);
Act.priceItem = d => {
  const i = Store.get('item', d.id), mv = Items.metalValue(i);
  formSheet({
    title: i.status === 'appraisal' ? 'Выставить на витрину' : 'Изменить цену', submit: i.status === 'appraisal' ? 'Выставить' : 'Сохранить',
    intro: (can('cost') && i.origin !== 'commission' ? 'Закупка ' + money(i.cost) + '. ' : '') + (mv ? 'Стоимость металла ' + money(mv) + '.' : ''),
    fields: [{ k: 'price', label: 'Цена продажи, ₽', type: 'money', req: true }], values: { price: i.price },
    async onSubmit(v) { await Deals.toShowcase(i.id, v.price); toast('Цена сохранена'); App.refresh(); }
  });
};
Act.sellItem = d => { const st = saleState(); if (!st.lines.some(l => l.itemId === d.id)) { const i = Store.get('item', d.id); st.lines.push({ itemId: i.id, price: i.price }); if (i.reserve && i.reserve.clientId) st.clientId = i.reserve.clientId; } App.go('#/sale'); };
Act.reserveItem = d => {
  const i = Store.get('item', d.id);
  formSheet({
    title: 'Резерв · ' + i.inv, submit: 'Поставить в резерв',
    fields: [{ k: 'who', label: 'Для кого', req: true, ph: 'Имя и телефон покупателя' }, { k: 'until', label: 'Держать до', type: 'date', req: true }, { k: 'prepay', label: 'Предоплата, ₽', type: 'money', half: true }, { k: 'method', label: 'Оплата', type: 'select', opts: Object.keys(METHOD).map(k => [k, METHOD[k]]), half: true }],
    values: { until: Date.now() + 3 * DAY },
    async onSubmit(v) { await Deals.reserve(i.id, v); toast('Предмет в резерве'); App.refresh(); }
  });
};
Act.unreserveItem = async d => {
  const i = Store.get('item', d.id), pre = (i.reserve && i.reserve.prepay) || 0;
  if (!pre) { if (await confirmDlg('Снять резерв и вернуть предмет на витрину?', 'Снять резерв')) { await Deals.unreserve(i.id, false); App.refresh(); } return; }
  Sheet.open({
    title: 'Снять резерв', html: '<p>Внесена предоплата ' + money(pre) + '. Что с ней сделать?</p><div class="btns"><button class="btn" data-k="keep">Удержать</button><button class="btn pri" data-k="back">Вернуть из кассы</button></div>',
    mount(body, ov) { body.addEventListener('click', async e => { const b = e.target.closest('[data-k]'); if (!b) return; try { await Deals.unreserve(i.id, b.dataset.k === 'back'); Sheet.close(ov); toast('Резерв снят'); App.refresh(); } catch (err) { fail(err); } }); }
  });
};
Act.transferItem = async d => {
  const i = Store.get('item', d.id);
  const to = await pickSheet({ title: 'Куда переместить', items: Store.list('shop', s => s.id !== i.shopId).map(s => ({ id: s.id, t: s.name, s: s.address })) });
  if (to) { await Deals.transfer([i.id], to); toast('Перемещён: ' + shopName(to)); App.refresh(); }
};
Act.returnOwner = async d => { if (await confirmDlg('Вернуть предмет владельцу и снять с комиссии?', 'Вернуть')) { const deal = await Deals.returnToOwner(d.id); toast('Оформлен возврат владельцу'); App.go('#/deal/' + deal.id); } };
Act.writeoffItem = d => formSheet({ title: 'Списание', submit: 'Списать', fields: [{ k: 'reason', label: 'Причина', req: true, ph: 'Бой, утрата, брак…' }], async onSubmit(v) { await Deals.writeoff(d.id, v.reason); toast('Предмет списан'); App.refresh(); } });

Act.expAdd = d => formSheet({
  title: 'Заключение эксперта',
  fields: [{ k: 'ts', label: 'Дата', type: 'date', req: true, half: true }, { k: 'docNo', label: '№ заключения', half: true }, { k: 'expert', label: 'Эксперт', req: true }, { k: 'verdict', label: 'Вывод', type: 'select', opts: Object.keys(VERDICT).map(k => [k, VERDICT[k]]) }, { k: 'text', label: 'Комментарий', type: 'textarea', ph: 'Атрибуция, датировка, особенности, следы реставрации' }],
  values: { ts: Date.now(), expert: App.me.name },
  async onSubmit(v) { need('expertise'); const i = Store.get('item', d.id); (i.expertise || (i.expertise = [])).push(Object.assign({ id: uid() }, v)); Items.hist(i, 'Экспертиза: ' + VERDICT[v.verdict]); Store.save('item', i); await Store.flush(); App.refresh(); }
});
Act.expDel = async d => { need('expertise'); if (!(await confirmDlg('Удалить заключение?', 'Удалить', true))) return; const i = Store.get('item', d.id); i.expertise = i.expertise.filter(x => x.id !== d.x); Store.save('item', i); await Store.flush(); App.refresh(); };
Act.provAdd = d => formSheet({
  title: 'Запись провенанса',
  fields: [{ k: 'owner', label: 'Владелец или собрание', req: true }, { k: 'period', label: 'Период владения', ph: '1950–1990-е' }, { k: 'text', label: 'Источник сведений', type: 'textarea', ph: 'Со слов сдатчика, документ, каталог аукциона…' }],
  async onSubmit(v) { need('expertise'); const i = Store.get('item', d.id); (i.provenance || (i.provenance = [])).push(Object.assign({ id: uid() }, v)); Store.save('item', i); await Store.flush(); App.refresh(); }
});
Act.provDel = async d => { need('expertise'); if (!(await confirmDlg('Удалить запись?', 'Удалить', true))) return; const i = Store.get('item', d.id); i.provenance = i.provenance.filter(x => x.id !== d.x); Store.save('item', i); await Store.flush(); App.refresh(); };

/* ---------- Объявления по шаблону ---------- */
function listingText(i, tpl) {
  const s = Cfg.get(), shop = Store.get('shop', i.shopId) || {};
  const map = { 'название': i.name, 'категория': catName(i.categoryId), 'период': i.period || '—', 'материал': i.material || '—', 'состояние': i.condition || '—', 'клейма': i.marks || 'нет', 'описание': i.description || '', 'цена': i.price ? money(i.price) : 'по запросу', 'инв': i.inv, 'магазин': s.shopName, 'адрес': shop.address || s.legal.address || '', 'телефон': shop.phone || s.legal.phone || '', 'металл': Items.metalLabel(i) };
  return tpl.replace(/\{([а-яё]+)\}/gi, (m, k) => (map[k.toLowerCase()] !== undefined ? map[k.toLowerCase()] : m)).replace(/\n{3,}/g, '\n\n').trim();
}
Act.listing = async d => {
  const i = Store.get('item', d.id), tpls = Cfg.get().templates || {};
  const name = await pickSheet({ title: 'Площадка', items: Object.keys(tpls).map(k => ({ id: k, t: k })) });
  if (!name) return;
  Sheet.open({
    title: 'Объявление · ' + name,
    html: '<textarea class="inp" id="lstText" rows="12" aria-label="Текст объявления">' + esc(listingText(i, tpls[name])) + '</textarea><div class="btns"><button class="btn" data-k="copy">' + icon('copy', 'sm') + 'Скопировать</button><button class="btn" data-k="share">' + icon('share', 'sm') + 'Поделиться</button></div>' +
      (AI.ready() ? '<button class="btn block" data-k="ai">' + icon('ai', 'sm') + 'Улучшить текст с ИИ</button>' : '') +
      fieldHtml({ k: 'url', label: 'Ссылка на объявление (необязательно)', ph: 'https://' }, {}) + '<button class="btn pri block" data-k="mark">Отметить как опубликованное</button>',
    mount(body, ov) {
      body.addEventListener('click', async e => {
        const b = e.target.closest('[data-k]'); if (!b || b.tagName !== 'BUTTON') return;
        const ta = $('#lstText', body);
        try {
          if (b.dataset.k === 'copy') toast((await Native.copy(ta.value)) ? 'Текст скопирован' : 'Не удалось скопировать', false);
          else if (b.dataset.k === 'share') Native.share(ta.value, i.name);
          else if (b.dataset.k === 'ai') { b.disabled = true; ta.value = await AI.improveListing(i, name, ta.value); b.disabled = false; }
          else if (b.dataset.k === 'mark') { (i.listings || (i.listings = [])).push({ id: uid(), platform: name, url: $('[data-k=url]', body).value.trim(), ts: Date.now() }); Items.hist(i, 'Опубликовано: ' + name); Store.save('item', i); await Store.flush(); Sheet.close(ov); App.refresh(); }
        } catch (err) { b.disabled = false; fail(err); }
      });
    }
  });
};
Act.listingDel = async d => { const i = Store.get('item', d.id); i.listings = i.listings.filter(x => x.id !== d.x); Store.save('item', i); await Store.flush(); App.refresh(); };

/* ---------- Правка и новый предмет ---------- */
Routes.itemedit = id => {
  need('editItem');
  const isNew = id === 'new', i = isNew ? { status: 'appraisal' } : Store.get('item', id);
  if (!i) return { title: 'Предмет', back: true, html: empty('Предмет не найден') };
  const fields = itemFields('edit');
  return {
    title: isNew ? 'Новый предмет' : 'Правка · ' + i.inv, back: true,
    html: '<form class="form" id="itemForm" novalidate>' + formHtml(fields, itemToForm(i)) + (AI.ready() && !isNew ? '<button type="button" class="btn block" data-act="aiDescribe" data-id="' + i.id + '">' + icon('ai', 'sm') + 'ИИ: предложить описание по фото</button>' : '') + '<button type="submit" class="btn pri block">Сохранить</button></form>',
    after(root) {
      metalHint(root);
      const f = $('#itemForm', root);
      f.addEventListener('submit', async e => {
        e.preventDefault(); const v = readForm(f, fields); if (!v) return;
        try {
          const data = formToItem(v);
          if (isNew) {
            const it = Items.create(Object.assign(data, { origin: 'own', status: data.price > 0 ? 'showcase' : 'appraisal' }));
            Items.hist(it, 'Заведён вручную'); Store.save('item', it); audit('Новый предмет ' + it.inv); await Store.flush(); App.go('#/item/' + it.id, true);
          } else {
            const was = i.price;
            Object.assign(i, data);
            if (was !== i.price && can('price')) Items.hist(i, 'Цена изменена: ' + money(was) + ' → ' + money(i.price));
            if (i.status === 'appraisal' && i.price > 0 && can('price')) { i.status = 'showcase'; i.showcaseAt = Date.now(); Items.hist(i, 'Выставлен на витрину, цена ' + money(i.price)); }
            Store.save('item', i); await Store.flush(); toast('Сохранено'); history.back();
          }
        } catch (err) { fail(err); }
      });
    }
  };
};

/* ---------- Инвентаризация по биркам ---------- */
Routes.inventory = () => {
  const st = App.state('inventory', { found: {}, unknown: [] });
  const shop = Shops.cur();
  const all = Store.list('item', i => i.shopId === shop.id && IN_STOCK.indexOf(i.status) >= 0).sort(by(i => i.num));
  const found = all.filter(i => st.found[i.id]), missing = all.filter(i => !st.found[i.id]);
  const past = Store.list('inventory', v => v.shopId === shop.id).sort(by(v => v.ts, -1)).slice(0, 5);
  return {
    title: 'Инвентаризация', sub: shop.name, back: true,
    html: '<div class="cells"><div><span class="lbl">По учёту</span><span class="num">' + all.length + '</span></div><div><span class="lbl">Найдено</span><span class="num accent">' + found.length + '</span></div><div><span class="lbl">Осталось</span><span class="num">' + missing.length + '</span></div></div>' +
      '<div class="bar"><i style="width:' + (all.length ? Math.round(found.length / all.length * 100) : 0) + '%"></i></div>' +
      '<div class="btns"><button class="btn pri" data-act="invScan">' + icon('scan', 'sm') + 'Сканировать бирку</button><button class="btn" data-act="invPick">' + icon('search', 'sm') + 'Отметить вручную</button></div>' +
      (st.unknown.length ? '<div class="note">Неизвестные коды: ' + st.unknown.map(esc).join(', ') + '</div>' : '') +
      sec('Не найдены · ' + missing.length, missing.length ? '<div class="list">' + missing.slice(0, 100).map(i => itemRow(i)).join('') + '</div>' : '<p class="muted small">Все предметы на месте</p>') +
      (found.length ? sec('Найдены · ' + found.length, '<div class="list">' + found.slice(-30).reverse().map(i => itemRow(i)).join('') + '</div>') : '') +
      (past.length ? sec('Прошлые сверки', '<div class="list">' + past.map(v => row({ t: fmtDT(v.ts) + ' · ' + userName(v.uid), s: 'По учёту ' + v.total + ', найдено ' + v.found + ', не найдено ' + v.missing.length })).join('') + '</div>') : '') +
      '<div class="sticky-foot"><button class="btn" data-act="invReset">Начать заново</button><button class="btn pri" data-act="invDone">Завершить</button></div>'
  };
};
const invMark = code => {
  const st = App.state('inventory'), it = Items.byCode(code);
  if (!it || it.shopId !== Shops.curId() || IN_STOCK.indexOf(it.status) < 0) { if (st.unknown.indexOf(code) < 0) st.unknown.push(code); toast(it ? it.inv + ' числится не на этой точке или уже не на складе' : 'Код «' + code + '» не найден', true); return; }
  st.found[it.id] = 1; toast('Найден: ' + it.inv + ' · ' + it.name);
};
Act.invScan = async () => { const code = await Native.scan(); if (!code) return; invMark(code); App.refresh(); };
Act.invPick = async () => {
  const st = App.state('inventory');
  const id = await pickSheet({ title: 'Отметить найденным', ph: 'Инв. № или название', items: Store.list('item', i => i.shopId === Shops.curId() && IN_STOCK.indexOf(i.status) >= 0 && !st.found[i.id]).map(i => ({ id: i.id, t: i.name, s: i.inv + (i.place ? ' · ' + i.place : '') })) });
  if (id) { st.found[id] = 1; App.refresh(); }
};
Act.invReset = async () => { if (await confirmDlg('Сбросить отметки и начать сверку заново?', 'Сбросить', true)) { App.vs.inventory = { found: {}, unknown: [] }; App.refresh(); } };
Act.invDone = async () => {
  const st = App.state('inventory'), shop = Shops.cur();
  const all = Store.list('item', i => i.shopId === shop.id && IN_STOCK.indexOf(i.status) >= 0);
  const missing = all.filter(i => !st.found[i.id]);
  if (!(await confirmDlg('Завершить сверку? Не найдено предметов: ' + missing.length + '. Результат сохранится в журнале.', 'Завершить'))) return;
  const rec = Store.save('inventory', { shopId: shop.id, ts: Date.now(), uid: App.me.id, total: all.length, found: all.length - missing.length, missing: missing.map(i => i.id), unknown: st.unknown });
  audit('Инвентаризация (' + shop.name + '): по учёту ' + rec.total + ', не найдено ' + missing.length); await Store.flush();
  Docs.inventory(rec); App.vs.inventory = { found: {}, unknown: [] }; App.refresh();
};
