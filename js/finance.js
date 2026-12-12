// לוגיקה פיננסית טהורה (ללא DOM וללא אחסון) – קל לבדיקה ולהבנה.
//
// כללי יסוד:
//  • הון מושקע (invested) = בסיס העלות. שווי (value) = שווי נוכחי שמוזן ידנית.
//  • רווח/הפסד לא ממומש = שווי − הון מושקע.
//  • הפקדה/משיכה משנות את ההון המושקע ואת השווי באותו סכום – ולכן לא משנות את הרווח.
//  • קנייה מוסיפה לעלות ולשווי את אותו סכום. מכירה מורידה עלות לפי עלות ממוצעת.

import { round2, round8 } from './format.js';

export const ASSET_TYPES = {
  stock:      { label: 'מניה / ETF',   plural: 'מניות ו־ETF', qty: true,  icon: 'trend' },
  crypto:     { label: 'קריפטו',       plural: 'קריפטו',      qty: true,  icon: 'coin' },
  bond:       { label: 'אג״ח',         plural: 'אג״ח',        qty: true,  icon: 'doc' },
  hishtalmut: { label: 'קרן השתלמות',  plural: 'קרנות השתלמות', qty: false, icon: 'sprout' },
  pension:    { label: 'פנסיה / קופת גמל', plural: 'פנסיה וקופות גמל', qty: false, icon: 'shield' },
  cash:       { label: 'מזומן',        plural: 'מזומן',       qty: false, icon: 'cash' },
};
export const ASSET_TYPE_KEYS = Object.keys(ASSET_TYPES);

export const ACCOUNT_KINDS = {
  broker:  'בית השקעות',
  bank:    'בנק',
  crypto:  'בורסת קריפטו',
  pension: 'פנסיה והשתלמות',
  other:   'אחר',
};

export const TX_TYPES = {
  buy:        { label: 'קנייה',      icon: 'plus' },
  sell:       { label: 'מכירה',      icon: 'minus' },
  deposit:    { label: 'הפקדה',      icon: 'down' },
  withdrawal: { label: 'משיכה',      icon: 'up' },
  valuation:  { label: 'עדכון שווי', icon: 'refresh' },
};

export const CURRENCIES = ['ILS', 'USD'];

/** סוגי הפעולות הרלוונטיים לסוג נכס */
export function txTypesFor(assetType) {
  return ASSET_TYPES[assetType]?.qty
    ? ['buy', 'sell', 'valuation']
    : ['deposit', 'withdrawal', 'valuation'];
}

export const MAX_AMOUNT = 1e12;
const EPS = 1e-9;

export const fxRate = (currency, rate) => (currency === 'USD' ? rate : 1);
export const toIls = (amount, currency, rate) => amount * fxRate(currency, rate);

export function assetMetrics(a, rate) {
  const fx = fxRate(a.currency, rate);
  const pnl = a.value - a.invested;
  return {
    pnl,
    pct: a.invested > 0 ? pnl / a.invested : null,
    valueIls: a.value * fx,
    investedIls: a.invested * fx,
    pnlIls: pnl * fx,
    avgCost: a.quantity > 0 ? a.invested / a.quantity : null,
    price: a.quantity > 0 ? a.value / a.quantity : null,
  };
}

export function portfolioTotals(assets, rate) {
  let value = 0;
  let invested = 0;
  for (const a of assets) {
    const fx = fxRate(a.currency, rate);
    value += a.value * fx;
    invested += a.invested * fx;
  }
  const pnl = value - invested;
  return { value, invested, pnl, pct: invested > 0 ? pnl / invested : null };
}

/** פילוח לפי מפתח (סוג נכס / חשבון). מחזיר מערך ממוין לפי שווי יורד. */
export function breakdown(assets, keyFn, rate) {
  const map = new Map();
  for (const a of assets) {
    const k = keyFn(a);
    const fx = fxRate(a.currency, rate);
    const row = map.get(k) ?? { key: k, value: 0, invested: 0, count: 0 };
    row.value += a.value * fx;
    row.invested += a.invested * fx;
    row.count += 1;
    map.set(k, row);
  }
  const rows = [...map.values()];
  const total = rows.reduce((s, r) => s + r.value, 0);
  for (const r of rows) {
    r.pnl = r.value - r.invested;
    r.pct = r.invested > 0 ? r.pnl / r.invested : null;
    r.share = total > 0 ? r.value / total : 0;
  }
  return rows.sort((a, b) => b.value - a.value);
}

export function realizedFor(assetId, transactions) {
  let sum = 0;
  for (const t of transactions) if (t.assetId === assetId && t.realized) sum += t.realized;
  return round2(sum);
}

// ───────────────────────── חישוב פעולה ─────────────────────────

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);

/**
 * מחשב את השפעת פעולה על נכס, בלי לשנות דבר.
 * input: { type, quantity, price, amount, value }
 * מחזיר { ok:true, next, fields, realized } או { ok:false, errors }
 */
export function computeTransaction(asset, input) {
  const errors = {};
  const type = input.type;
  const q = num(input.quantity);
  const price = num(input.price);
  const amt = num(input.amount);
  const val = num(input.value);
  const cur = { quantity: asset.quantity, invested: asset.invested, value: asset.value };

  const positive = (n, field, msg = 'יש להזין מספר גדול מאפס') => {
    if (!Number.isFinite(n)) errors[field] = 'שדה חובה';
    else if (n <= 0) errors[field] = msg;
    else if (n > MAX_AMOUNT) errors[field] = 'המספר גדול מדי';
  };

  let next = null;
  let fields = {};
  let realized = null;

  switch (type) {
    case 'buy': {
      positive(q, 'quantity');
      positive(price, 'price');
      if (Object.keys(errors).length) break;
      const amount = round2(q * price);
      if (amount <= 0) { errors.price = 'הסכום הכולל קטן מדי'; break; }
      next = {
        quantity: round8(cur.quantity + q),
        invested: round2(cur.invested + amount),
        value: round2(cur.value + amount),
      };
      fields = { quantity: q, price, amount };
      break;
    }
    case 'sell': {
      positive(q, 'quantity');
      positive(price, 'price');
      if (!errors.quantity && q > cur.quantity + EPS) {
        errors.quantity = `אין מספיק יחידות (באחזקה: ${round8(cur.quantity)})`;
      }
      if (Object.keys(errors).length) break;
      const proceeds = round2(q * price);
      const all = q >= cur.quantity - EPS;
      const costRemoved = all ? cur.invested : round2(cur.invested * (q / cur.quantity));
      realized = round2(proceeds - costRemoved);
      next = {
        quantity: all ? 0 : round8(cur.quantity - q),
        invested: all ? 0 : Math.max(0, round2(cur.invested - costRemoved)),
        value: all ? 0 : Math.max(0, round2(cur.value - proceeds)),
      };
      fields = { quantity: q, price, amount: proceeds };
      break;
    }
    case 'deposit': {
      positive(amt, 'amount');
      if (Object.keys(errors).length) break;
      next = {
        quantity: cur.quantity,
        invested: round2(cur.invested + amt),
        value: round2(cur.value + amt),
      };
      fields = { quantity: null, price: null, amount: round2(amt) };
      break;
    }
    case 'withdrawal': {
      positive(amt, 'amount');
      if (!errors.amount && amt > cur.value + 0.005) {
        errors.amount = 'הסכום גבוה משווי הנכס הנוכחי';
      }
      if (Object.keys(errors).length) break;
      const excess = Math.max(0, round2(amt - cur.invested)); // משיכה מעבר לעלות = רווח שמומש
      realized = excess > 0 ? excess : null;
      next = {
        quantity: cur.quantity,
        invested: Math.max(0, round2(cur.invested - amt)),
        value: Math.max(0, round2(cur.value - amt)),
      };
      fields = { quantity: null, price: null, amount: round2(amt) };
      break;
    }
    case 'valuation': {
      if (!Number.isFinite(val)) errors.value = 'שדה חובה';
      else if (val < 0) errors.value = 'השווי לא יכול להיות שלילי';
      else if (val > MAX_AMOUNT) errors.value = 'המספר גדול מדי';
      if (Object.keys(errors).length) break;
      next = { quantity: cur.quantity, invested: cur.invested, value: round2(val) };
      fields = { quantity: null, price: null, amount: round2(val) };
      break;
    }
    default:
      errors._ = 'סוג פעולה לא מוכר';
  }

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, next, fields, realized, before: cur };
}

let seq = 0;
export function newId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  const b = new Uint8Array(12);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('') + (seq++).toString(36);
}

/** בונה רשומת פעולה + נכס מעודכן. מחזיר { ok, tx, asset } או { ok:false, errors } */
export function buildTransaction(asset, input, { date, note = '', now = Date.now(), id } = {}) {
  const res = computeTransaction(asset, input);
  if (!res.ok) return res;
  const tx = {
    id: id ?? newId(),
    assetId: asset.id,
    type: input.type,
    date,
    quantity: res.fields.quantity,
    price: res.fields.price,
    amount: res.fields.amount,
    realized: res.realized,
    note: note.trim().slice(0, 120),
    before: res.before,
    after: res.next,
    createdAt: now,
  };
  const nextAsset = { ...asset, ...res.next, updatedAt: now };
  return { ok: true, tx, asset: nextAsset };
}

/** ביטול מותר רק לפעולה האחרונה של הנכס, ורק אם הנכס לא נערך ידנית מאז */
export function undoStatus(asset, tx, transactions) {
  const mine = transactions.filter((t) => t.assetId === asset.id);
  const latest = mine.reduce((m, t) => (!m || t.createdAt >= m.createdAt ? t : m), null);
  if (!latest || latest.id !== tx.id) {
    return { ok: false, reason: 'ניתן לבטל רק את הפעולה האחרונה של הנכס.' };
  }
  const same =
    Math.abs(asset.quantity - tx.after.quantity) < 1e-7 &&
    Math.abs(asset.invested - tx.after.invested) < 0.005 &&
    Math.abs(asset.value - tx.after.value) < 0.005;
  if (!same) return { ok: false, reason: 'הנכס נערך ידנית אחרי הפעולה, ולכן אי אפשר לבטל אותה אוטומטית.' };
  return { ok: true };
}

// ───────────────────────── ולידציה של ישויות ─────────────────────────

export function validateAccountInput(raw, accounts, ignoreId = null) {
  const errors = {};
  const name = String(raw.name ?? '').trim();
  if (!name) errors.name = 'שדה חובה';
  else if (name.length > 40) errors.name = 'עד 40 תווים';
  else if (accounts.some((a) => a.id !== ignoreId && a.name.trim().toLowerCase() === name.toLowerCase())) {
    errors.name = 'כבר קיים חשבון בשם הזה';
  }
  if (!ACCOUNT_KINDS[raw.kind]) errors.kind = 'בחר סוג חשבון';
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { name, kind: raw.kind } };
}

export function validateAssetInput(raw, accounts) {
  const errors = {};
  const type = raw.type;
  if (!accounts.some((a) => a.id === raw.accountId)) errors.accountId = 'בחר חשבון';
  if (!ASSET_TYPES[type]) errors.type = 'בחר סוג נכס';
  const name = String(raw.name ?? '').trim();
  if (!name) errors.name = 'שדה חובה';
  else if (name.length > 60) errors.name = 'עד 60 תווים';
  const ticker = String(raw.ticker ?? '').trim().toUpperCase();
  if (ticker.length > 24) errors.ticker = 'עד 24 תווים';
  else if (ticker && !/^[A-Z0-9.\-:^=_ ]+$/.test(ticker)) errors.ticker = 'אותיות באנגלית, ספרות ונקודה בלבד';
  if (!CURRENCIES.includes(raw.currency)) errors.currency = 'בחר מטבע';

  const nonNeg = (n, field) => {
    if (!Number.isFinite(n)) errors[field] = 'שדה חובה';
    else if (n < 0) errors[field] = 'לא יכול להיות שלילי';
    else if (n > MAX_AMOUNT) errors[field] = 'המספר גדול מדי';
  };
  const usesQty = ASSET_TYPES[type]?.qty;
  if (usesQty) nonNeg(raw.quantity, 'quantity');
  nonNeg(raw.invested, 'invested');
  nonNeg(raw.value, 'value');

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      accountId: raw.accountId,
      type,
      name,
      ticker,
      currency: raw.currency,
      quantity: usesQty ? round8(raw.quantity) : 0,
      invested: round2(raw.invested),
      value: round2(raw.value),
    },
  };
}

export function validateRate(raw) {
  if (!Number.isFinite(raw)) return { ok: false, error: 'יש להזין מספר' };
  if (raw < 0.5 || raw > 20) return { ok: false, error: 'השער חייב להיות בין 0.5 ל־20' };
  return { ok: true, value: Math.round(raw * 10000) / 10000 };
}
