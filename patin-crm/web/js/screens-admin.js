'use strict';
/* Патинъ CRM — управление: касса, отчёты, пользователи, точки, справочники, настройки, журнал, копии, облако */

/* ---------- Касса и смены ---------- */
const opRow = o => row({
  go: o.dealId ? '#/deal/' + o.dealId : '',
  left: '<span class="code ' + o.dir + '">' + (o.dir === 'in' ? 'ПРХ' : 'РСХ') + '</span>',
  t: CASH_KIND[o.kind] + (o.reason ? ' — ' + o.reason : ''),
  s: fmtTime(o.ts) + ' · ' + METHOD[o.method] + ' · ' + userName(o.uid) + (o.refUser ? ' → ' + userName(o.refUser) : ''),
  right: '<span class="num">' + (o.dir === 'in' ? '+' : '−') + fmtNum(o.amount) + '</span>'
});
const shiftTotals = shift => {
  const ops = Cash.ops(shift.id), cash = o => o.method === 'cash';
  return { ops, cashIn: sum(ops.filter(o => cash(o) && o.dir === 'in'), o => o.amount), cashOut: sum(ops.filter(o => cash(o) && o.dir === 'out'), o => o.amount), nonCash: sum(ops.filter(o => !cash(o)), o => (o.dir === 'in' ? o.amount : -o.amount)) };
};
const shiftCells = t => '<div class="cells"><div><span class="lbl">Приход нал.</span><span class="num">+' + fmtNum(t.cashIn) + '</span></div><div><span class="lbl">Расход нал.</span><span class="num">−' + fmtNum(t.cashOut) + '</span></div><div><span class="lbl">Безнал</span><span class="num">' + signed(t.nonCash) + '</span></div></div>';

Routes.cash = shiftId => {
  const shop = Shops.cur();
  if (!shop) return { title: 'Касса', back: true, html: empty('Вам не назначена ни одна точка') };
  if (shiftId) {
    const sh = Store.get('shift', shiftId);
    if (!sh) return { title: 'Смена', back: true, html: empty('Смена не найдена') };
    const t = shiftTotals(sh);
    return {
      title: 'Смена № ' + sh.no, sub: shopName(sh.shopId), back: true,
      html: kv([['Открыта', fmtDT(sh.openedAt) + ' · ' + userName(sh.openedBy)], ['Закрыта', sh.closedAt ? fmtDT(sh.closedAt) + ' · ' + userName(sh.closedBy) : 'ещё открыта'], ['В кассе на начало', money(sh.openCash)],
        sh.closedAt ? ['По учёту на конец', money(sh.calcCash)] : null, sh.closedAt ? ['По факту', money(sh.closeCash)] : null, sh.closedAt && sh.diff ? ['Расхождение', signed(sh.diff) + ' ₽'] : null, ['Комментарий', sh.note]]) +
        shiftCells(t) + sec('Движение денег · ' + t.ops.length, t.ops.length ? '<div class="list">' + t.ops.slice().reverse().map(opRow).join('') + '</div>' : '<p class="muted small">Операций не было</p>')
    };
  }
  const shift = Cash.shift(shop.id);
  const past = Store.list('shift', s => s.shopId === shop.id && s.closedAt).sort(by(s => s.closedAt, -1)).slice(0, 30);
  const pastHtml = past.length ? sec('Прошлые смены', '<div class="list">' + past.map(s => row({ go: '#/cash/' + s.id, t: 'Смена № ' + s.no + ' · ' + fmtDate(s.openedAt), s: 'По учёту ' + money(s.calcCash) + ' · по факту ' + money(s.closeCash), right: s.diff ? '<span class="badge ' + (s.diff < 0 ? 'bad' : 'warn') + '">' + signed(s.diff) + '</span>' : '<span class="badge on">сошлось</span>' })).join('') + '</div>') : '';
  if (!shift) {
    return {
      title: 'Касса', sub: shop.name, back: true,
      html: '<div class="hero"><span class="lbl">Смена закрыта</span><div class="muted small">Откройте смену, чтобы оформлять скупку, продажи и выплаты.</div><button class="btn pri" data-act="openShift">Открыть смену</button></div>' + pastHtml
    };
  }
  const t = shiftTotals(shift);
  const man = can('cashManual') ? '<div class="grid2"><button class="btn" data-act="cashOp" data-kind="deposit">Внесение</button><button class="btn" data-act="cashOp" data-kind="withdraw">Изъятие</button><button class="btn" data-act="cashOp" data-kind="expense">Расход</button><button class="btn" data-act="cashOp" data-kind="salary">Выплата сотруднику</button></div>' : '';
  return {
    title: 'Касса', sub: shop.name, back: true,
    html: '<div class="hero"><span class="lbl">В кассе, ₽ · смена № ' + shift.no + '</span><div class="big">' + fmtNum(Cash.balance(shift)) + '</div><div class="muted small">Открыта ' + fmtDT(shift.openedAt) + ' · ' + esc(userName(shift.openedBy)) + ' · на начало ' + money(shift.openCash) + '</div></div>' +
      shiftCells(t) + man +
      sec('Движение денег · ' + t.ops.length, t.ops.length ? '<div class="list">' + t.ops.slice().reverse().map(opRow).join('') + '</div>' : '<p class="muted small">Операций в этой смене ещё не было</p>') + pastHtml +
      '<div class="sticky-foot"><button class="btn pri" data-act="closeShift">Закрыть смену</button></div>'
  };
};
Act.cashOp = d => {
  need('cashManual');
  const kind = d.kind, fields = [{ k: 'amount', label: 'Сумма, ₽', type: 'money', req: true }];
  if (kind === 'salary') fields.push({ k: 'user', label: 'Сотрудник', type: 'select', opts: Store.list('user', u => u.status === 'active').sort(by(u => u.name)).map(u => [u.id, u.name + ' · ' + ROLES[u.role]]) });
  fields.push({ k: 'reason', label: kind === 'deposit' ? 'Откуда деньги' : kind === 'salary' ? 'Комментарий' : 'На что', req: kind === 'expense' || kind === 'withdraw', ph: kind === 'expense' ? 'Аренда, упаковка, доставка…' : kind === 'withdraw' ? 'Инкассация, в банк…' : '' });
  formSheet({
    title: CASH_KIND[kind], submit: 'Провести', fields,
    async onSubmit(v) { if (!(v.amount > 0)) { toast('Укажите сумму', true); return false; } await Cash.manual(kind, v.amount, v.reason, v.user); toast('Проведено: ' + money(v.amount)); App.refresh(); }
  });
};
Act.closeShift = () => {
  const shift = Cash.need(), calc = Cash.balance(shift);
  formSheet({
    title: 'Закрыть смену № ' + shift.no, submit: 'Закрыть смену',
    intro: 'По учёту в кассе должно быть ' + money(calc) + '. Пересчитайте наличные и укажите, сколько есть на самом деле.',
    fields: [{ k: 'counted', label: 'Наличные по факту, ₽', type: 'money', req: true, keepZero: true }, { k: 'note', label: 'Комментарий', ph: 'Причина расхождения, если оно есть' }],
    values: { counted: calc },
    async onSubmit(v) {
      const diff = v.counted - calc;
      if (Math.abs(diff) > 0.001 && !(await confirmDlg('Расхождение с учётом: ' + signed(diff) + ' ₽. Закрыть смену с расхождением?', 'Закрыть'))) return false;
      await Cash.close(shift, v.counted, v.note); toast('Смена закрыта'); App.refresh();
    }
  });
};

/* ---------- Отчёты ---------- */
function reportRange(st) {
  const t0 = dayStart(), d = new Date(t0);
  if (st.period === 'today') return [t0, t0 + DAY];
  if (st.period === 'week') return [t0 - 6 * DAY, t0 + DAY];
  if (st.period === 'prev') return [new Date(d.getFullYear(), d.getMonth() - 1, 1).getTime(), new Date(d.getFullYear(), d.getMonth(), 1).getTime()];
  if (st.period === 'custom') { const a = st.from || t0, b = st.to || t0; return [Math.min(a, b), dayStart(Math.max(a, b)) + DAY]; }
  return [new Date(d.getFullYear(), d.getMonth(), 1).getTime(), t0 + DAY];
}
Routes.reports = () => {
  need('reports');
  const st = App.state('reports', { period: 'month', shop: '', from: dayStart() - 29 * DAY, to: dayStart() });
  const rg = reportRange(st), r = report(rg[0], rg[1], st.shop), sr = stockReport(st.shop);
  const shops = Store.list('shop').sort(by(s => s.createdAt));
  const cats = Object.keys(r.byCat).map(id => Object.assign({ id }, r.byCat[id])).filter(c => c.n || c.revenue).sort(by(c => c.revenue, -1));
  const maxCat = Math.max(1, cats.length ? cats[0].revenue : 1);
  const staff = r.salary.filter(x => x.revenue || x.accrued || x.paid || x.deals);
  return {
    title: 'Отчёты', sub: fmtDate(rg[0]) + ' — ' + fmtDate(rg[1] - 1), back: true,
    html: '<div class="chips">' + [['today', 'Сегодня'], ['week', '7 дней'], ['month', 'Этот месяц'], ['prev', 'Прошлый месяц'], ['custom', 'Период']].map(p => '<button class="chip' + (st.period === p[0] ? ' on' : '') + '" data-act="repPeriod" data-v="' + p[0] + '">' + p[1] + '</button>').join('') + '</div>' +
      (st.period === 'custom' ? '<div class="grid2">' + fieldHtml({ k: 'from', label: 'С', type: 'date' }, st) + fieldHtml({ k: 'to', label: 'По', type: 'date' }, st) + '</div>' : '') +
      (shops.length > 1 ? '<select class="inp" id="repShop" aria-label="Точка"><option value="">Все точки</option>' + shops.map(s => '<option value="' + s.id + '"' + (st.shop === s.id ? ' selected' : '') + '>' + esc(s.name) + '</option>').join('') + '</select>' : '') +
      '<div class="hero"><span class="lbl">Выручка за период, ₽</span><div class="big">' + fmtNum(r.revenue) + '</div><div class="grid2"><div><div class="lbl">Наценка (валовая прибыль)</div><div class="num accent">' + fmtNum(r.margin) + '</div></div><div><div class="lbl">Средний чек</div><div class="num">' + fmtNum(r.avg) + '</div></div></div></div>' +
      '<div class="cells"><div><span class="lbl">Продаж</span><span class="num">' + r.salesCount + '</span></div><div><span class="lbl">Предметов</span><span class="num">' + r.soldItems + '</span></div><div><span class="lbl">Возвраты</span><span class="num">' + fmtNum(r.refunds) + '</span></div></div>' +
      '<div class="cells"><div><span class="lbl">Скупок</span><span class="num">' + r.purchasesCount + '</span></div><div><span class="lbl">Скуплено на</span><span class="num">' + fmtNum(r.purchases) + '</span></div><div><span class="lbl">На комиссию</span><span class="num">' + r.commissionIn + '</span></div></div>' +
      sec('По категориям', cats.length ? '<div class="list">' + cats.map(c => '<div class="row" style="flex-wrap:wrap"><span class="grow"><span class="t">' + esc(catName(c.id)) + '</span><span class="s">' + c.n + ' шт. · наценка ' + money(c.margin) + '</span></span><span class="num">' + fmtNum(c.revenue) + '</span><div class="bar" style="flex-basis:100%"><i style="width:' + Math.max(2, Math.round(c.revenue / maxCat * 100)) + '%"></i></div></div>').join('') + '</div>' : '<p class="muted small">Продаж за период нет</p>') +
      sec('Сотрудники', staff.length ? '<div class="list">' + staff.map(x => '<div class="row"><span class="grow"><span class="t">' + esc(x.u.name) + '</span><span class="s">' + ROLES[x.u.role] + ' · продаж: ' + x.deals + ' · выручка ' + money(x.revenue) + ' · наценка ' + money(x.margin) + '</span><span class="s">Начислено ' + money(x.accrued) + ' (' + (x.u.pctSales || 0) + ' % с выручки, ' + (x.u.pctMargin || 0) + ' % с наценки) · выплачено ' + money(x.paid) + '</span></span><span class="right"><span class="lbl">к выплате</span><br><span class="num accent">' + fmtNum(Math.max(0, x.accrued - x.paid)) + '</span></span></div>').join('') + '</div>' : '<p class="muted small">За период нет продаж и начислений</p>') +
      sec('Склад сейчас', kv([['Предметов в наличии', String(sr.count)], ['На витрине / на оценке / в резерве', sr.showcase + ' / ' + sr.appraisal + ' / ' + sr.reserved], ['Из них комиссионных', String(sr.commission)], ['Вложено по закупке', money(sr.cost)], ['По ценам продажи', money(sr.price)], ['Долг перед комитентами', money(sr.payoutDue)]])) +
      sec('Залежалые · ' + sr.stale.length, sr.stale.length ? '<div class="list">' + sr.stale.slice(0, 10).map(i => itemRow(i, ' · на витрине ' + Math.floor((Date.now() - i.showcaseAt) / DAY) + ' дн.')).join('') + '</div>' : '<p class="muted small">Залежалых предметов нет</p>') +
      '<div class="btns"><button class="btn" data-act="repCsv" data-k="summary">' + icon('save', 'sm') + 'Отчёт в Excel</button><button class="btn" data-act="repCsv" data-k="sales">' + icon('save', 'sm') + 'Продажи в Excel</button></div>',
    after(root) {
      const sh = $('#repShop', root); if (sh) sh.addEventListener('change', () => { st.shop = sh.value; App.refresh(); });
      $$('input[type=date]', root).forEach(el => el.addEventListener('change', () => { if (el.value) { st[el.dataset.k] = parseIso(el.value); App.refresh(); } }));
    }
  };
};
Act.repPeriod = d => { App.state('reports').period = d.v; App.refresh(); };
Act.repCsv = d => { need('reports'); const st = App.state('reports'), rg = reportRange(st); return d.k === 'sales' ? Docs.csvSales(rg[0], rg[1], st.shop) : Docs.csvReport(rg[0], rg[1], st.shop); };

/* ---------- Пользователи ---------- */
const USER_STATUS = { active: 'Работает', pending: 'Ждёт подтверждения', blocked: 'Заблокирован' };
Routes.users = () => {
  need('admin');
  const ord = { pending: 0, active: 1, blocked: 2 };
  const arr = Store.list('user').sort((a, b) => ord[a.status] - ord[b.status] || a.name.localeCompare(b.name, 'ru'));
  return {
    title: 'Пользователи', back: true,
    actions: '<button class="ibtn" data-act="userNew" aria-label="Новый пользователь">' + icon('plus') + '</button>',
    html: '<div class="list">' + arr.map(u => row({ act: 'userEdit', data: ' data-id="' + u.id + '"', left: '<span class="thumb" style="width:44px;height:44px;border-radius:50%">' + esc((u.name[0] || '?').toUpperCase()) + '</span>', t: u.name + (u.id === App.me.id ? ' (вы)' : ''), s: u.login + ' · ' + ROLES[u.role] + ' · ' + (u.shopIds && u.shopIds.length && PERM.admin.indexOf(u.role) < 0 ? u.shopIds.map(shopName).join(', ') : 'все точки'), right: '<span class="badge ' + (u.status === 'active' ? 'on' : u.status === 'pending' ? 'warn' : 'bad') + '">' + USER_STATUS[u.status] + '</span>' })).join('') + '</div>' +
      '<div class="note">Сотрудник может зарегистрироваться сам на экране входа — заявка появится здесь. Проценты используются в отчёте «Сотрудники» для расчёта начислений.</div>'
  };
};
Act.userNew = () => {
  need('admin');
  formSheet({
    title: 'Новый пользователь', submit: 'Создать',
    fields: [{ k: 'name', label: 'Имя и фамилия', req: true }, { k: 'login', label: 'Логин', req: true, ph: 'Телефон или e-mail', cap: false }, { k: 'pass', label: 'Временный пароль', type: 'password', req: true, ph: 'Не менее 8 символов', auto: 'new-password' }, { k: 'role', label: 'Роль', type: 'select', opts: [['seller', 'Продавец'], ['appraiser', 'Оценщик'], ['admin', 'Администратор']] }],
    async onSubmit(v) {
      const r = await Auth.register(v);
      r.user.status = 'active'; Store.save('user', r.user); audit('Создан пользователь: ' + r.user.name + ' (' + ROLES[r.user.role] + ')'); await Store.flush();
      toast('Пользователь создан'); App.refresh();
    }
  });
};
Act.userEdit = d => {
  need('admin');
  const u = Store.get('user', d.id), isOwner = u.role === 'owner', self = u.id === App.me.id, pending = u.status === 'pending';
  if (isOwner && App.me.role !== 'owner') { toast('Учётную запись владельца меняет только владелец', true); return; }
  const shops = Store.list('shop').sort(by(s => s.createdAt));
  const fields = [{ k: 'name', label: 'Имя и фамилия', req: true }];
  if (!isOwner) fields.push({ k: 'role', label: 'Роль', type: 'select', opts: [['seller', 'Продавец'], ['appraiser', 'Оценщик'], ['admin', 'Администратор']] });
  if (!isOwner && !self) fields.push({ k: 'status', label: 'Состояние', type: 'select', opts: [['active', 'Работает'], ['blocked', 'Заблокирован']] });
  fields.push({ k: 'pctSales', label: '% с выручки', type: 'number', half: true, keepZero: true }, { k: 'pctMargin', label: '% с наценки', type: 'number', half: true, keepZero: true });
  if (!isOwner && shops.length > 1) { fields.push({ k: '_s', type: 'static', label: 'Доступ к точкам', html: '<span class="muted small">Если не отмечено ничего — доступны все. Администратор видит все точки всегда.</span>' }); shops.forEach(s => fields.push({ k: 'shop_' + s.id, label: s.name, type: 'checkbox' })); }
  const values = Object.assign({}, u, { status: pending ? 'active' : u.status });
  shops.forEach(s => { values['shop_' + s.id] = (u.shopIds || []).indexOf(s.id) >= 0; });
  formSheet({
    title: pending ? 'Заявка на регистрацию' : 'Пользователь', submit: pending ? 'Подтвердить' : 'Сохранить', fields, values,
    intro: 'Логин: ' + esc(u.login) + (pending ? ' · проверьте роль и подтвердите' : ''),
    extra: '<button type="button" class="btn block" data-reset>' + icon('key', 'sm') + 'Задать новый пароль</button>',
    danger: pending ? { label: 'Отклонить', async fn() { if (!(await confirmDlg('Отклонить заявку и удалить учётную запись «' + u.name + '»?', 'Отклонить', true))) return false; Store.remove('user', u.id); audit('Отклонена заявка: ' + u.name); await Store.flush(); App.refresh(); } } : null,
    mount(body) {
      $('[data-reset]', body).onclick = () => formSheet({
        title: 'Новый пароль · ' + u.name, submit: 'Сменить пароль',
        fields: [{ k: 'p1', label: 'Новый пароль', type: 'password', req: true, ph: 'Не менее 8 символов', auto: 'new-password' }],
        async onSubmit(v) { await Auth.resetPass(u.id, v.p1); toast('Пароль изменён'); }
      });
    },
    async onSubmit(v) {
      if (v.pctSales > 100 || v.pctMargin > 100) { toast('Процент не может быть больше 100', true); return false; }
      u.name = v.name; u.pctSales = v.pctSales; u.pctMargin = v.pctMargin;
      if (!isOwner) { if (v.role && ROLES[v.role] && v.role !== 'owner') u.role = v.role; if (shops.length > 1) u.shopIds = shops.filter(s => v['shop_' + s.id]).map(s => s.id); }
      if (!isOwner && !self && v.status) u.status = v.status;
      Store.save('user', u); audit((pending ? 'Подтверждён пользователь: ' : 'Изменён пользователь: ') + u.name + ' (' + ROLES[u.role] + ', ' + USER_STATUS[u.status].toLowerCase() + ')'); await Store.flush();
      toast('Сохранено'); App.refresh();
    }
  });
};

/* ---------- Точки ---------- */
Routes.shops = () => {
  need('admin');
  const arr = Store.list('shop').sort(by(s => s.createdAt));
  return {
    title: 'Точки', back: true,
    actions: '<button class="ibtn" data-act="shopEdit" aria-label="Новая точка">' + icon('plus') + '</button>',
    html: '<div class="list">' + arr.map(s => row({ act: 'shopEdit', data: ' data-id="' + s.id + '"', left: '<span class="thumb" style="width:44px;height:44px">' + icon('shop') + '</span>', t: s.name, s: (s.address || 'адрес не указан') + ' · в наличии: ' + Store.list('item', i => i.shopId === s.id && IN_STOCK.indexOf(i.status) >= 0).length, right: Cash.shift(s.id) ? '<span class="badge on">смена открыта</span>' : '' })).join('') + '</div>' +
      '<div class="note">У каждой точки свой склад, своя касса и свои смены. Предметы между точками переносятся через «Переместить» в карточке предмета.</div>'
  };
};
Act.shopEdit = d => {
  need('admin');
  const s = d.id ? Store.get('shop', d.id) : null;
  const canDel = s && Store.list('shop').length > 1 && !Cash.shift(s.id) && !Store.list('item', i => i.shopId === s.id && IN_STOCK.indexOf(i.status) >= 0).length;
  formSheet({
    title: s ? 'Точка' : 'Новая точка',
    fields: [{ k: 'name', label: 'Название', req: true, ph: 'Например: Патинъ на Покровке' }, { k: 'address', label: 'Адрес' }, { k: 'phone', label: 'Телефон', type: 'tel' }], values: s || {},
    danger: canDel ? { label: 'Удалить', async fn() { if (!(await confirmDlg('Удалить точку «' + s.name + '»? Документы по ней сохранятся.', 'Удалить', true))) return false; Store.remove('shop', s.id); audit('Удалена точка: ' + s.name); await Store.flush(); App.refresh(); } } : null,
    async onSubmit(v) { const rec = Store.save('shop', Object.assign(s || {}, v)); audit((s ? 'Изменена точка: ' : 'Новая точка: ') + rec.name); await Store.flush(); App.refresh(); }
  });
};

/* ---------- Категории ---------- */
Routes.categories = () => {
  need('admin');
  const arr = Store.list('category').sort(by(c => c.ord || 0));
  return {
    title: 'Категории', back: true,
    actions: '<button class="ibtn" data-act="catEdit" aria-label="Новая категория">' + icon('plus') + '</button>',
    html: arr.length ? '<div class="list">' + arr.map(c => row({ act: 'catEdit', data: ' data-id="' + c.id + '"', t: c.name, s: 'Предметов: ' + Store.list('item', i => i.categoryId === c.id).length, right: icon('edit', 'sm') })).join('') + '</div>' : empty('Категорий нет')
  };
};
Act.catEdit = d => {
  need('admin');
  const c = d.id ? Store.get('category', d.id) : null;
  formSheet({
    title: c ? 'Категория' : 'Новая категория', fields: [{ k: 'name', label: 'Название', req: true }], values: c || {},
    danger: c ? { label: 'Удалить', async fn() { if (!(await confirmDlg('Удалить категорию «' + c.name + '»? Предметы останутся без категории.', 'Удалить', true))) return false; Store.remove('category', c.id); await Store.flush(); App.refresh(); } } : null,
    async onSubmit(v) { Store.save('category', Object.assign(c || { ord: Store.list('category').length }, v)); await Store.flush(); App.refresh(); }
  });
};

/* ---------- Драгметаллы ---------- */
Routes.metals = () => {
  need('admin');
  const rates = Cfg.get().metalRates || [];
  return {
    title: 'Драгметаллы', back: true,
    actions: '<button class="ibtn" data-act="metalEdit" aria-label="Новая проба">' + icon('plus') + '</button>',
    html: (rates.length ? '<div class="list">' + rates.map(r => row({ act: 'metalEdit', data: ' data-id="' + esc(r.id) + '"', left: '<span class="thumb" style="width:44px;height:44px">' + icon('scale') + '</span>', t: r.metal + ' ' + r.probe, s: r.rate > 0 ? 'за грамм' : 'цена не задана', right: '<span class="num">' + (r.rate > 0 ? fmtNum(r.rate) : '—') + '</span>' })).join('') + '</div>' : empty('Проб нет')) +
      '<div class="note">Цена за грамм задаётся вручную — это ваша цена скупки лома. По ней в карточке предмета и при приёме показывается «стоимость металла»: нижняя граница, дешевле которой продавать нет смысла.</div>'
  };
};
Act.metalEdit = d => {
  need('admin');
  const s = Cfg.get(), rates = s.metalRates || [], r = d.id ? rates.find(x => x.id === d.id) : null;
  const used = r && Store.list('item', i => i.metal && i.metal.rateId === r.id).length;
  formSheet({
    title: r ? r.metal + ' ' + r.probe : 'Новая проба',
    fields: [{ k: 'metal', label: 'Металл', req: true, list: ['Золото', 'Серебро', 'Платина', 'Палладий'], half: true }, { k: 'probe', label: 'Проба', req: true, half: true, cap: false }, { k: 'rate', label: 'Цена за грамм, ₽', type: 'money', keepZero: true }], values: r || {},
    danger: r && !used ? { label: 'Удалить', async fn() { Cfg.save({ metalRates: rates.filter(x => x.id !== r.id) }); await Store.flush(); App.refresh(); } } : null,
    async onSubmit(v) {
      if (r) Object.assign(r, v); else rates.push(Object.assign({ id: 'm' + uid().slice(0, 8) }, v));
      Cfg.save({ metalRates: rates }); audit('Цена металла: ' + v.metal + ' ' + v.probe + ' — ' + money(v.rate) + ' за грамм'); await Store.flush(); App.refresh();
    }
  });
};

/* ---------- Шаблоны объявлений ---------- */
const TPL_KEYS = ['название', 'категория', 'период', 'материал', 'состояние', 'клейма', 'металл', 'описание', 'цена', 'инв', 'магазин', 'адрес', 'телефон'];
Routes.templates = () => {
  need('admin');
  const t = Cfg.get().templates || {};
  return {
    title: 'Шаблоны объявлений', back: true,
    actions: '<button class="ibtn" data-act="tplEdit" aria-label="Новый шаблон">' + icon('plus') + '</button>',
    html: (Object.keys(t).length ? '<div class="list">' + Object.keys(t).map(k => row({ act: 'tplEdit', data: ' data-name="' + esc(k) + '"', left: '<span class="thumb" style="width:44px;height:44px">' + icon('doc') + '</span>', t: k, s: t[k].replace(/\s+/g, ' ').slice(0, 70) })).join('') + '</div>' : empty('Шаблонов нет')) +
      '<div class="note">В тексте можно использовать подстановки: ' + TPL_KEYS.map(k => '{' + k + '}').join(' ') + '. Готовое объявление составляется в карточке предмета — раздел «Объявления».</div>'
  };
};
Act.tplEdit = d => {
  need('admin');
  const t = Object.assign({}, Cfg.get().templates || {}), name = d.name || '';
  formSheet({
    title: name ? 'Шаблон' : 'Новый шаблон',
    fields: [{ k: 'name', label: 'Площадка', req: true, ph: 'Авито, Мешок, ВКонтакте…' }, { k: 'text', label: 'Текст', type: 'textarea', rows: 10, req: true }], values: { name, text: t[name] || '' },
    danger: name ? { label: 'Удалить', async fn() { delete t[name]; Cfg.save({ templates: t }); await Store.flush(); App.refresh(); } } : null,
    async onSubmit(v) { if (name && name !== v.name) delete t[name]; t[v.name] = v.text; Cfg.save({ templates: t }); await Store.flush(); App.refresh(); }
  });
};

/* ---------- Настройки и реквизиты ---------- */
Routes.settings = () => {
  need('admin');
  const s = Cfg.get(), l = s.legal || {};
  const head = (k, t, sub) => ({ k, type: 'static', label: t, html: '<span class="muted small">' + sub + '</span>' });
  const fields = [
    { k: 'shopName', label: 'Название магазина', req: true },
    head('_1', 'Реквизиты', 'Подставляются в договоры, чеки и акты'),
    { k: 'legalName', label: 'Юр. лицо или ИП', ph: 'ИП Иванов Иван Иванович' }, { k: 'inn', label: 'ИНН', half: true, cap: false }, { k: 'ogrn', label: 'ОГРН / ОГРНИП', half: true, cap: false },
    { k: 'city', label: 'Город', half: true }, { k: 'phone', label: 'Телефон', type: 'tel', half: true }, { k: 'address', label: 'Адрес' },
    head('_2', 'Учёт', 'Правила для скупки, комиссии и продажи'),
    { k: 'invPrefix', label: 'Префикс инв. номера', half: true, cap: false, req: true, check: v => (/^[A-Za-zА-Яа-яЁё0-9]{1,5}$/.test(v) ? '' : 'От 1 до 5 букв или цифр') }, { k: 'maxDiscount', label: 'Скидка продавца до, %', type: 'number', half: true, keepZero: true },
    { k: 'defCommissionPct', label: 'Комиссия магазина, %', type: 'number', half: true, keepZero: true }, { k: 'defCommissionDays', label: 'Срок комиссии, дней', type: 'number', half: true },
    head('_3', 'Напоминания и защита', 'Когда предупреждать и когда блокировать экран'),
    { k: 'staleDays', label: 'Залежалый товар, дней', type: 'number', half: true }, { k: 'appraisalDays', label: 'Ждёт оценки, дней', type: 'number', half: true },
    { k: 'commissionWarnDays', label: 'До конца комиссии, дней', type: 'number', half: true }, { k: 'lockMinutes', label: 'Автоблокировка, мин', type: 'number', half: true, keepZero: true, hint: '0 — не блокировать' }
  ];
  const values = Object.assign({}, s, { legalName: l.name, inn: l.inn, ogrn: l.ogrn, city: l.city, phone: l.phone, address: l.address });
  return {
    title: 'Настройки', back: true,
    html: '<form class="form" id="setForm" novalidate>' + formHtml(fields, values) + '<button type="submit" class="btn pri block">Сохранить</button></form>',
    after(root) {
      const f = $('#setForm', root);
      f.addEventListener('submit', async e => {
        e.preventDefault(); const v = readForm(f, fields); if (!v) return;
        if (v.maxDiscount > 100 || v.defCommissionPct > 100) { toast('Процент не может быть больше 100', true); return; }
        try {
          Cfg.save({ shopName: v.shopName, legal: { name: v.legalName, inn: v.inn, ogrn: v.ogrn, city: v.city, phone: v.phone, address: v.address }, invPrefix: v.invPrefix.toUpperCase(), maxDiscount: v.maxDiscount, defCommissionPct: v.defCommissionPct, defCommissionDays: v.defCommissionDays || 60, staleDays: v.staleDays || 90, appraisalDays: v.appraisalDays || 7, commissionWarnDays: v.commissionWarnDays || 7, lockMinutes: v.lockMinutes });
          audit('Изменены настройки'); await Store.flush(); toast('Настройки сохранены'); history.back();
        } catch (err) { fail(err); }
      });
    }
  };
};

/* ---------- Журнал действий ---------- */
Routes.audit = () => {
  need('admin');
  const st = App.state('audit', { q: '' });
  const all = Store.list('audit').sort(by(a => a.ts, -1));
  const list = () => {
    const q = st.q.trim().toLowerCase();
    const arr = all.filter(a => !q || (a.text + ' ' + userName(a.uid)).toLowerCase().indexOf(q) >= 0);
    return arr.length ? '<p class="lbl">Записей: ' + arr.length + '</p><div class="list">' + arr.slice(0, 300).map(a => '<div class="row" style="min-height:0"><span class="lbl" style="width:76px;flex-shrink:0">' + fmtShort(a.ts) + ' ' + fmtTime(a.ts) + '</span><span class="grow"><span class="t" style="font-weight:400;font-size:14px">' + esc(a.text) + '</span><span class="s">' + esc(userName(a.uid)) + '</span></span></div>').join('') + '</div>' + (arr.length > 300 ? '<p class="muted small">Показаны последние 300. Уточните поиск.</p>' : '') : empty('Ничего не найдено');
  };
  return {
    title: 'Журнал действий', back: true,
    html: '<div class="search"><input class="inp" type="search" id="audQ" placeholder="Действие или сотрудник" aria-label="Поиск по журналу" value="' + esc(st.q) + '"></div><div id="audList" class="sec">' + list() + '</div>',
    after(root) { $('#audQ', root).addEventListener('input', e => { st.q = e.target.value; $('#audList', root).innerHTML = list(); }); }
  };
};

/* ---------- Резервная копия ---------- */
Routes.backup = () => {
  need('admin');
  const lb = KV.get('lastBackup', 0);
  let n = 0; Object.keys(Store.data).forEach(t => { n += Store.list(t).length; });
  return {
    title: 'Резервная копия', back: true,
    html: '<div class="hero"><span class="lbl">Последняя копия с этого устройства</span><div class="big" style="font-size:26px">' + (lb ? fmtDT(lb) : 'ещё не делали') + '</div><div class="muted small">Записей в базе: ' + n + '</div></div>' +
      '<button class="btn pri block" data-act="backupExport">' + icon('save', 'sm') + 'Создать копию</button>' +
      '<button class="btn block" data-act="backupImport">' + icon('history', 'sm') + 'Восстановить из копии</button>' +
      '<div class="note">Все данные хранятся только на этом устройстве. Если телефон потеряется или сломается, а копии нет — данные пропадут. Делайте копию хотя бы раз в неделю и храните файл в другом месте: на компьютере, в облачном диске, на флешке.</div>' +
      '<div class="note">Файл копии зашифрован паролем, который вы задаёте при создании. Без пароля восстановить копию нельзя — запишите его. Копия с фотографиями может быть большой; без фотографий в ней остаются только уменьшенные картинки.</div>'
  };
};
Act.backupExport = () => {
  need('admin');
  formSheet({
    title: 'Создать копию', submit: 'Создать и сохранить',
    fields: [{ k: 'p1', label: 'Пароль для копии', type: 'password', req: true, ph: 'Не менее 6 символов', auto: 'new-password' }, { k: 'p2', label: 'Пароль ещё раз', type: 'password', req: true, auto: 'new-password' }, { k: 'photos', label: 'Включить фотографии в полном размере', type: 'checkbox', def: true }],
    async onSubmit(v) {
      if (v.p1.length < 6) { toast('Пароль должен быть не короче 6 символов', true); return false; }
      if (v.p1 !== v.p2) { toast('Пароли не совпадают', true); return false; }
      toast('Готовлю копию…');
      const ok = await Docs.backupExport(v.p1, v.photos);
      if (!ok) { toast('Копия не сохранена', true); return false; }
      toast('Копия сохранена'); App.refresh();
    }
  });
};
Act.backupImport = () => {
  need('admin');
  Sheet.open({
    title: 'Восстановить из копии',
    html: '<p>Все текущие данные на этом устройстве будут <b>заменены</b> данными из файла копии. Это действие нельзя отменить.</p>' +
      '<div class="field"><label for="bkFile">Файл копии (.patin)</label><input class="inp" type="file" id="bkFile"></div>' + fieldHtml({ k: 'pass', label: 'Пароль копии', type: 'password', auto: 'off' }, {}) +
      '<button class="btn dng block" data-ok>Заменить данные</button>',
    mount(body, ov) {
      $('[data-ok]', body).onclick = async e => {
        const file = ($('#bkFile', body).files || [])[0], pass = $('[data-k=pass]', body).value;
        if (!file || !pass) { toast('Выберите файл и введите пароль', true); return; }
        if (!(await confirmDlg('Заменить все данные на этом устройстве данными из копии?', 'Заменить', true))) return;
        e.target.disabled = true;
        try { const info = await Docs.backupImport(await file.text(), pass); Sheet.close(ov); Auth.logout(); toast('Данные восстановлены: записей ' + info.n + '. Войдите заново'); } catch (err) { e.target.disabled = false; fail(err); }
      };
    }
  });
};

/* ---------- Облако ---------- */
Routes.cloud = () => {
  need('admin');
  let n = 0; Object.keys(Store.data).forEach(t => { n += Store.map(t).size; });
  return {
    title: 'Облако', back: true,
    html: '<div class="hero"><span class="lbl">Синхронизация</span><div class="big" style="font-size:26px">Не подключена</div><div class="muted small">Сейчас приложение работает полностью автономно: без интернета, данные на этом устройстве.</div></div>' +
      '<div class="cells"><div><span class="lbl">Записей</span><span class="num">' + n + '</span></div><div><span class="lbl">Ждут отправки</span><span class="num">' + Store.dirtyCount() + '</span></div><div><span class="lbl">Сервер</span><span class="num">—</span></div></div>' +
      sec('Что уже готово', '<div class="list">' + [['Единые номера записей', 'У каждой записи свой неповторимый идентификатор — записи с разных телефонов не перепутаются'], ['Отметки изменений', 'Приложение помнит, какие записи изменены и ещё не отправлены'], ['Удаление без потерь', 'Удалённые записи помечаются, а не стираются, — удаление тоже можно передать на другие устройства']].map(x => row({ left: '<span class="thumb" style="width:44px;height:44px">' + icon('check') + '</span>', t: x[0], s: x[1] })).join('') + '</div>') +
      sec('Что нужно для подключения', '<p class="muted small">Сервер для хранения общей базы и учётные записи на нём. Это отдельный этап работ: после подключения несколько телефонов и точек будут видеть общий склад и кассу, а данные сохранятся при потере устройства.</p><p class="muted small">Пока облако не подключено, переносите данные между устройствами через резервную копию.</p>') +
      '<button class="btn block" data-act="go" data-to="#/backup">' + icon('save', 'sm') + 'Резервная копия</button>'
  };
};
