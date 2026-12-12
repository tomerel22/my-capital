// נקודת הכניסה: אתחול, ניתוב, נעילה אוטומטית ורישום Service Worker.

import { refreshRate } from './rateSync.js';
import { refreshQuotes } from './quoteSync.js';
import { runMonthlyBuys } from './dca.js';
import { closeAllOverlays, h, icon, initViewportVars, toast } from './ui.js';
import * as store from './store.js';
import * as security from './security.js';
import { defineRoutes, parseHash, setRenderer } from './router.js';
import { renderDashboard } from './views/dashboard.js';
import { renderPortfolio, setPortfolioView } from './views/portfolio.js';
import { renderAsset } from './views/asset.js';
import { renderInvest } from './views/invest.js';
import { renderAdd } from './views/add.js';
import { renderSettings } from './views/settings.js';
import { setPrivacyCover, showLock } from './views/lock.js';
import { showOnboarding } from './views/onboarding.js';

const view = document.getElementById('view');
const tabs = [...document.querySelectorAll('.tabbar [data-tab]')];

let locked = false;
let lastKey = null;
let io = null;
let queued = false;
const scrollPos = new Map();

const TAB_OF = { dashboard: 'dashboard', portfolio: 'portfolio', asset: 'portfolio', add: 'add', settings: 'settings', invest: 'dashboard' };
const DEPTH = { asset: 1, invest: 1 };

defineRoutes({ dashboard: 1, portfolio: 1, asset: 1, add: 1, settings: 1, invest: 1 });

function buildRoute(route) {
  switch (route.name) {
    case 'portfolio': {
      if (route.params.has('by') || route.params.has('f')) {
        setPortfolioView(route.params.get('by'), route.params.get('f'));
        history.replaceState(null, '', '#/portfolio');
      }
      return renderPortfolio();
    }
    case 'asset': return renderAsset(route.arg);
    case 'add': return renderAdd(route.params);
    case 'invest': return renderInvest();
    case 'settings': return renderSettings();
    default: return renderDashboard();
  }
}

function render() {
  queued = false;
  if (locked) return;
  const route = parseHash();
  if (lastKey != null) scrollPos.set(lastKey, view.scrollTop);

  let el;
  try {
    el = buildRoute(route);
  } catch (err) {
    console.error(err);
    el = h('div', { class: 'empty' },
      h('div', { class: 'empty__icon' }, icon('alert', 30)),
      h('h3', { class: 'empty__title' }, 'משהו השתבש בטעינת המסך'),
      h('p', { class: 'empty__text' }, 'הנתונים שלך לא נפגעו. נסה לרענן.'),
      h('button', { class: 'btn btn--primary', type: 'button', onclick: () => location.reload() }, 'רענון'));
  }

  const key = parseHash().key;
  const changed = key !== lastKey;
  view.replaceChildren(el);
  view.dataset.motion = changed ? (DEPTH[route.name] ? 'push' : 'fade') : 'none';
  view.scrollTop = changed ? (DEPTH[route.name] ? 0 : scrollPos.get(key) ?? 0) : scrollPos.get(key) ?? 0;
  lastKey = key;

  const active = TAB_OF[route.name] ?? 'dashboard';
  for (const t of tabs) {
    const on = t.dataset.tab === active;
    t.classList.toggle('is-active', on);
    if (on) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
  }
  document.querySelector('[data-tab="settings"]')?.classList.toggle('has-badge', store.backupOverdue());

  io?.disconnect();
  const large = view.querySelector('.large');
  const nav = view.querySelector('.nav');
  if (large && nav) {
    io = new IntersectionObserver(([e]) => nav.classList.toggle('is-solid', !e.isIntersecting), { root: view, rootMargin: '-46px 0px 0px 0px', threshold: 0 });
    io.observe(large);
  }
}

function scheduleRender() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(render);
}

// ───────── נעילה ─────────
function lock() {
  if (locked || !security.hasPin()) return;
  locked = true;
  closeAllOverlays();
  view.replaceChildren();
  lastKey = null;
  showLock({ onUnlock: () => { locked = false; render(); } });
}

let hiddenAt = 0;
function onHidden() {
  hiddenAt = Date.now();
  if (security.hasPin() && !locked) setPrivacyCover(true);
}
function onVisible() {
  store.applyMonthlyDeposits();
  refreshRate();
  refreshQuotes();
  runMonthlyBuys().then((n) => { if (n) refreshQuotes({ force: true }); });
  if (security.hasPin() && !locked && hiddenAt) {
    const away = (Date.now() - hiddenAt) / 1000;
    if (away >= store.getDevice().autoLock) lock();
  }
  setPrivacyCover(false);
}
document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? onHidden() : onVisible()));
window.addEventListener('pagehide', onHidden);
window.addEventListener('pageshow', onVisible);

// ───────── Service Worker ─────────
function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloaded) return;
    reloaded = true;
    location.reload();
  });
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    const offer = (worker) => toast('גרסה חדשה זמינה', { duration: 0, action: { label: 'עדכון', onClick: () => worker.postMessage({ type: 'SKIP_WAITING' }) } });
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w);
      });
    });
  }).catch(() => { /* אין תמיכה (למשל file://) – האפליקציה עובדת גם בלי */ });
}

// ───────── אתחול ─────────
function boot() {
  initViewportVars();
  const info = store.init();
  store.applyMonthlyDeposits();
  setRenderer(scheduleRender);
  store.subscribe(scheduleRender);
  window.addEventListener('hashchange', scheduleRender);

  const tabIcons = { dashboard: 'dashboard', portfolio: 'portfolio', add: 'add', settings: 'settings' };
  for (const t of tabs) t.prepend(icon(tabIcons[t.dataset.tab], 26));

  window.addEventListener('error', (e) => toast(e.message?.includes('השמירה') ? e.message : 'אירעה שגיאה. נסה שוב.', { kind: 'error' }));
  window.addEventListener('unhandledrejection', () => toast('אירעה שגיאה. נסה שוב.', { kind: 'error' }));

  if (info.corrupt) setTimeout(() => toast('הנתונים השמורים היו פגומים ולכן האפליקציה אותחלה.', { kind: 'error', duration: 6000 }), 400);

  if (info.firstRun && !store.getDevice().onboarded) {
    navigator.storage?.persist?.().catch(() => {});
    render();
    showOnboarding({ onDone: () => { render(); } });
  } else if (security.hasPin()) {
    locked = false;
    lock();
  } else {
    render();
  }
  refreshRate();
  refreshQuotes();
  runMonthlyBuys().then((n) => { if (n) refreshQuotes({ force: true }); });
  security.detectBio().then((on) => { if (on) scheduleRender(); });
  registerSW();
}

boot();
