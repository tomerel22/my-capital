// שרת מחירים קטן לבורסה בתל אביב (Cloudflare Worker, חינמי). מדביקים ב-Cloudflare ומפרסמים.
// האפליקציה שולחת רק סימול נייר (למשל TEVA.TA או 1159250.TA) ומקבלת מחיר בשקלים.
// המקור: נקודת הגרף הציבורית של Yahoo Finance. אין כאן מפתחות, אין שמירת נתונים, ואין לוגים.

const ALLOWED_ORIGIN = 'https://tomerel22.github.io';

export default {
  async fetch(request) {
    const cors = {
      'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
      'Access-Control-Allow-Methods': 'GET',
      'Cache-Control': 'public, max-age=60',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const symbol = (new URL(request.url).searchParams.get('symbol') || '').toUpperCase();
    if (!/^[A-Z0-9.\-]{1,15}\.TA$/.test(symbol)) return json({ error: 'bad symbol' }, 400, cors);
    try {
      const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=1d`, {
        headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' },
        cf: { cacheTtl: 60, cacheEverything: true },
      });
      if (!res.ok) return json({ error: `upstream ${res.status}` }, 502, cors);
      const meta = (await res.json())?.chart?.result?.[0]?.meta;
      let price = Number(meta?.regularMarketPrice);
      if (!Number.isFinite(price) || price <= 0) return json({ error: 'not found' }, 404, cors);
      // Yahoo מחזיר מניות ישראליות באגורות (ILA)
      if (meta.currency === 'ILA') price /= 100;
      return json({ price: Math.round(price * 10000) / 10000, currency: meta.currency === 'ILA' ? 'ILS' : meta.currency }, 200, cors);
    } catch {
      return json({ error: 'fetch failed' }, 502, cors);
    }
  },
};

function json(body, status, headers) {
  return new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } });
}
