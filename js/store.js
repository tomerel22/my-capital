// שכבת האחסון: מצב אפליקציה אחד, נשמר ב-localStorage של הדפדפן בלבד.
// אין קריאות רשת כאן (שער דולר אוטומטי נמצא ב-prices.js). הקוד והגיבוי מופרדים: PIN ונתוני מכשיר נשמרים בנפרד ולא מיוצאים.

import { ASSET_TYPES, MAX_AMOUNT, buildTransaction, newId, validateAccountInput, validateAssetInput, validateRate, undoStatus } from './finance.js';
import { emptyData, buildExport, parseBackup, sanitizeData } from './schema.js';
import { buildDemoData } from './demo.js';
import { MANUAL_CATEGORIES } from './classify.js';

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
  const asset = { id: newId(), ...v.value, createdAt: now, updatedAt: now, balanceAt: now, monthly: null };
  mutate(() => data.assets.push(asset));
  return { ok: true, asset };
}

export function updateAsset(id, input) {
  const v = validateAssetInput(input, data.accounts);
  if (!v.ok) return v;
  mutate(() => {
    const a = getAsset(id);
    const before = a.value;
    const valueChanged = a.value !== v.value.value || a.invested !== v.value.invested || a.quantity !== v.value.quantity;
    Object.assign(a, v.value);
    if (valueChanged) { a.updatedAt = Date.now(); if (a.value !== before) a.balanceAt = a.updatedAt; }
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
      // נייר שנוסף בלי שם (השם הוא המספר) מקבל את השם שזוהה מהצילום
      const name = r.name && (!existing.name || existing.name === existing.ticker) ? r.name : existing.name;
      const v = validateAssetInput({ ...existing, name, quantity: r.quantity, value: r.value, invested: invested ?? existing.invested }, data.accounts);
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
      else { data.assets.push({ id: newId(), ...n.fresh, createdAt: now, updatedAt: now, balanceAt: now, monthly: null }); created++; }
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
    if (input.type === 'valuation') asset.balanceAt = now;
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

// ───────── קופות, פנסיה והשתלמות ─────────
const pad = (n) => String(n).padStart(2, '0');
const ymOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;

/** מגדיר/מבטל הפקדה חודשית אוטומטית לנכס בלי כמות. ההפקדה של החודש הנוכחי נחשבת כבר כלולה ביתרה אם היום עבר את יום ההפקדה. */
/** הפקדה חודשית: קרנות/פנסיה. קנייה חודשית: קריפטו */
export const monthlyOk = (a) => !ASSET_TYPES[a.type].qty || a.type === 'crypto';

export function setMonthly(assetId, monthly, today = new Date()) {
  const a = getAsset(assetId);
  if (!a || !monthlyOk(a)) return { ok: false, error: 'לא רלוונטי לנכס הזה' };
  if (!monthly) { mutate(() => { a.monthly = null; }); return { ok: true }; }
  const amount = Number(monthly.amount), day = Math.round(Number(monthly.day));
  if (!(amount > 0) || amount > MAX_AMOUNT) return { ok: false, error: a.type === 'crypto' ? 'סכום קנייה לא תקין' : 'סכום הפקדה לא תקין' };
  if (!(day >= 1 && day <= 28)) return { ok: false, error: 'יום בחודש בין 1 ל־28' };
  const prev = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const last = today.getDate() >= day ? ymOf(today) : ymOf(prev);
  mutate(() => { a.monthly = { amount: Math.round(amount * 100) / 100, day, last }; });
  return { ok: true };
}

/** רושם הפקדות חודשיות שהגיע זמנן (עד 24 חודשים אחורה). מחזיר כמה הפקדות נרשמו. */
export function applyMonthlyDeposits(today = new Date()) {
  const plans = [];
  const base = Date.now();
  let seq = Math.max(base, data.transactions.reduce((m, t) => Math.max(m, t.createdAt), 0) + 1);
  for (const a of data.assets) {
    const m = a.monthly;
    if (!m || ASSET_TYPES[a.type].qty) continue;
    const [ly, lm] = m.last.split('-').map(Number);
    let cur = { ...a };
    const txs = [];
    let lastApplied = m.last;
    for (let i = ly * 12 + (lm - 1) + 1, n = 0; n < 24; i++, n++) {
      const y = Math.floor(i / 12), mo = i % 12;
      const due = new Date(y, mo, m.day);
      if (due > today) break;
      const res = buildTransaction(cur, { type: 'deposit', amount: m.amount }, { date: `${y}-${pad(mo + 1)}-${pad(m.day)}`, note: 'הפקדה חודשית אוטומטית', now: seq++ });
      if (!res.ok) break;
      txs.push(res.tx);
      cur = res.asset;
      lastApplied = `${y}-${pad(mo + 1)}`;
    }
    if (txs.length) plans.push({ a, txs, cur, lastApplied });
  }
  if (!plans.length) return 0;
  mutate(() => {
    for (const p of plans) {
      data.transactions.push(...p.txs);
      Object.assign(p.a, p.cur, { monthly: { ...p.a.monthly, last: p.lastApplied }, balanceAt: p.a.balanceAt });
    }
  });
  return plans.reduce((n, p) => n + p.txs.length, 0);
}

/** קניות חודשיות של קריפטו שהגיע זמנן: [{ assetId, symbol, currency, ym, date, amount }] עד 24 חודשים אחורה */
export function dueMonthlyBuys(today = new Date()) {
  const out = [];
  for (const a of data.assets) {
    const m = a.monthly;
    if (a.type !== 'crypto' || !m || !a.ticker) continue;
    const [ly, lm] = m.last.split('-').map(Number);
    for (let i = ly * 12 + (lm - 1) + 1, n = 0; n < 24; i++, n++) {
      const y = Math.floor(i / 12), mo = i % 12;
      if (new Date(y, mo, m.day) > today) break;
      out.push({ assetId: a.id, symbol: a.ticker.toUpperCase(), currency: a.currency, ym: `${y}-${pad(mo + 1)}`, date: `${y}-${pad(mo + 1)}-${pad(m.day)}`, amount: m.amount });
    }
  }
  return out;
}

/** רושם קניות חודשיות. items = תוצאות dueMonthlyBuys עם price (במטבע הנכס), לפי הסדר. מחזיר כמה נרשמו. */
export function applyMonthlyBuys(items) {
  const byAsset = new Map();
  for (const it of items) if (it.price > 0) (byAsset.get(it.assetId) ?? byAsset.set(it.assetId, []).get(it.assetId)).push(it);
  const plans = [];
  let seq = Math.max(Date.now(), data.transactions.reduce((m, t) => Math.max(m, t.createdAt), 0) + 1);
  for (const [id, list] of byAsset) {
    const a = getAsset(id);
    if (!a?.monthly) continue;
    let cur = { ...a }, last = a.monthly.last;
    const txs = [];
    for (const it of list) {
      if (it.ym <= last) continue;
      const price = Math.round(it.price * 1e6) / 1e6;
      const quantity = Math.round((it.amount / price) * 1e8) / 1e8;
      const res = buildTransaction(cur, { type: 'buy', quantity, price }, { date: it.date, note: 'קנייה חודשית אוטומטית', now: seq++ });
      if (!res.ok) break;
      txs.push(res.tx); cur = res.asset; last = it.ym;
    }
    if (txs.length) plans.push({ a, txs, cur, last });
  }
  if (!plans.length) return 0;
  mutate(() => {
    for (const p of plans) {
      data.transactions.push(...p.txs);
      Object.assign(p.a, p.cur, { monthly: { ...p.a.monthly, last: p.last } });
    }
  });
  return plans.reduce((n, p) => n + p.txs.length, 0);
}

/** סיווג ידני של נייר ('' = חזרה לסיווג אוטומטי) */
export function setClass(assetId, cls) {
  const a = getAsset(assetId);
  if (!a || a.type !== 'stock') return { ok: false, error: 'לא רלוונטי לנכס הזה' };
  if (cls && !MANUAL_CATEGORIES.includes(cls)) return { ok: false, error: 'סיווג לא מוכר' };
  mutate(() => { a.cls = cls || ''; });
  return { ok: true };
}

/** נכסים בלי כמות (קרנות, פנסיה) שהיתרה שלהם לא אומתה זמן רב */
export function staleBalances(days = 35, now = Date.now()) {
  return data.assets
    .filter((a) => (a.type === 'hishtalmut' || a.type === 'pension') && now - (a.balanceAt ?? a.updatedAt) > days * 86400000)
    .sort((x, y) => (x.balanceAt ?? x.updatedAt) - (y.balanceAt ?? y.updatedAt));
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
  if (!a.ticker || !(a.quantity > 0)) return null;
  const t = a.ticker.toUpperCase();
  if (a.type === 'crypto') return /^[A-Z0-9]{2,10}$/.test(t) ? `c:${t}` : null;
  if (a.type !== 'stock') return null;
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
      // מחירי קריפטו מגיעים בדולר; בנכס בשקלים ממירים לפי שער הדולר
      const unit = prices[quoteKeyOf(a)] * (a.type === 'crypto' && a.currency === 'ILS' ? data.settings.usdIls : 1);
      const value = Math.round(a.quantity * unit * 100) / 100;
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
  device.backupCounts = counts();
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

const counts = () => ({ a: data.accounts.length, s: data.assets.length, t: data.transactions.length });

/** כמה פריטים (חשבונות, נכסים, פעולות) נוספו או נמחקו מאז הגיבוי האחרון */
export function changesSinceBackup() {
  const b = device.backupCounts;
  const c = counts();
  if (!b) return c.a + c.s + c.t;
  return Math.abs(c.a - b.a) + Math.abs(c.s - b.s) + Math.abs(c.t - b.t);
}

export const backupOverdue = () => {
  if (!data.assets.length || data.settings.demo) return false;
  const t = device.lastBackupAt;
  if (!t) return true;
  const age = Date.now() - t;
  const changes = changesSinceBackup();
  return (age > 14 * 86400000 && changes > 0) || age > 45 * 86400000 || changes >= 15;
};

export const lastSaveError = () => lastError;
