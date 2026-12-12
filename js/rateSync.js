// מפעיל את עדכון שער הדולר האוטומטי: בפתיחה, וכשחוזרים לאפליקציה אחרי זמן.
import * as store from './store.js';
import { fetchUsdIls } from './prices.js';

const MAX_AGE = 6 * 3600 * 1000;
let inflight = null;

/** מעדכן את השער אם העדכון האוטומטי פעיל ועבר זמן. force מתעלם מהגיל. לא זורק שגיאה. */
export function refreshRate({ force = false } = {}) {
  const dev = store.getDevice();
  if (!force && (!dev.autoRate || (dev.rateAt && Date.now() - dev.rateAt < MAX_AGE))) return Promise.resolve({ ok: false, skipped: true });
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return Promise.resolve({ ok: false, offline: true });
  inflight ??= fetchUsdIls()
    .then(({ rate }) => { const r = store.applyFetchedRate(rate); return r.ok ? { ok: true, rate } : { ok: false }; })
    .catch(() => ({ ok: false }))
    .finally(() => { inflight = null; });
  return inflight;
}
