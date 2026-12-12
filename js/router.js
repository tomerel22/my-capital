// נתב היסטוריה מבוסס hash (#/asset/ID). מתאים ל-GitHub Pages ולחזרה בתנועת קצה ב-iOS.

const routes = new Map();
let renderer = null;

export function defineRoutes(map) {
  for (const [k, v] of Object.entries(map)) routes.set(k, v);
}

export function parseHash(hash = location.hash) {
  const raw = hash.replace(/^#\/?/, '');
  const [path, qs = ''] = raw.split('?');
  const parts = path.split('/').filter(Boolean);
  const params = new URLSearchParams(qs);
  return { name: parts[0] || 'dashboard', arg: parts[1] ? decodeURIComponent(parts[1]) : null, params, key: raw || 'dashboard' };
}

export function navigate(hash, { replace = false } = {}) {
  if (replace) history.replaceState(null, '', hash);
  else if (location.hash !== hash) history.pushState(null, '', hash);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

export function resolve(route) {
  return routes.get(route.name) ?? routes.get('dashboard');
}

export function setRenderer(fn) { renderer = fn; }
export function rerender() { renderer?.(); }
