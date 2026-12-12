// כלי ממשק משותפים: בניית DOM בטוחה (בלי innerHTML לנתוני משתמש), גיליונות, דיאלוגים, הודעות.

import { iconSvg } from './icons.js';

/** יוצר אלמנט. טקסט נכנס תמיד כ-textContent – בטוח מפני הזרקת HTML. */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'style' && typeof v === 'object') for (const [sk, sv] of Object.entries(v)) el.style.setProperty(sk, sv);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export const icon = (name, size) => iconSvg(name, size);

export const $ = (sel, root = document) => root.querySelector(sel);

const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ───────── viewport / מקלדת ─────────
export function initViewportVars() {
  const vv = window.visualViewport;
  if (!vv) return;
  const set = () => {
    const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    document.documentElement.style.setProperty('--kb', `${Math.round(kb)}px`);
  };
  vv.addEventListener('resize', set);
  vv.addEventListener('scroll', set);
  set();
}

// ───────── גיליונות (Bottom sheets) ─────────
const stack = [];
const overlays = () => document.getElementById('overlays');

function syncModalState() {
  document.body.classList.toggle('modal-open', stack.length > 0);
  const app = document.getElementById('app');
  if (app) {
    if (stack.length) app.setAttribute('inert', ''); else app.removeAttribute('inert');
  }
}

export function openSheet({ title, content, onClose, closeLabel = 'סגור' }) {
  const backdrop = h('div', { class: 'backdrop' });
  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabindex: '-1' });
  const closeBtn = h('button', { class: 'sheet__close', type: 'button' }, closeLabel);
  const head = h('div', { class: 'sheet__head' },
    h('div', { class: 'sheet__grab' }),
    h('div', { class: 'sheet__bar' }, closeBtn, h('h2', { class: 'sheet__title' }, title), h('span', { class: 'sheet__spacer' })));
  const body = h('div', { class: 'sheet__body' }, content);
  sheet.append(head, body);
  const layer = h('div', { class: 'layer layer--sheet' }, backdrop, sheet);
  overlays().append(layer);
  const entry = { layer, close };
  stack.push(entry);
  syncModalState();
  requestAnimationFrame(() => layer.classList.add('is-open'));
  sheet.focus({ preventScroll: true });

  let closed = false;
  function close(result) {
    if (closed) return;
    closed = true;
    const i = stack.indexOf(entry);
    if (i >= 0) stack.splice(i, 1);
    layer.classList.remove('is-open');
    layer.classList.add('is-closing');
    sheet.style.removeProperty('transform');
    syncModalState();
    const done = () => { layer.remove(); onClose?.(result); };
    if (reduceMotion()) done(); else setTimeout(done, 260);
  }

  closeBtn.addEventListener('click', () => close());
  backdrop.addEventListener('click', () => close());

  // גרירה כלפי מטה לסגירה (מהכותרת בלבד)
  let startY = null;
  let dy = 0;
  head.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    startY = e.clientY; dy = 0;
    head.setPointerCapture(e.pointerId);
    sheet.classList.add('is-dragging');
  });
  head.addEventListener('pointermove', (e) => {
    if (startY == null) return;
    dy = Math.max(0, e.clientY - startY);
    sheet.style.transform = `translateY(${dy}px)`;
  });
  const end = () => {
    if (startY == null) return;
    startY = null;
    sheet.classList.remove('is-dragging');
    if (dy > 110) close(); else sheet.style.removeProperty('transform');
  };
  head.addEventListener('pointerup', end);
  head.addEventListener('pointercancel', end);

  return { close, el: sheet, body };
}

export function closeAllOverlays() {
  for (const e of [...stack]) e.close();
  for (const d of overlays().querySelectorAll('.layer--dialog')) d.remove();
  syncModalState();
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && stack.length) stack[stack.length - 1].close();
});

// ───────── דיאלוגים בסגנון iOS ─────────
export function confirmDialog({ title, message = '', confirmLabel = 'אישור', cancelLabel = 'ביטול', destructive = false, hideCancel = false }) {
  return new Promise((resolve) => {
    const finish = (val) => {
      layer.classList.remove('is-open');
      layer.classList.add('is-closing');
      setTimeout(() => { layer.remove(); syncModalState(); resolve(val); }, reduceMotion() ? 0 : 180);
    };
    const ok = h('button', { class: `dialog__btn dialog__btn--primary${destructive ? ' is-destructive' : ''}`, type: 'button', onclick: () => finish(true) }, confirmLabel);
    const cancel = hideCancel ? null : h('button', { class: 'dialog__btn', type: 'button', onclick: () => finish(false) }, cancelLabel);
    const dlg = h('div', { class: 'dialog', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': title, tabindex: '-1' },
      h('div', { class: 'dialog__text' },
        h('h2', { class: 'dialog__title' }, title),
        message ? h('p', { class: 'dialog__msg' }, message) : null),
      h('div', { class: 'dialog__actions' }, cancel, ok));
    const layer = h('div', { class: 'layer layer--dialog' }, h('div', { class: 'backdrop' }), dlg);
    overlays().append(layer);
    document.body.classList.add('modal-open');
    document.getElementById('app')?.setAttribute('inert', '');
    requestAnimationFrame(() => layer.classList.add('is-open'));
    dlg.focus({ preventScroll: true });
  });
}

// ───────── Toast ─────────
let toastTimer;
export function toast(text, { kind = 'info', action, duration = 3200 } = {}) {
  const host = document.getElementById('toasts');
  host.replaceChildren();
  clearTimeout(toastTimer);
  const el = h('div', { class: `toast toast--${kind}`, role: 'status' },
    kind === 'success' ? icon('check', 18) : kind === 'error' ? icon('alert', 18) : null,
    h('span', { class: 'toast__text' }, text),
    action ? h('button', { class: 'toast__action', type: 'button', onclick: () => { action.onClick(); dismiss(); } }, action.label) : null);
  host.append(el);
  requestAnimationFrame(() => el.classList.add('is-in'));
  function dismiss() {
    el.classList.remove('is-in');
    setTimeout(() => el.remove(), 200);
  }
  if (duration) toastTimer = setTimeout(dismiss, duration);
}

// ───────── רכיבי בקרה ─────────
export function segmented({ options, value, onChange, label }) {
  let current = value;
  const buttons = options.map((o) => h('button', {
    type: 'button', role: 'tab', class: 'seg__btn', dataset: { value: o.value },
    onclick: () => set(o.value, true),
  }, o.label));
  const thumb = h('span', { class: 'seg__thumb', 'aria-hidden': 'true' });
  const el = h('div', { class: 'seg', role: 'tablist', 'aria-label': label }, thumb, buttons);
  function paint() {
    const idx = Math.max(0, options.findIndex((o) => o.value === current));
    // RTL: האינדקס הראשון מימין
    el.style.setProperty('--seg-i', String(idx));
    el.style.setProperty('--seg-n', String(options.length));
    buttons.forEach((b, i) => {
      const on = i === idx;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }
  function set(v, fire = false) {
    if (v === current && fire) return;
    current = v;
    paint();
    if (fire) onChange?.(v);
  }
  paint();
  return { el, get: () => current, set: (v) => set(v, false) };
}

export function switchEl({ checked, onChange, label }) {
  const input = h('input', { type: 'checkbox', class: 'switch__input', role: 'switch', 'aria-label': label });
  input.checked = !!checked;
  input.addEventListener('change', () => onChange?.(input.checked, input));
  return h('label', { class: 'switch' }, input, h('span', { class: 'switch__track' }, h('span', { class: 'switch__knob' })));
}

/** כפתור ראשי עם מצב טעינה/כבוי */
export function button({ label, kind = 'primary', onClick, type = 'button', icon: ic, block = true, disabled }) {
  return h('button', { class: `btn btn--${kind}${block ? ' btn--block' : ''}`, type, disabled, onclick: onClick },
    ic ? icon(ic, 20) : null, h('span', null, label));
}

/** מאפשר שיתוף/הורדה של קובץ. מחזיר 'shared' | 'downloaded' | 'cancelled' */
export async function saveFile(filename, text, mime = 'application/json') {
  const file = new File([text], filename, { type: mime });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return 'shared';
    } catch (e) {
      if (e?.name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(file);
  const a = h('a', { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}

export function pickFile(accept = 'application/json,.json') {
  return new Promise((resolve) => {
    const input = h('input', { type: 'file', accept, class: 'visually-hidden' });
    input.addEventListener('change', () => { resolve(input.files?.[0] ?? null); input.remove(); }, { once: true });
    input.addEventListener('cancel', () => { resolve(null); input.remove(); }, { once: true });
    document.body.append(input);
    input.click();
  });
}
