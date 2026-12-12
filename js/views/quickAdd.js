// הוספה מהירה: בוחרים סוג, ממלאים את המינימום, והשאר מושלם אוטומטית.
//  • מניה/ETF וקריפטו: סימול + כמות. שם ומחיר נשלפים (מניות דורשות מפתח; קריפטו לא).
//  • קרן השתלמות / פנסיה וקופות גמל: יתרה נוכחית, ואופציונלית הפקדות עד היום והפקדה חודשית אוטומטית.
import { h, icon, button, toast, segmented } from '../ui.js';
import * as store from '../store.js';
import { ASSET_TYPES, CURRENCIES } from '../finance.js';
import { fmtMoney, parseNum } from '../format.js';
import { selectField } from '../forms.js';
import { lookupQuote, lookupCrypto, isIsraeli } from '../quoteSync.js';
import { openQuotesSheet } from './quotes.js';

const QUICK_TYPES = ['stock', 'crypto', 'hishtalmut', 'pension'];
const isFund = (t) => t === 'hishtalmut' || t === 'pension';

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
const numInput = (props) => mkInput({ dir: 'ltr', inputmode: 'decimal', autocapitalize: 'off', ...props });

let lastType = 'stock';

export function quickAssetForm({ presetAccountId, onSaved, onNeedAccount, onFull }) {
  const accounts = store.getData().accounts;
  if (!accounts.length) {
    return h('div', { class: 'form' },
      h('div', { class: 'empty empty--inline' },
        h('h3', { class: 'empty__title' }, 'קודם צריך חשבון'),
        h('p', { class: 'empty__text' }, 'כל נכס שייך לחשבון, למשל בית השקעות. אפשר ליצור אחד בחצי דקה.'),
        button({ label: 'יצירת חשבון', onClick: () => onNeedAccount?.(), block: false })));
  }
  let type = lastType;
  let currency = type === 'crypto' ? 'USD' : 'USD';
  const hasKey = () => !!store.getDevice().quoteKey;

  const account = selectField({ name: 'accountId', label: 'חשבון', options: accounts.map((a) => ({ value: a.id, label: a.name })), value: presetAccountId ?? accounts[0].id });

  // סוג
  const tiles = QUICK_TYPES.map((k) => h('button', {
    type: 'button', class: 'tile', dataset: { type: k }, 'aria-pressed': 'false', onclick: () => { type = k; lastType = k; paint(); },
  }, h('span', { class: `avatar avatar--${k} avatar--md` }, icon(ASSET_TYPES[k].icon, 20)), h('span', { class: 'tile__label' }, ASSET_TYPES[k].label)));
  const tilesEl = h('div', { class: 'tiles tiles--quick', role: 'group', 'aria-label': 'סוג נכס' }, tiles);

  // שוק (מניה / קריפטו)
  const ticker = field('סימול', mkInput({ name: 'ticker', dir: 'ltr', placeholder: 'QQQ', maxlength: 24 }));
  const qty = field('כמות יחידות', numInput({ name: 'quantity', placeholder: '0' }));
  const price = field('מחיר ליחידה', numInput({ name: 'price', placeholder: 'אוטומטי' }));
  const cost = field('עלות כוללת', numInput({ name: 'cost', placeholder: 'אופציונלי' }), 'אם לא תזין, הרווח יתחיל מ־0 ויחושב מהמחיר של היום.');
  const curSeg = segmented({
    label: 'מטבע', value: currency,
    options: CURRENCIES.map((c) => ({ value: c, label: c === 'ILS' ? '₪ שקל' : '$ דולר' })),
    onChange: (v) => { currency = v; hint(); },
  });
  const curRow = h('div', { class: 'field field--seg' }, h('div', { class: 'field__row' }, h('span', { class: 'field__label' }, 'מטבע'), h('span', { class: 'field__control' }, curSeg.el)));

  // קרנות (השתלמות / פנסיה וגמל)
  const fname = field('שם / גוף מנהל', mkInput({ name: 'name', autocapitalize: 'sentences', placeholder: 'למשל: מנורה, הראל', maxlength: 60 }));
  const balance = field('יתרה נוכחית', numInput({ name: 'balance', placeholder: '0' }), 'מהדוח האחרון או מהאפליקציה של הקרן.');
  const deposited = field('סה״כ הפקדות עד היום', numInput({ name: 'deposited', placeholder: 'אופציונלי' }), 'בלי זה הרווח יתחיל מ־0. עם זה, האפליקציה תציג כמה הרווחת בפועל.');
  const monthly = field('הפקדה חודשית', numInput({ name: 'monthly', placeholder: 'אופציונלי' }), 'תירשם אוטומטית בכל חודש, כך שההון המושקע מתעדכן בלי עבודה ידנית.');
  const mday = field('ביום בחודש', numInput({ name: 'mday', placeholder: '1' , maxlength: 2 }));
  mday.input.value = '1';

  const cmonthly = field('קנייה חודשית קבועה', numInput({ name: 'cmonthly', placeholder: 'אופציונלי' }), 'סכום במטבע שבחרת. תירשם אוטומטית בכל חודש לפי מחיר המטבע באותו יום, למשל קנייה קבועה של 500 בכל 5 בחודש.');
  const cmday = field('ביום בחודש', numInput({ name: 'cmday', placeholder: '1', maxlength: 2 }));
  cmday.input.value = '1';
  const cryptoExtra = h('div', null, h('div', { class: 'group group--form' }, cmonthly.el, cmday.el));
  const status = h('p', { class: 'group-note', 'aria-live': 'polite' });
  const marketGroup = h('div', null,
    h('div', { class: 'group group--form' }, ticker.el, qty.el, curRow),
    h('h3', { class: 'form__heading' }, 'אופציונלי'),
    h('div', { class: 'group group--form' }, price.el, cost.el),
    cryptoExtra);
  const fundGroup = h('div', null,
    h('div', { class: 'group group--form' }, fname.el, balance.el),
    h('h3', { class: 'form__heading' }, 'אופציונלי'),
    h('div', { class: 'group group--form' }, deposited.el, monthly.el, mday.el));

  function hint() {
    const t = ticker.input.value.trim();
    if (type === 'crypto') status.textContent = 'המחיר מתעדכן אוטומטית (מ־Coinbase, בלי מפתח). נשלח רק סמל המטבע.';
    else if (isFund(type)) status.textContent = 'קרנות ופנסיה אין להן מחיר חי. מזינים יתרה מדי פעם מהדוח, והאפליקציה מחשבת תשואה בין עדכון לעדכון, בניכוי הפקדות.';
    else if (isIsraeli(t) || currency === 'ILS') status.textContent = store.getDevice().taseUrl ? 'המחיר יושלם אוטומטית משרת ת״א שלך. אפשר להזין מחיר ידנית (בשקלים, לא באגורות).' : 'לנייר ישראלי אין מחיר אוטומטי עד שמגדירים שרת ת״א (הגדרות ← מחירי מניות). בינתיים הזן מחיר ליחידה בשקלים (לא באגורות), או רענן מצילום מסך.';
    else if (!hasKey()) status.textContent = 'כדי שהמחיר יושלם לבד, הגדר מפתח חינמי בהגדרות ← מחירי מניות אוטומטיים. בינתיים אפשר להזין מחיר ידנית.';
    else status.textContent = 'המחיר והשם יושלמו אוטומטית. אפשר להזין מחיר ידנית אם תרצה.';
  }
  function paint() {
    tiles.forEach((t) => t.setAttribute('aria-pressed', String(t.dataset.type === type)));
    marketGroup.hidden = isFund(type);
    cryptoExtra.hidden = type !== 'crypto';
    fundGroup.hidden = !isFund(type);
    ticker.el.querySelector('.field__label').textContent = type === 'crypto' ? 'סמל מטבע' : 'סימול / מס׳ נייר';
    ticker.input.placeholder = type === 'crypto' ? 'BTC' : 'QQQ';
    fname.input.placeholder = type === 'pension' ? 'למשל: הראל פנסיה, גמל להשקעה' : 'למשל: מנורה, אלטשולר';
    label.textContent = 'הוספה';
    hint();
  }

  ticker.input.addEventListener('input', () => {
    ticker.err.textContent = '';
    if (type === 'stock' && isIsraeli(ticker.input.value.trim()) && currency !== 'ILS') { currency = 'ILS'; curSeg.set('ILS'); }
    hint();
  });
  qty.input.addEventListener('input', () => { qty.err.textContent = ''; });
  balance.input.addEventListener('input', () => { balance.err.textContent = ''; });

  const submit = button({ label: 'הוספה', type: 'submit' });
  const label = submit.querySelector('span');
  const setBusy = (b, t) => { submit.disabled = b; label.textContent = b ? t : 'הוספה'; };

  const form = h('form', { class: 'form', novalidate: true },
    h('h3', { class: 'form__heading' }, 'מה מוסיפים?'), tilesEl,
    h('div', { class: 'group group--form' }, account.el),
    marketGroup, fundGroup,
    status,
    submit,
    h('button', { class: 'link link--center', type: 'button', onclick: () => onFull?.() }, 'הזנה מלאה (אג״ח, מזומן, שם, שווי ועוד)'),
    h('button', { class: 'link link--center', type: 'button', onclick: openQuotesSheet }, 'הגדרת מחירים אוטומטיים'));

  const done = (asset, text) => { toast(text, { kind: 'success' }); onSaved?.(asset); };

  async function submitFund() {
    const bal = parseNum(balance.input.value);
    if (!(bal >= 0) || !balance.input.value.trim()) { balance.err.textContent = 'הזן את היתרה הנוכחית'; return; }
    const dep = deposited.input.value.trim() ? parseNum(deposited.input.value) : null;
    if (dep !== null && !(dep >= 0)) { deposited.err.textContent = 'מספר לא תקין'; return; }
    const mAmt = monthly.input.value.trim() ? parseNum(monthly.input.value) : null;
    if (mAmt !== null && !(mAmt > 0)) { monthly.err.textContent = 'מספר לא תקין'; return; }
    const day = Math.round(parseNum(mday.input.value) || 1);
    if (mAmt !== null && !(day >= 1 && day <= 28)) { mday.err.textContent = 'יום בין 1 ל־28'; return; }
    const res = store.addAsset({
      accountId: account.get(), type, name: fname.input.value.trim() || ASSET_TYPES[type].label, ticker: '', currency: 'ILS',
      quantity: 0, invested: dep ?? bal, value: bal,
    });
    if (!res.ok) { balance.err.textContent = Object.values(res.errors)[0] ?? 'שגיאה'; return; }
    if (mAmt !== null) store.setMonthly(res.asset.id, { amount: mAmt, day });
    done(store.getAsset(res.asset.id), `${res.asset.name} נוסף · ${fmtMoney(bal, 'ILS')}${mAmt !== null ? ' · הפקדה חודשית אוטומטית' : ''}`);
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isFund(type)) { await submitFund(); return; }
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
      const r = type === 'crypto' ? await lookupCrypto(sym) : await lookupQuote(sym, { currency });
      setBusy(false);
      if (r.price) {
        unit = type === 'crypto' && currency === 'ILS' ? r.price * store.getRate() : r.price;
        name = r.name;
      } else {
        price.err.textContent = {
          israeli: 'נייר ישראלי: הזן מחיר ליחידה, או הגדר שרת ת״א בהגדרות',
          nokey: 'אין מפתח מחירים: הזן מחיר ליחידה או הגדר מפתח',
          unknown: type === 'crypto' ? 'הסמל לא נמצא. בדוק אותו (למשל BTC), או הזן מחיר ידנית' : 'הסימול לא נמצא. בדוק אותו (לנייר ישראלי: מספר נייר או סימול), או הזן מחיר ידנית',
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
    const cAmt = type === 'crypto' && cmonthly.input.value.trim() ? parseNum(cmonthly.input.value) : null;
    if (cAmt !== null && !(cAmt > 0)) { cmonthly.err.textContent = 'מספר לא תקין'; return; }
    const cDay = Math.round(parseNum(cmday.input.value) || 1);
    if (cAmt !== null && !(cDay >= 1 && cDay <= 28)) { cmday.err.textContent = 'יום בין 1 ל־28'; return; }
    const res = store.importHoldings({
      accountId: account.get(), currency, type,
      rows: [{ ticker: sym, name, quantity: q, value, invested: cost.input.value.trim() ? c : null }],
    });
    if (!res.ok) { ticker.err.textContent = res.error; return; }
    const asset = store.getData().assets.find((a) => a.accountId === account.get() && a.ticker === sym);
    if (cAmt !== null && asset) store.setMonthly(asset.id, { amount: cAmt, day: cDay });
    done(asset, `${res.updated ? 'עודכן' : 'נוסף'}: ${asset?.name ?? sym} · ${fmtMoney(value, currency, { d: 2 })}${cAmt !== null ? ' · קנייה חודשית אוטומטית' : ''}`);
  });

  paint();
  return form;
}
