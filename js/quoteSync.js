// עדכון מחירי מניות ו־ETF בדולר, כשהמשתמש הגדיר מפתח. נשלח רק סימול. כישלון לא משנה כלום.
import * as store from './store.js';
import { fetchQuote } from './prices.js';

const MAX_AGE = 15 * 60 * 1000;
let inflight = null;

export const quotableTickers = () => [...new Set(store.getData().assets.filter(store.quotable).map((a) => a.ticker.toUpperCase()))];

/** מחזיר { ok, updated, total, failed, reason } ולא זורק. force מתעלם מהגיל. */
export function refreshQuotes({ force = false } = {}) {
  const dev = store.getDevice();
  if (!dev.quoteKey) return Promise.resolve({ ok: false, reason: 'nokey' });
  if (!force && dev.quotesAt && Date.now() - dev.quotesAt < MAX_AGE) return Promise.resolve({ ok: false, reason: 'fresh' });
  if (navigator.onLine === false) return Promise.resolve({ ok: false, reason: 'offline' });
  const symbols = quotableTickers();
  if (!symbols.length) return Promise.resolve({ ok: true, updated: 0, total: 0, failed: 0 });
  inflight ??= (async () => {
    const prices = {};
    let failed = 0, reason = null, i = 0;
    const worker = async () => {
      while (i < symbols.length && reason !== 'auth' && reason !== 'limit') {
        const sym = symbols[i++];
        try {
          const p = await fetchQuote(sym, dev.quoteKey);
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
