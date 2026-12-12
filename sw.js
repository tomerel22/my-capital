/* Service Worker – עבודה מלאה בלי אינטרנט.
   כל קבצי האפליקציה נשמרים במטמון בהתקנה. כדי לפרסם עדכון, מעלים את VERSION. */
const VERSION = '2.0.1';
const CACHE = `my-capital-${VERSION}`;

const ASSETS = [
  './',
  'index.html',
  'styles.css',
  'manifest.json',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'js/app.js',
  'js/backup.js',
  'js/charts.js',
  'js/classify.js',
  'js/components.js',
  'js/dca.js',
  'js/demo.js',
  'js/finance.js',
  'js/forms.js',
  'js/format.js',
  'js/icons.js',
  'js/importText.js',
  'js/insights.js',
  'js/institutions.js',
  'js/ocr.js',
  'js/prices.js',
  'js/promptBuilder.js',
  'js/rateSync.js',
  'js/quoteSync.js',
  'js/router.js',
  'js/schema.js',
  'js/security.js',
  'js/sheets.js',
  'js/store.js',
  'js/ui.js',
  'js/views/add.js',
  'js/views/asset.js',
  'js/views/dashboard.js',
  'js/views/importer.js',
  'js/views/invest.js',
  'js/views/lock.js',
  'js/views/onboarding.js',
  'js/views/portfolio.js',
  'js/views/quickAdd.js',
  'js/views/quotes.js',
  'js/views/settings.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      // cache: 'reload' עוקף את מטמון ה-HTTP כדי שתמיד נקבל את הגרסה העדכנית
      Promise.all(ASSETS.map((url) => cache.add(new Request(url, { cache: 'reload' })))))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('my-capital-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch {
      if (req.mode === 'navigate') {
        const shell = await cache.match('index.html');
        if (shell) return shell;
      }
      return new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
    }
  })());
});
