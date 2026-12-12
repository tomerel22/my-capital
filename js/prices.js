// שער דולר–שקל אוטומטי. זו הקריאה החיצונית היחידה באפליקציה, והיא אופציונלית (אפשר לכבות בהגדרות).
// נשלחת בקשה ציבורית לשער חליפין בלבד: שום נתון אישי, סימול או כמות לא נשלחים.

const SOURCES = [
  { url: 'https://api.frankfurter.dev/v1/latest?base=USD&symbols=ILS', pick: (j) => j?.rates?.ILS, date: (j) => j?.date },
  { url: 'https://open.er-api.com/v6/latest/USD', pick: (j) => j?.rates?.ILS, date: () => null },
];

export const RATE_HOSTS = ['https://api.frankfurter.dev', 'https://open.er-api.com'];

/** מחזיר { rate, source } או זורק שגיאה. ננסה מקור שני אם הראשון נכשל. */
export async function fetchUsdIls(timeoutMs = 8000) {
  let lastErr = new Error('אין חיבור');
  for (const s of SOURCES) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const res = await fetch(s.url, { signal: ctl.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const rate = Number(s.pick(await res.json()));
      if (Number.isFinite(rate) && rate >= 0.5 && rate <= 20) return { rate: Math.round(rate * 10000) / 10000, source: new URL(s.url).host };
      throw new Error('תשובה לא תקינה');
    } catch (e) { lastErr = e; } finally { clearTimeout(timer); }
  }
  throw lastErr;
}

// ───────── מחירי מניות (אופציונלי, דורש מפתח חינמי של המשתמש) ─────────
// שירות: Finnhub (מניות ו־ETF אמריקאיים). נשלח רק סימול הנייר, בלי כמויות, חשבון או מזהה.
export const QUOTE_HOST = 'https://finnhub.io';

export class QuoteError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

/** מחיר אחרון של סימול, או null אם הסימול לא מוכר. זורק QuoteError('auth'|'limit'|'net') */
export async function fetchQuote(symbol, key, timeoutMs = 8000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const url = `${QUOTE_HOST}/api/v1/quote?symbol=${encodeURIComponent(symbol)}&token=${encodeURIComponent(key)}`;
    const res = await fetch(url, { signal: ctl.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (res.status === 401 || res.status === 403) throw new QuoteError('auth', 'המפתח לא תקין');
    if (res.status === 429) throw new QuoteError('limit', 'חרגת ממגבלת הבקשות, נסה שוב בעוד דקה');
    if (!res.ok) throw new QuoteError('net', `שגיאת שרת ${res.status}`);
    const j = await res.json();
    const p = Number(j?.c);
    return Number.isFinite(p) && p > 0 ? p : null;
  } catch (e) {
    if (e instanceof QuoteError) throw e;
    throw new QuoteError('net', 'אין חיבור');
  } finally { clearTimeout(timer); }
}

/** שם החברה (אם השירות מכיר), או null. לא זורק: זה רק נוחות. */
export async function fetchName(symbol, key, timeoutMs = 6000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const url = `${QUOTE_HOST}/api/v1/stock/profile2?symbol=${encodeURIComponent(symbol)}&token=${encodeURIComponent(key)}`;
    const res = await fetch(url, { signal: ctl.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!res.ok) return null;
    const n = String((await res.json())?.name ?? '').trim();
    return n ? n.slice(0, 60) : null;
  } catch { return null; } finally { clearTimeout(timer); }
}

/** מחיר מנייר ישראלי דרך שרת הבורסה של המשתמש. symbol כמו TEVA.TA או 1159250.TA. מחזיר מחיר בשקלים או null. */
export async function fetchTaseQuote(base, symbol, timeoutMs = 10000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const u = new URL(base);
    u.searchParams.set('symbol', symbol);
    const res = await fetch(u, { signal: ctl.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (res.status === 404) return null;
    if (!res.ok) throw new QuoteError('net', `שגיאת שרת ${res.status}`);
    const j = await res.json();
    const p = Number(j?.price);
    return Number.isFinite(p) && p > 0 && (!j.currency || j.currency === 'ILS') ? p : null;
  } catch (e) {
    if (e instanceof QuoteError) throw e;
    throw new QuoteError('net', 'אין חיבור');
  } finally { clearTimeout(timer); }
}

// ───────── קריפטו (ללא מפתח) ─────────
// Coinbase: נקודת מחיר ציבורית, ללא חשבון. נשלח רק סמל המטבע (למשל BTC). המחיר בדולר.
export const CRYPTO_HOST = 'https://api.coinbase.com';

/** date (YYYY-MM-DD) אופציונלי: מחיר היסטורי ליום מסוים */
export async function fetchCryptoQuote(symbol, { date = null, timeoutMs = 8000 } = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(`${CRYPTO_HOST}/v2/prices/${encodeURIComponent(symbol)}-USD/spot${date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? `?date=${date}` : ''}`, { signal: ctl.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (res.status === 404 || res.status === 400) return null;
    if (res.status === 429) throw new QuoteError('limit', 'חרגת ממגבלת הבקשות');
    if (!res.ok) throw new QuoteError('net', `שגיאת שרת ${res.status}`);
    const p = Number((await res.json())?.data?.amount);
    return Number.isFinite(p) && p > 0 ? p : null;
  } catch (e) {
    if (e instanceof QuoteError) throw e;
    throw new QuoteError('net', 'אין חיבור');
  } finally { clearTimeout(timer); }
}
