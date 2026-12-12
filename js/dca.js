// קנייה חודשית קבועה של קריפטו: ממלא קניות שהגיע זמנן לפי מחיר היום שבו הקנייה הייתה אמורה להתבצע.
// נשלח רק סימול ותאריך (בלי סכומים או פרטים אישיים). אם אין מחיר אמין, לא רושמים כלום ומנסים שוב בפתיחה הבאה.
import * as store from './store.js';
import { fetchCryptoQuote } from './prices.js';

let inflight = null;
const DAY = 86400000;

async function priceFor(item, spotCache) {
  try {
    const hist = await fetchCryptoQuote(item.symbol, { date: item.date });
    if (hist) return hist;
  } catch { /* נמשיך לנסות מחיר נוכחי אם הקנייה עדיין טרייה */ }
  // רק לקנייה מהימים האחרונים אפשר להסתפק במחיר הנוכחי
  const age = Date.now() - new Date(`${item.date}T12:00:00`).getTime();
  if (age > 3 * DAY) return null;
  try {
    spotCache[item.symbol] ??= await fetchCryptoQuote(item.symbol);
    return spotCache[item.symbol];
  } catch { return null; }
}

/** מחזיר כמה קניות נרשמו. לא זורק. */
export function runMonthlyBuys() {
  if (store.isDemo() || navigator.onLine === false) return Promise.resolve(0);
  const due = store.dueMonthlyBuys();
  if (!due.length) return Promise.resolve(0);
  inflight ??= (async () => {
    const rate = store.getRate();
    const spot = {};
    const items = [];
    const stopped = new Set();
    for (const it of due) {
      if (stopped.has(it.assetId)) continue;
      const usd = await priceFor(it, spot);
      if (!usd) { stopped.add(it.assetId); continue; }
      items.push({ ...it, price: it.currency === 'ILS' ? usd * rate : usd });
    }
    return items.length ? store.applyMonthlyBuys(items) : 0;
  })().catch(() => 0).finally(() => { inflight = null; });
  return inflight;
}
