// רכיבי תצוגה משותפים למסכים.

import { h, icon } from './ui.js';
import { ASSET_TYPES } from './finance.js';
import { coinAvatar } from './institutions.js';

export const pnlClass = (n) => (n > 0.004 ? 'pos' : n < -0.004 ? 'neg' : 'zero');

/** אווטאר לנכס: מטבע קריפטו מוכר מקבל סמל בצבע שלו, כל השאר אייקון לפי סוג */
export function assetAvatar(a, size = 'md') {
  if (a.type === 'crypto') { const c = coinAvatar(a.ticker, size); if (c) return c; }
  return avatar(a.type, size);
}

export function avatar(type, size = 'md') {
  const t = ASSET_TYPES[type];
  return h('span', { class: `avatar avatar--${type} avatar--${size}`, 'aria-hidden': 'true' }, icon(t?.icon ?? 'layers', size === 'lg' ? 26 : 20));
}

/**
 * מסגרת מסך: סרגל עליון דביק (כותרת קטנה שמופיעה בגלילה) + כותרת גדולה בסגנון iOS.
 * back: { label, href } | null ; actions: Node[]
 */
export function screen({ title, subtitle, back, actions = [], children = [], className = '', compact = false }) {
  const backEl = back
    ? h('a', { class: 'nav__back', href: back.href, 'aria-label': `חזרה: ${back.label}` }, icon('chevron', 22), h('span', null, back.label))
    : h('span', { class: 'nav__slot' });
  const nav = h('header', { class: 'nav' },
    h('div', { class: 'nav__inner' },
      backEl,
      h('div', { class: 'nav__title', 'aria-hidden': 'true' }, title),
      h('div', { class: 'nav__actions' }, actions)));
  const large = compact ? null : h('div', { class: 'large' },
    h('h1', { class: 'large__title' }, title),
    subtitle ? h('p', { class: 'large__sub' }, subtitle) : null);
  if (compact) nav.classList.add('is-solid', 'nav--compact');
  return h('div', { class: `screen ${className}` }, nav, large, h('div', { class: 'screen__body' }, children));
}

export function section(title, content, { action } = {}) {
  return h('section', { class: 'section' },
    h('div', { class: 'section__head' },
      h('h2', { class: 'section__title' }, title),
      action ? h('button', { class: 'link', type: 'button', onclick: action.onClick }, action.label) : null),
    content);
}

/** כרטיס רשימה מקובצת בסגנון iOS */
export function group(...rows) {
  return h('div', { class: 'group' }, rows);
}

export function listRow({ leading, title, subtitle, trailing, trailingSub, trailingClass = '', onClick, href, chevron = false, destructive = false, ariaLabel }) {
  const tag = href ? 'a' : onClick ? 'button' : 'div';
  const el = h(tag, {
    class: `row${leading ? ' row--lead' : ''}${onClick || href ? ' row--tap' : ''}${destructive ? ' row--destructive' : ''}`,
    href: href ?? null,
    type: tag === 'button' ? 'button' : null,
    onclick: onClick ?? null,
    'aria-label': ariaLabel ?? null,
  },
    leading ?? null,
    h('span', { class: 'row__main' },
      h('span', { class: 'row__title' }, title),
      subtitle ? h('span', { class: 'row__sub' }, subtitle) : null),
    (trailing != null || trailingSub != null)
      ? h('span', { class: 'row__end' },
          trailing != null ? h('span', { class: 'row__value' }, trailing) : null,
          trailingSub != null ? h('span', { class: `row__valuesub ${trailingClass}` }, trailingSub) : null)
      : null,
    chevron ? h('span', { class: 'row__chev' }, icon('chevron', 18)) : null);
  return el;
}

export function emptyState({ iconName = 'empty', title, text, action }) {
  return h('div', { class: 'empty' },
    h('div', { class: 'empty__icon' }, icon(iconName, 30)),
    h('h3', { class: 'empty__title' }, title),
    text ? h('p', { class: 'empty__text' }, text) : null,
    action ? h('button', { class: 'btn btn--primary', type: 'button', onclick: action.onClick }, action.label) : null);
}

export function noteCard(kind, ...children) {
  return h('div', { class: `note note--${kind}` }, icon(kind === 'warn' ? 'alert' : 'info', 20), h('div', { class: 'note__body' }, children));
}
