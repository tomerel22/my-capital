// טפסים: חשבון, נכס, פעולה. משמשים גם בלשונית "הוספה" וגם בתוך גיליונות.

import { h, icon, segmented, button, toast, confirmDialog } from './ui.js';
import * as store from './store.js';
import {
  ACCOUNT_KINDS, ASSET_TYPES, ASSET_TYPE_KEYS, CURRENCIES, TX_TYPES,
  assetMetrics, computeTransaction, txTypesFor,
} from './finance.js';
import { CURRENCY_SYMBOL, fmtMoney, fmtPct, fmtQty, parseNum, todayISO } from './format.js';
import { pnlClass } from './components.js';
import { accountAvatar, detectInstitution } from './institutions.js';

// ───────── שדות ─────────
function baseField({ name, label, control, suffix, hint }) {
  const err = h('div', { class: 'field__error', role: 'alert' });
  const el = h('div', { class: 'field', dataset: { name } },
    h('label', { class: 'field__row' },
      h('span', { class: 'field__label' }, label),
      h('span', { class: 'field__control' }, control, suffix ? h('span', { class: 'field__suffix' }, suffix) : null)),
    hint ? h('div', { class: 'field__hint' }, hint) : null,
    err);
  return {
    el, name, input: control,
    setError(msg) {
      err.textContent = msg ?? '';
      el.classList.toggle('has-error', !!msg);
      control.setAttribute('aria-invalid', msg ? 'true' : 'false');
    },
    setSuffix(s) { const n = el.querySelector('.field__suffix'); if (n) n.textContent = s; },
  };
}

function textField({ name, label, placeholder = '', maxlength = 60, value = '', autocapitalize = 'sentences', suffix, hint, inputmode }) {
  const input = h('input', {
    class: 'field__input', type: 'text', name, placeholder, maxlength, autocomplete: 'off',
    autocapitalize, spellcheck: 'false', inputmode: inputmode ?? null, enterkeyhint: 'next',
  });
  input.value = value;
  const f = baseField({ name, label, control: input, suffix, hint });
  f.get = () => input.value;
  f.set = (v) => { input.value = v; };
  return f;
}

function numField({ name, label, placeholder = '0', value = '', suffix, hint }) {
  const input = h('input', {
    class: 'field__input field__input--num', type: 'text', inputmode: 'decimal', name, dir: 'ltr',
    placeholder, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'done',
  });
  input.value = value === '' || value == null ? '' : String(value);
  const f = baseField({ name, label, control: input, suffix, hint });
  f.get = () => parseNum(input.value);
  f.raw = () => input.value;
  f.set = (v) => { input.value = v == null || Number.isNaN(v) ? '' : String(v); };
  return f;
}

function selectField({ name, label, options, value = '', placeholder }) {
  const sel = h('select', { class: 'field__input field__select', name });
  if (placeholder) sel.append(h('option', { value: '', disabled: true, hidden: true }, placeholder));
  for (const o of options) {
    if (o.group) {
      sel.append(h('optgroup', { label: o.group }, o.items.map((i) => h('option', { value: i.value }, i.label))));
    } else sel.append(h('option', { value: o.value }, o.label));
  }
  sel.value = value;
  if (sel.value !== value) sel.value = '';
  const f = baseField({ name, label, control: sel });
  f.el.querySelector('.field__control').append(icon('chevron', 16));
  f.el.querySelector('.field__control').classList.add('field__control--select');
  f.get = () => sel.value;
  f.set = (v) => { sel.value = v; };
  return f;
}

function dateField({ name, label, value }) {
  const input = h('input', { class: 'field__input field__input--date', type: 'date', name, max: todayISO(), min: '1990-01-01', required: false });
  input.value = value;
  const f = baseField({ name, label, control: input });
  f.get = () => input.value;
  return f;
}

export { selectField, groupOf };
const groupOf = (...fields) => h('div', { class: 'group group--form' }, fields.map((f) => f.el ?? f));
const note = (text, cls = '') => h('p', { class: `group-note ${cls}` }, text);

function showErrors(fields, errors) {
  let first = null;
  for (const f of Object.values(fields)) {
    const msg = errors[f.name];
    f.setError(msg);
    if (msg && !first) first = f;
  }
  if (first) {
    first.el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    const i = first.input;
    if (i && i.tagName === 'INPUT') setTimeout(() => i.focus({ preventScroll: true }), 250);
  }
  return !!first;
}

function clearOnInput(fields) {
  for (const f of Object.values(fields)) {
    f.input.addEventListener('input', () => f.setError(''));
    f.input.addEventListener('change', () => f.setError(''));
  }
}

// ───────── טופס חשבון ─────────
export function accountForm({ initial, onSaved, onDelete } = {}) {
  const fields = {
    name: textField({ name: 'name', label: 'שם החשבון', placeholder: 'למשל: IBI', maxlength: 40, value: initial?.name ?? '' }),
    kind: selectField({
      name: 'kind', label: 'סוג',
      options: Object.entries(ACCOUNT_KINDS).map(([value, label]) => ({ value, label })),
      value: initial?.kind ?? 'broker',
    }),
  };
  clearOnInput(fields);
  // זיהוי בית השקעות לפי השם: מציג אווטאר ובוחר סוג חשבון, כל עוד לא נבחר סוג ידנית
  const detected = h('div', { class: 'detected', 'aria-live': 'polite', hidden: true });
  let kindTouched = !!initial;
  fields.kind.el.addEventListener('change', () => { kindTouched = true; });
  const detect = () => {
    const inst = detectInstitution(fields.name.get());
    detected.hidden = !inst;
    detected.replaceChildren();
    if (!inst) return;
    detected.append(accountAvatar({ name: fields.name.get(), kind: inst.kind }), h('span', null, `זוהה: ${inst.label}`));
    if (!kindTouched) fields.kind.set(inst.kind);
  };
  fields.name.el.addEventListener('input', detect);
  const form = h('form', { class: 'form', novalidate: true },
    groupOf(fields.name, fields.kind),
    detected,
    note('חשבון הוא המקום שבו מוחזקים הנכסים: בית השקעות, בנק, בורסת קריפטו או גוף מוסדי.'),
    button({ label: initial ? 'שמירה' : 'הוספת חשבון', type: 'submit' }),
    initial && onDelete ? button({ label: 'מחיקת חשבון', kind: 'danger', ic: 'trash', onClick: onDelete }) : null);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = { name: fields.name.get(), kind: fields.kind.get() };
    const res = initial ? store.updateAccount(initial.id, raw) : store.addAccount(raw);
    if (!res.ok) { showErrors(fields, res.errors); return; }
    toast(initial ? 'החשבון עודכן' : 'החשבון נוסף', { kind: 'success' });
    onSaved?.(res.account ?? initial);
  });
  return form;
}

// ───────── טופס נכס ─────────
export function assetForm({ initial, presetAccountId, onSaved, onDelete, onNeedAccount } = {}) {
  const accounts = store.getData().accounts;
  if (!accounts.length) {
    return h('div', { class: 'form' },
      h('div', { class: 'empty empty--inline' },
        h('div', { class: 'empty__icon' }, icon('bank', 30)),
        h('h3', { class: 'empty__title' }, 'קודם צריך חשבון'),
        h('p', { class: 'empty__text' }, 'כל נכס שייך לחשבון – למשל בית השקעות או בנק. אפשר ליצור אחד בחצי דקה.'),
        button({ label: 'יצירת חשבון', onClick: () => onNeedAccount?.(), block: false })));
  }

  let type = initial?.type ?? 'stock';
  let currency = initial?.currency ?? 'USD';

  const fields = {
    accountId: selectField({
      name: 'accountId', label: 'חשבון',
      options: accounts.map((a) => ({ value: a.id, label: a.name })),
      value: initial?.accountId ?? presetAccountId ?? accounts[0].id,
    }),
    name: textField({ name: 'name', label: 'שם הנכס', placeholder: 'למשל: אפל', value: initial?.name ?? '' }),
    ticker: textField({ name: 'ticker', label: 'סימול / מס׳ נייר', placeholder: 'אופציונלי', maxlength: 24, value: initial?.ticker ?? '', autocapitalize: 'characters', hint: 'למשל AAPL, BTC או מספר נייר ישראלי' }),
    quantity: numField({ name: 'quantity', label: 'כמות יחידות', value: initial?.quantity ?? '' }),
    invested: numField({ name: 'invested', label: 'הון מושקע', value: initial?.invested ?? '', suffix: CURRENCY_SYMBOL[currency] }),
    value: numField({ name: 'value', label: 'שווי נוכחי', value: initial?.value ?? '', suffix: CURRENCY_SYMBOL[currency] }),
  };
  const typeErr = h('div', { class: 'field__error' });

  // בורר סוג נכס
  const tiles = ASSET_TYPE_KEYS.map((k) => h('button', {
    type: 'button', class: 'tile', dataset: { type: k }, 'aria-pressed': 'false',
    onclick: () => { type = k; paintType(); refresh(); },
  }, h('span', { class: `avatar avatar--${k} avatar--md` }, icon(ASSET_TYPES[k].icon, 20)), h('span', { class: 'tile__label' }, ASSET_TYPES[k].label)));
  const tilesEl = h('div', { class: 'tiles', role: 'group', 'aria-label': 'סוג נכס' }, tiles);

  const curSeg = segmented({
    label: 'מטבע', value: currency,
    options: CURRENCIES.map((c) => ({ value: c, label: c === 'ILS' ? '₪ שקל' : '$ דולר' })),
    onChange: (v) => { currency = v; fields.invested.setSuffix(CURRENCY_SYMBOL[v]); fields.value.setSuffix(CURRENCY_SYMBOL[v]); refresh(); },
  });
  const curRow = h('div', { class: 'field field--seg' }, h('div', { class: 'field__row' }, h('span', { class: 'field__label' }, 'מטבע'), h('span', { class: 'field__control' }, curSeg.el)));

  const preview = h('div', { class: 'preview', 'aria-live': 'polite' });

  function paintType() {
    tiles.forEach((t) => t.setAttribute('aria-pressed', String(t.dataset.type === type)));
    fields.quantity.el.hidden = !ASSET_TYPES[type].qty;
  }
  function refresh() {
    const inv = fields.invested.get();
    const val = fields.value.get();
    preview.replaceChildren();
    if (Number.isFinite(inv) && Number.isFinite(val) && inv >= 0 && val >= 0) {
      const pnl = val - inv;
      const pct = inv > 0 ? pnl / inv : null;
      preview.append(
        h('span', { class: 'preview__label' }, 'רווח / הפסד לא ממומש'),
        h('span', { class: `preview__value ${pnlClass(pnl)}` }, fmtMoney(pnl, currency, { d: 2, sign: true }), pct != null ? ` (${fmtPct(pct)})` : ''));
    }
  }
  for (const k of ['invested', 'value']) fields[k].input.addEventListener('input', refresh);

  clearOnInput(fields);
  tilesEl.addEventListener('click', () => { typeErr.textContent = ''; });

  const form = h('form', { class: 'form', novalidate: true },
    h('h3', { class: 'form__heading' }, 'סוג נכס'), tilesEl, typeErr,
    h('h3', { class: 'form__heading' }, 'פרטים'),
    groupOf(fields.accountId, fields.name, fields.ticker, curRow),
    h('h3', { class: 'form__heading' }, 'סכומים'),
    groupOf(fields.quantity, fields.invested, fields.value),
    preview,
    note(initial
      ? 'עריכה ידנית של כמות, הון או שווי לא נרשמת כפעולה. כדי לתעד קנייה, מכירה או הפקדה – השתמש ב"פעולה חדשה".'
      : 'הון מושקע הוא העלות הכוללת שלך (כמה שילמת בפועל). שווי נוכחי מוזן ידנית ואפשר לעדכן אותו בכל רגע.'),
    button({ label: initial ? 'שמירה' : 'הוספת נכס', type: 'submit' }),
    initial && onDelete ? button({ label: 'מחיקת נכס', kind: 'danger', ic: 'trash', onClick: onDelete }) : null);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = {
      accountId: fields.accountId.get(), type, name: fields.name.get(), ticker: fields.ticker.get(), currency,
      quantity: fields.quantity.get(), invested: fields.invested.get(), value: fields.value.get(),
    };
    const res = initial ? store.updateAsset(initial.id, raw) : store.addAsset(raw);
    if (!res.ok) {
      typeErr.textContent = res.errors.type ?? '';
      showErrors(fields, res.errors);
      return;
    }
    toast(initial ? 'הנכס עודכן' : 'הנכס נוסף', { kind: 'success' });
    onSaved?.(res.asset ?? store.getAsset(initial.id));
  });

  paintType();
  refresh();
  return form;
}

// ───────── טופס פעולה ─────────
export function txForm({ assetId, presetAssetId, initialType, onSaved, onNeedAsset } = {}) {
  const data = store.getData();
  if (!data.assets.length) {
    return h('div', { class: 'form' },
      h('div', { class: 'empty empty--inline' },
        h('div', { class: 'empty__icon' }, icon('portfolio', 30)),
        h('h3', { class: 'empty__title' }, 'עוד אין נכסים'),
        h('p', { class: 'empty__text' }, 'כדי לתעד פעולה צריך קודם להוסיף נכס.'),
        button({ label: 'הוספת נכס', onClick: () => onNeedAsset?.(), block: false })));
  }

  let currentAssetId = assetId ?? presetAssetId ?? data.assets[0].id;
  let type = initialType;
  const cache = { quantity: '', price: '', amount: '', value: '' };

  const assetOptions = data.accounts
    .map((acc) => ({ group: acc.name, items: data.assets.filter((a) => a.accountId === acc.id).map((a) => ({ value: a.id, label: a.name })) }))
    .filter((g) => g.items.length);

  const assetField = selectField({ name: 'assetId', label: 'נכס', options: assetOptions, value: currentAssetId });
  if (assetId) {
    assetField.input.disabled = true;
    assetField.el.classList.add('is-locked');
  }
  const typeHost = h('div', { class: 'field field--seg' });
  const dateF = dateField({ name: 'date', label: 'תאריך', value: todayISO() });
  const noteF = textField({ name: 'note', label: 'הערה', placeholder: 'אופציונלי', maxlength: 120 });
  const dynamic = h('div', { class: 'group group--form' });
  const preview = h('div', { class: 'impact', 'aria-live': 'polite' });
  const submit = button({ label: 'שמירת פעולה', type: 'submit' });

  let fields = {};
  let typeSeg;
  let linking = false;

  const asset = () => store.getAsset(currentAssetId);
  const sym = () => CURRENCY_SYMBOL[asset().currency];

  function buildTypeSeg() {
    const a = asset();
    const allowed = txTypesFor(a.type);
    if (!allowed.includes(type)) type = allowed[0];
    typeSeg = segmented({
      label: 'סוג פעולה', value: type,
      options: allowed.map((t) => ({ value: t, label: TX_TYPES[t].label })),
      onChange: (v) => { saveCache(); type = v; buildFields(); },
    });
    typeHost.replaceChildren(h('div', { class: 'field__row field__row--seg' }, typeSeg.el));
  }

  function saveCache() {
    for (const k of Object.keys(cache)) if (fields[k]) cache[k] = fields[k].raw();
  }

  function buildFields() {
    const a = asset();
    const s = sym();
    fields = {};
    const list = [];
    if (type === 'buy' || type === 'sell') {
      fields.quantity = numField({ name: 'quantity', label: 'כמות יחידות', value: cache.quantity, suffix: type === 'sell' ? `מתוך ${fmtQty(a.quantity)}` : 'יח׳' });
      fields.price = numField({ name: 'price', label: type === 'buy' ? 'מחיר ליחידה' : 'מחיר מכירה ליחידה', value: cache.price, suffix: s });
      list.push(fields.quantity, fields.price);
    } else if (type === 'deposit' || type === 'withdrawal') {
      fields.amount = numField({ name: 'amount', label: type === 'deposit' ? 'סכום הפקדה' : 'סכום משיכה', value: cache.amount, suffix: s });
      list.push(fields.amount);
    } else {
      fields.value = numField({ name: 'value', label: 'שווי חדש כולל', value: cache.value, suffix: s });
      list.push(fields.value);
      if (ASSET_TYPES[a.type].qty && a.quantity > 0) {
        fields.price = numField({ name: 'price', label: 'או: מחיר ליחידה', value: '', suffix: s, hint: `לפי ${fmtQty(a.quantity)} יחידות באחזקה` });
        list.push(fields.price);
        fields.price.input.addEventListener('input', () => {
          if (linking) return;
          const p = fields.price.get();
          linking = true;
          fields.value.set(Number.isFinite(p) ? Math.round(p * a.quantity * 100) / 100 : '');
          linking = false;
        });
        fields.value.input.addEventListener('input', () => {
          if (linking) return;
          const v = fields.value.get();
          linking = true;
          fields.price.set(Number.isFinite(v) ? Math.round((v / a.quantity) * 1e6) / 1e6 : '');
          linking = false;
        });
      }
    }
    dynamic.replaceChildren(...list.map((f) => f.el));
    for (const f of list) {
      f.input.addEventListener('input', () => { f.setError(''); updatePreview(); });
    }
    updatePreview();
  }

  function readInput() {
    const g = (k) => (fields[k] ? fields[k].get() : undefined);
    return { type, quantity: g('quantity'), price: g('price'), amount: g('amount'), value: g('value') };
  }

  function updatePreview() {
    preview.replaceChildren();
    const a = asset();
    const res = computeTransaction(a, readInput());
    if (!res.ok) {
      preview.append(h('div', { class: 'impact__empty' }, 'מלא את הפרטים כדי לראות את ההשפעה על הנכס'));
      return;
    }
    const cur = a.currency;
    const before = a;
    const after = { ...a, ...res.next };
    const mb = assetMetrics(before, 1);
    const ma = assetMetrics(after, 1);
    const rows = [];
    const line = (label, from, to, cls = '') => rows.push(h('div', { class: 'impact__row' },
      h('span', { class: 'impact__label' }, label),
      h('span', { class: `impact__vals ${cls}` }, h('span', { class: 'impact__from' }, from), icon('chevron', 14), h('span', { class: 'impact__to' }, to))));
    if (ASSET_TYPES[a.type].qty && res.next.quantity !== a.quantity) line('כמות', fmtQty(a.quantity), fmtQty(res.next.quantity));
    line('הון מושקע', fmtMoney(a.invested, cur, { d: 2 }), fmtMoney(res.next.invested, cur, { d: 2 }));
    line('שווי נוכחי', fmtMoney(a.value, cur, { d: 2 }), fmtMoney(res.next.value, cur, { d: 2 }));
    line('רווח לא ממומש', fmtMoney(mb.pnl, cur, { d: 2, sign: true }), fmtMoney(ma.pnl, cur, { d: 2, sign: true }), pnlClass(ma.pnl));
    preview.append(h('div', { class: 'impact__title' }, 'השפעה על הנכס'), ...rows);
    if (res.realized != null) {
      preview.append(h('div', { class: 'impact__realized' },
        h('span', null, 'רווח ממומש בפעולה'),
        h('strong', { class: pnlClass(res.realized) }, fmtMoney(res.realized, cur, { d: 2, sign: true }))));
    }
    if (type === 'withdrawal' && res.realized != null) {
      preview.append(h('p', { class: 'impact__note' }, 'הסכום עולה על ההון המושקע, ולכן העודף נרשם כרווח ממומש.'));
    }
    if (type === 'buy' || type === 'sell') {
      preview.append(h('p', { class: 'impact__note' }, `סכום הפעולה: ${fmtMoney(res.fields.amount, cur, { d: 2 })}`));
    }
  }

  assetField.input.addEventListener('change', () => {
    saveCache();
    currentAssetId = assetField.get();
    buildTypeSeg();
    buildFields();
  });

  const form = h('form', { class: 'form', novalidate: true },
    groupOf(assetField, typeHost),
    h('h3', { class: 'form__heading' }, 'פרטי הפעולה'),
    h('div', { class: 'group group--form' }, dateF.el, dynamic),
    preview,
    groupOf(noteF),
    submit);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const dateVal = dateF.get();
    const errors = {};
    if (!dateVal) errors.date = 'שדה חובה';
    else if (dateVal > todayISO()) errors.date = 'אי אפשר לתעד פעולה בתאריך עתידי';
    else if (dateVal < '1990-01-01') errors.date = 'תאריך לא תקין';
    const res = store.recordTransaction(currentAssetId, readInput(), { date: dateVal, note: noteF.get() });
    if (!res.ok) Object.assign(errors, res.errors);
    if (errors._) toast(errors._, { kind: 'error' });
    if (Object.keys(errors).length) {
      showErrors({ ...fields, date: dateF }, errors);
      return;
    }
    // בעדכון שווי: מראים כמה הנכס השתנה מאז העדכון הקודם (הפקדות כבר נספרו ביתרה, ולכן זו התשואה בפועל)
    let msg = `${TX_TYPES[type].label} נשמרה`;
    if (type === 'valuation' && res.tx.before.value > 0) {
      const asset = store.getAsset(currentAssetId);
      const gain = res.tx.after.value - res.tx.before.value;
      msg = `היתרה עודכנה: ${gain >= 0 ? 'עלייה' : 'ירידה'} של ${fmtMoney(Math.abs(gain), asset.currency, { d: asset.currency === 'USD' ? 2 : 0 })} (${fmtPct(gain / res.tx.before.value)}) מאז העדכון הקודם`;
    }
    toast(msg, { kind: 'success', duration: 5000 });
    onSaved?.(res.tx);
  });

  buildTypeSeg();
  buildFields();
  return form;
}

// ───────── אישורי מחיקה משותפים ─────────
export async function confirmDeleteAsset(asset) {
  const n = store.txOf(asset.id).length;
  return confirmDialog({
    title: `למחוק את "${asset.name}"?`,
    message: n ? `הנכס ו־${n} הפעולות שלו יימחקו לצמיתות.` : 'הנכס יימחק לצמיתות.',
    confirmLabel: 'מחיקה', destructive: true,
  });
}

export async function confirmDeleteAccount(account) {
  const assets = store.assetsOf(account.id);
  const txs = assets.reduce((s, a) => s + store.txOf(a.id).length, 0);
  return confirmDialog({
    title: `למחוק את "${account.name}"?`,
    message: assets.length
      ? `יימחקו גם ${assets.length} נכסים ו־${txs} פעולות השייכים לחשבון. אי אפשר לבטל.`
      : 'החשבון יימחק לצמיתות.',
    confirmLabel: 'מחיקה', destructive: true,
  });
}
