'use strict';
/* Патинъ CRM — интерфейс: значки, темы, маршруты, оболочка, листы, формы */

const ICONS = {
  home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  box: '<path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/>',
  swap: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.500 20c.5-3.500 3-5.500 6.500-5.500s6 2 6.500 5.500M16 4.800a3.500 3.500 0 0 1 0 6.400M18.500 14.800c1.800.8 2.800 2.600 3 5.200"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.6-4 3.600-6 8-6s7.400 2 8 6"/>',
  more: '<circle cx="5" cy="12" r="1.300"/><circle cx="12" cy="12" r="1.300"/><circle cx="19" cy="12" r="1.300"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  scan: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16zM13.500 6.500l4 4"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/>',
  buy: '<path d="M12 4v12M7 11l5 5 5-5M5 20h14"/>',
  sell: '<path d="M12 20V8M7 13l5-5 5 5M5 4h14"/>',
  search: '<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>',
  print: '<path d="M7 8V3h10v5M7 17H4v-7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7h-3M7 14h10v7H7z"/>',
  lock: '<path d="M7 11V8a5 5 0 0 1 10 0v3"/><rect x="4.500" y="11" width="15" height="10" rx="2"/><path d="M12 15v2.500"/>',
  cash: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.500"/><path d="M6.500 9.500v5M17.500 9.500v5"/>',
  chart: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.500M12 18.500V21M3 12h2.500M18.500 12H21M5.600 5.600l1.800 1.800M16.600 16.600l1.800 1.800M5.600 18.400l1.800-1.800M16.600 7.400l1.800-1.800"/>',
  tag: '<path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z"/><circle cx="8" cy="8" r="1.500"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.500"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
  clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>',
  shop: '<path d="M4 9l1.500-5h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6"/>',
  doc: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>',
  share: '<circle cx="6" cy="12" r="2.500"/><circle cx="17" cy="6" r="2.500"/><circle cx="17" cy="18" r="2.500"/><path d="M8.200 10.800l6.600-3.600M8.200 13.200l6.600 3.600"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  ai: '<path d="M12 3l1.800 5.200L19 10l-5.200 1.800L12 17l-1.800-5.200L5 10l5.200-1.800zM19 16l.8 2.200L22 19l-2.200.8L19 22l-.8-2.200L16 19l2.200-.8z"/>',
  shield: '<path d="M12 3l8 3v6c0 4.500-3.200 8-8 9-4.800-1-8-4.500-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  scale: '<path d="M12 4v16M6 20h12M5 7h14M5 7l-2.500 6a3 3 0 0 0 5 0zM19 7l-2.500 6a3 3 0 0 0 5 0z"/>',
  percent: '<path d="M6 18L18 6"/><circle cx="7.500" cy="7.500" r="2.500"/><circle cx="16.500" cy="16.500" r="2.500"/>',
  cloud: '<path d="M7 18a4 4 0 0 1-.5-8 5.500 5.500 0 0 1 10.600 1.200A3.500 3.500 0 0 1 17 18z"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3M14 9l2 2"/>',
  move: '<path d="M4 7h11M12 4l3 3-3 3M20 17H9M12 14l-3 3 3 3"/>',
  hand: '<path d="M3 15l4-1 5 2h4a2 2 0 0 0 0-4h-3M3 20l4-1 6 2 8-5a2 2 0 0 0-2.500-2.500L16 15M3 13v8"/><circle cx="16" cy="6" r="3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.500V5M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300L7 7M17 17l1.700 1.700M5.300 18.700L7 17M17 7l1.700-1.700"/>',
  out: '<path d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5M15 8l4 4-4 4M19 12H9"/>',
  save: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  history: '<path d="M4 12a8 8 0 1 0 2.500-5.800M4 4v4h4M12 8v4l3 2"/>'
};
const icon = (n, cls) => '<svg class="ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[n] || '') + '</svg>';

/* ---------- Темы ---------- */
const Theme = {
  conf() { return Object.assign({ mode: 'time', day: '07:00', night: '19:00' }, KV.get('theme', {})); },
  resolve() {
    const c = Theme.conf();
    if (c.mode === 'a' || c.mode === 'c') return c.mode;
    if (c.mode === 'system') return Native.systemDark() ? 'a' : 'c';
    const d = new Date(), m = d.getHours() * 60 + d.getMinutes();
    const toMin = s => { const p = String(s || '').split(':'); return (+p[0] || 0) * 60 + (+p[1] || 0); };
    const a = toMin(c.day), b = toMin(c.night);
    const isDay = a <= b ? (m >= a && m < b) : (m >= a || m < b);
    return isDay ? 'c' : 'a';
  },
  apply(force) {
    const t = Theme.resolve();
    if (force !== true && document.documentElement.dataset.theme === t) return;
    document.documentElement.dataset.theme = t;
    const color = t === 'a' ? '#12201A' : '#111111';
    const meta = $('meta[name="theme-color"]'); if (meta) meta.content = color;
    if (Native.has && window.PatinNative.setBars) window.PatinNative.setBars(color, t === 'a' ? '#0E1A15' : '#FFFFFF', t === 'a');
  },
  async set(conf) { await KV.set('theme', conf); Theme.apply(); },
  start() {
    Theme.apply(true);
    setInterval(() => Theme.apply(), 30000);
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    if (mq.addEventListener) mq.addEventListener('change', () => Theme.apply());
    Native.onSysDark = () => Theme.apply();
  }
};

/* ---------- Сообщения и диалоги ---------- */
let toastTimer = 0;
function toast(msg, bad) {
  const old = $('.toast'); if (old) old.remove();
  const el = document.createElement('div');
  el.className = 'toast' + (bad ? ' bad' : ''); el.setAttribute('role', 'status'); el.textContent = msg;
  $('#app').appendChild(el);
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.remove(), bad ? 4200 : 2600);
}
const fail = e => { console.error(e); toast(e && e.message ? e.message : String(e), true); };

const Sheet = {
  stack: [],
  open(o) {
    const ov = document.createElement('div');
    ov.className = 'overlay';
    ov.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-label="' + esc(o.title) + '"><div class="sheet-head"><div class="h2">' + esc(o.title) + '</div><button class="ibtn" data-close aria-label="Закрыть">' + icon('x') + '</button></div><div class="sheet-body">' + o.html + '</div></div>';
    ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('[data-close]')) Sheet.close(ov, o); });
    $('#app').appendChild(ov);
    Sheet.stack.push({ ov, o });
    if (o.mount) o.mount($('.sheet-body', ov), ov);
    return ov;
  },
  close(ov, o) {
    const i = ov ? Sheet.stack.findIndex(s => s.ov === ov) : Sheet.stack.length - 1;
    if (i < 0) return false;
    const s = Sheet.stack.splice(i, 1)[0];
    s.ov.remove();
    if (s.o.onClose) s.o.onClose();
    return true;
  },
  closeAll() { while (Sheet.stack.length) Sheet.close(); }
};

function confirmDlg(text, okLabel, danger) {
  return new Promise(res => {
    let done = false;
    Sheet.open({
      title: 'Подтверждение',
      html: '<p>' + esc(text) + '</p><div class="btns"><button class="btn quiet" data-no>Отмена</button><button class="btn ' + (danger ? 'dng' : 'pri') + '" data-yes>' + esc(okLabel || 'Да') + '</button></div>',
      mount(body, ov) {
        $('[data-yes]', body).onclick = () => { done = true; Sheet.close(ov); res(true); };
        $('[data-no]', body).onclick = () => { done = true; Sheet.close(ov); res(false); };
      },
      onClose() { if (!done) res(false); }
    });
  });
}

/* ---------- Формы по описанию полей ---------- */
/* поле: {k, label, type, req, opts:[[v,label]], ph, hint, list:[..], rows, half} */
function fieldHtml(f, vals) {
  let v = vals && vals[f.k] !== undefined && vals[f.k] !== null ? vals[f.k] : (f.def !== undefined ? f.def : '');
  const id = 'f_' + f.k;
  const req = f.req ? ' <span class="req">*</span>' : '';
  const common = ' id="' + id + '" data-k="' + f.k + '"' + (f.ph ? ' placeholder="' + esc(f.ph) + '"' : '');
  let inp;
  if (f.type === 'select') {
    inp = '<select class="inp"' + common + '>' + (f.empty !== undefined ? '<option value="">' + esc(f.empty) + '</option>' : '') + f.opts.map(o => '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(v) ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select>';
  } else if (f.type === 'textarea') {
    inp = '<textarea class="inp" rows="' + (f.rows || 3) + '"' + common + '>' + esc(v) + '</textarea>';
  } else if (f.type === 'checkbox') {
    return '<label class="check"><input type="checkbox" data-k="' + f.k + '"' + (v ? ' checked' : '') + '>' + esc(f.label) + '</label>';
  } else if (f.type === 'static') {
    return '<div class="field"><span class="lbl">' + esc(f.label) + '</span><div>' + (f.html || esc(v)) + '</div></div>';
  } else {
    let type = 'text', extra = '';
    if (f.type === 'money' || f.type === 'number') { extra = ' inputmode="decimal" autocomplete="off"'; if (v === 0 && !f.keepZero) v = ''; }
    else if (f.type === 'date') { type = 'date'; v = v ? isoDate(v) : ''; }
    else if (f.type === 'time') type = 'time';
    else if (f.type === 'password') { type = 'password'; extra = ' autocomplete="' + (f.auto || 'off') + '"'; }
    else if (f.type === 'tel') { type = 'tel'; extra = ' inputmode="tel"'; }
    else if (f.type === 'pin') { type = 'password'; extra = ' inputmode="numeric" maxlength="6" autocomplete="off"'; }
    if (f.list) extra += ' list="' + id + '_l"';
    if (f.cap === false) extra += ' autocapitalize="off" autocorrect="off" spellcheck="false"';
    inp = '<input class="inp" type="' + type + '"' + common + extra + ' value="' + esc(v) + '">' + (f.list ? '<datalist id="' + id + '_l">' + f.list.map(x => '<option value="' + esc(x) + '">').join('') + '</datalist>' : '');
  }
  return '<div class="field" data-f="' + f.k + '"><label for="' + id + '">' + esc(f.label) + req + '</label>' + inp + (f.hint ? '<span class="hint">' + esc(f.hint) + '</span>' : '') + '</div>';
}
function formHtml(fields, vals) {
  let out = '', i = 0;
  while (i < fields.length) {
    const f = fields[i];
    if (f.half && fields[i + 1] && fields[i + 1].half) { out += '<div class="grid2">' + fieldHtml(f, vals) + fieldHtml(fields[i + 1], vals) + '</div>'; i += 2; }
    else { out += fieldHtml(f, vals); i++; }
  }
  return out;
}
function readForm(root, fields) {
  const vals = {}; let ok = true;
  $$('.field.bad', root).forEach(el => { el.classList.remove('bad'); const e = $('.err', el); if (e) e.remove(); });
  fields.forEach(f => {
    if (f.type === 'static') return;
    const el = $('[data-k="' + f.k + '"]', root); if (!el) return;
    let v;
    if (f.type === 'checkbox') v = el.checked;
    else if (f.type === 'money' || f.type === 'number') v = el.value.trim() === '' ? (f.req ? NaN : 0) : num(el.value);
    else if (f.type === 'date') v = el.value ? parseIso(el.value) : 0;
    else v = el.value.trim();
    let err = '';
    if (f.req && (v === '' || v === 0 && f.type === 'date' || (typeof v === 'number' && isNaN(v)))) err = 'Заполните поле';
    else if ((f.type === 'money' || f.type === 'number') && v < 0) err = 'Не может быть меньше нуля';
    else if (f.check) err = f.check(v) || '';
    if (err) {
      ok = false;
      const wrap = el.closest('.field');
      if (wrap) { wrap.classList.add('bad'); const s = document.createElement('span'); s.className = 'err'; s.textContent = err; wrap.appendChild(s); }
    }
    vals[f.k] = typeof v === 'number' && isNaN(v) ? 0 : v;
  });
  if (!ok) { const b = $('.field.bad .inp', root); if (b) b.focus(); }
  return ok ? vals : null;
}
/* Лист с формой. onSubmit(vals) может вернуть false, чтобы оставить лист открытым */
function formSheet(o) {
  const html = (o.intro ? '<p class="muted small">' + o.intro + '</p>' : '') + '<form class="form" novalidate>' + formHtml(o.fields, o.values || {}) + (o.extra || '') +
    '<div class="btns">' + (o.danger ? '<button type="button" class="btn dng" data-danger>' + esc(o.danger.label) + '</button>' : '') + '<button type="submit" class="btn pri">' + esc(o.submit || 'Сохранить') + '</button></div></form>';
  return Sheet.open({
    title: o.title, html,
    mount(body, ov) {
      const form = $('form', body);
      let busy = false;
      form.addEventListener('submit', async e => {
        e.preventDefault(); if (busy) return;
        const vals = readForm(form, o.fields); if (!vals) return;
        busy = true;
        try { const r = await o.onSubmit(vals, form); if (r !== false) Sheet.close(ov); } catch (err) { fail(err); }
        busy = false;
      });
      if (o.danger) $('[data-danger]', body).onclick = async () => { try { const r = await o.danger.fn(); if (r !== false) Sheet.close(ov); } catch (err) { fail(err); } };
      if (o.mount) o.mount(body, ov);
    }
  });
}
/* Лист выбора из списка с поиском; items: [{id, t, s, right}] */
function pickSheet(o) {
  return new Promise(res => {
    let done = false;
    const draw = q => {
      const ql = (q || '').toLowerCase();
      const arr = o.items.filter(x => !ql || (x.t + ' ' + (x.s || '') + ' ' + (x.k || '')).toLowerCase().indexOf(ql) >= 0).slice(0, 60);
      return arr.length ? arr.map(x => '<button class="row tap" data-id="' + esc(x.id) + '"><span class="grow"><span class="t">' + esc(x.t) + '</span>' + (x.s ? '<span class="s">' + esc(x.s) + '</span>' : '') + '</span>' + (x.right ? '<span class="num">' + esc(x.right) + '</span>' : '') + '</button>').join('') : '<div class="empty">Ничего не найдено</div>';
    };
    Sheet.open({
      title: o.title,
      html: '<div class="search"><input class="inp" type="search" placeholder="' + esc(o.ph || 'Поиск') + '" aria-label="Поиск"></div>' + (o.create ? '<button class="btn block" data-create>' + icon('plus', 'sm') + esc(o.create) + '</button>' : '') + '<div class="list" data-list>' + draw('') + '</div>',
      mount(body, ov) {
        const list = $('[data-list]', body);
        $('input', body).addEventListener('input', e => { list.innerHTML = draw(e.target.value); });
        list.addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) { done = true; Sheet.close(ov); res(b.dataset.id); } });
        if (o.create) $('[data-create]', body).onclick = () => { done = true; Sheet.close(ov); res('__new__'); };
      },
      onClose() { if (!done) res(null); }
    });
  });
}

/* ---------- Маршруты и оболочка ---------- */
const Routes = {}, Act = {};
const NAV = [['home', 'Главная', 'home'], ['items', 'Склад', 'box'], ['deals', 'Сделки', 'swap'], ['clients', 'Клиенты', 'users'], ['more', 'Ещё', 'more']];
const App = {
  me: null, vs: {}, cur: '', lastActive: Date.now(),
  parse() { const h = location.hash.replace(/^#\/?/, ''); const p = h.split('/').filter(Boolean).map(decodeURIComponent); return { name: p[0] || 'home', args: p.slice(1) }; },
  /* then — что сделать после перехода (например, открыть лист: при смене экрана листы закрываются) */
  go(hash, replace, then) {
    if (location.hash === hash) { App.render(); if (then) then(); return; }
    App.then = then || null;
    if (replace) location.replace(hash); else location.hash = hash;
  },
  back() { if (Sheet.stack.length) { Sheet.close(); return true; } const r = App.parse(); if (App.me && r.name !== 'home') { history.back(); return true; } return false; },
  state(name, def) { return App.vs[name] || (App.vs[name] = def || {}); },
  refresh() { App.render(true); },
  render(keepScroll) {
    const root = $('#app');
    const r = App.parse();
    const publicRoutes = ['login', 'register', 'recover'];
    if (!App.me && publicRoutes.indexOf(r.name) < 0) { r.name = 'login'; r.args = []; }
    if (App.me && publicRoutes.indexOf(r.name) >= 0) { r.name = 'home'; r.args = []; }
    const fn = Routes[r.name] || Routes.home;
    let v;
    try { v = fn.apply(null, r.args) || {}; } catch (e) { console.error(e); v = { title: 'Ошибка', back: true, html: '<div class="empty">Не удалось открыть экран: ' + esc(e.message) + '</div>' }; }
    const key = r.name + '/' + r.args.join('/');
    const prevMain = $('.main', root);
    const scroll = keepScroll && App.cur === key && prevMain ? prevMain.scrollTop : 0;
    const toasts = $$('.toast', root), sheets = Sheet.stack.map(s => s.ov);
    App.cur = key;
    if (v.bare) root.innerHTML = v.html;
    else {
      root.innerHTML = '<header class="head">' + (v.back ? '<button class="ibtn" data-act="back" aria-label="Назад">' + icon('back') + '</button>' : '') +
        '<h1>' + esc(v.title || '') + (v.sub ? '<span class="sub">' + esc(v.sub) + '</span>' : '') + '</h1>' + (v.actions || '') + '</header>' +
        '<main class="main">' + v.html + '</main>' +
        (v.nav ? '<nav class="nav" aria-label="Разделы">' + NAV.map(n => '<a href="#/' + n[0] + '"' + (v.nav === n[0] ? ' class="on" aria-current="page"' : '') + '>' + icon(n[2]) + n[1] + '</a>').join('') + '</nav>' : '');
    }
    sheets.concat(toasts).forEach(el => root.appendChild(el));
    const main = $('.main', root);
    if (main && scroll) main.scrollTop = scroll;
    if (v.after) { try { v.after(main || root); } catch (e) { console.error(e); } }
  }
};
Act.back = () => { history.back(); };
Act.go = d => App.go(d.to);

document.addEventListener('click', e => {
  App.lastActive = Date.now();
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const f = Act[el.dataset.act];
  if (!f) return;
  e.preventDefault();
  try { const p = f(el.dataset, el, e); if (p && p.catch) p.catch(fail); } catch (err) { fail(err); }
});
document.addEventListener('keydown', () => { App.lastActive = Date.now(); });
window.addEventListener('hashchange', () => { Sheet.closeAll(); App.render(); const f = App.then; App.then = null; if (f) f(); });
Native.onBack = () => App.back();

/* мелкие помощники разметки */
const row = (o) => '<' + (o.go || o.act ? 'button' : 'div') + ' class="row' + (o.go || o.act ? ' tap' : '') + '"' + (o.go ? ' data-act="go" data-to="' + esc(o.go) + '"' : '') + (o.act ? ' data-act="' + o.act + '"' + (o.data || '') : '') + '>' + (o.left || '') + '<span class="grow"><span class="t">' + esc(o.t) + '</span>' + (o.s ? '<span class="s">' + esc(o.s) + '</span>' : '') + '</span>' + (o.right || '') + '</' + (o.go || o.act ? 'button' : 'div') + '>';
const kv = pairs => '<div class="kv">' + pairs.filter(p => p && p[1] !== '' && p[1] !== null && p[1] !== undefined).map(p => '<div><span>' + esc(p[0]) + '</span><span>' + (p[2] ? p[1] : esc(p[1])) + '</span></div>').join('') + '</div>';
const sec = (title, body, right) => '<section class="sec"><div class="sec-head"><h2 class="h2">' + esc(title) + '</h2>' + (right || '') + '</div>' + body + '</section>';
const empty = (text, btn) => '<div class="empty"><span>' + esc(text) + '</span>' + (btn || '') + '</div>';
