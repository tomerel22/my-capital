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
