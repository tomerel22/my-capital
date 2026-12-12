// גיליונות משותפים (עריכה, פעולה חדשה, פרטי פעולה, שער חליפין).

import { h, openSheet, confirmDialog, button, toast } from './ui.js';
import * as store from './store.js';
import { accountForm, assetForm, txForm, confirmDeleteAccount, confirmDeleteAsset } from './forms.js';
import { ASSET_TYPES, TX_TYPES, undoStatus, validateRate } from './finance.js';
import { fmtDate, fmtMoney, fmtQty, parseNum } from './format.js';
import { pnlClass } from './components.js';
import { CATEGORIES, MANUAL_CATEGORIES, resolve } from './classify.js';

export function openRateSheet() {
  const rate = store.getRate();
  const input = h('input', {
    class: 'field__input field__input--num', type: 'text', inputmode: 'decimal', dir: 'ltr',
    autocomplete: 'off', spellcheck: 'false', 'aria-label': 'שער דולר-שקל',
  });
  input.value = String(rate);
  const err = h('div', { class: 'field__error', role: 'alert' });
  const hint = h('p', { class: 'group-note' });
  const paint = () => {
    const v = parseNum(input.value);
    hint.textContent = Number.isFinite(v) && v > 0
      ? `דוגמה: $1,000 = ${fmtMoney(v * 1000, 'ILS')}`
      : '';
  };
  input.addEventListener('input', () => { err.textContent = ''; paint(); });
  const form = h('form', { class: 'form', novalidate: true },
    h('div', { class: 'group group--form' },
      h('div', { class: 'field' },
        h('label', { class: 'field__row' },
          h('span', { class: 'field__label' }, '$1 שווה'),
          h('span', { class: 'field__control' }, input, h('span', { class: 'field__suffix' }, '₪'))),
        err)),
    hint,
    h('p', { class: 'group-note' }, 'השער משמש להמרת נכסים בדולר לשקלים בסיכומים. שמירה ידנית כאן מכבה את העדכון האוטומטי; אפשר להפעיל אותו שוב בהגדרות.'),
    button({ label: 'שמירה', type: 'submit' }));
  const sheet = openSheet({ title: 'שער דולר–שקל', content: form });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = validateRate(parseNum(input.value));
    if (!v.ok) { err.textContent = v.error; err.parentElement.classList.add('has-error'); return; }
    store.setRateManual(v.value);
    toast('השער נשמר. העדכון האוטומטי כובה.', { kind: 'success' });
    sheet.close();
  });
  paint();
}

/** הפקדה חודשית אוטומטית לקרן/פנסיה */
/** סיווג ידני של ניירות. ids: רשימת נכסים; כל שורה בורר משלה ונשמרת מיד */
export function openClassifySheet(ids, { title = 'סיווג ניירות' } = {}) {
  const assets = ids.map((id) => store.getAsset(id)).filter(Boolean);
  if (!assets.length) return;
  const rows = assets.map((a) => {
    const sel = h('select', { class: 'field__input field__select classify__sel', 'aria-label': `סיווג ${a.name}`, dataset: { id: a.id } },
      h('option', { value: '' }, `אוטומטי (${CATEGORIES[resolve({ ...a, cls: '' }).cat]})`),
      MANUAL_CATEGORIES.map((k) => h('option', { value: k }, CATEGORIES[k])));
    sel.value = a.cls || '';
    sel.addEventListener('change', () => { const r = store.setClass(a.id, sel.value); if (!r.ok) toast(r.error, { kind: 'error' }); });
    return h('div', { class: 'classify__row' },
      h('div', { class: 'classify__name' }, a.name, a.ticker && a.ticker !== a.name ? h('span', { class: 'classify__tk' }, a.ticker) : null),
      sel);
  });
  const sheet = openSheet({
    title,
    content: h('div', { class: 'form' },
      h('div', { class: 'group group--form' }, rows),
      h('p', { class: 'group-note' }, 'הסיווג משפיע רק על הגרפים והמסקנות, לא על השווי או הרווח. מספר נייר ישראלי לא מגלה אם זו קרן כספית, אג״ח או מניות, ולכן כדאי לבחור כאן. אפשר לחזור ל״אוטומטי״ בכל רגע.'),
      button({ label: 'סיום', onClick: () => sheet.close() })),
  });
}

export function openMonthlySheet(assetId) {
  const a = store.getAsset(assetId);
  if (!a) return;
  const mk = (ph, val, label) => {
    const i = h('input', { class: 'field__input field__input--num', type: 'text', inputmode: 'decimal', dir: 'ltr', autocomplete: 'off', placeholder: ph, 'aria-label': label });
    i.value = val ?? '';
    return i;
  };
  const buy = a.type === 'crypto';
  const amount = mk('0', a.monthly?.amount, buy ? 'סכום קנייה חודשית' : 'סכום הפקדה חודשית');
  const day = mk('1', a.monthly?.day ?? 1, 'יום בחודש');
  const err = h('div', { class: 'field__error', role: 'alert' });
  const row = (label, input, suffix) => h('div', { class: 'field' }, h('label', { class: 'field__row' }, h('span', { class: 'field__label' }, label), h('span', { class: 'field__control' }, input, suffix ? h('span', { class: 'field__suffix' }, suffix) : null)));
  const form = h('form', { class: 'form', novalidate: true },
    h('div', { class: 'group group--form' }, row('סכום', amount, a.currency === 'USD' ? '$' : '₪'), row('ביום בחודש', day)),
    err,
    h('p', { class: 'group-note' }, buy ? 'בכל חודש, ביום שבחרת, תירשם קנייה בסכום הזה לפי מחיר המטבע באותו יום. הקנייה מגדילה את הכמות ואת ההון המושקע. אם אין חיבור, היא תיסגר בפתיחה הבאה של האפליקציה.' : 'ההפקדה נרשמת אוטומטית בכל חודש (ביום 1 עד 28), ומגדילה את ההון המושקע ואת היתרה באותו סכום, כך שהיא לא נחשבת רווח. כשתעדכן יתרה מהדוח, האפליקציה תחשב את התשואה בפועל.'),
    button({ label: 'שמירה', type: 'submit' }),
    a.monthly ? button({ label: buy ? 'ביטול הקנייה האוטומטית' : 'ביטול ההפקדה האוטומטית', kind: 'danger', onClick: () => { store.setMonthly(a.id, null); toast(buy ? 'הקנייה האוטומטית בוטלה' : 'ההפקדה האוטומטית בוטלה'); sheet.close(); } }) : null);
  const sheet = openSheet({ title: buy ? 'קנייה חודשית אוטומטית' : 'הפקדה חודשית אוטומטית', content: form });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const r = store.setMonthly(a.id, { amount: parseNum(amount.value), day: parseNum(day.value) });
    if (!r.ok) { err.textContent = r.error; return; }
    toast(buy ? 'נשמר. הקנייה תירשם אוטומטית' : 'נשמר. ההפקדה תירשם אוטומטית', { kind: 'success' });
    sheet.close();
  });
}

export function openNewTxSheet(assetId, type) {
  const sheet = openSheet({
    title: type ? TX_TYPES[type].label : 'פעולה חדשה',
    content: txForm({ assetId, initialType: type, onSaved: () => sheet.close() }),
    closeLabel: 'ביטול',
  });
}

export function openEditAssetSheet(assetId, { onDeleted } = {}) {
  const asset = store.getAsset(assetId);
  if (!asset) return;
  const sheet = openSheet({
    title: 'עריכת נכס',
    closeLabel: 'ביטול',
    content: assetForm({
      initial: asset,
      onSaved: () => sheet.close(),
      onDelete: async () => {
        if (await confirmDeleteAsset(asset)) {
          store.deleteAsset(asset.id);
          sheet.close();
          toast('הנכס נמחק');
          onDeleted?.();
        }
      },
    }),
  });
}

export function openAccountSheet(account, { onSaved, onDeleted } = {}) {
  const sheet = openSheet({
    title: account ? 'עריכת חשבון' : 'חשבון חדש',
    closeLabel: 'ביטול',
    content: accountForm({
      initial: account,
      onSaved: (acc) => { sheet.close(); onSaved?.(acc); },
      onDelete: async () => {
        if (await confirmDeleteAccount(account)) {
          store.deleteAccount(account.id);
          sheet.close();
          toast('החשבון נמחק');
          onDeleted?.();
        }
      },
    }),
  });
}

export function openTxDetailSheet(txId) {
  const tx = store.getData().transactions.find((t) => t.id === txId);
  const asset = tx && store.getAsset(tx.assetId);
  if (!tx || !asset) return;
  const cur = asset.currency;
  const st = undoStatus(asset, tx, store.getData().transactions);
  const kv = (k, v, cls = '') => h('div', { class: 'row' },
    h('span', { class: 'row__main' }, h('span', { class: 'row__title' }, k)),
    h('span', { class: 'row__end' }, h('span', { class: `row__value ${cls}` }, v)));

  const rows = [kv('נכס', asset.name), kv('סוג', TX_TYPES[tx.type].label), kv('תאריך', fmtDate(tx.date))];
  if (tx.quantity != null) rows.push(kv('כמות', fmtQty(tx.quantity)));
  if (tx.price != null) rows.push(kv('מחיר ליחידה', fmtMoney(tx.price, cur, { d: 2 })));
  rows.push(kv(tx.type === 'valuation' ? 'שווי חדש' : 'סכום', fmtMoney(tx.amount, cur, { d: 2 })));
  if (tx.realized != null) rows.push(kv('רווח ממומש', fmtMoney(tx.realized, cur, { d: 2, sign: true }), pnlClass(tx.realized)));
  if (tx.note) rows.push(kv('הערה', tx.note));

  const delta = (label, a, b, fmt) => kv(label, `${fmt(a)}  ←  ${fmt(b)}`);
  const effect = [
    ASSET_TYPES[asset.type].qty ? delta('כמות', tx.before.quantity, tx.after.quantity, fmtQty) : null,
    delta('הון מושקע', tx.before.invested, tx.after.invested, (n) => fmtMoney(n, cur, { d: 2 })),
    delta('שווי', tx.before.value, tx.after.value, (n) => fmtMoney(n, cur, { d: 2 })),
  ].filter(Boolean);

  const content = h('div', { class: 'form' },
    h('div', { class: 'group' }, rows),
    h('h3', { class: 'form__heading' }, 'השפעה על הנכס'),
    h('div', { class: 'group' }, effect),
    st.ok ? button({
      label: 'ביטול הפעולה', kind: 'danger', ic: 'undo',
      onClick: async () => {
        const ok = await confirmDialog({ title: 'לבטל את הפעולה?', message: 'הנכס יחזור למצבו שלפני הפעולה, והפעולה תימחק מההיסטוריה.', confirmLabel: 'ביטול הפעולה', cancelLabel: 'חזרה', destructive: true });
        if (!ok) return;
        const r = store.undoTransaction(tx.id);
        if (r.ok) { toast('הפעולה בוטלה', { kind: 'success' }); sheet.close(); } else toast(r.reason, { kind: 'error' });
      },
    }) : h('p', { class: 'group-note' }, st.reason));
  const sheet = openSheet({ title: 'פרטי פעולה', content });
}
