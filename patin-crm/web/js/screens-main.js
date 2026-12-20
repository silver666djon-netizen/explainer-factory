'use strict';
/* Патинъ CRM — экраны: вход, регистрация, главная, уведомления, «Ещё», профиль, оформление */

const mast = () => '<div class="mast"><svg class="emblem" viewBox="0 0 76 76" aria-hidden="true"><circle cx="38" cy="38" r="36"/><circle cx="38" cy="38" r="30" stroke-dasharray="2 4"/><path d="M30 56V22h10a9 9 0 0 1 0 18H30M24 56h14"/></svg>' +
  '<div class="brand">' + esc(Cfg.get().shopName) + '<b>CRM</b></div><div class="tagline">Антиквариат · винтаж · скупка</div></div>';

Routes.login = () => {
  if (!Store.list('user').length) { return Routes.register(); }
  const st = App.state('login');
  const sess = KV.get('session');
  const last = sess ? Store.get('user', sess.uid) : null;
  const pinOk = last && Auth.hasPin(last.id);
  const mode = st.mode || (pinOk ? 'pin' : 'pass');
  let body;
  if (mode === 'pin' && pinOk) {
    const len = Auth.pinLen(last.id); st.pin = st.pin || '';
    body = '<div class="sec" style="align-items:center;text-align:center"><div class="h2">' + esc(last.name) + '</div><div class="muted small">Введите PIN-код</div></div>' +
      '<div class="pindots" aria-label="Введено цифр: ' + st.pin.length + '">' + Array.from({ length: len }, (_, i) => '<i class="' + (i < st.pin.length ? 'f' : '') + '"></i>').join('') + '</div>' +
      '<div class="pinpad">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => '<button data-act="pinKey" data-k="' + n + '">' + n + '</button>').join('') +
      (KV.get('bio') === last.id && Native.has ? '<button data-act="bioLogin" aria-label="Вход по отпечатку">' + icon('shield') + '</button>' : '<span></span>') +
      '<button data-act="pinKey" data-k="0">0</button><button data-act="pinKey" data-k="del" aria-label="Стереть">' + icon('back') + '</button></div>' +
      '<button class="btn quiet block" data-act="loginMode" data-m="pass">Войти по паролю</button>';
  } else {
    body = '<div class="sec-head"><h2 class="h2">Вход в систему</h2><a href="#/register">Регистрация</a></div>' +
      '<form class="form" id="loginForm" novalidate>' + formHtml(LOGIN_FIELDS, { login: last ? last.login : '' }) +
      '<button type="submit" class="btn pri block">Войти</button></form>' +
      (pinOk ? '<button class="btn block" data-act="loginMode" data-m="pin">' + icon('lock', 'sm') + 'PIN-код или отпечаток</button>' : '') +
      '<a href="#/recover" class="small" style="text-align:center">Забыли пароль?</a>' +
      '<div class="note" style="margin-top:auto">Новую учётную запись подтверждает администратор и назначает роль: продавец, оценщик или администратор. Данные хранятся на этом устройстве.</div>';
  }
  return {
    bare: true, html: '<div class="auth">' + mast() + '<div class="auth-body">' + body + '</div></div>',
    after(root) {
      const f = $('#loginForm', root);
      if (f) f.addEventListener('submit', async e => {
        e.preventDefault(); const v = readForm(f, LOGIN_FIELDS); if (!v) return;
        const btn = $('button[type=submit]', f); btn.disabled = true;
        try { await Auth.login(v.login, v.pass); App.vs.login = {}; App.go('#/home'); App.render(); } catch (err) { fail(err); btn.disabled = false; }
      });
    }
  };
};
const LOGIN_FIELDS = [
  { k: 'login', label: 'Логин', ph: 'Телефон или e-mail', req: true, cap: false },
  { k: 'pass', label: 'Пароль', type: 'password', ph: 'Введите пароль', req: true, auto: 'current-password' }
];
Act.loginMode = d => { App.state('login').mode = d.m; App.state('login').pin = ''; App.render(); };
Act.pinKey = async d => {
  const st = App.state('login'), last = Store.get('user', (KV.get('session') || {}).uid); if (!last) return;
  if (d.k === 'del') st.pin = (st.pin || '').slice(0, -1); else st.pin = (st.pin || '') + d.k;
  if (st.pin.length >= Auth.pinLen(last.id)) {
    const pin = st.pin; st.pin = '';
    try { await Auth.loginPin(last.id, pin); App.vs.login = {}; App.go('#/home'); } catch (e) { fail(e); }
  }
  App.render();
};
Act.bioLogin = async () => { const s = KV.get('session'); await Auth.loginBio(s.uid); App.vs.login = {}; App.go('#/home'); App.render(); };

Routes.register = () => {
  const first = !Store.list('user').length;
  const fields = [
    { k: 'name', label: 'Имя и фамилия', req: true, ph: 'Как к вам обращаться' },
    { k: 'login', label: 'Логин', req: true, ph: 'Телефон или e-mail', cap: false },
    { k: 'pass', label: 'Пароль', type: 'password', req: true, ph: 'Не менее 8 символов', auto: 'new-password' },
    { k: 'pass2', label: 'Пароль ещё раз', type: 'password', req: true, auto: 'new-password' }
  ];
  if (!first) fields.push({ k: 'role', label: 'Желаемая роль', type: 'select', opts: [['seller', 'Продавец'], ['appraiser', 'Оценщик'], ['admin', 'Администратор']], hint: 'Окончательно роль назначит администратор' });
  return {
    bare: true,
    html: '<div class="auth">' + mast() + '<div class="auth-body"><div class="sec-head"><h2 class="h2">' + (first ? 'Учётная запись владельца' : 'Регистрация') + '</h2>' + (first ? '' : '<a href="#/login">Вход</a>') + '</div>' +
      (first ? '<p class="muted small">Первая учётная запись получает роль владельца и полный доступ. Остальных сотрудников вы подтвердите сами.</p>' : '') +
      '<form class="form" id="regForm" novalidate>' + formHtml(fields, {}) + '<button type="submit" class="btn pri block">' + (first ? 'Создать и войти' : 'Отправить заявку') + '</button></form></div></div>',
    after(root) {
      const f = $('#regForm', root);
      f.addEventListener('submit', async e => {
        e.preventDefault(); const v = readForm(f, fields); if (!v) return;
        if (v.pass !== v.pass2) { toast('Пароли не совпадают', true); return; }
        const btn = $('button[type=submit]', f); btn.disabled = true;
        try {
          const r = await Auth.register(v);
          if (first) {
            await Auth.enter(r.user);
            App.go('#/home', false, () => Sheet.open({ title: 'Код восстановления', html: '<p>Запишите этот код и храните отдельно от телефона. Только с ним можно восстановить пароль владельца.</p><div class="card hl" style="align-items:center"><span class="num" style="font-size:26px;letter-spacing:.08em" id="recCode">' + esc(r.code) + '</span></div><p class="muted small">Код показывается один раз.</p><button class="btn pri block" data-close>Я записал код</button>' }));
          } else { toast('Заявка отправлена. Дождитесь подтверждения администратора'); App.go('#/login'); }
        } catch (err) { fail(err); btn.disabled = false; }
      });
    }
  };
};

Routes.recover = () => {
  const fields = [
    { k: 'login', label: 'Логин владельца', req: true, cap: false },
    { k: 'code', label: 'Код восстановления', req: true, ph: 'XXXXX-XXXXX', cap: false },
    { k: 'pass', label: 'Новый пароль', type: 'password', req: true, ph: 'Не менее 8 символов', auto: 'new-password' }
  ];
  return {
    bare: true,
    html: '<div class="auth">' + mast() + '<div class="auth-body"><div class="sec-head"><h2 class="h2">Восстановление пароля</h2><a href="#/login">Вход</a></div>' +
      '<p class="muted small">Сотруднику пароль сбрасывает администратор в разделе «Пользователи». Владелец восстанавливает пароль кодом, выданным при регистрации.</p>' +
      '<form class="form" id="recForm" novalidate>' + formHtml(fields, {}) + '<button type="submit" class="btn pri block">Сменить пароль</button></form></div></div>',
    after(root) {
      const f = $('#recForm', root);
      f.addEventListener('submit', async e => {
        e.preventDefault(); const v = readForm(f, fields); if (!v) return;
        try { await Auth.recover(v.login, v.code, v.pass); toast('Пароль изменён. Войдите с новым паролем'); App.go('#/login'); } catch (err) { fail(err); }
      });
    }
  };
};

/* ---------- Главная ---------- */
const dealRow = d => {
  const m = DEAL[d.type]; const first = d.lines[0];
  const title = d.lines.length > 1 ? first.name + ' и ещё ' + (d.lines.length - 1) : (first ? first.name : m[0]);
  const amt = m[2] === 'in' ? '+' + fmtNum(d.total) : m[2] === 'out' ? '−' + fmtNum(d.total) : '';
  return row({ go: '#/deal/' + d.id, left: '<span class="code ' + m[2] + '">' + m[1] + '</span>', t: title, s: fmtShort(d.ts) + ' ' + fmtTime(d.ts) + ' · ' + m[0] + (d.clientId ? ' · ' + clientName(d.clientId) : ''), right: amt ? '<span class="num">' + amt + '</span>' : '' });
};
const noteRow = n => row({ go: n.go, left: '<span class="badge ' + (n.lvl >= 3 ? 'bad' : n.lvl === 2 ? 'warn' : '') + '">' + (n.lvl >= 3 ? 'срочно' : n.lvl === 2 ? 'важно' : 'инфо') + '</span>', t: n.t, s: n.s, right: n.inv ? '<span class="lbl">' + esc(n.inv) + '</span>' : '' });

Routes.home = () => {
  const shop = Shops.cur();
  if (!shop) return { title: Cfg.get().shopName, nav: 'home', html: empty('Вам пока не назначена ни одна точка. Обратитесь к администратору.') };
  const shift = Cash.shift(shop.id), t0 = dayStart();
  const today = Store.list('deal', d => d.shopId === shop.id && d.ts >= t0).sort(by(d => d.ts, -1));
  const bought = today.filter(d => d.type === 'purchase'), sold = today.filter(d => d.type === 'sale');
  const stock = Store.list('item', i => i.shopId === shop.id);
  const notes = notifications();
  const multi = Shops.allowed().length > 1;
  const hero = shift
    ? '<div class="hero"><div class="rowx between"><span class="lbl">В кассе, ₽ · смена № ' + shift.no + '</span>' + '<button class="btn sm" style="color:inherit;border-color:currentColor" data-act="go" data-to="#/cash">Касса</button></div><div class="big">' + fmtNum(Cash.balance(shift)) + '</div>' +
      '<div class="grid2"><div><div class="lbl">Скуплено · ' + sum(bought, d => d.lines.length) + ' шт.</div><div class="num">−' + fmtNum(sum(bought, d => d.total)) + '</div></div><div><div class="lbl">Продано · ' + sum(sold, d => d.lines.length) + ' шт.</div><div class="num accent">+' + fmtNum(sum(sold, d => d.total)) + '</div></div></div></div>'
    : '<div class="hero"><span class="lbl">Смена закрыта</span><div class="muted small">Чтобы оформлять скупку и продажи, откройте смену.</div><button class="btn pri" data-act="openShift">Открыть смену</button></div>';
  const qa = [];
  if (can('intake')) qa.push('<button class="qa pri" data-act="go" data-to="#/intake/purchase">' + icon('buy') + 'Скупка</button>');
  if (can('sale')) qa.push('<button class="qa' + (can('intake') ? '' : ' pri') + '" data-act="go" data-to="#/sale">' + icon('sell') + 'Продажа</button>');
  if (can('intake')) qa.push('<button class="qa" data-act="go" data-to="#/intake/commission">' + icon('hand') + 'Комиссия</button>');
  qa.push('<button class="qa" data-act="scanOpen">' + icon('scan') + 'Скан</button>');
  return {
    title: shop.name, sub: fmtDate(Date.now()) + ' · ' + ROLES[App.me.role].toLowerCase(), nav: 'home',
    actions: (multi ? '<button class="ibtn" data-act="pickShop" aria-label="Сменить точку">' + icon('shop') + '</button>' : '') + '<button class="ibtn" data-act="go" data-to="#/notes" aria-label="Уведомления: ' + notes.length + '">' + icon('bell') + (notes.length ? '<span class="dot">' + notes.length + '</span>' : '') + '</button>',
    html: hero + '<div class="grid4">' + qa.join('') + '</div>' +
      '<div class="cells"><div><span class="lbl">На витрине</span><span class="num">' + stock.filter(i => i.status === 'showcase').length + '</span></div><div><span class="lbl">На оценке</span><span class="num">' + stock.filter(i => i.status === 'appraisal').length + '</span></div><div><span class="lbl">В резерве</span><span class="num">' + stock.filter(i => i.status === 'reserved').length + '</span></div></div>' +
      (notes.length ? sec('Требуют внимания', '<div class="list">' + notes.slice(0, 4).map(noteRow).join('') + '</div>', '<a href="#/notes">Все · ' + notes.length + '</a>') : '') +
      sec('Журнал за сегодня', today.length ? '<div class="list">' + today.slice(0, 6).map(dealRow).join('') + '</div>' : empty('Сегодня операций ещё не было'), '<a href="#/deals">Весь журнал</a>')
  };
};
Act.openShift = () => {
  const shop = Shops.cur(), last = Cash.lastClosed(shop.id);
  formSheet({
    title: 'Открыть смену', submit: 'Открыть смену',
    intro: esc(shop.name) + (last ? ' · в прошлую смену в кассе осталось ' + money(last.closeCash) : ''),
    fields: [{ k: 'cash', label: 'Наличные в кассе на начало, ₽', type: 'money', keepZero: true }],
    values: { cash: last ? last.closeCash : 0 },
    async onSubmit(v) { await Cash.open(shop.id, v.cash); toast('Смена открыта'); App.refresh(); }
  });
};
Act.pickShop = async () => {
  const id = await pickSheet({ title: 'Точка', items: Shops.allowed().map(s => ({ id: s.id, t: s.name, s: s.address })) });
  if (id) { await Shops.set(id); App.refresh(); }
};
Act.scanOpen = async () => {
  const code = await Native.scan(); if (!code) return;
  const it = Items.byCode(code);
  if (it) App.go('#/item/' + it.id); else toast('Предмет с кодом «' + code + '» не найден', true);
};

Routes.notes = () => {
  const n = notifications();
  return { title: 'Уведомления', back: true, html: n.length ? '<div class="list">' + n.map(noteRow).join('') + '</div>' : empty('Всё в порядке — ничего не требует внимания') };
};

/* ---------- «Ещё» ---------- */
Routes.more = () => {
  const link = (go, ic, t, s) => row({ go, left: '<span class="thumb" style="width:44px;height:44px">' + icon(ic) + '</span>', t, s, right: icon('next', 'sm') });
  const work = [link('#/cash', 'cash', 'Касса и смены', 'Открытие, закрытие, движение денег')];
  if (can('manage')) work.push(link('#/payouts', 'hand', 'Выплаты комитентам', 'Проданные комиссионные предметы'));
  work.push(link('#/inventory', 'list', 'Инвентаризация', 'Сверка склада по биркам'));
  if (can('reports')) work.push(link('#/reports', 'chart', 'Отчёты', 'Выручка, наценка, склад, сотрудники'));
  const adm = [];
  if (can('admin')) adm.push(link('#/users', 'users', 'Пользователи', 'Роли, подтверждение, проценты'), link('#/shops', 'shop', 'Точки', 'Магазины и склады'), link('#/categories', 'tag', 'Категории', 'Справочник категорий'), link('#/metals', 'scale', 'Драгметаллы', 'Цены за грамм по пробам'), link('#/templates', 'doc', 'Шаблоны объявлений', 'Авито, Мешок, сайт'), link('#/settings', 'gear', 'Настройки и реквизиты', 'Сроки, скидки, данные для документов'), link('#/audit', 'history', 'Журнал действий', 'Кто и что делал'), link('#/backup', 'save', 'Резервная копия', 'Выгрузка и восстановление'), link('#/cloud', 'cloud', 'Облако', 'Синхронизация между устройствами'), link('#/ai', 'ai', 'ИИ-помощник', 'Описания и подсказка цены'));
  const me = [link('#/profile', 'user', App.me.name, ROLES[App.me.role] + ' · пароль, PIN-код, отпечаток'), link('#/theme', 'sun', 'Оформление', '«Кабинет», «Учётная книга» или по времени суток')];
  return {
    title: 'Ещё', nav: 'more',
    html: sec('Работа', '<div class="list">' + work.join('') + '</div>') + (adm.length ? sec('Управление', '<div class="list">' + adm.join('') + '</div>') : '') + sec('Профиль', '<div class="list">' + me.join('') + '</div>') +
      '<button class="btn dng block" data-act="logout">' + icon('out', 'sm') + 'Выйти</button><p class="muted small" style="text-align:center">' + esc(Cfg.get().shopName) + ' CRM · версия ' + APP_VERSION + '</p>'
  };
};
Act.logout = () => { audit('Выход из системы'); Store.flush(); Auth.logout(); };

Routes.profile = () => {
  const pin = Auth.hasPin(App.me.id), bio = KV.get('bio') === App.me.id;
  return {
    title: 'Профиль', back: true,
    html: kv([['Имя', App.me.name], ['Логин', App.me.login], ['Роль', ROLES[App.me.role]], ['Точки', App.me.shopIds && App.me.shopIds.length && !can('admin') ? App.me.shopIds.map(shopName).join(', ') : 'Все']]) +
      '<div class="sec"><button class="btn block" data-act="chPass">' + icon('key', 'sm') + 'Сменить пароль</button>' +
      '<button class="btn block" data-act="setPin">' + icon('lock', 'sm') + (pin ? 'Изменить или отключить PIN-код' : 'Включить вход по PIN-коду') + '</button>' +
      (Native.has ? '<button class="btn block" data-act="toggleBio">' + icon('shield', 'sm') + (bio ? 'Отключить вход по отпечатку' : 'Включить вход по отпечатку') + '</button>' : '') + '</div>' +
      '<div class="note">PIN-код и отпечаток действуют только на этом устройстве и только для последнего вошедшего пользователя. Для отпечатка сначала включите PIN-код.</div>'
  };
};
Act.chPass = () => formSheet({
  title: 'Смена пароля',
  fields: [{ k: 'old', label: 'Текущий пароль', type: 'password', req: true, auto: 'current-password' }, { k: 'p1', label: 'Новый пароль', type: 'password', req: true, ph: 'Не менее 8 символов', auto: 'new-password' }, { k: 'p2', label: 'Новый пароль ещё раз', type: 'password', req: true, auto: 'new-password' }],
  async onSubmit(v) { if (v.p1 !== v.p2) { toast('Пароли не совпадают', true); return false; } await Auth.changePass(v.old, v.p1); toast('Пароль изменён'); }
});
Act.setPin = () => formSheet({
  title: 'PIN-код', submit: 'Сохранить',
  intro: 'От 4 до 6 цифр. Оставьте пустым, чтобы отключить вход по PIN-коду.',
  fields: [{ k: 'pin', label: 'Новый PIN-код', type: 'pin', check: v => (v && !/^\d{4,6}$/.test(v) ? 'От 4 до 6 цифр' : '') }],
  async onSubmit(v) { await Auth.setPin(v.pin); if (!v.pin && KV.get('bio') === App.me.id) await KV.set('bio', null); toast(v.pin ? 'PIN-код сохранён' : 'Вход по PIN-коду отключён'); App.refresh(); }
});
Act.toggleBio = async () => {
  if (KV.get('bio') === App.me.id) { await KV.set('bio', null); toast('Вход по отпечатку отключён'); App.refresh(); return; }
  if (!Auth.hasPin(App.me.id)) { toast('Сначала включите PIN-код', true); return; }
  if (!(await Native.biometricAvailable())) { toast('На устройстве не настроен отпечаток или распознавание лица', true); return; }
  if (await Native.biometric('Подтвердите включение')) { await KV.set('bio', App.me.id); toast('Вход по отпечатку включён'); App.refresh(); }
};

Routes.theme = () => {
  const c = Theme.conf();
  const opt = (m, t, s) => '<button class="row tap" data-act="themeMode" data-m="' + m + '"><span class="grow"><span class="t">' + t + '</span><span class="s">' + s + '</span></span>' + (c.mode === m ? '<span class="badge on">выбрано</span>' : '') + '</button>';
  return {
    title: 'Оформление', back: true,
    html: '<div class="list">' + opt('time', 'По времени суток', 'Днём — «Учётная книга», вечером и ночью — «Кабинет»') + opt('system', 'Как в телефоне', 'Светлая тема телефона — «Учётная книга», тёмная — «Кабинет»') + opt('a', '«Кабинет»', 'Тёмно-зелёный с латунью, всегда') + opt('c', '«Учётная книга»', 'Чёрно-белый с оранжевым, всегда') + '</div>' +
      (c.mode === 'time' ? '<div class="card"><div class="lbl">Когда включать дневную тему</div><div class="grid2">' + fieldHtml({ k: 'day', label: 'День с', type: 'time' }, c) + fieldHtml({ k: 'night', label: 'Вечер с', type: 'time' }, c) + '</div></div>' : '') +
      '<div class="note">Сейчас показана тема: ' + (Theme.resolve() === 'a' ? '«Кабинет»' : '«Учётная книга»') + '. Настройка хранится на этом устройстве.</div>',
    after(root) {
      $$('input[type=time]', root).forEach(inp => inp.addEventListener('change', async () => { const conf = Theme.conf(); conf[inp.dataset.k] = inp.value || conf[inp.dataset.k]; await Theme.set(conf); App.refresh(); }));
    }
  };
};
Act.themeMode = async d => { const c = Theme.conf(); c.mode = d.m; await Theme.set(c); App.refresh(); };
