// ייבוא אחזקות מטקסט מועתק (Live Text מצילום מסך). הניתוח מתבצע במכשיר בלבד.

import { h, icon, button, segmented, toast } from '../ui.js';
import * as store from '../store.js';
import { parseHoldings } from '../importText.js';
import { ASSET_TYPES, ASSET_TYPE_KEYS, CURRENCIES } from '../finance.js';
import { fmtMoney, fmtQty, parseNum } from '../format.js';
import { selectField } from '../forms.js';

export function importForm({ onDone, onNeedAccount }) {
  const accounts = store.getData().accounts;
  if (!accounts.length) {
    return h('div', { class: 'form' },
      h('div', { class: 'empty empty--inline' },
        h('div', { class: 'empty__icon' }, icon('bank', 30)),
        h('h3', { class: 'empty__title' }, 'קודם צריך חשבון'),
        h('p', { class: 'empty__text' }, 'האחזקות שיובאו ישויכו לחשבון, למשל בית ההשקעות שלך.'),
        button({ label: 'יצירת חשבון', onClick: () => onNeedAccount?.(), block: false })));
  }

  let currency = 'USD';
  let rows = []; // { ...parsed, skip, investedRaw }
  const results = h('div', { class: 'import__results' });

  const textarea = h('textarea', {
    class: 'import__text', rows: '6', dir: 'auto', spellcheck: 'false', autocomplete: 'off',
    'aria-label': 'טקסט שהועתק מצילום מסך', placeholder: 'הדבק כאן את הטקסט שהעתקת מהצילום…',
  });

  const accountField = selectField({ name: 'accountId', label: 'חשבון', options: accounts.map((a) => ({ value: a.id, label: a.name })), value: accounts[0].id });
  const typeField = selectField({ name: 'type', label: 'סוג נכס', options: ASSET_TYPE_KEYS.map((k) => ({ value: k, label: ASSET_TYPES[k].label })), value: 'stock' });
  const curSeg = segmented({
    label: 'מטבע', value: currency,
    options: CURRENCIES.map((c) => ({ value: c, label: c === 'ILS' ? '₪ שקל' : '$ דולר' })),
    onChange: (v) => { currency = v; paintRows(); },
  });
  const curRow = h('div', { class: 'field field--seg' }, h('div', { class: 'field__row' }, h('span', { class: 'field__label' }, 'מטבע'), h('span', { class: 'field__control' }, curSeg.el)));

  function analyze() {
    const res = parseHoldings(textarea.value);
    rows = res.rows.map((r) => ({ ...r, skip: false, investedRaw: '' }));
    if (res.currency) { currency = res.currency; curSeg.set(currency); }
    results.replaceChildren();
    if (!textarea.value.trim()) { toast('הדבק קודם טקסט'); return; }
    if (!rows.length) {
      results.append(h('div', { class: 'note note--warn' }, icon('alert', 20), h('div', { class: 'note__body' },
        'לא זוהו אחזקות. ודא שהעתקת את כל הרשימה (סימול, כמות יחידות ומחיר) ושהטקסט הודבק במלואו.')));
      return;
    }
    paintAll(res.skipped);
  }

  const submit = button({ label: 'ייבוא', type: 'submit' });

  function existingFor(ticker) {
    return store.getData().assets.find((a) => a.accountId === accountField.get() && a.ticker === ticker);
  }

  function paintAll(skipped = 0) {
    const list = h('div', { class: 'group import__list' });
    results.replaceChildren(
      h('h3', { class: 'form__heading' }, 'הגדרות לכל הנכסים החדשים'),
      h('div', { class: 'group group--form' }, accountField.el, typeField.el, curRow),
      h('h3', { class: 'form__heading' }, `זוהו ${rows.length} אחזקות`),
      list,
      h('p', { class: 'group-note' }, 'המסך אינו מציג עלות, ולכן אם לא תזין "עלות כוללת" לשורה, ההון המושקע יוגדר שווה לשווי והרווח יוצג כ־0 עד שתעדכן. בנכס קיים, ללא עלות נשמרת העלות הקיימת.'),
      skipped ? h('p', { class: 'group-note' }, `${skipped} שורות בלי כמות או מחיר דולגו.`) : null,
      submit);
    paintRows();
    accountField.input.onchange = paintRows;
  }

  function paintRows() {
    const list = results.querySelector('.import__list');
    if (!list) return;
    list.replaceChildren(...rows.map((r, i) => {
      const ex = existingFor(r.ticker);
      const inv = h('input', {
        class: 'import__inv', type: 'text', inputmode: 'decimal', dir: 'ltr', placeholder: ex ? `עלות (קיים ${fmtMoney(ex.invested, currency)})` : 'עלות כוללת (אופציונלי)',
        autocomplete: 'off', 'aria-label': `עלות כוללת עבור ${r.ticker}`,
      });
      inv.value = r.investedRaw;
      inv.addEventListener('input', () => { r.investedRaw = inv.value; });
      return h('div', { class: `import__row${r.skip ? ' is-skipped' : ''}` },
        h('div', { class: 'import__top' },
          h('span', { class: 'import__ticker' }, r.ticker),
          h('span', { class: `badge ${ex ? 'badge--upd' : 'badge--new'}` }, ex ? 'עדכון' : 'חדש'),
          h('span', { class: 'import__value' }, fmtMoney(r.value, currency, { d: 2 })),
          h('button', {
            class: 'import__skip', type: 'button', 'aria-label': r.skip ? `החזר את ${r.ticker}` : `הסר את ${r.ticker}`,
            onclick: () => { r.skip = !r.skip; paintRows(); updateSubmit(); },
          }, icon(r.skip ? 'undo' : 'close', 18))),
        h('div', { class: 'import__sub' }, `${fmtQty(r.quantity)} יח׳ × ${fmtMoney(r.price, currency, { d: 2 })}`),
        r.skip ? null : inv);
    }));
    updateSubmit();
  }

  function updateSubmit() {
    const n = rows.filter((r) => !r.skip).length;
    const label = submit.querySelector('span');
    if (label) label.textContent = n ? `ייבוא ${n} נכסים` : 'אין מה לייבא';
    submit.disabled = n === 0;
  }

  const form = h('form', { class: 'form', novalidate: true },
    h('div', { class: 'note' }, icon('info', 20), h('div', { class: 'note__body' },
      h('strong', null, 'איך מייבאים מצילום מסך? '),
      'פתח את הצילום באפליקציית "תמונות", לחץ והחזק על הטקסט עד שהוא מסומן, בחר "בחר הכול" ואז "העתק". חזור לכאן והדבק. הניתוח מתבצע במכשיר בלבד, ושום דבר לא נשלח החוצה.')),
    h('h3', { class: 'form__heading' }, 'טקסט מהצילום'),
    textarea,
    h('div', { class: 'import__actions' },
      h('button', {
        class: 'btn btn--secondary', type: 'button',
        onclick: async () => {
          try { textarea.value = await navigator.clipboard.readText(); analyze(); }
          catch { toast('אין גישה ללוח. הדבק ידנית בתיבה.'); textarea.focus(); }
        },
      }, icon('import', 18), h('span', null, 'הדבק מהלוח')),
      h('button', { class: 'btn btn--primary', type: 'button', onclick: analyze }, h('span', null, 'ניתוח'))),
    results);
  textarea.addEventListener('paste', () => setTimeout(analyze, 50));

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const chosen = rows.filter((r) => !r.skip);
    if (!chosen.length) return;
    const bad = chosen.find((r) => r.investedRaw.trim() && !(parseNum(r.investedRaw) >= 0));
    if (bad) { toast(`עלות לא תקינה ב־${bad.ticker}`, { kind: 'error' }); return; }
    const res = store.importHoldings({
      accountId: accountField.get(), currency, type: typeField.get(),
      rows: chosen.map((r) => ({
        ticker: r.ticker, quantity: r.quantity, value: r.value,
        invested: r.investedRaw.trim() ? parseNum(r.investedRaw) : null,
      })),
    });
    if (!res.ok) { toast(res.error, { kind: 'error' }); return; }
    toast(`יובאו ${res.created} חדשים, עודכנו ${res.updated}`, { kind: 'success' });
    onDone?.();
  });

  return form;
}
