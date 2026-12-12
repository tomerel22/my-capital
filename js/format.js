// עיצוב מספרים, מטבעות ותאריכים. כל המספרים מוצגים בכיוון LTR (מבודדים)
// כדי שסימנים וסמלי מטבע לא יתהפכו בתוך טקסט RTL.

const LRI = '⁦';
const PDI = '⁩';
const MINUS = '−';

const nfCache = new Map();
function nf(min, max) {
  const key = `${min}-${max}`;
  if (!nfCache.has(key)) {
    nfCache.set(key, new Intl.NumberFormat('en-US', { minimumFractionDigits: min, maximumFractionDigits: max }));
  }
  return nfCache.get(key);
}

export const CURRENCY_SYMBOL = { ILS: '₪', USD: '$' };
export const CURRENCY_LABEL = { ILS: 'שקל (₪)', USD: 'דולר ($)' };

const isoLtr = (s) => LRI + s + PDI;

/** פורמט סכום כספי. d = מספר ספרות אחרי הנקודה. sign = להציג + לערכים חיוביים. */
export function fmtMoney(value, currency = 'ILS', { d = 0, sign = false } = {}) {
  if (value == null || !Number.isFinite(value)) return '—';
  const rounded = Math.round(Math.abs(value) * 10 ** d) / 10 ** d;
  const negative = value < 0 && rounded !== 0;
  const body = nf(d, d).format(rounded);
  const prefix = negative ? MINUS : sign && rounded !== 0 ? '+' : '';
  return isoLtr(`${prefix}${CURRENCY_SYMBOL[currency] ?? ''}${body}`);
}

export function fmtPct(p, { sign = true, d = 1 } = {}) {
  if (p == null || !Number.isFinite(p)) return '—';
  const v = Math.round(Math.abs(p) * 100 * 10 ** d) / 10 ** d;
  const negative = p < 0 && v !== 0;
  const prefix = negative ? MINUS : sign && v !== 0 ? '+' : '';
  return isoLtr(`${prefix}${nf(d, d).format(v)}%`);
}

export function fmtQty(q) {
  if (q == null || !Number.isFinite(q)) return '—';
  return isoLtr(nf(0, 8).format(q));
}

export function fmtPlain(n, d = 4) {
  if (n == null || !Number.isFinite(n)) return '—';
  return isoLtr(nf(0, d).format(n));
}

/** קלט משתמש -> מספר. מקבל פסיקים כמפרידי אלפים, רווחים, ספרות ערביות-הודיות. */
export function parseNum(str) {
  if (typeof str === 'number') return str;
  if (str == null) return NaN;
  let s = String(str).trim();
  if (!s) return NaN;
  s = s.replace(/[‎‏⁦-⁩\s ]/g, '').replace(/[₪$]/g, '');
  s = s.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660));
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
  else if (/^-?\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.'); // 12,5 -> 12.5
  else s = s.replace(/,/g, '');
  if (!/^-?\d*\.?\d+$/.test(s) && !/^-?\d+\.$/.test(s)) return NaN;
  return Number(s);
}

export function todayISO() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function isoFromDate(d) {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

const dateFmt = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'short', year: 'numeric' });
const dateShortFmt = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'short' });
const timeFmt = new Intl.DateTimeFormat('he-IL', { hour: '2-digit', minute: '2-digit', hour12: false });

export function parseISODate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function fmtDate(iso) {
  return dateFmt.format(parseISODate(iso));
}

export function fmtDateShort(iso) {
  return dateShortFmt.format(parseISODate(iso));
}

function startOfDay(ts) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** "היום, 14:32" / "אתמול, 09:10" / "12 בדצמ׳ 2026" */
export function fmtWhen(ts) {
  if (!ts) return '—';
  const days = Math.round((startOfDay(Date.now()) - startOfDay(ts)) / 86400000);
  const time = timeFmt.format(ts);
  if (days === 0) return `היום, ${time}`;
  if (days === 1) return `אתמול, ${time}`;
  return `${dateFmt.format(ts)}`;
}

export function fmtAgo(ts) {
  if (!ts) return 'אף פעם';
  const days = Math.round((startOfDay(Date.now()) - startOfDay(ts)) / 86400000);
  if (days <= 0) return 'היום';
  if (days === 1) return 'אתמול';
  if (days < 30) return `לפני ${days} ימים`;
  if (days < 60) return 'לפני כחודש';
  if (days < 365) return `לפני ${Math.round(days / 30)} חודשים`;
  return `לפני ${(days / 365).toFixed(1).replace('.0', '')} שנים`;
}

export function daysSince(ts) {
  if (!ts) return Infinity;
  return Math.round((startOfDay(Date.now()) - startOfDay(ts)) / 86400000);
}

export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
export const round8 = (n) => Math.round((n + Number.EPSILON) * 1e8) / 1e8;
