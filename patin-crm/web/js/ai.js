'use strict';
/* Патинъ CRM — ИИ-помощник (Claude): описание предмета по фото, подсказка цены, правка объявления.
   Работает только если в настройках указан ключ API. Ключ хранится на устройстве и никуда, кроме api.anthropic.com, не передаётся. */

const AI_MODELS = [['claude-opus-5-5', 'Claude Opus 5.5 — точнее'], ['claude-sonnet-5-5', 'Claude Sonnet 5.5 — быстрее и дешевле'], ['claude-haiku-5-5', 'Claude Haiku 5.5 — самый быстрый и дешёвый']];
const AI_SYSTEM = 'Ты помогаешь сотруднику антикварно-винтажного магазина «{магазин}» в России вести учёт предметов. Отвечай по-русски, по делу, без вступлений. ' +
  'Ты видишь только фотографии и краткие сведения из карточки, предмет в руках не держал: атрибуцию, датировку и подлинность формулируй как предположение, а то, чего не видно, не выдумывай — оставляй поле пустым. ' +
  'Клейма и подписи указывай только те, что различимы на фото.';

const AI = {
  client: null, clientKey: '', loading: null,
  ready() { return !!KV.get('aiKey'); },
  model() { const m = (Cfg.get().ai || {}).model; return AI_MODELS.some(x => x[0] === m) ? m : AI_MODELS[0][0]; },
  /* библиотека Anthropic подгружается при первом обращении, чтобы не замедлять запуск */
  load() {
    if (window.Anthropic) return Promise.resolve();
    if (!AI.loading) AI.loading = new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = 'vendor/anthropic-sdk.min.js';
      s.onload = () => res(); s.onerror = () => { AI.loading = null; rej(new Error('Не удалось загрузить модуль ИИ')); };
      document.head.appendChild(s);
    });
    return AI.loading;
  },
  async api() {
    const key = KV.get('aiKey');
    if (!key) throw new Error('ИИ-помощник не подключён. Укажите ключ в разделе «Ещё → ИИ-помощник»');
    await AI.load();
    if (!AI.client || AI.clientKey !== key) {
      /* запросы идут прямо с устройства: своего сервера у приложения нет, ключ вводит владелец */
      AI.client = new window.Anthropic({ apiKey: key, dangerouslyAllowBrowser: true, timeout: 180000 });
      AI.clientKey = key;
    }
    return AI.client;
  },
  explain(e) {
    const A = window.Anthropic;
    if (!A || !(e instanceof A.APIError)) return e;
    if (e instanceof A.AuthenticationError) return new Error('Ключ API не принят. Проверьте его в разделе «ИИ-помощник»');
    if (e instanceof A.PermissionDeniedError) return new Error('Доступ к ИИ запрещён для этого ключа или региона');
    if (e instanceof A.RateLimitError) return new Error('Слишком много запросов к ИИ. Повторите через минуту');
    if (e instanceof A.APIConnectionTimeoutError) return new Error('ИИ не ответил вовремя. Повторите попытку');
    if (e instanceof A.APIConnectionError) return new Error('Нет связи с сервером ИИ. Проверьте интернет');
    if (e instanceof A.InternalServerError) return new Error('Сервер ИИ временно недоступен. Повторите позже');
    return new Error('Ошибка ИИ' + (e.status ? ' (' + e.status + ')' : '') + ': ' + e.message);
  },
  /* Один запрос. schema — если нужен ответ строго по форме (JSON). Возвращает объект или текст. */
  async ask(content, schema, effort) {
    const client = await AI.api(), A = window.Anthropic;
    const base = {
      model: AI.model(), max_tokens: 16000,
      system: AI_SYSTEM.replace('{магазин}', Cfg.get().shopName),
      messages: [{ role: 'user', content }],
      output_config: Object.assign({ effort: effort || 'medium' }, schema ? { format: window.AnthropicHelpers.betaJSONSchemaOutputFormat(schema) } : {})
    };
    /* если модель отклонит запрос по правилам безопасности, сервер сам повторит его на запасной модели */
    const withFallback = Object.assign({ betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }, base);
    const run = p => (schema ? client.beta.messages.parse(p) : client.beta.messages.create(p));
    let msg;
    try {
      try { msg = await run(withFallback); }
      catch (e) { if (e instanceof A.BadRequestError) msg = await run(base); else throw e; }
    } catch (e) { throw AI.explain(e); }
    if (msg.stop_reason === 'refusal') throw new Error('ИИ отклонил этот запрос');
    if (msg.stop_reason === 'max_tokens') throw new Error('Ответ ИИ оказался слишком длинным. Повторите попытку');
    if (schema) { if (!msg.parsed_output) throw new Error('ИИ вернул ответ не по форме. Повторите попытку'); return msg.parsed_output; }
    return msg.content.filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
  },
  /* до трёх фотографий предмета в полном размере */
  async photos(item) {
    const out = [];
    for (const p of (item.photos || []).slice(0, 3)) {
      const d = await Photos.data(p.id) || p.thumb, m = /^data:(image\/[a-z+]+);base64,(.+)$/.exec(d || '');
      if (m) out.push({ type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } });
    }
    return out;
  },
  card(i) {
    return [['Название', i.name], ['Категория', catName(i.categoryId)], ['Период', i.period], ['Материал', i.material], ['Состояние', i.condition], ['Клейма и подписи', i.marks], ['Драгметалл', Items.metalLabel(i)], ['Описание', i.description],
      ['Экспертиза', (i.expertise || []).map(x => VERDICT[x.verdict] + (x.text ? ' (' + x.text + ')' : '')).join('; ')], ['Провенанс', (i.provenance || []).map(x => x.owner + (x.period ? ', ' + x.period : '')).join('; ')]]
      .filter(p => p[1]).map(p => p[0] + ': ' + p[1]).join('\n');
  },
  async describe(item) {
    const imgs = await AI.photos(item);
    if (!imgs.length) throw new Error('Сначала добавьте хотя бы одно фото предмета');
    const str = d => ({ type: 'string', description: d });
    return AI.ask(imgs.concat([{ type: 'text', text: 'Составь карточку предмета по фотографиям. Что уже записано в карточке:\n' + (AI.card(item) || '(пусто)') + '\n\nНазвание — короткое, как на ценнике. Описание — 3–6 предложений для покупателя: что это, особенности, сохранность; без рекламных штампов.' }]), {
      type: 'object', additionalProperties: false, required: ['name', 'period', 'material', 'condition', 'marks', 'description'],
      properties: { name: str('Название, до 70 знаков'), period: str('Период или дата, например «Начало XX века»; пусто, если неясно'), material: str('Материал'), condition: { type: 'string', enum: CONDITIONS.concat(['']) }, marks: str('Различимые клейма и подписи; пусто, если не видно'), description: str('Описание для покупателя') }
    });
  },
  async price(item) {
    const imgs = await AI.photos(item), mv = Items.metalValue(item);
    return AI.ask(imgs.concat([{ type: 'text', text: 'Подскажи ориентир розничной цены в рублях для антикварного магазина в России.\n' + AI.card(item) + (mv ? '\nСтоимость металла по цене лома: ' + Math.round(mv) + ' руб.' : '') + '\n\nУ тебя нет доступа к текущим объявлениям и аукционам — опирайся на общие знания о рынке и прямо скажи, от чего цена зависит сильнее всего и что стоит проверить. Если данных мало для оценки, дай широкую вилку и скажи об этом.' }]), {
      type: 'object', additionalProperties: false, required: ['low', 'high', 'recommended', 'reasoning', 'check'],
      properties: { low: { type: 'integer', description: 'Нижняя граница, руб.' }, high: { type: 'integer', description: 'Верхняя граница, руб.' }, recommended: { type: 'integer', description: 'Цена на ценник, руб.' }, reasoning: { type: 'string', description: 'Обоснование, 2–4 предложения' }, check: { type: 'array', items: { type: 'string' }, description: 'Что проверить, чтобы уточнить цену; до 4 пунктов' } }
    }, 'high');
  },
  improveListing(item, platform, text) {
    return AI.ask([{ type: 'text', text: 'Улучши текст объявления для площадки «' + platform + '». Сохрани все факты, цену, артикул, адрес и телефон без изменений; ничего не добавляй от себя о предмете. Сделай текст яснее и живее, убери повторы. Верни только готовый текст объявления, без пояснений и без разметки.\n\nСведения из карточки:\n' + AI.card(item) + '\n\nТекущий текст:\n' + text }], null, 'low');
  }
};

/* лист ожидания ответа; возвращает функцию закрытия */
function aiWait(title) {
  const ov = Sheet.open({ title, html: '<div class="empty"><span>' + icon('ai') + '</span><span>ИИ думает. Обычно это занимает до минуты…</span></div>' });
  return () => Sheet.close(ov);
}
Act.aiDescribe = async d => {
  need('editItem');
  const i = Store.get('item', d.id), done = aiWait('ИИ: описание по фото');
  let r;
  try { r = await AI.describe(i); } finally { done(); }
  const fields = [{ k: 'name', label: 'Название', req: true }, { k: 'period', label: 'Период', half: true }, { k: 'material', label: 'Материал', half: true }, { k: 'condition', label: 'Состояние', type: 'select', empty: 'Не указано', opts: CONDITIONS.map(c => [c, c]) }, { k: 'marks', label: 'Клейма и подписи' }, { k: 'description', label: 'Описание', type: 'textarea', rows: 7 }];
  formSheet({
    title: 'Предложение ИИ', submit: 'Записать в карточку', fields, values: r,
    intro: 'Проверьте и поправьте текст: ИИ видел только фотографии и мог ошибиться в датировке, материале и клеймах. Пустые поля карточку не меняют.',
    async onSubmit(v) {
      fields.forEach(f => { if (v[f.k]) i[f.k] = v[f.k]; });
      Items.hist(i, 'Описание обновлено по подсказке ИИ'); Store.save('item', i); await Store.flush(); toast('Карточка обновлена'); App.refresh();
    }
  });
};
Act.aiPrice = async d => {
  need('price');
  const i = Store.get('item', d.id), done = aiWait('ИИ: подсказка цены');
  let r;
  try { r = await AI.price(i); } finally { done(); }
  const canSet = can('price') && IN_STOCK.indexOf(i.status) >= 0 && r.recommended > 0;
  Sheet.open({
    title: 'Подсказка цены · ' + i.inv,
    html: '<div class="cells"><div><span class="lbl">От</span><span class="num">' + fmtNum(r.low) + '</span></div><div><span class="lbl">На ценник</span><span class="num accent">' + fmtNum(r.recommended) + '</span></div><div><span class="lbl">До</span><span class="num">' + fmtNum(r.high) + '</span></div></div>' +
      '<p>' + esc(r.reasoning) + '</p>' + (r.check && r.check.length ? '<div class="sec"><span class="lbl">Что проверить</span><div class="list">' + r.check.slice(0, 6).map(c => '<div class="row" style="min-height:0">' + icon('check', 'sm') + '<span class="grow">' + esc(c) + '</span></div>').join('') + '</div></div>' : '') +
      '<div class="note">Это ориентир, а не оценка эксперта: ИИ не видит текущих объявлений и аукционов и не держал предмет в руках. Сверьтесь с рынком.' + (i.price ? ' Сейчас в карточке ' + money(i.price) + '.' : '') + '</div>' +
      (canSet ? '<button class="btn pri block" data-ok>' + (i.status === 'appraisal' ? 'Выставить за ' : 'Назначить цену ') + money(r.recommended) + '</button>' : ''),
    mount(body, ov) { const b = $('[data-ok]', body); if (b) b.onclick = async () => { try { await Deals.toShowcase(i.id, r.recommended); Sheet.close(ov); toast('Цена сохранена'); App.refresh(); } catch (e) { fail(e); } }; }
  });
};

/* ---------- Настройки ИИ ---------- */
Routes.ai = () => {
  need('admin');
  const key = KV.get('aiKey') || '';
  return {
    title: 'ИИ-помощник', back: true,
    html: '<div class="hero"><span class="lbl">Состояние</span><div class="big" style="font-size:26px">' + (key ? 'Подключён' : 'Не подключён') + '</div><div class="muted small">' + (key ? 'Ключ сохранён на этом устройстве: ' + esc(key.slice(0, 10)) + '…' + esc(key.slice(-4)) : 'Без ключа приложение работает как обычно, просто без подсказок ИИ.') + '</div></div>' +
      '<form class="form" id="aiForm" novalidate>' + fieldHtml({ k: 'key', label: 'Ключ API Anthropic', type: 'password', ph: key ? 'Оставьте пустым, чтобы не менять' : 'sk-ant-…', auto: 'off' }, {}) + fieldHtml({ k: 'model', label: 'Модель', type: 'select', opts: AI_MODELS }, { model: AI.model() }) +
      '<div class="btns"><button type="submit" class="btn pri">Сохранить</button>' + (key ? '<button type="button" class="btn" data-act="aiTest">Проверить</button><button type="button" class="btn dng" data-act="aiOff">Отключить</button>' : '') + '</div></form>' +
      sec('Что умеет', '<div class="list">' + [['Описание по фото', 'В карточке предмета: предложит название, период, материал и текст описания'], ['Подсказка цены', 'Ориентировочная вилка с обоснованием — не заменяет эксперта'], ['Правка объявления', 'Сделает текст для Авито или Мешка яснее, не меняя фактов']].map(x => row({ left: '<span class="thumb" style="width:44px;height:44px">' + icon('ai') + '</span>', t: x[0], s: x[1] })).join('') + '</div>') +
      '<div class="note">Ключ выдаётся в личном кабинете Anthropic (console.anthropic.com), запросы оплачиваются по тарифам Anthropic с вашего счёта. Доступность сервиса зависит от страны.</div>' +
      '<div class="note">В запросе на сервер Anthropic уходят фотографии предмета и сведения из его карточки. Клиенты, паспортные данные, закупочные цены и касса не передаются никогда.</div>',
    after(root) {
      const f = $('#aiForm', root);
      f.addEventListener('submit', async e => {
        e.preventDefault();
        const k = $('[data-k=key]', f).value.trim(), model = $('[data-k=model]', f).value;
        if (k && !/^sk-ant-[\w-]{20,}$/.test(k)) { toast('Ключ должен начинаться с sk-ant-', true); return; }
        try {
          if (k) await KV.set('aiKey', k);
          Cfg.save({ ai: { model } }); if (k) audit('Подключён ИИ-помощник'); await Store.flush();
          toast('Сохранено'); App.refresh();
        } catch (err) { fail(err); }
      });
    }
  };
};
Act.aiTest = async (d, el) => {
  el.disabled = true;
  try { const t = await AI.ask([{ type: 'text', text: 'Проверка связи. Ответь одним словом: «Работает».' }], null, 'low'); toast('ИИ отвечает: ' + t.slice(0, 60)); } finally { el.disabled = false; }
};
Act.aiOff = async () => {
  if (!(await confirmDlg('Отключить ИИ-помощника и удалить ключ с этого устройства?', 'Отключить', true))) return;
  await KV.set('aiKey', ''); AI.client = null; audit('ИИ-помощник отключён'); await Store.flush(); App.refresh();
};
