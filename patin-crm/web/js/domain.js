'use strict';
/* Патинъ CRM — предметная логика: настройки, учётные записи, права, склад, сделки, касса, уведомления, отчёты */

const ROLES = { owner: 'Владелец', admin: 'Администратор', seller: 'Продавец', appraiser: 'Оценщик' };
const PERM = {
  admin: ['owner', 'admin'],          // пользователи, точки, справочники, настройки
  reports: ['owner', 'admin'],
  cost: ['owner', 'admin', 'appraiser'],     // видеть закупку и наценку
  passport: ['owner', 'admin', 'appraiser'], // видеть паспортные данные
  intake: ['owner', 'admin', 'appraiser'],   // скупка и приём на комиссию
  sale: ['owner', 'admin', 'seller'],
  editItem: ['owner', 'admin', 'appraiser'],
  price: ['owner', 'admin', 'appraiser'],
  expertise: ['owner', 'admin', 'appraiser'],
  manage: ['owner', 'admin'],         // возвраты, выплаты, списания, перемещения
  cashManual: ['owner', 'admin']      // внесения, изъятия, расходы
};
const can = p => !!App.me && PERM[p].indexOf(App.me.role) >= 0;
const need = p => { if (!can(p)) throw new Error('Недостаточно прав для этого действия'); };

const ST = { appraisal: 'На оценке', showcase: 'На витрине', reserved: 'Резерв', sold: 'Продан', returned: 'Возвращён владельцу', writeoff: 'Списан' };
const IN_STOCK = ['appraisal', 'showcase', 'reserved'];
const ORIGIN = { purchase: 'Скупка', commission: 'Комиссия', own: 'Собственный' };
const DEAL = {
  purchase: ['Скупка', 'СКП', 'out', 'СК'], sale: ['Продажа', 'ПРД', 'in', 'ПР'], commission: ['Приём на комиссию', 'КОМ', '', 'КМ'],
  reserve: ['Резерв', 'РЕЗ', 'in', 'РЗ'], unreserve: ['Снятие резерва', 'СНР', 'out', 'СР'], refund: ['Возврат от покупателя', 'ВЗВ', 'out', 'ВЗ'],
  payout: ['Выплата комитенту', 'ВПЛ', 'out', 'ВК'], creturn: ['Возврат владельцу', 'ВВЛ', '', 'ВВ'], transfer: ['Перемещение', 'ПРМ', '', 'ПМ'], writeoff: ['Списание', 'СПС', '', 'СП']
};
const METHOD = { cash: 'Наличные', card: 'Карта', transfer: 'Перевод' };
const CASH_KIND = { sale: 'Продажа', purchase: 'Скупка', reserve: 'Предоплата за резерв', unreserve: 'Возврат предоплаты', refund: 'Возврат покупателю', payout: 'Выплата комитенту', deposit: 'Внесение', withdraw: 'Изъятие (инкассация)', expense: 'Расход', salary: 'Выплата сотруднику' };
const VERDICT = { confirmed: 'Подлинность подтверждена', doubt: 'Есть сомнения', copy: 'Копия / новодел', unknown: 'Не определено' };

const DEFAULT_SETTINGS = {
  shopName: 'Патинъ', shopNameLat: 'Patin',
  legal: { name: '', inn: '', ogrn: '', address: '', phone: '', city: '' },
  invPrefix: 'PT', counters: {},
  staleDays: 90, appraisalDays: 7, commissionWarnDays: 7, lockMinutes: 10, maxDiscount: 10,
  defCommissionPct: 30, defCommissionDays: 60,
  metalRates: [['Золото', '585'], ['Золото', '750'], ['Золото', '375'], ['Серебро', '925'], ['Серебро', '875 (84)'], ['Серебро', '800'], ['Платина', '950']].map((m, i) => ({ id: 'm' + i, metal: m[0], probe: m[1], rate: 0 })),
  templates: {
    'Авито': '{название}\n\n{описание}\n\nПериод: {период}\nМатериал: {материал}\nСостояние: {состояние}\nКлейма: {клейма}\n\nАнтикварный магазин «{магазин}». Адрес: {адрес}. Тел.: {телефон}\nАртикул: {инв}',
    'Мешок': '{название}. {период}. {материал}.\n\n{описание}\n\nСостояние: {состояние}. Клейма: {клейма}.\nЛот № {инв}. Все вопросы задавайте до ставки.',
    'Сайт и соцсети': '{название} — {цена}\n\n{описание}\n\n{период} · {материал} · {состояние}\n«{магазин}», {адрес}. {телефон}'
  },
  ai: { model: 'claude-opus-5-5' }
};
const SEED_CATEGORIES = ['Самовары', 'Фарфор и керамика', 'Серебро', 'Ювелирные изделия', 'Часы', 'Монеты и боны', 'Значки и награды', 'Живопись и графика', 'Иконы', 'Мебель', 'Бронза и литьё', 'Книги и документы', 'Стекло и хрусталь', 'Прочее'];

const Cfg = {
  get() { const s = Store.get('settings', 'settings'); return s || Object.assign({ id: 'settings' }, clone(DEFAULT_SETTINGS)); },
  save(patch) { const s = Object.assign(Cfg.get(), patch); Store.save('settings', s); return s; },
  next(key) { const s = Cfg.get(); s.counters = s.counters || {}; s.counters[key] = (s.counters[key] || 0) + 1; Store.save('settings', s); return s.counters[key]; }
};
const audit = text => { Store.save('audit', { ts: Date.now(), uid: App.me ? App.me.id : null, text }); };
const userName = id => { const u = Store.map('user').get(id); return u ? u.name : '—'; };
const shopName = id => { const s = Store.map('shop').get(id); return s ? s.name : '—'; };
const catName = id => { const c = Store.map('category').get(id); return c ? c.name : 'Без категории'; };
const clientName = id => { const c = Store.map('client').get(id); return c ? c.name : '—'; };

/* ---------- Учётные записи ---------- */
const Auth = {
  fails: {},
  norm(login) { return String(login || '').trim().toLowerCase().replace(/\s+/g, ''); },
  find(login) { const l = Auth.norm(login); return Store.list('user', u => u.login === l)[0] || null; },
  guard(login) { const f = Auth.fails[login]; if (f && f.until > Date.now()) throw new Error('Слишком много попыток. Подождите ' + Math.ceil((f.until - Date.now()) / 1000) + ' с'); },
  miss(login) { const f = Auth.fails[login] || (Auth.fails[login] = { n: 0, until: 0 }); f.n++; if (f.n >= 5) { f.until = Date.now() + 60000; f.n = 0; } },
  async register(d) {
    const login = Auth.norm(d.login);
    if (login.length < 3) throw new Error('Логин слишком короткий');
    if (d.pass.length < 8) throw new Error('Пароль должен быть не короче 8 символов');
    if (Auth.find(login)) throw new Error('Такой логин уже зарегистрирован');
    const first = Store.list('user').length === 0;
    const user = { name: d.name.trim(), login, pass: await Crypt.hashPass(d.pass), role: first ? 'owner' : (ROLES[d.role] && d.role !== 'owner' ? d.role : 'seller'), status: first ? 'active' : 'pending', shopIds: [], pctSales: 0, pctMargin: 0 };
    let code = '';
    if (first) {
      code = Array.from(Crypt.rand(10)).map(b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('').replace(/(.{5})/, '$1-');
      user.recovery = await Crypt.hashPass(code.replace('-', ''));
      Store.save('settings', Object.assign({ id: 'settings' }, clone(DEFAULT_SETTINGS)));
      Store.save('shop', { name: DEFAULT_SETTINGS.shopName, address: '', phone: '' });
      SEED_CATEGORIES.forEach((n, i) => Store.save('category', { name: n, ord: i }));
    }
    Store.save('user', user);
    audit(first ? 'Создана учётная запись владельца: ' + user.name : 'Заявка на регистрацию: ' + user.name);
    await Store.flush();
    return { user, code };
  },
  check(user) {
    if (user.status === 'pending') throw new Error('Учётная запись ждёт подтверждения администратора');
    if (user.status === 'blocked') throw new Error('Учётная запись заблокирована');
  },
  async login(login, pass) {
    const l = Auth.norm(login); Auth.guard(l);
    const u = Auth.find(l);
    if (!u || !(await Crypt.verify(pass, u.pass))) { Auth.miss(l); throw new Error('Неверный логин или пароль'); }
    Auth.check(u); delete Auth.fails[l];
    await Auth.enter(u);
  },
  async enter(u) { if (App.vsUid !== u.id) { App.vs = {}; App.vsUid = u.id; } App.me = u; App.lastActive = Date.now(); await KV.set('session', { uid: u.id }); audit('Вход в систему'); await Store.flush(); },
  async loginPin(uidv, pin) {
    const u = Store.get('user', uidv); if (!u) throw new Error('Учётная запись не найдена');
    Auth.guard('pin:' + uidv);
    const rec = (KV.get('pins', {}))[uidv];
    if (!rec || !(await Crypt.verify(pin, rec))) { Auth.miss('pin:' + uidv); throw new Error('Неверный PIN-код'); }
    Auth.check(u); await Auth.enter(u);
  },
  async loginBio(uidv) {
    const u = Store.get('user', uidv); if (!u || KV.get('bio') !== uidv) throw new Error('Вход по отпечатку не настроен');
    if (!(await Native.biometric())) throw new Error('Отпечаток не распознан');
    Auth.check(u); await Auth.enter(u);
  },
  async setPin(pin) { const pins = KV.get('pins', {}); if (pin) pins[App.me.id] = Object.assign(await Crypt.hashPass(pin, null, 60000), { len: pin.length }); else delete pins[App.me.id]; await KV.set('pins', pins); },
  pinLen(uidv) { const r = (KV.get('pins', {}))[uidv]; return r ? r.len || 4 : 0; },
  hasPin(uidv) { return !!(KV.get('pins', {}))[uidv]; },
  logout() { App.me = null; Sheet.closeAll(); App.go('#/login'); App.render(); },
  async changePass(oldp, newp) {
    if (!(await Crypt.verify(oldp, App.me.pass))) throw new Error('Текущий пароль указан неверно');
    if (newp.length < 8) throw new Error('Пароль должен быть не короче 8 символов');
    App.me.pass = await Crypt.hashPass(newp); Store.save('user', App.me); audit('Смена пароля'); await Store.flush();
  },
  async resetPass(uidv, newp) {
    need('admin'); const u = Store.get('user', uidv);
    if (u.role === 'owner' && App.me.role !== 'owner') throw new Error('Пароль владельца может сменить только владелец');
    if (newp.length < 8) throw new Error('Пароль должен быть не короче 8 символов');
    u.pass = await Crypt.hashPass(newp); Store.save('user', u); audit('Сброшен пароль: ' + u.name); await Store.flush();
  },
  async recover(login, code, newp) {
    const l = Auth.norm(login); Auth.guard('rec:' + l);
    const u = Auth.find(l);
    if (!u || !u.recovery || !(await Crypt.verify(String(code).toUpperCase().replace(/[^A-Z0-9]/g, ''), u.recovery))) { Auth.miss('rec:' + l); throw new Error('Логин или код восстановления не подходят'); }
    if (newp.length < 8) throw new Error('Пароль должен быть не короче 8 символов');
    u.pass = await Crypt.hashPass(newp); Store.save('user', u); Store.save('audit', { ts: Date.now(), uid: u.id, text: 'Пароль восстановлен по коду' }); await Store.flush();
  }
};

/* ---------- Точки ---------- */
const Shops = {
  allowed() { const all = Store.list('shop').sort(by(s => s.createdAt)); if (!App.me || !App.me.shopIds || !App.me.shopIds.length || can('admin')) return all; return all.filter(s => App.me.shopIds.indexOf(s.id) >= 0); },
  cur() { const a = Shops.allowed(); const saved = (KV.get('shop', {}))[App.me.id]; return a.find(s => s.id === saved) || a[0] || null; },
  curId() { const s = Shops.cur(); return s ? s.id : null; },
  async set(id) { const m = KV.get('shop', {}); m[App.me.id] = id; await KV.set('shop', m); },
  ids() { return Shops.allowed().map(s => s.id); }
};

/* ---------- Касса и смены ---------- */
const Cash = {
  shift(shopId) { return Store.list('shift', s => s.shopId === shopId && !s.closedAt)[0] || null; },
  ops(shiftId) { return Store.list('cashop', o => o.shiftId === shiftId).sort(by(o => o.ts)); },
  balance(shift) { return shift.openCash + sum(Cash.ops(shift.id), o => (o.method === 'cash' ? (o.dir === 'in' ? o.amount : -o.amount) : 0)); },
  lastClosed(shopId) { return Store.list('shift', s => s.shopId === shopId && s.closedAt).sort(by(s => s.closedAt, -1))[0] || null; },
  async open(shopId, openCash) {
    if (Cash.shift(shopId)) throw new Error('Смена на этой точке уже открыта');
    const s = Store.save('shift', { shopId, no: Cfg.next('shift'), openedAt: Date.now(), openedBy: App.me.id, openCash: openCash || 0 });
    audit('Открыта смена № ' + s.no + ' (' + shopName(shopId) + '), в кассе ' + money(s.openCash)); await Store.flush(); return s;
  },
  async close(shift, counted, note) {
    const calc = Cash.balance(shift);
    Object.assign(shift, { closedAt: Date.now(), closedBy: App.me.id, calcCash: calc, closeCash: counted, diff: counted - calc, note: note || '' });
    Store.save('shift', shift);
    audit('Закрыта смена № ' + shift.no + ': по учёту ' + money(calc) + ', по факту ' + money(counted)); await Store.flush();
  },
  need() { const s = Cash.shift(Shops.curId()); if (!s) throw new Error('Сначала откройте смену в разделе «Касса»'); return s; },
  /* запись движения денег; наличный расход не может превышать остаток */
  op(shift, o) {
    if (!(o.amount > 0)) return null;
    if (!METHOD[o.method] || (o.dir !== 'in' && o.dir !== 'out')) throw new Error('Не указан способ оплаты');
    if (o.dir === 'out' && o.method === 'cash' && o.amount > Cash.balance(shift) + 0.001) throw new Error('В кассе недостаточно наличных: есть ' + money(Cash.balance(shift)) + ', нужно ' + money(o.amount));
    return Store.save('cashop', Object.assign({ shiftId: shift.id, shopId: shift.shopId, ts: Date.now(), uid: App.me.id }, o));
  },
  async manual(kind, amount, reason, refUser) {
    need('cashManual'); const shift = Cash.need();
    const dir = kind === 'deposit' ? 'in' : 'out';
    Cash.op(shift, { dir, method: 'cash', amount, kind, reason: reason || '', refUser: refUser || null });
    audit(CASH_KIND[kind] + ': ' + money(amount) + (reason ? ' — ' + reason : '')); await Store.flush();
  }
};

/* ---------- Клиенты: паспортные данные шифруются ключом устройства ---------- */
const Clients = {
  async save(c, passport) {
    if (passport) {
      const has = Object.keys(passport).some(k => passport[k]);
      c.pd = has ? await Crypt.encJson(passport) : null; c.hasPassport = has;
    }
    Store.save('client', c); await Store.flush(); return c;
  },
  async passport(c) { if (!c || !c.pd) return {}; need('passport'); try { return await Crypt.decJson(c.pd); } catch (e) { return {}; } },
  deals(id) { return Store.list('deal', d => d.clientId === id).sort(by(d => d.ts, -1)); },
  /* сколько магазин должен комитенту за проданные вещи */
  due(id) { return Store.list('item', i => i.clientId === id && i.origin === 'commission' && i.status === 'sold' && i.payout && !i.payout.paid); }
};

/* ---------- Склад ---------- */
const Items = {
  hist(item, text) { (item.history || (item.history = [])).push({ ts: Date.now(), uid: App.me ? App.me.id : null, text }); },
  create(d) {
    const s = Cfg.get(); const n = Cfg.next('item');
    const item = Object.assign({ status: 'appraisal', origin: 'own', photos: [], expertise: [], provenance: [], history: [], listings: [], cost: 0, price: 0 }, d, { num: n, inv: (s.invPrefix || 'PT') + '-' + String(n).padStart(5, '0'), shopId: d.shopId || Shops.curId() });
    if (item.status === 'showcase') item.showcaseAt = Date.now();
    return item;
  },
  code(item) { return 'PT' + String(item.num).padStart(6, '0'); },
  byCode(code) {
    const s = String(code || '').trim(); if (!s) return null;
    const m = s.match(/(\d+)\s*$/); const n = m ? parseInt(m[1], 10) : NaN;
    return Store.list('item', i => i.num === n || i.inv.toLowerCase() === s.toLowerCase())[0] || null;
  },
  margin(item, price) { const p = price === undefined ? item.price : price; return item.origin === 'commission' ? p * ((item.com && item.com.pct) || 0) / 100 : p - (item.cost || 0); },
  metalValue(item) { if (!item.metal || !item.metal.rateId || !item.metal.weight) return 0; const r = (Cfg.get().metalRates || []).find(x => x.id === item.metal.rateId); return r ? r.rate * item.metal.weight : 0; },
  metalLabel(item) { if (!item.metal || !item.metal.rateId) return ''; const r = (Cfg.get().metalRates || []).find(x => x.id === item.metal.rateId); return r ? r.metal + ' ' + r.probe + (item.metal.weight ? ', ' + fmtNum(item.metal.weight) + ' г' : '') : ''; },
  search(q, f) {
    const ql = (q || '').trim().toLowerCase();
    return Store.list('item', i => (!f || f(i)) && (!ql || (i.name + ' ' + i.inv + ' ' + (i.marks || '') + ' ' + (i.place || '') + ' ' + catName(i.categoryId)).toLowerCase().indexOf(ql) >= 0));
  }
};

/* ---------- Сделки ---------- */
const Deals = {
  make(type, d) {
    const meta = DEAL[type]; const n = Cfg.next('deal_' + type);
    return Store.save('deal', Object.assign({ type, no: meta[3] + '-' + String(n).padStart(4, '0'), ts: Date.now(), shopId: Shops.curId(), uid: App.me.id, lines: [], total: 0 }, d));
  },
  line(item, sumv) { return { itemId: item.id, inv: item.inv, name: item.name, sum: sumv, cost: item.cost || 0, origin: item.origin, catId: item.categoryId || '' }; },

  async purchase(d) {
    need('intake'); const shift = Cash.need();
    if (!METHOD[d.method]) throw new Error('Укажите способ оплаты');
    if (!d.clientId) throw new Error('Укажите сдатчика');
    if (!d.lines.length) throw new Error('Добавьте хотя бы один предмет');
    const total = sum(d.lines, l => l.cost || 0);
    if (d.method === 'cash' && total > Cash.balance(shift) + 0.001) throw new Error('В кассе недостаточно наличных: есть ' + money(Cash.balance(shift)) + ', нужно ' + money(total));
    const items = d.lines.map(l => Items.create(Object.assign({}, l, { origin: 'purchase', clientId: d.clientId, status: l.price > 0 && l.toShowcase ? 'showcase' : 'appraisal' })));
    const deal = Deals.make('purchase', { clientId: d.clientId, method: d.method, note: d.note || '', total, lines: [] });
    items.forEach(it => { delete it.toShowcase; it.dealId = deal.id; Items.hist(it, 'Скупка, договор № ' + deal.no + ', ' + money(it.cost)); Store.save('item', it); deal.lines.push(Deals.line(it, it.cost)); });
    Store.save('deal', deal);
    Cash.op(shift, { dir: 'out', method: d.method, amount: total, kind: 'purchase', dealId: deal.id });
    audit('Скупка № ' + deal.no + ' на ' + money(total) + ', сдатчик ' + clientName(d.clientId)); await Store.flush(); return deal;
  },

  async commission(d) {
    need('intake');
    if (!d.clientId) throw new Error('Укажите комитента');
    if (!d.lines.length) throw new Error('Добавьте хотя бы один предмет');
    const deal = Deals.make('commission', { clientId: d.clientId, note: d.note || '', total: 0, lines: [], pct: d.pct, until: d.until });
    d.lines.forEach(l => {
      const it = Items.create(Object.assign({}, l, { origin: 'commission', clientId: d.clientId, cost: 0, com: { pct: d.pct, until: d.until }, status: l.price > 0 ? 'showcase' : 'appraisal', dealId: deal.id }));
      delete it.toShowcase;
      Items.hist(it, 'Принят на комиссию, договор № ' + deal.no + ', вознаграждение ' + d.pct + ' %, срок до ' + fmtDate(d.until));
      Store.save('item', it); deal.lines.push(Deals.line(it, it.price || 0));
    });
    deal.total = sum(deal.lines, l => l.sum); Store.save('deal', deal);
    audit('Приём на комиссию № ' + deal.no + ', комитент ' + clientName(d.clientId)); await Store.flush(); return deal;
  },

  async sale(d) {
    need('sale'); const shift = Cash.need();
    if (!d.lines.length) throw new Error('Добавьте предметы в чек');
    if (!METHOD[d.method]) throw new Error('Укажите способ оплаты');
    const maxDisc = Cfg.get().maxDiscount || 0;
    const rows = d.lines.map(l => {
      const it = Store.get('item', l.itemId);
      if (!it || (it.status !== 'showcase' && it.status !== 'reserved')) throw new Error('Предмет ' + (it ? it.inv : '') + ' недоступен для продажи');
      if (!(l.price > 0)) throw new Error('Укажите цену продажи: ' + it.inv);
      if (!can('admin') && it.price > 0 && l.price < it.price * (1 - maxDisc / 100) - 0.001) throw new Error('Скидка на ' + it.inv + ' больше разрешённых ' + maxDisc + ' %. Нужен администратор');
      return { it, price: l.price };
    });
    const deal = Deals.make('sale', { clientId: d.clientId || null, method: d.method, note: d.note || '', lines: [] });
    let prepaid = 0;
    rows.forEach(r => {
      const it = r.it, line = Deals.line(it, r.price);
      line.margin = Items.margin(it, r.price);
      if (it.status === 'reserved' && it.reserve) { prepaid += it.reserve.prepay || 0; line.prepaid = it.reserve.prepay || 0; }
      it.status = 'sold'; it.reserve = null;
      it.sold = { ts: Date.now(), price: r.price, dealId: deal.id, uid: App.me.id, clientId: d.clientId || null };
      if (it.origin === 'commission') it.payout = { due: r.price - line.margin, paid: false };
      Items.hist(it, 'Продан за ' + money(r.price) + ', чек № ' + deal.no);
      Store.save('item', it); deal.lines.push(line);
    });
    deal.total = sum(deal.lines, l => l.sum); deal.prepaid = prepaid; Store.save('deal', deal);
    Cash.op(shift, { dir: 'in', method: d.method, amount: deal.total - prepaid, kind: 'sale', dealId: deal.id });
    audit('Продажа № ' + deal.no + ' на ' + money(deal.total)); await Store.flush(); return deal;
  },

  async reserve(itemId, d) {
    need('sale'); const it = Store.get('item', itemId);
    if (!it || it.status !== 'showcase') throw new Error('В резерв можно поставить только предмет с витрины');
    if (!d.until || d.until < dayStart()) throw new Error('Укажите срок резерва');
    const prepay = d.prepay || 0; let shift = null;
    if (prepay > 0) shift = Cash.need();
    const deal = Deals.make('reserve', { clientId: d.clientId || null, method: d.method || 'cash', total: prepay, lines: [Deals.line(it, prepay)], until: d.until });
    it.status = 'reserved'; it.reserve = { clientId: d.clientId || null, who: d.who || '', until: d.until, prepay, method: d.method || 'cash', ts: Date.now(), dealId: deal.id };
    Items.hist(it, 'Резерв до ' + fmtDate(d.until) + (prepay ? ', предоплата ' + money(prepay) : '')); Store.save('item', it);
    if (prepay > 0) Cash.op(shift, { dir: 'in', method: d.method || 'cash', amount: prepay, kind: 'reserve', dealId: deal.id });
    audit('Резерв ' + it.inv + ' до ' + fmtDate(d.until)); await Store.flush(); return deal;
  },

  async unreserve(itemId, refund) {
    need('sale'); const it = Store.get('item', itemId);
    if (!it || it.status !== 'reserved') throw new Error('Предмет не в резерве');
    const prepay = (it.reserve && it.reserve.prepay) || 0;
    if (refund && prepay > 0) {
      const shift = Cash.need();
      if (prepay > Cash.balance(shift) + 0.001) throw new Error('В кассе недостаточно наличных для возврата предоплаты');
      const deal = Deals.make('unreserve', { clientId: it.reserve.clientId, method: 'cash', total: prepay, lines: [Deals.line(it, prepay)] });
      Cash.op(shift, { dir: 'out', method: 'cash', amount: prepay, kind: 'unreserve', dealId: deal.id });
    }
    Items.hist(it, 'Резерв снят' + (prepay ? (refund ? ', предоплата ' + money(prepay) + ' возвращена' : ', предоплата ' + money(prepay) + ' удержана') : ''));
    it.status = 'showcase'; it.reserve = null; Store.save('item', it);
    audit('Снят резерв ' + it.inv); await Store.flush();
  },

  async refund(dealId, itemIds, method) {
    need('manage'); const shift = Cash.need();
    const src = Store.get('deal', dealId);
    if (!src || src.type !== 'sale') throw new Error('Возврат оформляется по чеку продажи');
    const lines = src.lines.filter(l => itemIds.indexOf(l.itemId) >= 0 && !l.refunded);
    if (!lines.length) throw new Error('Выберите предметы для возврата');
    const items = lines.map(l => Store.get('item', l.itemId));
    items.forEach(it => { if (it.payout && it.payout.paid) throw new Error('По предмету ' + it.inv + ' уже выплачено комитенту — возврат невозможен'); });
    const total = sum(lines, l => l.sum);
    if (method === 'cash' && total > Cash.balance(shift) + 0.001) throw new Error('В кассе недостаточно наличных для возврата');
    const deal = Deals.make('refund', { clientId: src.clientId, method, total, refDealId: src.id, lines: lines.map(l => Object.assign({}, l)) });
    lines.forEach(l => { l.refunded = true; });
    Store.save('deal', src);
    items.forEach(it => { it.status = 'showcase'; it.sold = null; it.payout = null; it.showcaseAt = Date.now(); Items.hist(it, 'Возврат от покупателя, документ № ' + deal.no); Store.save('item', it); });
    Cash.op(shift, { dir: 'out', method, amount: total, kind: 'refund', dealId: deal.id });
    audit('Возврат № ' + deal.no + ' на ' + money(total)); await Store.flush(); return deal;
  },

  async payout(clientId, itemIds, method) {
    need('manage'); const shift = Cash.need();
    const items = Clients.due(clientId).filter(i => itemIds.indexOf(i.id) >= 0);
    if (!items.length) throw new Error('Нет предметов к выплате');
    const total = sum(items, i => i.payout.due);
    if (method === 'cash' && total > Cash.balance(shift) + 0.001) throw new Error('В кассе недостаточно наличных: есть ' + money(Cash.balance(shift)) + ', нужно ' + money(total));
    const deal = Deals.make('payout', { clientId, method, total, lines: items.map(i => Deals.line(i, i.payout.due)) });
    items.forEach(i => { i.payout.paid = true; i.payout.ts = Date.now(); i.payout.dealId = deal.id; Items.hist(i, 'Комитенту выплачено ' + money(i.payout.due) + ', документ № ' + deal.no); Store.save('item', i); });
    Cash.op(shift, { dir: 'out', method, amount: total, kind: 'payout', dealId: deal.id });
    audit('Выплата комитенту № ' + deal.no + ' на ' + money(total)); await Store.flush(); return deal;
  },

  async returnToOwner(itemId) {
    need('manage'); const it = Store.get('item', itemId);
    if (!it || it.origin !== 'commission' || IN_STOCK.indexOf(it.status) < 0) throw new Error('Вернуть владельцу можно только комиссионный предмет со склада');
    if (it.status === 'reserved') throw new Error('Сначала снимите резерв');
    const deal = Deals.make('creturn', { clientId: it.clientId, lines: [Deals.line(it, 0)] });
    it.status = 'returned'; Items.hist(it, 'Возвращён владельцу, документ № ' + deal.no); Store.save('item', it);
    audit('Возврат владельцу ' + it.inv); await Store.flush(); return deal;
  },

  async transfer(itemIds, toShopId) {
    need('manage');
    const items = itemIds.map(id => Store.get('item', id)).filter(i => i && IN_STOCK.indexOf(i.status) >= 0 && i.shopId !== toShopId);
    if (!items.length) throw new Error('Нет предметов для перемещения');
    const deal = Deals.make('transfer', { toShopId, fromShopId: items[0].shopId, lines: items.map(i => Deals.line(i, 0)) });
    items.forEach(i => { Items.hist(i, 'Перемещён: ' + shopName(i.shopId) + ' → ' + shopName(toShopId)); i.shopId = toShopId; i.place = ''; Store.save('item', i); });
    audit('Перемещение № ' + deal.no + ': ' + items.length + ' шт. → ' + shopName(toShopId)); await Store.flush(); return deal;
  },

  async writeoff(itemId, reason) {
    need('manage'); const it = Store.get('item', itemId);
    if (!it || IN_STOCK.indexOf(it.status) < 0) throw new Error('Списать можно только предмет со склада');
    if (it.status === 'reserved') throw new Error('Сначала снимите резерв');
    const deal = Deals.make('writeoff', { lines: [Deals.line(it, it.cost || 0)], note: reason });
    it.status = 'writeoff'; Items.hist(it, 'Списан: ' + reason); Store.save('item', it);
    audit('Списание ' + it.inv + ': ' + reason); await Store.flush(); return deal;
  },

  async toShowcase(itemId, price) {
    need('price'); const it = Store.get('item', itemId);
    if (!(price > 0)) throw new Error('Укажите цену');
    const was = it.price;
    it.price = price;
    if (it.status === 'appraisal') { it.status = 'showcase'; it.showcaseAt = Date.now(); Items.hist(it, 'Выставлен на витрину, цена ' + money(price)); }
    else if (was !== price) Items.hist(it, 'Цена изменена: ' + money(was) + ' → ' + money(price));
    Store.save('item', it); await Store.flush();
  }
};

/* ---------- Уведомления: считаются на лету из данных ---------- */
function notifications() {
  const out = [], s = Cfg.get(), now = Date.now(), shops = Shops.ids();
  if (can('admin')) Store.list('user', u => u.status === 'pending').forEach(u => out.push({ lvl: 2, t: 'Заявка на регистрацию: ' + u.name, s: 'Подтвердите и назначьте роль', go: '#/users' }));
  Store.list('item', i => shops.indexOf(i.shopId) >= 0).forEach(i => {
    const go = '#/item/' + i.id;
    if (i.status === 'reserved' && i.reserve) {
      if (i.reserve.until + DAY < now) out.push({ lvl: 3, t: i.name, s: 'Резерв истёк ' + fmtDate(i.reserve.until), go, inv: i.inv });
      else if (i.reserve.until - now < DAY) out.push({ lvl: 2, t: i.name, s: 'Резерв истекает ' + fmtDate(i.reserve.until), go, inv: i.inv });
    }
    if (i.origin === 'commission' && IN_STOCK.indexOf(i.status) >= 0 && i.com && i.com.until) {
      const left = Math.ceil((i.com.until + DAY - now) / DAY);
      if (left <= 0) out.push({ lvl: 3, t: i.name, s: 'Срок комиссии истёк ' + fmtDate(i.com.until), go, inv: i.inv });
      else if (left <= s.commissionWarnDays) out.push({ lvl: 2, t: i.name, s: 'Срок комиссии истекает через ' + left + ' ' + plural(left, 'день', 'дня', 'дней'), go, inv: i.inv });
    }
    if (i.origin === 'commission' && i.status === 'sold' && i.payout && !i.payout.paid) out.push({ lvl: 2, t: i.name, s: 'К выплате комитенту ' + money(i.payout.due) + ' — ' + clientName(i.clientId), go: '#/client/' + i.clientId, inv: i.inv });
    if (i.status === 'showcase' && i.showcaseAt) { const d = Math.floor((now - i.showcaseAt) / DAY); if (d >= s.staleDays) out.push({ lvl: 1, t: i.name, s: 'На витрине ' + d + ' ' + plural(d, 'день', 'дня', 'дней') + ' — пересмотрите цену', go, inv: i.inv }); }
    if (i.status === 'appraisal') { const d = Math.floor((now - i.createdAt) / DAY); if (d >= s.appraisalDays) out.push({ lvl: 1, t: i.name, s: 'Ждёт оценки ' + d + ' ' + plural(d, 'день', 'дня', 'дней'), go, inv: i.inv }); }
  });
  if (can('admin') && Store.list('deal').length) { const lb = KV.get('lastBackup', 0); if (now - lb > 7 * DAY) out.push({ lvl: 1, t: 'Сделайте резервную копию', s: lb ? 'Последняя копия — ' + fmtDate(lb) : 'Копий ещё не было. Данные хранятся только на этом устройстве', go: '#/backup' }); }
  Store.list('shift', sh => !sh.closedAt && shops.indexOf(sh.shopId) >= 0 && dayStart(sh.openedAt) < dayStart()).forEach(sh => out.push({ lvl: 2, t: 'Смена № ' + sh.no + ' не закрыта', s: shopName(sh.shopId) + ', открыта ' + fmtDT(sh.openedAt), go: '#/cash' }));
  return out.sort(by(n => n.lvl, -1));
}

/* ---------- Отчёты ---------- */
function report(from, to, shopId) {
  const inRange = d => d.ts >= from && d.ts < to && (!shopId || d.shopId === shopId);
  const deals = Store.list('deal', inRange);
  const sales = deals.filter(d => d.type === 'sale'), refunds = deals.filter(d => d.type === 'refund'), purchases = deals.filter(d => d.type === 'purchase');
  const r = { revenue: sum(sales, d => d.total) - sum(refunds, d => d.total), purchases: sum(purchases, d => d.total), salesCount: sales.length, purchasesCount: purchases.length, soldItems: 0, margin: 0, byCat: {}, byUser: {}, refunds: sum(refunds, d => d.total), commissionIn: deals.filter(d => d.type === 'commission').length };
  const addLine = (d, l, k) => {
    r.soldItems += k; r.margin += (l.margin || 0) * k;
    const c = r.byCat[l.catId] || (r.byCat[l.catId] = { n: 0, revenue: 0, margin: 0 }); c.n += k; c.revenue += l.sum * k; c.margin += (l.margin || 0) * k;
    const u = r.byUser[d.uid] || (r.byUser[d.uid] = { n: 0, revenue: 0, margin: 0, deals: 0 }); u.n += k; u.revenue += l.sum * k; u.margin += (l.margin || 0) * k;
  };
  sales.forEach(d => { d.lines.forEach(l => addLine(d, l, 1)); (r.byUser[d.uid] || (r.byUser[d.uid] = { n: 0, revenue: 0, margin: 0, deals: 0 })).deals++; });
  refunds.forEach(d => { const src = Store.get('deal', d.refDealId); d.lines.forEach(l => addLine(src || d, l, -1)); });
  r.avg = r.salesCount ? r.revenue / r.salesCount : 0;
  /* начисления сотрудникам: процент от выручки и от наценки, минус уже выплаченное за период */
  r.salary = Store.list('user', u => u.status !== 'pending').map(u => {
    const b = r.byUser[u.id] || { revenue: 0, margin: 0, n: 0, deals: 0 };
    const accrued = b.revenue * (u.pctSales || 0) / 100 + Math.max(0, b.margin) * (u.pctMargin || 0) / 100;
    const paid = sum(Store.list('cashop', o => o.kind === 'salary' && o.refUser === u.id && o.ts >= from && o.ts < to), o => o.amount);
    return { u, revenue: b.revenue, margin: b.margin, n: b.n, deals: b.deals, accrued, paid };
  });
  return r;
}
function stockReport(shopId) {
  const items = Store.list('item', i => IN_STOCK.indexOf(i.status) >= 0 && (!shopId || i.shopId === shopId));
  const s = Cfg.get(), now = Date.now();
  return {
    count: items.length, cost: sum(items, i => i.cost || 0), price: sum(items, i => i.price || 0),
    showcase: items.filter(i => i.status === 'showcase').length, appraisal: items.filter(i => i.status === 'appraisal').length, reserved: items.filter(i => i.status === 'reserved').length,
    commission: items.filter(i => i.origin === 'commission').length,
    stale: items.filter(i => i.status === 'showcase' && i.showcaseAt && now - i.showcaseAt >= s.staleDays * DAY).sort(by(i => i.showcaseAt)),
    payoutDue: sum(Store.list('item', i => i.origin === 'commission' && i.status === 'sold' && i.payout && !i.payout.paid && (!shopId || i.shopId === shopId)), i => i.payout.due)
  };
}
