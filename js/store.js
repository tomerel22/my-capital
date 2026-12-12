// שכבת האחסון: מצב אפליקציה אחד, נשמר ב-localStorage של הדפדפן בלבד.
// אין קריאות רשת כאן (שער דולר אוטומטי נמצא ב-prices.js). הקוד והגיבוי מופרדים: PIN ונתוני מכשיר נשמרים בנפרד ולא מיוצאים.

import { buildTransaction, newId, validateAccountInput, validateAssetInput, validateRate, undoStatus } from './finance.js';
import { emptyData, buildExport, parseBackup, sanitizeData } from './schema.js';
import { buildDemoData } from './demo.js';

const DATA_KEY = 'mycapital.data.v1';
const DEVICE_KEY = 'mycapital.device.v1';

let data = emptyData();
let device = { onboarded: false, lastBackupAt: null, autoLock: 60, autoRate: true, rateAt: null, quoteKey: '', quotesAt: null, taseUrl: '' };
const listeners = new Set();
let lastError = null;

function readJSON(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function init() {
  const dev = readJSON(DEVICE_KEY);
  if (dev && typeof dev === 'object') device = { ...device, ...dev };

  const raw = localStorage.getItem(DATA_KEY);
  if (raw == null) {
    // הפעלה ראשונה: נתוני דמו מסומנים
    data = buildDemoData();
    persist();
    return { firstRun: true, corrupt: false };
  }
  try {
    data = sanitizeData(JSON.parse(raw));
    return { firstRun: false, corrupt: false };
  } catch {
    try { localStorage.setItem(`${DATA_KEY}.corrupt`, raw); } catch { /* ignore */ }
    data = emptyData();
    persist();
    return { firstRun: false, corrupt: true };
  }
}

function persist() {
  try {
    localStorage.setItem(DATA_KEY, JSON.stringify(data));
    lastError = null;
    return true;
  } catch (e) {
    lastError = e;
    return false;
  }
}

function persistDevice() {
  try { localStorage.setItem(DEVICE_KEY, JSON.stringify(device)); } catch { /* ignore */ }
}

function emit() { for (const fn of listeners) fn(); }

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** מפעיל שינוי על העתק, שומר, ומשחזר אם השמירה נכשלה */
function mutate(fn) {
  const snapshot = JSON.stringify(data);
  const result = fn();
  if (!persist()) {
    data = JSON.parse(snapshot);
    throw new Error('השמירה נכשלה – ייתכן שאין מקום פנוי באחסון הדפדפן.');
  }
  emit();
  return result;
}

// ───────── קריאה ─────────
export const getData = () => data;
export const getDevice = () => device;
export const getRate = () => data.settings.usdIls;
export const isDemo = () => data.settings.demo;
export const getAccount = (id) => data.accounts.find((a) => a.id === id);
export const getAsset = (id) => data.assets.find((a) => a.id === id);
export const assetsOf = (accountId) => data.assets.filter((a) => a.accountId === accountId);
export const txOf = (assetId) =>
  data.transactions
    .filter((t) => t.assetId === assetId)
    .sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1));
export const recentTx = (n) =>
  [...data.transactions]
    .sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1))
    .slice(0, n);
export const lastUpdated = () => data.assets.reduce((m, a) => Math.max(m, a.updatedAt), 0) || null;
export const hasData = () => data.assets.length > 0 || data.accounts.length > 0;

// ───────── חשבונות ─────────
export function addAccount(input) {
  const v = validateAccountInput(input, data.accounts);
  if (!v.ok) return v;
  const account = { id: newId(), ...v.value, createdAt: Date.now() };
  mutate(() => data.accounts.push(account));
  return { ok: true, account };
}

export function updateAccount(id, input) {
  const v = validateAccountInput(input, data.accounts, id);
  if (!v.ok) return v;
  mutate(() => Object.assign(getAccount(id), v.value));
  return { ok: true };
}

export function deleteAccount(id) {
  mutate(() => {
    const assetIds = new Set(assetsOf(id).map((a) => a.id));
    data.transactions = data.transactions.filter((t) => !assetIds.has(t.assetId));
    data.assets = data.assets.filter((a) => a.accountId !== id);
    data.accounts = data.accounts.filter((a) => a.id !== id);
  });
}

// ───────── נכסים ─────────
export function addAsset(input) {
  const v = validateAssetInput(input, data.accounts);
  if (!v.ok) return v;
  const now = Date.now();
  const asset = { id: newId(), ...v.value, createdAt: now, updatedAt: now };
  mutate(() => data.assets.push(asset));
  return { ok: true, asset };
}

export function updateAsset(id, input) {
  const v = validateAssetInput(input, data.accounts);
  if (!v.ok) return v;
  mutate(() => {
    const a = getAsset(id);
    const valueChanged = a.value !== v.value.value || a.invested !== v.value.invested || a.quantity !== v.value.quantity;
    Object.assign(a, v.value);
    if (valueChanged) a.updatedAt = Date.now();
  });
  return { ok: true };
}

export function deleteAsset(id) {
  mutate(() => {
    data.transactions = data.transactions.filter((t) => t.assetId !== id);
    data.assets = data.assets.filter((a) => a.id !== id);
  });
}

/**
 * ייבוא אחזקות (למשל מטקסט שהועתק מצילום מסך). נכס קיים באותו חשבון עם אותו סימול מתעדכן
 * (כמות ושווי, ועלות רק אם הוזנה); אחרת נוצר נכס חדש. הכול בשמירה אחת.
 */
export function importHoldings({ accountId, currency, type, rows }) {
  if (!getAccount(accountId)) return { ok: false, error: 'בחר חשבון' };
  const now = Date.now();
  let created = 0;
  let updated = 0;
  const next = [];
  for (const r of rows) {
    const existing = data.assets.find((a) => a.accountId === accountId && a.ticker && a.ticker === r.ticker);
    const invested = Number.isFinite(r.invested) ? r.invested : null;
    if (existing) {
      const v = validateAssetInput({ ...existing, quantity: r.quantity, value: r.value, invested: invested ?? existing.invested }, data.accounts);
      if (!v.ok) return { ok: false, error: `${r.ticker}: ${Object.values(v.errors)[0]}` };
      next.push({ existing, patch: v.value });
    } else {
      const v = validateAssetInput({
        accountId, type, name: r.name || r.ticker, ticker: r.ticker, currency: r.currency ?? currency,
        quantity: r.quantity, value: r.value, invested: invested ?? r.value,
      }, data.accounts);
      if (!v.ok) return { ok: false, error: `${r.ticker}: ${Object.values(v.errors)[0]}` };
      next.push({ fresh: v.value });
    }
  }
  mutate(() => {
    for (const n of next) {
      if (n.existing) { Object.assign(n.existing, n.patch, { updatedAt: now }); updated++; }
      else { data.assets.push({ id: newId(), ...n.fresh, createdAt: now, updatedAt: now }); created++; }
    }
  });
  return { ok: true, created, updated };
}

// ───────── פעולות ─────────
export function recordTransaction(assetId, input, { date, note }) {
  const asset = getAsset(assetId);
  if (!asset) return { ok: false, errors: { _: 'הנכס לא נמצא' } };
  const lastCreated = data.transactions.reduce((m, t) => Math.max(m, t.createdAt), 0);
  const now = Math.max(Date.now(), lastCreated + 1);
  const res = buildTransaction(asset, input, { date, note, now });
  if (!res.ok) return res;
  mutate(() => {
    data.transactions.push(res.tx);
    Object.assign(asset, res.asset);
  });
  return { ok: true, tx: res.tx };
}

export function undoTransaction(txId) {
  const tx = data.transactions.find((t) => t.id === txId);
  const asset = tx && getAsset(tx.assetId);
  if (!tx || !asset) return { ok: false, reason: 'הפעולה לא נמצאה' };
  const st = undoStatus(asset, tx, data.transactions);
  if (!st.ok) return st;
  mutate(() => {
    Object.assign(asset, tx.before, { updatedAt: Date.now() });
    data.transactions = data.transactions.filter((t) => t.id !== txId);
  });
  return { ok: true };
}

// ───────── הגדרות ─────────
export function setRate(raw) {
  const v = validateRate(raw);
  if (!v.ok) return v;
  mutate(() => { data.settings.usdIls = v.value; });
  return { ok: true };
}

/** שער ידני מכבה את העדכון האוטומטי, כדי שלא יידרס */
export function setRateManual(raw) {
  const r = setRate(raw);
  if (r.ok) { device.autoRate = false; persistDevice(); emit(); }
  return r;
}

export function setAutoRate(on) {
  device.autoRate = !!on;
  persistDevice();
  emit();
}

/** שער שהתקבל מהרשת (לא נכנס להיסטוריית שינויים; רק שומר שער וזמן) */
export function applyFetchedRate(rate) {
  const v = validateRate(rate);
  if (!v.ok) return v;
  device.rateAt = Date.now();
  persistDevice();
  if (v.value !== data.settings.usdIls) mutate(() => { data.settings.usdIls = v.value; });
  else emit();
  return { ok: true };
}

/** מפתח שירות המחירים נשמר במכשיר בלבד, ולא נכנס לגיבוי */
export function setQuoteKey(key) {
  device.quoteKey = String(key ?? '').trim().slice(0, 80);
  if (!device.quoteKey) device.quotesAt = null;
  persistDevice();
  emit();
}

/** כתובת שרת מחירי ת"א (Cloudflare Worker של המשתמש). נשמרת במכשיר בלבד. */
export function setTaseUrl(raw) {
  const v = String(raw ?? '').trim();
  if (!v) { device.taseUrl = ''; persistDevice(); emit(); return { ok: true }; }
  let u;
  try { u = new URL(v); } catch { return { ok: false, error: 'כתובת לא תקינה' }; }
  if (u.protocol !== 'https:' || !u.hostname.endsWith('.workers.dev')) return { ok: false, error: 'הכתובת צריכה להיות מהצורה https://….workers.dev' };
  device.taseUrl = `${u.origin}${u.pathname === '/' ? '' : u.pathname}`;
  persistDevice();
  emit();
  return { ok: true };
}

/**
 * מפתח תמחור של נכס, או null אם אי אפשר לתמחר אוטומטית:
 * מניה/ETF בדולר -> הסימול (Finnhub); נייר ישראלי בשקל (מספר נייר או סימול) -> "<סימול>.TA" (רק אם הוגדר שרת ת"א)
 */
export function quoteKeyOf(a) {
  if (a.type !== 'stock' || !a.ticker || !(a.quantity > 0)) return null;
  const t = a.ticker.toUpperCase();
  if (a.currency === 'USD' && /^[A-Z][A-Z0-9.\-]{0,9}$/.test(t) && !t.endsWith('.TA')) return t;
  if (a.currency === 'ILS' && device.taseUrl && /^[A-Z0-9.\-]{1,15}$/.test(t)) return t.endsWith('.TA') ? t : `${t}.TA`;
  return null;
}
export const quotable = (a) => quoteKeyOf(a) !== null;

/** מעדכן שווי נכסים מתומחרים: prices = { מפתח_תמחור: מחיר }. שורה אחת לכל נכס, בלי פעולה בהיסטוריה */
export function applyQuotes(prices) {
  const now = Date.now();
  let updated = 0;
  const targets = data.assets.filter((a) => prices[quoteKeyOf(a)] > 0);
  device.quotesAt = now;
  persistDevice();
  if (!targets.length) { emit(); return 0; }
  mutate(() => {
    for (const a of targets) {
      const value = Math.round(a.quantity * prices[quoteKeyOf(a)] * 100) / 100;
      if (value !== a.value) { a.value = value; a.updatedAt = now; updated++; }
    }
  });
  return updated;
}

export function setAutoLock(seconds) {
  device.autoLock = seconds;
  persistDevice();
  emit();
}

export function markOnboarded() {
  device.onboarded = true;
  persistDevice();
}

// ───────── גיבוי ושחזור ─────────
export function exportBackup() {
  const json = JSON.stringify(buildExport(data), null, 2);
  return { json, filename: `my-capital-backup-${new Date().toISOString().slice(0, 10)}.json` };
}

export function markBackedUp() {
  device.lastBackupAt = Date.now();
  persistDevice();
  emit();
}

/** בדיקה בלבד – מחזיר סיכום או זורק DataError */
export function previewImport(text) {
  const parsed = parseBackup(text);
  return { parsed, counts: { accounts: parsed.accounts.length, assets: parsed.assets.length, transactions: parsed.transactions.length } };
}

export function applyImport(parsed) {
  mutate(() => { data = parsed; });
}

export function loadDemo() {
  mutate(() => { data = buildDemoData(); });
}

export function clearAll() {
  mutate(() => { data = emptyData(); });
}

export const backupOverdue = () => {
  if (!data.assets.length || data.settings.demo) return false;
  const t = device.lastBackupAt;
  return !t || Date.now() - t > 30 * 86400000;
};

export const lastSaveError = () => lastError;
