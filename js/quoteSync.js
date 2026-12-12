// עדכון מחירי מניות ו־ETF כשהמשתמש הגדיר מקור: מפתח Finnhub (ארה"ב, דולר) ו/או שרת ת"א משלו (ניירות ישראליים, שקל).
// נשלח רק סימול. כישלון לא משנה כלום.
import * as store from './store.js';
import { fetchQuote, fetchName, fetchTaseQuote } from './prices.js';

const MAX_AGE = 15 * 60 * 1000;
let inflight = null;

const isTase = (key) => key.endsWith('.TA');
/** מפתחות תמחור של נכסים שיש להם מקור מוגדר */
export function quotableKeys() {
  const dev = store.getDevice();
  const keys = store.getData().assets.map(store.quoteKeyOf).filter(Boolean);
  return [...new Set(keys)].filter((k) => (isTase(k) ? !!dev.taseUrl : !!dev.quoteKey));
}
export const quotableTickers = quotableKeys;

/** נייר ישראלי (מספר נייר) מזוהה לפי ספרות בלבד */
export const isIsraeli = (ticker) => /^\d{4,9}$/.test(String(ticker).trim());

async function priceOf(key, dev) {
  return isTase(key) ? fetchTaseQuote(dev.taseUrl, key) : fetchQuote(key, dev.quoteKey);
}

/** מחזיר { ok, updated, total, failed, reason } ולא זורק. force מתעלם מהגיל. */
export function refreshQuotes({ force = false } = {}) {
  const dev = store.getDevice();
  if (!dev.quoteKey && !dev.taseUrl) return Promise.resolve({ ok: false, reason: 'nokey' });
  if (!force && dev.quotesAt && Date.now() - dev.quotesAt < MAX_AGE) return Promise.resolve({ ok: false, reason: 'fresh' });
  if (navigator.onLine === false) return Promise.resolve({ ok: false, reason: 'offline' });
  const symbols = quotableKeys();
  if (!symbols.length) return Promise.resolve({ ok: true, updated: 0, total: 0, failed: 0 });
  inflight ??= (async () => {
    const prices = {};
    let failed = 0, reason = null, i = 0;
    const worker = async () => {
      while (i < symbols.length && reason !== 'auth' && reason !== 'limit') {
        const sym = symbols[i++];
        try {
          const p = await priceOf(sym, dev);
          if (p) prices[sym] = p; else failed++;
        } catch (e) { failed++; if (e.code === 'auth' || e.code === 'limit') reason = e.code; else reason ??= e.code; }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    const got = Object.keys(prices).length;
    const updated = got ? store.applyQuotes(prices) : 0;
    return { ok: got > 0, updated, total: symbols.length, failed, reason };
  })().finally(() => { inflight = null; });
  return inflight;
}

/**
 * מחיר (ושם) לסימול אחד, להוספה מהירה. currency קובע את המקור (USD: Finnhub, ILS: שרת ת"א).
 * מחזיר { price, name } או { reason }: 'nokey' | 'israeli' | 'unknown' | 'auth' | 'limit' | 'net'. לא זורק.
 */
export async function lookupQuote(ticker, { currency = 'USD', withName = true } = {}) {
  const sym = String(ticker).trim().toUpperCase();
  const dev = store.getDevice();
  if (currency === 'ILS' || isIsraeli(sym)) {
    if (!dev.taseUrl) return { reason: 'israeli' };
    if (!/^[A-Z0-9.\-]{1,15}$/.test(sym)) return { reason: 'unknown' };
    try {
      const price = await fetchTaseQuote(dev.taseUrl, sym.endsWith('.TA') ? sym : `${sym}.TA`);
      return price ? { price, name: null } : { reason: 'unknown' };
    } catch (e) { return { reason: e.code ?? 'net' }; }
  }
  if (!dev.quoteKey) return { reason: 'nokey' };
  if (!/^[A-Z][A-Z0-9.\-]{0,9}$/.test(sym)) return { reason: 'unknown' };
  try {
    const [price, name] = await Promise.all([fetchQuote(sym, dev.quoteKey), withName ? fetchName(sym, dev.quoteKey) : null]);
    return price ? { price, name } : { reason: 'unknown' };
  } catch (e) { return { reason: e.code ?? 'net' }; }
}
