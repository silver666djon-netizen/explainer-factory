'use strict';
/* Патинъ CRM — ядро: утилиты, локальная база (IndexedDB), шифрование, мост к Android */

const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const esc = s => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = crypto.getRandomValues(new Uint8Array(1))[0] & 15; return (c === 'x' ? r : (r & 3) | 8).toString(16); }));
const DAY = 86400000;
const pad2 = n => String(n).padStart(2, '0');
const nf = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const num = v => { const n = parseFloat(String(v === null || v === undefined ? '' : v).replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? n : 0; };
const fmtNum = n => nf.format(Math.round((n || 0) * 100) / 100).replace(/\u00a0|\u202f/g, ' ');
const money = n => fmtNum(n) + ' ₽';
const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + fmtNum(Math.abs(n));
const fmtDate = ts => { if (!ts) return '—'; const d = new Date(ts); return pad2(d.getDate()) + '.' + pad2(d.getMonth() + 1) + '.' + d.getFullYear(); };
const fmtShort = ts => { const d = new Date(ts); return pad2(d.getDate()) + '.' + pad2(d.getMonth() + 1); };
const fmtTime = ts => { const d = new Date(ts); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); };
const fmtDT = ts => fmtDate(ts) + ' ' + fmtTime(ts);
const isoDate = ts => { const d = new Date(ts); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); };
const parseIso = s => { if (!s) return 0; const p = String(s).split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]).getTime(); };
const dayStart = ts => { const d = new Date(ts || Date.now()); d.setHours(0, 0, 0, 0); return d.getTime(); };
const plural = (n, a, b, c) => { const m10 = Math.abs(n) % 10, m100 = Math.abs(n) % 100; return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? b : c; };
const sum = (arr, f) => arr.reduce((a, x) => a + (f ? f(x) : x), 0);
const by = (f, dir) => (a, b) => { const x = f(a), y = f(b); return (x < y ? -1 : x > y ? 1 : 0) * (dir || 1); };
const clone = o => JSON.parse(JSON.stringify(o));

/* ---------- IndexedDB ---------- */
const IDB = {
  db: null,
  open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('patin-crm', 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('rec')) d.createObjectStore('rec', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('blob')) d.createObjectStore('blob', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
      };
      r.onsuccess = () => { IDB.db = r.result; res(); };
      r.onerror = () => rej(r.error);
    });
  },
  run(store, mode, fn) {
    return new Promise((res, rej) => {
      const t = IDB.db.transaction(store, mode);
      const rq = fn(t.objectStore(store));
      t.oncomplete = () => res(rq ? rq.result : undefined);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error || new Error('Запись в базу прервана'));
    });
  },
  all(store) { return IDB.run(store, 'readonly', s => s.getAll()); },
  get(store, k) { return IDB.run(store, 'readonly', s => s.get(k)); },
  put(store, v, k) { return IDB.run(store, 'readwrite', s => (k === undefined ? s.put(v) : s.put(v, k))); },
  del(store, k) { return IDB.run(store, 'readwrite', s => s.delete(k)); },
  clear(store) { return IDB.run(store, 'readwrite', s => s.clear()); },
  putMany(store, arr) { return IDB.run(store, 'readwrite', s => { arr.forEach(v => s.put(v)); }); }
};

/* ---------- Хранилище записей: всё в памяти, запись насквозь в IndexedDB ---------- */
const Store = {
  data: {}, pending: [],
  async load() {
    Store.data = {};
    (await IDB.all('rec')).forEach(r => Store.map(r.t).set(r.id, r));
  },
  map(t) { return Store.data[t] || (Store.data[t] = new Map()); },
  list(t, f) { const out = []; Store.map(t).forEach(r => { if (!r.deleted && (!f || f(r))) out.push(r); }); return out; },
  get(t, id) { const r = id ? Store.map(t).get(id) : null; return r && !r.deleted ? r : null; },
  save(t, obj) {
    const n = Date.now();
    if (!obj.id) obj.id = uid();
    obj.t = t;
    if (!obj.createdAt) obj.createdAt = n;
    obj.updatedAt = n;
    obj.dirty = 1; // ещё не отправлено в облако
    Store.map(t).set(obj.id, obj);
    Store.pending.push(IDB.put('rec', obj));
    return obj;
  },
  remove(t, id) { const r = Store.map(t).get(id); if (r) { r.deleted = true; Store.save(t, r); } },
  async flush() { const p = Store.pending; Store.pending = []; await Promise.all(p); },
  dirtyCount() { let n = 0; Object.keys(Store.data).forEach(t => Store.data[t].forEach(r => { if (r.dirty) n++; })); return n; }
};

/* Локальные настройки устройства (не уходят в облако и резервную копию) */
const KV = {
  cache: {},
  async load() { const keys = ['theme', 'session', 'pins', 'bio', 'aiKey', 'shop', 'lastBackup']; for (const k of keys) KV.cache[k] = await IDB.get('kv', k); },
  get(k, def) { const v = KV.cache[k]; return v === undefined ? def : v; },
  set(k, v) { KV.cache[k] = v; return IDB.put('kv', v, k); }
};

/* ---------- Шифрование ---------- */
const Crypt = {
  te: new TextEncoder(), td: new TextDecoder(),
  b64(buf) { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); },
  unb64(s) { const bin = atob(s); const b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return b; },
  rand(n) { return crypto.getRandomValues(new Uint8Array(n)); },
  async pbkdf(pass, salt, iter) {
    const k = await crypto.subtle.importKey('raw', Crypt.te.encode(pass), 'PBKDF2', false, ['deriveBits', 'deriveKey']);
    return { k, params: { name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' } };
  },
  async hashPass(pass, saltB64, iter) {
    iter = iter || 150000;
    const salt = saltB64 ? Crypt.unb64(saltB64) : Crypt.rand(16);
    const { k, params } = await Crypt.pbkdf(pass, salt, iter);
    const bits = await crypto.subtle.deriveBits(params, k, 256);
    return { hash: Crypt.b64(bits), salt: Crypt.b64(salt), iter };
  },
  async verify(pass, rec) { if (!rec || !rec.hash) return false; const h = await Crypt.hashPass(pass, rec.salt, rec.iter); return h.hash === rec.hash; },
  /* Ключ устройства: неизвлекаемый AES-ключ, им шифруются паспортные данные */
  async deviceKey() {
    if (Crypt._dk) return Crypt._dk;
    let k = await IDB.get('kv', 'deviceKey');
    if (!k) { k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); await IDB.put('kv', k, 'deviceKey'); }
    return (Crypt._dk = k);
  },
  async encJson(obj, key) {
    key = key || await Crypt.deviceKey();
    const iv = Crypt.rand(12);
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, Crypt.te.encode(JSON.stringify(obj)));
    return { iv: Crypt.b64(iv), ct: Crypt.b64(ct) };
  },
  async decJson(p, key) {
    key = key || await Crypt.deviceKey();
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: Crypt.unb64(p.iv) }, key, Crypt.unb64(p.ct));
    return JSON.parse(Crypt.td.decode(pt));
  },
  async passKey(pass, salt) {
    const { k, params } = await Crypt.pbkdf(pass, salt, 200000);
    return crypto.subtle.deriveKey(params, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
};

/* ---------- Фото: уменьшаем и храним отдельно от записей ---------- */
const Photos = {
  urls: {},
  load(file) {
    return new Promise((res, rej) => {
      const img = new Image();
      const u = URL.createObjectURL(file);
      img.onload = () => { URL.revokeObjectURL(u); res(img); };
      img.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Не удалось прочитать изображение')); };
      img.src = u;
    });
  },
  draw(img, max, q) {
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', q);
  },
  /* возвращает {id, thumb}; полное фото уходит в хранилище blob */
  async add(file) {
    const img = await Photos.load(file);
    const id = uid();
    const full = Photos.draw(img, 1400, 0.82);
    await IDB.put('blob', { id, data: full });
    return { id, thumb: Photos.draw(img, 200, 0.7) };
  },
  async data(id) { const b = await IDB.get('blob', id); return b ? b.data : null; },
  remove(id) { return IDB.del('blob', id); }
};

/* ---------- Мост к Android-оболочке (в браузере работают запасные варианты) ---------- */
const Native = {
  has: typeof window.PatinNative !== 'undefined',
  cbs: {}, seq: 0,
  call(method) {
    const args = Array.prototype.slice.call(arguments, 1);
    return new Promise(res => {
      const id = 'cb' + (++Native.seq), n = window.PatinNative; Native.cbs[id] = res;
      /* методы оболочки вызываются напрямую у объекта: так требует мост WebView */
      if (args.length === 0) n[method](id); else if (args.length === 1) n[method](id, args[0]); else n[method](id, args[0], args[1]);
    });
  },
  resolve(id, val) { const f = Native.cbs[id]; if (f) { delete Native.cbs[id]; f(val); } },
  /* тёмная тема телефона: оболочка сообщает сама, в браузере — медиа-запрос */
  sysDark: null, onSysDark: null,
  systemDark() {
    if (Native.sysDark === null && Native.has && window.PatinNative.isSystemDark) Native.sysDark = !!window.PatinNative.isSystemDark();
    return Native.sysDark === null ? window.matchMedia('(prefers-color-scheme: dark)').matches : Native.sysDark;
  },
  setSystemDark(v) { Native.sysDark = !!v; if (Native.onSysDark) Native.onSysDark(); },
  onBack: null,
  back() { return Native.onBack ? Native.onBack() : false; },
  async scan() {
    if (Native.has) return Native.call('scan');
    return window.prompt('Код с бирки (в приложении откроется сканер камеры)') || '';
  },
  async biometricAvailable() { return Native.has ? !!(await Native.call('biometricAvailable')) : false; },
  async biometric(title) { return Native.has ? !!(await Native.call('biometric', title || 'Вход в Патинъ')) : false; },
  /* сохранить текстовый файл (CSV, резервная копия) */
  async saveFile(name, mime, text) {
    if (Native.has) {
      /* большие файлы (копия с фото) передаются в оболочку частями */
      const bytes = Crypt.te.encode(text);
      const token = await Native.call('fileBegin', name, mime);
      if (!token) return '';
      const step = 180000; // кратно трём: куски base64 склеиваются без дополнения
      for (let i = 0; i < bytes.length; i += step) window.PatinNative.fileChunk(token, Crypt.b64(bytes.subarray(i, i + step)));
      return Native.call('fileEnd', token);
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: mime }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return 'ok';
  },
  share(text, title) {
    if (Native.has) { window.PatinNative.share(title || '', text); return; }
    if (navigator.share) navigator.share({ title: title || '', text }).catch(() => {});
  },
  async copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) {
      const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (e2) { ok = false; } ta.remove(); return ok;
    }
  },
  print(title, html) {
    const page = '<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>' + esc(title) + '</title><style>' + Native.printCss + '</style></head><body>' + html + '</body></html>';
    if (Native.has) { window.PatinNative.print(title, page); return; }
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    document.body.appendChild(f);
    f.contentDocument.open(); f.contentDocument.write(page); f.contentDocument.close();
    setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { /* печать недоступна */ } setTimeout(() => f.remove(), 60000); }, 300);
  },
  printCss: 'body{font-family:Georgia,"Times New Roman",serif;font-size:12pt;line-height:1.4;color:#000;margin:14mm}h1{font-size:15pt;text-align:center;margin:0 0 4mm}h2{font-size:12pt;margin:5mm 0 2mm}p{margin:0 0 2.5mm;text-align:justify}table{width:100%;border-collapse:collapse;margin:3mm 0}td,th{border:1px solid #000;padding:1.5mm 2mm;text-align:left;vertical-align:top;font-size:11pt}th{font-weight:bold}.r{text-align:right}.c{text-align:center}.sign{display:flex;justify-content:space-between;gap:10mm;margin-top:10mm}.sign div{flex:1}.line{border-bottom:1px solid #000;height:8mm;margin-bottom:1mm}.small{font-size:9.5pt}.tags{display:flex;flex-wrap:wrap;gap:3mm}.tag{width:58mm;border:1px solid #000;padding:2.5mm;page-break-inside:avoid;font-family:Arial,sans-serif}.tag .n{font-size:10pt;font-weight:bold;line-height:1.2;height:2.4em;overflow:hidden}.tag .p{font-size:15pt;font-weight:bold;margin:1mm 0}.tag .m{font-size:7.5pt}.tag svg{width:100%;height:11mm}@page{margin:0}'
};
window.PatinBridge = Native;
