// ייבוא אחזקות מצילום מסך (זיהוי תמונה במכשיר) או מטקסט מועתק. הניתוח מתבצע במכשיר בלבד.

import { h, icon, button, segmented, toast } from '../ui.js';
import * as store from '../store.js';
import { parseHoldings } from '../importText.js';
import { recognizeHoldings } from '../ocr.js';
import { ASSET_TYPES, ASSET_TYPE_KEYS, CURRENCIES } from '../finance.js';
import { fmtMoney, fmtQty, parseNum } from '../format.js';
import { selectField } from '../forms.js';
import { lookupQuote } from '../quoteSync.js';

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

  const fileInput = h('input', { class: 'import__file', type: 'file', accept: 'image/*', multiple: true, 'aria-label': 'בחירת צילומי מסך' });
  fileInput.addEventListener('change', onPick);
  const progress = h('span', null, 'מכין…');
  const pickBtn = h('button', { class: 'btn btn--primary', type: 'button', onclick: () => fileInput.click() },
    icon('import', 18), h('span', null, 'בחירת צילום מסך'));

  const accountField = selectField({ name: 'accountId', label: 'חשבון', options: accounts.map((a) => ({ value: a.id, label: a.name })), value: accounts[0].id });
  const typeField = selectField({ name: 'type', label: 'סוג נכס', options: ASSET_TYPE_KEYS.map((k) => ({ value: k, label: ASSET_TYPES[k].label })), value: 'stock' });
  const curSeg = segmented({
    label: 'מטבע', value: currency,
    options: CURRENCIES.map((c) => ({ value: c, label: c === 'ILS' ? '₪ שקל' : '$ דולר' })),
    onChange: (v) => { currency = v; paintRows(); },
  });
  const curRow = h('div', { class: 'field field--seg' }, h('div', { class: 'field__row' }, h('span', { class: 'field__label' }, 'מטבע'), h('span', { class: 'field__control' }, curSeg.el)));

  function showRows(parsed, cur, skipped, emptyMsg) {
    rows = parsed.map((r) => ({
      ticker: r.ticker, qtyRaw: r.quantity ? String(r.quantity) : '', priceRaw: r.price ? String(r.price) : '', skip: false, investedRaw: '', nameRaw: r.name ?? '', cur: r.currency ?? null,
    }));
    if (cur) { currency = cur; curSeg.set(currency); }
    results.replaceChildren();
    if (!rows.length) {
      results.append(h('div', { class: 'note note--warn' }, icon('alert', 20), h('div', { class: 'note__body' }, emptyMsg)));
      return;
    }
    paintAll(skipped);
  }

  function analyze() {
    if (!textarea.value.trim()) { results.replaceChildren(); toast('הדבק קודם טקסט'); return; }
    const res = parseHoldings(textarea.value);
    showRows(res.rows, res.currency, res.skipped,
      'לא זוהו אחזקות. ודא שהעתקת את כל הרשימה (סימול, כמות יחידות ומחיר) ושהטקסט הודבק במלואו.');
  }

  let busy = false;
  async function onPick() {
    const files = [...fileInput.files];
    fileInput.value = '';
    if (!files.length || busy) return;
    busy = true;
    pickBtn.disabled = true;
    results.replaceChildren(h('div', { class: 'import__busy', role: 'status' }, h('span', { class: 'spinner', 'aria-hidden': 'true' }), progress));
    try {
      const res = await recognizeHoldings(files, (m) => { progress.textContent = m; });
      showRows(res.rows, res.currency, 0,
        'לא הצלחתי לזהות אחזקות בתמונה. נסה צילום מסך ברור וחתוך יותר שמראה את הסימול, הכמות והמחיר של כל נייר, או הדבק טקסט למטה.');
      if (rows.length) toast('בדוק את הנתונים לפני הייבוא', { kind: 'success' });
    } catch (err) {
      results.replaceChildren(h('div', { class: 'note note--warn' }, icon('alert', 20), h('div', { class: 'note__body' },
        err?.message || 'הזיהוי נכשל. אפשר להדביק טקסט במקום.')));
    } finally { busy = false; pickBtn.disabled = false; }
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
      h('button', {
        class: 'btn btn--secondary import__add', type: 'button',
        onclick: () => { rows.push({ ticker: '', qtyRaw: '', priceRaw: '', skip: false, investedRaw: '', nameRaw: '', cur: null }); paintRows(); list.lastElementChild?.querySelector('.import__in--t')?.focus(); },
      }, icon('plus', 18), h('span', null, 'הוספת נייר שלא זוהה')),
      h('p', { class: 'group-note' }, 'כשמוגדר מפתח מחירים, מחיר חסר מושלם אוטומטית לפי הסימול. המסך אינו מציג עלות, ולכן אם לא תזין "עלות כוללת" לשורה, ההון המושקע יוגדר שווה לשווי והרווח יוצג כ־0 עד שתעדכן. בנכס קיים, ללא עלות נשמרת העלות הקיימת.'),
      skipped ? h('p', { class: 'group-note' }, `${skipped} שורות בלי כמות או מחיר דולגו.`) : null,
      submit);
    paintRows();
    accountField.input.onchange = paintRows;
    rows.forEach((r) => autofill(r));
  }

  /** משלים מחיר אוטומטית לשורה בלי מחיר (אם יש מפתח והנייר אמריקאי) */
  async function autofill(r) {
    const t = r.ticker.trim().toUpperCase();
    if (!t || r.priceRaw.trim() || r.fetching) return;
    r.fetching = true;
    r.priceEl?.setAttribute('placeholder', 'מביא…');
    const q = await lookupQuote(t, { withName: false, currency: r.cur ?? currency });
    r.fetching = false;
    r.priceEl?.setAttribute('placeholder', q.price ? '' : 'הזן מחיר');
    if (q.price && !r.priceRaw.trim() && r.ticker.trim().toUpperCase() === t) {
      r.priceRaw = String(q.price);
      if (r.priceEl) r.priceEl.value = r.priceRaw;
      r.upd?.();
      updateSubmit();
    }
  }

  const rowValue = (r) => {
    const q = parseNum(r.qtyRaw), p = parseNum(r.priceRaw);
    return q > 0 && p > 0 ? Math.round(q * p * 100) / 100 : null;
  };

  function field(label, cls, value, mode, onInput, onChange, ref) {
    const i = h('input', { class: `import__in ${cls}`, type: 'text', inputmode: mode, dir: 'ltr', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': label });
    i.value = value;
    i.addEventListener('input', () => onInput(i.value));
    if (onChange) i.addEventListener('change', onChange);
    ref?.(i);
    return h('label', { class: 'import__cell' }, h('span', { class: 'import__lab' }, label), i);
  }

  function paintRows() {
    const list = results.querySelector('.import__list');
    if (!list) return;
    list.replaceChildren(...rows.map((r, i) => {
      const ex = existingFor(r.ticker.trim().toUpperCase());
      const inv = h('input', {
        class: 'import__inv', type: 'text', inputmode: 'decimal', dir: 'ltr', placeholder: ex ? `עלות (קיים ${fmtMoney(ex.invested, currency)})` : 'עלות כוללת (אופציונלי)',
        autocomplete: 'off', 'aria-label': `עלות כוללת עבור ${r.ticker}`,
      });
      const nameIn = h('input', { class: 'import__inv import__name', type: 'text', dir: 'auto', placeholder: 'שם הנכס (אופציונלי)', autocomplete: 'off', 'aria-label': `שם עבור ${r.ticker}` });
      nameIn.value = r.nameRaw;
      nameIn.addEventListener('input', () => { r.nameRaw = nameIn.value; });
      inv.value = r.investedRaw;
      inv.addEventListener('input', () => { r.investedRaw = inv.value; });
      const rc = () => r.cur ?? currency;
      const valueEl = h('span', { class: 'import__value' }, fmtMoney(rowValue(r), rc(), { d: 2 }));
      const badge = h('span', { class: `badge ${ex ? 'badge--upd' : 'badge--new'}` }, ex ? 'עדכון' : 'חדש');
      const upd = r.upd = () => {
        valueEl.textContent = rowValue(r) == null ? '—' : fmtMoney(rowValue(r), rc(), { d: 2 });
        const e2 = existingFor(r.ticker.trim().toUpperCase());
        badge.className = `badge ${e2 ? 'badge--upd' : 'badge--new'}`;
        badge.textContent = e2 ? 'עדכון' : 'חדש';
      };
      return h('div', { class: `import__row${r.skip ? ' is-skipped' : ''}` },
        h('div', { class: 'import__top' },
          badge,
          h('button', {
            class: 'import__cur', type: 'button', 'aria-label': 'מטבע השורה, לחיצה להחלפה',
            onclick: () => { r.cur = rc() === 'ILS' ? 'USD' : 'ILS'; paintRows(); },
          }, rc() === 'ILS' ? '₪' : '$'),
          valueEl,
          h('button', {
            class: 'import__skip', type: 'button', 'aria-label': r.skip ? `החזר את ${r.ticker}` : `הסר את ${r.ticker}`,
            onclick: () => { r.skip = !r.skip; paintRows(); updateSubmit(); },
          }, icon(r.skip ? 'undo' : 'close', 18))),
        r.skip ? h('div', { class: 'import__sub' }, r.ticker) : h('div', { class: 'import__grid' },
          field('סימול', 'import__in--t', r.ticker, 'text', (v) => { r.ticker = v; upd(); }, () => autofill(r)),
          field('יחידות', '', r.qtyRaw, 'decimal', (v) => { r.qtyRaw = v; upd(); }),
          field('מחיר', '', r.priceRaw, 'decimal', (v) => { r.priceRaw = v; upd(); }, null, (el) => { r.priceEl = el; })),
        r.skip ? null : nameIn,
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
      h('strong', null, 'ייבוא מצילום מסך. '),
      'בחר צילום (או כמה) של רשימת האחזקות מהאפליקציה של הברוקר. הזיהוי מתבצע במכשיר בלבד, ושום תמונה לא נשלחת החוצה. בפעם הראשונה ייטענו קבצי הזיהוי מהאתר עצמו (כ־11MB).')),
    h('div', { class: 'import__actions import__actions--solo' }, pickBtn, fileInput),
    results,
    h('details', { class: 'import__alt' },
      h('summary', null, 'או הדבקת טקסט במקום תמונה'),
      h('p', { class: 'group-note' }, 'בתמונות: לחץ והחזק על הטקסט, בחר "בחר הכול" ואז "העתק", וחזור להדביק כאן.'),
      textarea,
      h('div', { class: 'import__actions' },
        h('button', {
          class: 'btn btn--secondary', type: 'button',
          onclick: async () => {
            try { textarea.value = await navigator.clipboard.readText(); analyze(); }
            catch { toast('אין גישה ללוח. הדבק ידנית בתיבה.'); textarea.focus(); }
          },
        }, icon('import', 18), h('span', null, 'הדבק מהלוח')),
        h('button', { class: 'btn btn--secondary', type: 'button', onclick: analyze }, h('span', null, 'ניתוח')))));
  textarea.addEventListener('paste', () => setTimeout(analyze, 50));

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const chosen = rows.filter((r) => !r.skip);
    if (!chosen.length) return;
    const bad = chosen.find((r) => r.investedRaw.trim() && !(parseNum(r.investedRaw) >= 0));
    if (bad) { toast(`עלות לא תקינה ב־${bad.ticker}`, { kind: 'error' }); return; }
    const inc = chosen.find((r) => !r.ticker.trim() || rowValue(r) == null);
    if (inc) { toast(`חסר סימול, כמות או מחיר תקינים${inc.ticker.trim() ? ` ב־${inc.ticker.trim()}` : ''}`, { kind: 'error' }); return; }
    const res = store.importHoldings({
      accountId: accountField.get(), currency, type: typeField.get(),
      rows: chosen.map((r) => ({
        ticker: r.ticker.trim().toUpperCase(), quantity: parseNum(r.qtyRaw), value: rowValue(r),
        currency: r.cur ?? undefined, name: r.nameRaw.trim() || undefined,
        invested: r.investedRaw.trim() ? parseNum(r.investedRaw) : null,
      })),
    });
    if (!res.ok) { toast(res.error, { kind: 'error' }); return; }
    toast(`יובאו ${res.created} חדשים, עודכנו ${res.updated}`, { kind: 'success' });
    onDone?.();
  });

  return form;
}
