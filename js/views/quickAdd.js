// הוספה מהירה של נייר: סימול (או מספר נייר) וכמות בלבד. שם, מחיר, שווי והון מושקע מושלמים אוטומטית.
import { h, button, toast, segmented } from '../ui.js';
import * as store from '../store.js';
import { CURRENCIES } from '../finance.js';
import { fmtMoney, parseNum } from '../format.js';
import { selectField } from '../forms.js';
import { lookupQuote, isIsraeli } from '../quoteSync.js';
import { openQuotesSheet } from './quotes.js';

function field(label, input, hint) {
  const err = h('div', { class: 'field__error', role: 'alert' });
  return {
    err, input,
    el: h('div', { class: 'field' },
      h('label', { class: 'field__row' }, h('span', { class: 'field__label' }, label), h('span', { class: 'field__control' }, input)),
      hint ? h('div', { class: 'field__hint' }, hint) : null, err),
  };
}
const mkInput = (props) => h('input', { class: 'field__input', type: 'text', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'characters', ...props });

export function quickAssetForm({ presetAccountId, onSaved, onNeedAccount, onFull }) {
  const accounts = store.getData().accounts;
  if (!accounts.length) {
    return h('div', { class: 'form' },
      h('div', { class: 'empty empty--inline' },
        h('h3', { class: 'empty__title' }, 'קודם צריך חשבון'),
        h('p', { class: 'empty__text' }, 'כל נכס שייך לחשבון, למשל בית השקעות. אפשר ליצור אחד בחצי דקה.'),
        button({ label: 'יצירת חשבון', onClick: () => onNeedAccount?.(), block: false })));
  }
  let currency = 'USD';
  const hasKey = () => !!store.getDevice().quoteKey;
  const account = selectField({ name: 'accountId', label: 'חשבון', options: accounts.map((a) => ({ value: a.id, label: a.name })), value: presetAccountId ?? accounts[0].id });
  const ticker = field('סימול / מס׳ נייר', mkInput({ name: 'ticker', dir: 'ltr', placeholder: 'QQQ או מספר נייר', maxlength: 24 }));
  const qty = field('כמות יחידות', mkInput({ name: 'quantity', dir: 'ltr', inputmode: 'decimal', placeholder: '0', autocapitalize: 'off' }));
  const price = field('מחיר ליחידה', mkInput({ name: 'price', dir: 'ltr', inputmode: 'decimal', placeholder: 'אוטומטי', autocapitalize: 'off' }));
  const cost = field('עלות כוללת', mkInput({ name: 'cost', dir: 'ltr', inputmode: 'decimal', placeholder: 'אופציונלי', autocapitalize: 'off' }),
    'אם לא תזין, הרווח יתחיל מ־0 ויחושב מהמחיר של היום.');
  const status = h('p', { class: 'group-note', 'aria-live': 'polite' });

  const curSeg = segmented({
    label: 'מטבע', value: currency,
    options: CURRENCIES.map((c) => ({ value: c, label: c === 'ILS' ? '₪ שקל' : '$ דולר' })),
    onChange: (v) => { currency = v; hint(); },
  });
  const curRow = h('div', { class: 'field field--seg' }, h('div', { class: 'field__row' }, h('span', { class: 'field__label' }, 'מטבע'), h('span', { class: 'field__control' }, curSeg.el)));

  function hint() {
    const t = ticker.input.value.trim();
    const il = isIsraeli(t) || currency === 'ILS';
    if (il) status.textContent = store.getDevice().taseUrl ? 'המחיר יושלם אוטומטית משרת ת״א שלך. אפשר להזין מחיר ידנית (בשקלים, לא באגורות).' : 'לנייר ישראלי אין מחיר אוטומטי עד שמגדירים שרת ת״א (הגדרות ← מחירי מניות). בינתיים הזן מחיר ליחידה בשקלים (לא באגורות).';
    else if (!hasKey()) status.textContent = 'כדי שהמחיר יושלם לבד, הגדר מפתח חינמי בהגדרות ← מחירי מניות אוטומטיים. בינתיים אפשר להזין מחיר ידנית.';
    else status.textContent = 'המחיר והשם יושלמו אוטומטית. אפשר להזין מחיר ידנית אם תרצה.';
  }
  ticker.input.addEventListener('input', () => {
    ticker.err.textContent = '';
    const t = ticker.input.value.trim();
    if (isIsraeli(t) && currency !== 'ILS') { currency = 'ILS'; curSeg.set('ILS'); }
    hint();
  });
  qty.input.addEventListener('input', () => { qty.err.textContent = ''; });
  hint();

  const submit = button({ label: 'הוספה', type: 'submit' });
  const label = submit.querySelector('span');
  const setBusy = (b, t) => { submit.disabled = b; label.textContent = b ? t : 'הוספה'; };

  const form = h('form', { class: 'form', novalidate: true },
    h('div', { class: 'group group--form' }, account.el, ticker.el, qty.el, curRow),
    h('h3', { class: 'form__heading' }, 'אופציונלי'),
    h('div', { class: 'group group--form' }, price.el, cost.el),
    status,
    submit,
    h('button', { class: 'link link--center', type: 'button', onclick: () => onFull?.() }, 'הזנה מלאה (סוג נכס, שם, שווי ועוד)'),
    hasKey() ? null : h('button', { class: 'link link--center', type: 'button', onclick: openQuotesSheet }, 'הגדרת מחירים אוטומטיים'));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const sym = ticker.input.value.trim().toUpperCase();
    const q = parseNum(qty.input.value);
    let ok = true;
    if (!sym || !/^[A-Z0-9.\-:^=_]{1,24}$/.test(sym)) { ticker.err.textContent = sym ? 'אותיות באנגלית וספרות בלבד' : 'שדה חובה'; ok = false; }
    if (!(q > 0)) { qty.err.textContent = 'הזן כמות גדולה מ־0'; ok = false; }
    if (!ok) return;
    let unit = parseNum(price.input.value);
    let name = null;
    if (!(unit > 0)) {
      setBusy(true, 'מביא מחיר…');
      const r = await lookupQuote(sym, { currency });
      setBusy(false);
      if (r.price) { unit = r.price; name = r.name; }
      else {
        price.err.textContent = {
          israeli: 'נייר ישראלי: הזן מחיר ליחידה, או הגדר שרת ת״א בהגדרות',
          nokey: 'אין מפתח מחירים: הזן מחיר ליחידה או הגדר מפתח',
          unknown: 'הסימול לא נמצא. בדוק אותו (לנייר ישראלי: מספר נייר או סימול), או הזן מחיר ידנית',
          auth: 'המפתח נדחה. הגדר אותו מחדש או הזן מחיר ידנית',
          limit: 'חרגת ממגבלת הבקשות. נסה בעוד דקה או הזן מחיר',
          net: 'אין חיבור או שהשרת לא ענה. הזן מחיר ידנית',
        }[r.reason] ?? 'הזן מחיר ליחידה';
        price.input.focus();
        return;
      }
    }
    const value = Math.round(q * unit * 100) / 100;
    const c = parseNum(cost.input.value);
    if (cost.input.value.trim() && !(c >= 0)) { cost.err.textContent = 'מספר לא תקין'; return; }
    const res = store.importHoldings({
      accountId: account.get(), currency, type: 'stock',
      rows: [{ ticker: sym, name, quantity: q, value, invested: cost.input.value.trim() ? c : null }],
    });
    if (!res.ok) { ticker.err.textContent = res.error; return; }
    const asset = store.getData().assets.find((a) => a.accountId === account.get() && a.ticker === sym);
    toast(`${res.updated ? 'עודכן' : 'נוסף'}: ${asset?.name ?? sym} · ${fmtMoney(value, currency, { d: 2 })}`, { kind: 'success' });
    onSaved?.(asset);
  });
  return form;
}
