// "לאן להשקיע": ממלאים סכום והעדפות, והאפליקציה בונה פרומפט מפורט להדבקה אצל עוזר AI.
// הכול מחושב במכשיר, ושום דבר לא נשלח: מעתיקים ומדביקים בעצמם.
import { h, icon, button, toast, segmented, switchEl } from '../ui.js';
import * as store from '../store.js';
import { parseNum } from '../format.js';
import { selectField } from '../forms.js';
import { screen, section, group, noteCard } from '../components.js';
import { DEFAULT_OPTS, GOALS, HORIZONS, RISKS, SCOPES, buildInvestPrompt } from '../promptBuilder.js';

const KEY = 'mycapital.invest.v1';

function loadOpts() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (raw && typeof raw === 'object') return { ...DEFAULT_OPTS, ...raw, scope: Array.isArray(raw.scope) ? raw.scope.filter((k) => SCOPES[k]) : DEFAULT_OPTS.scope };
  } catch { /* ignore */ }
  return { ...DEFAULT_OPTS, scope: [...DEFAULT_OPTS.scope] };
}
const saveOpts = (o) => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* ignore */ } };

async function copyText(text, area) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    area.focus();
    area.select();
    try { return document.execCommand('copy'); } catch { return false; }
  }
}

export function renderInvest() {
  const { assets, accounts } = store.getData();
  const back = { label: 'סקירה', href: '#/dashboard' };
  if (!assets.length) {
    return screen({
      title: 'לאן להשקיע', back, children: [noteCard('info', 'כדי לבנות פרומפט מותאם צריך לפחות נכס אחד בתיק. הוסף נכסים ואז חזור לכאן.')],
    });
  }
  const o = loadOpts();
  if (o.accountId && !accounts.some((a) => a.id === o.accountId)) o.accountId = '';

  const out = h('textarea', { class: 'invest__out', rows: 14, 'aria-label': 'הפרומפט שנוצר', spellcheck: 'false', dir: 'rtl' });
  const meta = h('p', { class: 'foot invest__meta' });
  const rebuild = () => {
    saveOpts(o);
    const { text } = buildInvestPrompt({ assets, accounts, rate: store.getRate(), opts: o, demo: store.isDemo() });
    out.value = text;
    meta.textContent = `${text.length.toLocaleString('he-IL')} תווים. אפשר לערוך את הטקסט לפני ההעתקה.`;
  };

  // סכום ומטבע
  const amount = h('input', { class: 'field__input field__input--num', type: 'text', inputmode: 'decimal', dir: 'ltr', autocomplete: 'off', placeholder: 'למשל 20,000', 'aria-label': 'סכום להשקעה' });
  amount.value = o.amount;
  amount.addEventListener('input', () => { o.amount = String(parseNum(amount.value) || ''); rebuild(); });
  const cur = segmented({ label: 'מטבע', value: o.currency, options: [{ value: 'ILS', label: '₪ שקל' }, { value: 'USD', label: '$ דולר' }], onChange: (v) => { o.currency = v; rebuild(); } });
  const amountRow = h('div', { class: 'field' }, h('label', { class: 'field__row' }, h('span', { class: 'field__label' }, 'סכום להשקעה'), h('span', { class: 'field__control' }, amount)));
  const curRow = h('div', { class: 'field field--seg' }, h('div', { class: 'field__row' }, h('span', { class: 'field__label' }, 'מטבע'), h('span', { class: 'field__control' }, cur.el)));

  const sel = (name, label, options, key, extra) => {
    const f = selectField({ name, label, options, value: o[key] });
    f.el.addEventListener('change', () => { o[key] = f.get(); extra?.(); rebuild(); });
    return f;
  };
  const account = sel('account', 'חשבון להשקעה', [{ value: '', label: 'אין העדפה' }, ...accounts.map((a) => ({ value: a.id, label: a.name }))], 'accountId');
  const horizon = sel('horizon', 'אופק השקעה', Object.entries(HORIZONS).map(([value, label]) => ({ value, label })), 'horizon');
  const risk = sel('risk', 'יחס לסיכון', Object.entries(RISKS).map(([value, label]) => ({ value, label })), 'risk');
  const goal = sel('goal', 'מטרה', Object.entries(GOALS).map(([value, label]) => ({ value, label })), 'goal');

  const chips = Object.entries(SCOPES).map(([k, label]) => {
    const b = h('button', { type: 'button', class: 'chip', 'aria-pressed': String(o.scope.includes(k)), onclick: () => {
      o.scope = o.scope.includes(k) ? o.scope.filter((x) => x !== k) : [...o.scope, k];
      b.setAttribute('aria-pressed', String(o.scope.includes(k)));
      rebuild();
    } }, label);
    return b;
  });

  const notes = h('textarea', { class: 'field__input invest__notes', rows: 2, maxlength: 300, placeholder: 'למשל: לא רוצה נשק או הימורים, צריך את הכסף בעוד שנתיים, יש לי כבר דירה', 'aria-label': 'מגבלות והערות' });
  notes.value = o.notes;
  notes.addEventListener('input', () => { o.notes = notes.value; rebuild(); });

  const toggle = (label, hint, key) => h('div', { class: 'row' },
    h('span', { class: 'row__main' }, h('span', { class: 'row__title' }, label), h('span', { class: 'row__sub' }, hint)),
    switchEl({ checked: o[key], label, onChange: (v) => { o[key] = v; rebuild(); } }));

  const copyBtn = button({
    label: 'העתקת הפרומפט', ic: 'doc', onClick: async () => {
      const ok = await copyText(out.value, out);
      toast(ok ? 'הועתק. הדבק בעוזר ה־AI שלך' : 'ההעתקה נכשלה. סמן את הטקסט והעתק ידנית', { kind: ok ? 'success' : 'error' });
    },
  });
  const shareBtn = navigator.share ? button({
    label: 'שיתוף…', kind: 'secondary', ic: 'export', onClick: async () => {
      try { await navigator.share({ text: out.value }); } catch { /* בוטל */ }
    },
  }) : null;

  rebuild();

  return screen({
    title: 'לאן להשקיע', subtitle: 'בונה פרומפט חכם לעוזר ה־AI שלך', back,
    className: 'screen--invest',
    children: [
      h('div', { class: 'group group--form' }, amountRow, curRow, account.el),
      section('העדפות', h('div', { class: 'group group--form' }, horizon.el, risk.el, goal.el)),
      section('מה לשקול', h('div', { class: 'chips', role: 'group', 'aria-label': 'מה לשקול' }, chips)),
      section('מגבלות והערות', h('div', { class: 'group group--form invest__notebox' }, notes)),
      section('פרטיות', group(
        toggle('סכומים מדויקים', 'כבוי: רק אחוזים, בלי שווי בשקלים', 'exact'),
        toggle('שמות החשבונות', 'כבוי: חשבון A, חשבון B…', 'names'),
        toggle('בקשה לבדיקת מיסוי בישראל', 'מס רווח הון, דיבידנד ומס עיזבון', 'tax'))),
      noteCard('info', 'הפרומפט כולל את הרכב התיק שלך. הדבק אותו רק בעוזר AI שאתה סומך עליו. אין בו מספרי חשבון או פרטים מזהים, והאפליקציה לא שולחת שום דבר בעצמה.'),
      section('הפרומפט', h('div', { class: 'invest__box' }, out, meta)),
      h('div', { class: 'invest__actions' }, copyBtn, shareBtn),
      h('p', { class: 'foot' }, 'התשובה של ה־AI היא מידע ולא ייעוץ השקעות. בדוק נתונים מרכזיים במקור לפני שאתה פועל.'),
    ],
  });
}
