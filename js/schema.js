// אימות וניקוי נתונים בטעינה מהאחסון ובייבוא קובץ גיבוי.
// שום שדה לא נכנס לאפליקציה בלי בדיקת טיפוס, טווח ואורך.

import { MANUAL_CATEGORIES } from './classify.js';
import { ACCOUNT_KINDS, ASSET_TYPES, CURRENCIES, MAX_AMOUNT, TX_TYPES } from './finance.js';

export const SCHEMA_VERSION = 1;
export const APP_ID = 'my-capital';

export class DataError extends Error {}

const fail = (msg) => { throw new DataError(msg); };
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const str = (v, max, what) => {
  if (typeof v !== 'string') fail(`${what}: ערך טקסט חסר`);
  return v.slice(0, max);
};
const numIn = (v, min, max, what) => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) fail(`${what}: מספר לא תקין`);
  return v;
};
const optNum = (v, what) => (v == null ? null : numIn(v, 0, MAX_AMOUNT, what));
const ts = (v, what) => numIn(v, 0, 4102444800000, what);
const isoDate = (v, what) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) fail(`${what}: תאריך לא תקין`);
  return v;
};

function snapshot(v, what) {
  if (!isObj(v)) fail(`${what}: תמונת מצב חסרה`);
  return {
    quantity: numIn(v.quantity, 0, MAX_AMOUNT, what),
    invested: numIn(v.invested, 0, MAX_AMOUNT, what),
    value: numIn(v.value, 0, MAX_AMOUNT, what),
  };
}

/** מקבל אובייקט נתונים גולמי ומחזיר עותק נקי, או זורק DataError בעברית */
export function sanitizeData(raw) {
  if (!isObj(raw)) fail('מבנה הנתונים אינו תקין');
  if (!Array.isArray(raw.accounts) || !Array.isArray(raw.assets) || !Array.isArray(raw.transactions)) {
    fail('חסרות רשימות חשבונות, נכסים או פעולות');
  }
  if (raw.accounts.length > 500 || raw.assets.length > 5000 || raw.transactions.length > 50000) {
    fail('הקובץ גדול מהצפוי');
  }

  const settings = isObj(raw.settings) ? raw.settings : {};
  const rate = settings.usdIls;
  const out = {
    settings: {
      usdIls: numIn(rate ?? 3.6, 0.5, 20, 'שער דולר'),
      demo: settings.demo === true,
    },
    accounts: [],
    assets: [],
    transactions: [],
  };

  const accountIds = new Set();
  for (const a of raw.accounts) {
    if (!isObj(a)) fail('חשבון לא תקין');
    const id = str(a.id, 64, 'מזהה חשבון');
    if (!id || accountIds.has(id)) fail('מזהה חשבון כפול או ריק');
    accountIds.add(id);
    out.accounts.push({
      id,
      name: str(a.name, 40, 'שם חשבון').trim() || fail('שם חשבון ריק'),
      kind: ACCOUNT_KINDS[a.kind] ? a.kind : 'other',
      createdAt: ts(a.createdAt ?? Date.now(), 'תאריך יצירה'),
    });
  }

  const assetIds = new Set();
  for (const a of raw.assets) {
    if (!isObj(a)) fail('נכס לא תקין');
    const id = str(a.id, 64, 'מזהה נכס');
    if (!id || assetIds.has(id)) fail('מזהה נכס כפול או ריק');
    assetIds.add(id);
    if (!accountIds.has(a.accountId)) fail('נכס מקושר לחשבון שלא קיים');
    if (!ASSET_TYPES[a.type]) fail('סוג נכס לא מוכר');
    if (!CURRENCIES.includes(a.currency)) fail('מטבע לא מוכר');
    out.assets.push({
      id,
      accountId: a.accountId,
      type: a.type,
      name: str(a.name, 60, 'שם נכס').trim() || fail('שם נכס ריק'),
      ticker: typeof a.ticker === 'string' ? a.ticker.slice(0, 24) : '',
      currency: a.currency,
      quantity: numIn(a.quantity ?? 0, 0, MAX_AMOUNT, 'כמות'),
      invested: numIn(a.invested, 0, MAX_AMOUNT, 'הון מושקע'),
      value: numIn(a.value, 0, MAX_AMOUNT, 'שווי'),
      createdAt: ts(a.createdAt ?? Date.now(), 'תאריך יצירה'),
      updatedAt: ts(a.updatedAt ?? a.createdAt ?? Date.now(), 'תאריך עדכון'),
      balanceAt: ts(a.balanceAt ?? a.updatedAt ?? a.createdAt ?? Date.now(), 'תאריך יתרה'),
      monthly: cleanMonthly(a.monthly),
      cls: typeof a.cls === 'string' && MANUAL_CATEGORIES.includes(a.cls) ? a.cls : '',
    });
  }

  const txIds = new Set();
  for (const t of raw.transactions) {
    if (!isObj(t)) fail('פעולה לא תקינה');
    const id = str(t.id, 64, 'מזהה פעולה');
    if (!id || txIds.has(id)) fail('מזהה פעולה כפול או ריק');
    txIds.add(id);
    if (!assetIds.has(t.assetId)) fail('פעולה מקושרת לנכס שלא קיים');
    if (!TX_TYPES[t.type]) fail('סוג פעולה לא מוכר');
    out.transactions.push({
      id,
      assetId: t.assetId,
      type: t.type,
      date: isoDate(t.date, 'תאריך פעולה'),
      quantity: optNum(t.quantity, 'כמות בפעולה'),
      price: optNum(t.price, 'מחיר בפעולה'),
      amount: numIn(t.amount, 0, MAX_AMOUNT, 'סכום פעולה'),
      realized: t.realized == null ? null : numIn(t.realized, -MAX_AMOUNT, MAX_AMOUNT, 'רווח ממומש'),
      note: typeof t.note === 'string' ? t.note.slice(0, 120) : '',
      before: snapshot(t.before, 'מצב לפני'),
      after: snapshot(t.after, 'מצב אחרי'),
      createdAt: ts(t.createdAt ?? Date.now(), 'זמן יצירה'),
    });
  }
  return out;
}

/** הפקדה חודשית אוטומטית לנכס בלי כמות: { amount, day (1-28), last: 'YYYY-MM' } או null */
function cleanMonthly(m) {
  if (!isObj(m)) return null;
  const amount = Number(m.amount), day = Number(m.day);
  if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT) return null;
  if (!Number.isInteger(day) || day < 1 || day > 28) return null;
  if (typeof m.last !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(m.last)) return null;
  return { amount: Math.round(amount * 100) / 100, day, last: m.last };
}

export const emptyData = () => ({
  settings: { usdIls: 3.6, demo: false },
  accounts: [],
  assets: [],
  transactions: [],
});

export function buildExport(data) {
  return {
    app: APP_ID,
    schema: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      settings: { usdIls: data.settings.usdIls, demo: data.settings.demo },
      accounts: data.accounts,
      assets: data.assets,
      transactions: data.transactions,
    },
  };
}

/** מפענח טקסט של קובץ גיבוי */
export function parseBackup(text) {
  if (typeof text !== 'string' || text.length > 20 * 1024 * 1024) fail('הקובץ גדול מדי');
  let json;
  try { json = JSON.parse(text); } catch { fail('הקובץ אינו JSON תקין'); }
  if (!isObj(json) || json.app !== APP_ID) fail('זה לא קובץ גיבוי של "ההון שלי"');
  if (json.schema !== SCHEMA_VERSION) fail('גרסת הגיבוי אינה נתמכת');
  return sanitizeData(json.data);
}
