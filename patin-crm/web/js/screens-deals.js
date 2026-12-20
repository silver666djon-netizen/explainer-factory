'use strict';
/* Патинъ CRM — сделки: скупка, комиссия, продажа, журнал, клиенты, выплаты комитентам */

const PASSPORT_FIELDS = [
  { k: 'series', label: 'Серия', half: true, cap: false }, { k: 'number', label: 'Номер', half: true, cap: false },
  { k: 'issuedBy', label: 'Кем выдан' }, { k: 'issuedAt', label: 'Дата выдачи', type: 'date', half: true }, { k: 'code', label: 'Код подразделения', half: true, cap: false },
  { k: 'birth', label: 'Дата рождения', type: 'date' }, { k: 'address', label: 'Адрес регистрации', type: 'textarea', rows: 2 }
];
/* Лист создания или правки клиента; возвращает клиента или null */
function clientSheet(c) {
  return new Promise(async res => {
    let done = false;
    const pass = can('passport');
    const pd = c && pass ? await Clients.passport(c) : {};
    const base = [{ k: 'name', label: 'ФИО', req: true }, { k: 'phone', label: 'Телефон', type: 'tel' }, { k: 'notes', label: 'Заметки', type: 'textarea', rows: 2 }];
    const fields = pass ? base.concat([{ k: '_h', type: 'static', label: 'Паспорт', html: '<span class="muted small">Нужен для договора скупки и комиссии. Хранится в зашифрованном виде, виден владельцу, администратору и оценщику.</span>' }], PASSPORT_FIELDS) : base;
    formSheet({
      title: c ? 'Клиент' : 'Новый клиент', fields, values: Object.assign({}, c || {}, pd),
      async onSubmit(v) {
        const rec = c || {};
        rec.name = v.name; rec.phone = v.phone; rec.notes = v.notes;
        let p = null;
        if (pass) { p = {}; PASSPORT_FIELDS.forEach(f => { p[f.k] = v[f.k]; }); }
        await Clients.save(rec, p); if (!c) audit('Новый клиент: ' + rec.name);
        done = true; res(rec);
      },
      mount(body, ov) { const s = Sheet.stack.find(x => x.ov === ov); s.o.onClose = () => { if (!done) res(null); }; }
    });
  });
}
async function pickClient(title) {
  const id = await pickSheet({ title: title || 'Клиент', ph: 'ФИО или телефон', create: 'Новый клиент', items: Store.list('client').sort(by(c => c.name)).map(c => ({ id: c.id, t: c.name, s: c.phone })) });
  if (id === '__new__') { const c = await clientSheet(null); return c ? c.id : null; }
  return id;
}
const clientCard = (id, act, label) => {
  const c = Store.get('client', id);
  return c ? '<div class="card"><div class="rowx between"><div class="grow"><div class="t" style="font-weight:600">' + esc(c.name) + '</div><div class="muted small">' + esc(c.phone || 'телефон не указан') + (c.hasPassport ? ' · паспорт внесён' : ' · паспорт не внесён') + '</div></div><button class="btn sm" data-act="' + act + '">Сменить</button></div></div>'
    : '<button class="btn block" data-act="' + act + '">' + icon('user', 'sm') + label + '</button>';
};

/* ---------- Скупка и приём на комиссию ---------- */
Routes.intake = type => {
  need('intake');
  const com = type === 'commission', s = Cfg.get();
  const st = App.state('intake:' + type, { clientId: null, lines: [], method: 'cash', pct: s.defCommissionPct, until: dayStart() + s.defCommissionDays * DAY, note: '' });
  const total = sum(st.lines, l => (com ? l.price : l.cost) || 0);
  const shift = Cash.shift(Shops.curId());
  const lines = st.lines.map((l, n) => '<div class="row"><span class="thumb">' + (l.photos && l.photos[0] ? '<img src="' + l.photos[0].thumb + '" alt="">' : icon('camera')) + '</span><span class="grow"><span class="t">' + esc(l.name) + '</span><span class="s">' + esc(catName(l.categoryId)) + (!com && l.price ? ' · цена ' + money(l.price) + ' → сразу на витрину' : !com ? ' · на оценку' : '') + '</span></span><span class="num">' + fmtNum(com ? l.price : l.cost) + '</span><button class="ibtn" data-act="intakeDel" data-type="' + type + '" data-n="' + n + '" aria-label="Убрать предмет">' + icon('x', 'sm') + '</button></div>').join('');
  return {
    title: com ? 'Приём на комиссию' : 'Скупка', sub: shopName(Shops.curId()), back: true,
    html: (!com && !shift ? '<div class="note">Смена закрыта. Скупку можно оформить только при открытой смене. <a href="#" data-act="openShift">Открыть смену</a></div>' : '') +
      sec(com ? 'Комитент' : 'Сдатчик', clientCard(st.clientId, 'intakeClient', com ? 'Выбрать комитента' : 'Выбрать сдатчика')) +
      sec('Предметы', (lines ? '<div class="list">' + lines + '</div>' : '') + '<button class="btn block" data-act="intakeAdd" data-type="' + type + '">' + icon('plus', 'sm') + 'Добавить предмет</button>') +
      (com ? '<div class="grid2">' + fieldHtml({ k: 'pct', label: 'Вознаграждение магазина, %', type: 'number' }, st) + fieldHtml({ k: 'until', label: 'Срок комиссии до', type: 'date' }, st) + '</div><div class="note">Комитент получит ' + (100 - st.pct) + ' % от цены продажи — ' + money(total * (100 - st.pct) / 100) + ' при продаже по указанным ценам.</div>'
        : fieldHtml({ k: 'method', label: 'Как выплачиваем', type: 'select', opts: Object.keys(METHOD).map(k => [k, METHOD[k]]) }, st)) +
      fieldHtml({ k: 'note', label: 'Примечание', ph: 'Необязательно' }, st) +
      '<div class="hero"><div class="rowx between"><span class="lbl">' + (com ? 'Сумма по ценам продажи' : 'К выплате сдатчику') + '</span><span class="big">' + fmtNum(total) + '</span></div>' + (!com && shift ? '<div class="muted small">В кассе ' + money(Cash.balance(shift)) + '</div>' : '') + '</div>' +
      '<div class="sticky-foot"><button class="btn pri" data-act="intakeDone" data-type="' + type + '"' + (st.lines.length && st.clientId ? '' : ' disabled') + '>' + (com ? 'Принять на комиссию' : 'Оформить скупку') + '</button></div>',
    after(root) {
      $$('[data-k]', root).forEach(el => el.addEventListener('change', () => {
        const k = el.dataset.k; if (['pct', 'until', 'method', 'note'].indexOf(k) < 0) return;
        st[k] = k === 'pct' ? Math.min(100, Math.max(0, num(el.value))) : k === 'until' ? parseIso(el.value) : el.value;
        if (k === 'pct') App.refresh();
      }));
      App.vs._intakeType = type;
    }
  };
};
Act.intakeClient = async () => { const type = App.vs._intakeType; const id = await pickClient(type === 'commission' ? 'Комитент' : 'Сдатчик'); if (id) { App.state('intake:' + type).clientId = id; App.refresh(); } };
Act.intakeDel = d => { App.state('intake:' + d.type).lines.splice(+d.n, 1); App.refresh(); };
Act.intakeAdd = d => {
  const fields = itemFields(d.type);
  formSheet({
    title: 'Предмет', submit: 'Добавить', fields,
    extra: '<div class="field"><label for="linePhotos">Фото</label><input class="inp" type="file" id="linePhotos" accept="image/*" multiple></div>',
    mount(body) { metalHint(body); },
    async onSubmit(v, form) {
      const line = formToItem(v); line.photos = [];
      for (const f of Array.from($('#linePhotos', form).files || [])) line.photos.push(await Photos.add(f));
      line.toShowcase = true;
      App.state('intake:' + d.type).lines.push(line); App.refresh();
    }
  });
};
Act.intakeDone = async d => {
  const st = App.state('intake:' + d.type), com = d.type === 'commission';
  const c = Store.get('client', st.clientId);
  if (c && !c.hasPassport && !(await confirmDlg('У клиента не внесены паспортные данные — договор будет без них. Продолжить?', 'Продолжить'))) return;
  const deal = com ? await Deals.commission(st) : await Deals.purchase(st);
  delete App.vs['intake:' + d.type];
  toast(com ? 'Принято на комиссию' : 'Скупка оформлена');
  App.go('#/deal/' + deal.id, true);
};

/* ---------- Продажа ---------- */
const saleState = () => App.state('sale', { lines: [], clientId: null, method: 'cash', note: '' });
Routes.sale = () => {
  need('sale');
  const st = saleState();
  st.lines = st.lines.filter(l => { const i = Store.get('item', l.itemId); return i && (i.status === 'showcase' || i.status === 'reserved'); });
  const shift = Cash.shift(Shops.curId());
  let prepaid = 0;
  const lines = st.lines.map((l, n) => {
    const i = Store.get('item', l.itemId); const pre = i.status === 'reserved' && i.reserve ? i.reserve.prepay || 0 : 0; prepaid += pre;
    return '<div class="row">' + thumb(i) + '<span class="grow"><span class="t">' + esc(i.name) + '</span><span class="s">' + i.inv + (i.price ? ' · цена ' + money(i.price) : '') + (pre ? ' · предоплата ' + money(pre) : '') + '</span></span><input class="inp num" style="width:104px;text-align:right" inputmode="decimal" aria-label="Цена продажи ' + esc(i.inv) + '" data-line="' + n + '" value="' + (l.price || '') + '"><button class="ibtn" data-act="saleDel" data-n="' + n + '" aria-label="Убрать из чека">' + icon('x', 'sm') + '</button></div>';
  }).join('');
  const total = sum(st.lines, l => l.price || 0);
  return {
    title: 'Продажа', sub: shopName(Shops.curId()), back: true,
    html: (!shift ? '<div class="note">Смена закрыта. <a href="#" data-act="openShift">Открыть смену</a></div>' : '') +
      sec('Чек', (lines ? '<div class="list">' + lines + '</div>' : '<p class="muted small">Добавьте предметы поиском или сканером бирки</p>') + '<div class="btns"><button class="btn" data-act="saleAdd">' + icon('search', 'sm') + 'Найти</button><button class="btn" data-act="saleScan">' + icon('scan', 'sm') + 'Сканировать</button></div>') +
      sec('Покупатель', clientCard(st.clientId, 'saleClient', 'Указать покупателя (необязательно)')) +
      '<div class="grid2">' + fieldHtml({ k: 'method', label: 'Оплата', type: 'select', opts: Object.keys(METHOD).map(k => [k, METHOD[k]]) }, st) + fieldHtml({ k: 'note', label: 'Примечание' }, st) + '</div>' +
      '<div class="hero"><div class="rowx between"><span class="lbl">Итого</span><span class="big" id="saleTotal">' + fmtNum(total) + '</span></div>' + (prepaid ? '<div class="rowx between"><span class="muted small">Предоплата по резерву</span><span class="num">−' + fmtNum(prepaid) + '</span></div><div class="rowx between"><span class="lbl">К оплате сейчас</span><span class="num accent" id="saleDue" data-pre="' + prepaid + '">' + fmtNum(total - prepaid) + '</span></div>' : '') + '</div>' +
      '<div class="sticky-foot"><button class="btn pri" data-act="saleDone"' + (st.lines.length ? '' : ' disabled') + '>Провести продажу</button></div>',
    after(root) {
      $$('[data-line]', root).forEach(el => el.addEventListener('input', () => {
        st.lines[+el.dataset.line].price = num(el.value);
        const t = sum(st.lines, l => l.price || 0); $('#saleTotal', root).textContent = fmtNum(t);
        const due = $('#saleDue', root); if (due) due.textContent = fmtNum(t - num(due.dataset.pre));
      }));
      $$('[data-k]', root).forEach(el => el.addEventListener('change', () => { if (el.dataset.k === 'method' || el.dataset.k === 'note') st[el.dataset.k] = el.value; }));
    }
  };
};
const saleAddItem = it => {
  const st = saleState();
  if (it.shopId !== Shops.curId()) { toast(it.inv + ' числится на точке «' + shopName(it.shopId) + '»', true); return; }
  if (it.status !== 'showcase' && it.status !== 'reserved') { toast(it.inv + ': ' + ST[it.status].toLowerCase() + ' — продать нельзя', true); return; }
  if (!st.lines.some(l => l.itemId === it.id)) st.lines.push({ itemId: it.id, price: it.price });
  if (it.reserve && it.reserve.clientId && !st.clientId) st.clientId = it.reserve.clientId;
};
Act.saleAdd = async () => {
  const st = saleState();
  const id = await pickSheet({ title: 'Добавить в чек', ph: 'Название или инв. №', items: Store.list('item', i => i.shopId === Shops.curId() && (i.status === 'showcase' || i.status === 'reserved') && !st.lines.some(l => l.itemId === i.id)).sort(by(i => i.num, -1)).map(i => ({ id: i.id, t: i.name, s: i.inv + (i.status === 'reserved' ? ' · в резерве' : ''), right: fmtNum(i.price), k: Items.code(i) })) });
  if (id) { saleAddItem(Store.get('item', id)); App.refresh(); }
};
Act.saleScan = async () => { const code = await Native.scan(); if (!code) return; const it = Items.byCode(code); if (!it) { toast('Код «' + code + '» не найден', true); return; } saleAddItem(it); App.refresh(); };
Act.saleDel = d => { App.state('sale').lines.splice(+d.n, 1); App.refresh(); };
Act.saleClient = async () => { const id = await pickClient('Покупатель'); if (id) { App.state('sale').clientId = id; App.refresh(); } };
Act.saleDone = async () => {
  const st = App.state('sale');
  const deal = await Deals.sale(st);
  delete App.vs.sale; toast('Продажа проведена');
  App.go('#/deal/' + deal.id, true);
};

/* ---------- Журнал сделок ---------- */
Routes.deals = () => {
  const st = App.state('deals', { type: '', days: 7 });
  const types = [['', 'Все'], ['sale', 'Продажи'], ['purchase', 'Скупка'], ['commission', 'Комиссия'], ['reserve', 'Резервы'], ['refund', 'Возвраты'], ['payout', 'Выплаты'], ['other', 'Прочее']];
  const from = st.days ? dayStart() - (st.days - 1) * DAY : 0, shops = Shops.ids();
  const arr = Store.list('deal', d => d.ts >= from && shops.indexOf(d.shopId) >= 0 && (!st.type || (st.type === 'other' ? ['unreserve', 'creturn', 'transfer', 'writeoff'].indexOf(d.type) >= 0 : d.type === st.type))).sort(by(d => d.ts, -1));
  return {
    title: 'Сделки', sub: 'Журнал операций', nav: 'deals',
    html: '<div class="chips">' + types.map(t => '<button class="chip' + (st.type === t[0] ? ' on' : '') + '" data-act="dealsType" data-v="' + t[0] + '">' + t[1] + '</button>').join('') + '</div>' +
      '<div class="chips">' + [[1, 'Сегодня'], [7, '7 дней'], [30, '30 дней'], [0, 'Всё время']].map(p => '<button class="chip' + (st.days === p[0] ? ' on' : '') + '" data-act="dealsDays" data-v="' + p[0] + '">' + p[1] + '</button>').join('') + '</div>' +
      (arr.length ? '<p class="lbl">Операций: ' + arr.length + '</p><div class="list">' + arr.slice(0, 200).map(dealRow).join('') + '</div>' : empty('За выбранный период операций нет'))
  };
};
Act.dealsType = d => { App.state('deals').type = d.v; App.refresh(); };
Act.dealsDays = d => { App.state('deals').days = +d.v; App.refresh(); };

Routes.deal = id => {
  const d = Store.get('deal', id);
  if (!d) return { title: 'Документ', back: true, html: empty('Документ не найден') };
  const m = DEAL[d.type], showSum = d.type !== 'transfer' && d.type !== 'creturn' && (d.type !== 'purchase' && d.type !== 'writeoff' || can('cost'));
  const canRefund = d.type === 'sale' && can('manage') && d.lines.some(l => !l.refunded);
  return {
    title: m[0], sub: '№ ' + d.no, back: true,
    html: (showSum && d.type !== 'commission' ? '<div class="hero"><span class="lbl">' + (m[2] === 'in' ? 'Получено' : m[2] === 'out' ? 'Выплачено' : 'Сумма') + '</span><span class="big">' + money(d.total) + '</span>' + (d.prepaid ? '<span class="muted small">из них предоплата по резерву ' + money(d.prepaid) + '</span>' : '') + '</div>' : '') +
      kv([['Дата', fmtDT(d.ts)], ['Точка', shopName(d.shopId)], d.toShopId ? ['Куда', shopName(d.toShopId)] : null, ['Оформил', userName(d.uid)],
        d.clientId ? ['Клиент', '<a href="#/client/' + d.clientId + '">' + esc(clientName(d.clientId)) + '</a>', true] : null, d.method && m[2] ? ['Оплата', METHOD[d.method]] : null,
        d.type === 'commission' ? ['Вознаграждение', d.pct + ' %'] : null, d.until ? ['Срок', 'до ' + fmtDate(d.until)] : null, d.refDealId ? ['Основание', '<a href="#/deal/' + d.refDealId + '">чек продажи</a>', true] : null, ['Примечание', d.note]]) +
      sec('Предметы', '<div class="list">' + d.lines.map(l => row({ go: '#/item/' + l.itemId, t: l.name, s: l.inv + (l.refunded ? ' · возвращён покупателем' : ''), right: showSum && l.sum ? '<span class="num">' + fmtNum(l.sum) + '</span>' : '' })).join('') + '</div>') +
      '<div class="btns"><button class="btn" data-act="dealPrint" data-id="' + d.id + '">' + icon('print', 'sm') + 'Документ</button>' + (canRefund ? '<button class="btn dng" data-act="dealRefund" data-id="' + d.id + '">Возврат</button>' : '') + '</div>'
  };
};
Act.dealPrint = d => Docs.deal(Store.get('deal', d.id));
Act.dealRefund = d => {
  const deal = Store.get('deal', d.id), lines = deal.lines.filter(l => !l.refunded);
  Sheet.open({
    title: 'Возврат от покупателя',
    html: '<div class="list">' + lines.map(l => '<label class="check"><input type="checkbox" value="' + l.itemId + '" checked>' + esc(l.name) + ' — ' + money(l.sum) + '</label>').join('') + '</div>' + fieldHtml({ k: 'method', label: 'Как возвращаем деньги', type: 'select', opts: Object.keys(METHOD).map(k => [k, METHOD[k]]) }, { method: deal.method }) + '<button class="btn dng block" data-ok>Оформить возврат</button>',
    mount(body, ov) {
      $('[data-ok]', body).onclick = async () => {
        try { const ids = $$('input:checked', body).map(c => c.value); const r = await Deals.refund(deal.id, ids, $('[data-k=method]', body).value); Sheet.close(ov); toast('Возврат оформлен'); App.go('#/deal/' + r.id); } catch (e) { fail(e); }
      };
    }
  });
};

/* ---------- Клиенты ---------- */
Routes.clients = () => {
  const st = App.state('clients', { q: '' });
  const list = () => {
    const q = st.q.trim().toLowerCase();
    const arr = Store.list('client', c => !q || (c.name + ' ' + (c.phone || '')).toLowerCase().indexOf(q) >= 0).sort(by(c => c.name.toLowerCase()));
    return arr.length ? '<div class="list">' + arr.slice(0, 200).map(c => { const due = sum(Clients.due(c.id), i => i.payout.due); return row({ go: '#/client/' + c.id, left: '<span class="thumb" style="width:44px;height:44px;border-radius:50%">' + esc((c.name[0] || '?').toUpperCase()) + '</span>', t: c.name, s: (c.phone || 'телефон не указан') + ' · сделок: ' + Clients.deals(c.id).length, right: due ? '<span class="badge warn">к выплате ' + fmtNum(due) + '</span>' : '' }); }).join('') + '</div>' : empty(q ? 'Никого не найдено' : 'Клиентов пока нет');
  };
  return {
    title: 'Клиенты', sub: 'Сдатчики, комитенты, покупатели', nav: 'clients',
    actions: '<button class="ibtn" data-act="clientNew" aria-label="Новый клиент">' + icon('plus') + '</button>',
    html: '<div class="search"><input class="inp" type="search" id="clQ" placeholder="ФИО или телефон" aria-label="Поиск клиента" value="' + esc(st.q) + '"></div><div id="clList">' + list() + '</div>',
    after(root) { $('#clQ', root).addEventListener('input', e => { st.q = e.target.value; $('#clList', root).innerHTML = list(); }); }
  };
};
Act.clientNew = async () => { const c = await clientSheet(null); if (c) App.go('#/client/' + c.id); };
Routes.client = id => {
  const c = Store.get('client', id);
  if (!c) return { title: 'Клиент', back: true, html: empty('Клиент не найден') };
  const due = Clients.due(id), deals = Clients.deals(id);
  const stock = Store.list('item', i => i.clientId === id && i.origin === 'commission' && IN_STOCK.indexOf(i.status) >= 0);
  return {
    title: c.name, sub: c.phone || '', back: true,
    actions: '<button class="ibtn" data-act="clientEdit" data-id="' + id + '" aria-label="Изменить">' + icon('edit') + '</button>',
    html: (due.length ? '<div class="hero"><div class="rowx between"><span class="lbl">К выплате за проданное</span><span class="big">' + fmtNum(sum(due, i => i.payout.due)) + '</span></div>' + (can('manage') ? '<button class="btn pri" data-act="payout" data-id="' + id + '">Выплатить</button>' : '') + '</div>' : '') +
      kv([['Телефон', c.phone], ['Заметки', c.notes], ['Клиент с', fmtDate(c.createdAt)]]) +
      sec('Паспорт', can('passport') ? '<div id="pd" class="muted small">' + (c.hasPassport ? 'Расшифровка…' : 'Не внесён') + '</div>' : '<p class="muted small">Паспортные данные видны владельцу, администратору и оценщику</p>') +
      (stock.length ? sec('На комиссии сейчас · ' + stock.length, '<div class="list">' + stock.map(i => itemRow(i, i.com ? ' · до ' + fmtDate(i.com.until) : '')).join('') + '</div>') : '') +
      sec('Сделки · ' + deals.length, deals.length ? '<div class="list">' + deals.slice(0, 50).map(dealRow).join('') + '</div>' : '<p class="muted small">Сделок пока нет</p>'),
    after(root) {
      const el = $('#pd', root);
      if (el && c.hasPassport) Clients.passport(c).then(p => { if (!el.isConnected) return; el.className = ''; el.innerHTML = kv([['Серия и номер', ((p.series || '') + ' ' + (p.number || '')).trim()], ['Кем выдан', p.issuedBy], ['Дата выдачи', p.issuedAt ? fmtDate(p.issuedAt) : ''], ['Код подразделения', p.code], ['Дата рождения', p.birth ? fmtDate(p.birth) : ''], ['Адрес', p.address]]); });
    }
  };
};
Act.clientEdit = async d => { const c = await clientSheet(Store.get('client', d.id)); if (c) App.refresh(); };
Act.payout = d => {
  const due = Clients.due(d.id);
  Sheet.open({
    title: 'Выплата комитенту',
    html: '<div class="list">' + due.map(i => '<label class="check"><input type="checkbox" value="' + i.id + '" checked>' + esc(i.name) + ' — ' + money(i.payout.due) + '</label>').join('') + '</div>' + fieldHtml({ k: 'method', label: 'Как выплачиваем', type: 'select', opts: Object.keys(METHOD).map(k => [k, METHOD[k]]) }, {}) + '<button class="btn pri block" data-ok>Выплатить</button>',
    mount(body, ov) {
      $('[data-ok]', body).onclick = async () => {
        try { const r = await Deals.payout(d.id, $$('input:checked', body).map(c => c.value), $('[data-k=method]', body).value); Sheet.close(ov); toast('Выплата оформлена'); App.go('#/deal/' + r.id); } catch (e) { fail(e); }
      };
    }
  });
};
Routes.payouts = () => {
  need('manage');
  const map = {};
  Store.list('item', i => i.origin === 'commission' && i.status === 'sold' && i.payout && !i.payout.paid).forEach(i => { (map[i.clientId] || (map[i.clientId] = [])).push(i); });
  const ids = Object.keys(map);
  return {
    title: 'Выплаты комитентам', back: true,
    html: ids.length ? '<div class="hero"><span class="lbl">Всего к выплате</span><span class="big">' + money(sum(ids, id => sum(map[id], i => i.payout.due))) + '</span></div><div class="list">' + ids.map(id => row({ go: '#/client/' + id, t: clientName(id), s: map[id].length + ' ' + plural(map[id].length, 'предмет', 'предмета', 'предметов') + ' продано', right: '<span class="num">' + fmtNum(sum(map[id], i => i.payout.due)) + '</span>' })).join('') + '</div>' : empty('Долгов перед комитентами нет')
  };
};
