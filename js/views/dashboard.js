import { h, icon, confirmDialog, toast } from '../ui.js';
import * as store from '../store.js';
import { ACCOUNT_KINDS, ASSET_TYPES, TX_TYPES, breakdown, portfolioTotals } from '../finance.js';
import { fmtDateShort, fmtMoney, fmtPct, fmtWhen } from '../format.js';
import { donut, strip, bar } from '../charts.js';
import { emptyState, group, listRow, noteCard, pnlClass, screen, section } from '../components.js';
import { openRateSheet, openNewTxSheet } from '../sheets.js';
import { navigate } from '../router.js';

const TYPE_COLOR = (k) => `var(--c-${k})`;

export function renderDashboard() {
  const { assets, accounts } = store.getData();
  const rate = store.getRate();
  const children = [];

  if (store.isDemo()) {
    children.push(h('div', { class: 'demo' },
      h('span', { class: 'demo__tag' }, 'דמו'),
      h('p', { class: 'demo__text' }, 'אלה נתונים בדויים להמחשה בלבד, לא נתונים אמיתיים.'),
      h('button', {
        class: 'link', type: 'button',
        onclick: async () => {
          const ok = await confirmDialog({
            title: 'להתחיל עם נתונים משלך?', message: 'נתוני הדמו יימחקו והאפליקציה תתחיל ריקה. אפשר לטעון אותם שוב מההגדרות.',
            confirmLabel: 'נקה והתחל', destructive: true,
          });
          if (ok) { store.clearAll(); toast('האפליקציה מוכנה לנתונים שלך'); navigate('#/add?mode=account'); }
        },
      }, 'נקה והתחל')));
  }

  if (!assets.length) {
    children.push(emptyState({
      iconName: 'dashboard',
      title: accounts.length ? 'עוד אין נכסים' : 'מתחילים כאן',
      text: accounts.length
        ? 'הוסף את הנכס הראשון שלך כדי לראות את שווי התיק, הרווח וההרכב.'
        : 'צור חשבון (בית השקעות, בנק…) ואז הוסף אליו נכסים. הכל נשמר רק במכשיר.',
      action: { label: accounts.length ? 'הוספת נכס' : 'יצירת חשבון', onClick: () => navigate(accounts.length ? '#/add?mode=asset' : '#/add?mode=account') },
    }));
    return screen({ title: 'ההון שלי', children });
  }

  const totals = portfolioTotals(assets, rate);
  const byType = breakdown(assets, (a) => a.type, rate).filter((r) => r.value > 0);
  const byAccount = breakdown(assets, (a) => a.accountId, rate);
  const updated = store.lastUpdated();
  const hasUsd = assets.some((a) => a.currency === 'USD');

  // ── כרטיס ראשי ──
  children.push(h('section', { class: 'hero', 'aria-label': 'סיכום התיק' },
    h('div', { class: 'hero__top' },
      h('span', { class: 'hero__label' }, 'שווי התיק'),
      h('span', { class: 'hero__when' }, `עודכן ${fmtWhen(updated)}`)),
    h('div', { class: 'hero__value' }, fmtMoney(totals.value, 'ILS')),
    h('div', { class: 'hero__stats' },
      h('div', { class: 'stat' },
        h('span', { class: 'stat__label' }, 'הון מושקע'),
        h('span', { class: 'stat__value' }, fmtMoney(totals.invested, 'ILS'))),
      h('div', { class: 'stat' },
        h('span', { class: 'stat__label' }, 'רווח / הפסד לא ממומש'),
        h('span', { class: `stat__value ${pnlClass(totals.pnl)}` }, fmtMoney(totals.pnl, 'ILS', { sign: true })),
        h('span', { class: `pill pill--${pnlClass(totals.pnl)}` }, fmtPct(totals.pct)))),
    strip(byType.map((r) => ({ value: r.value, color: TYPE_COLOR(r.key) }))),
    hasUsd ? h('button', { class: 'hero__rate', type: 'button', onclick: openRateSheet, 'aria-label': 'עריכת שער דולר-שקל' },
      icon('rate', 16), h('span', null, `$1 = ₪${rate.toFixed(3)}`), icon('chevron', 14)) : null));

  // ── יתרות לעדכון (השתלמות / פנסיה) ──
  const stale = store.staleBalances();
  if (stale.length) {
    children.push(section('יתרות שכדאי לעדכן', group(...stale.map((a) => {
      const days = Math.floor((Date.now() - (a.balanceAt ?? a.updatedAt)) / 86400000);
      return listRow({
        leading: h('span', { class: 'sicon sicon--blue' }, icon(ASSET_TYPES[a.type].icon, 18)),
        title: a.name,
        subtitle: `עודכן לפני ${days} ימים${a.monthly ? ' · הפקדה חודשית אוטומטית' : ''}`,
        trailing: fmtMoney(a.value, a.currency, { d: 0 }),
        onClick: () => openNewTxSheet(a.id, 'valuation'), chevron: true,
      });
    }))));
    children.push(h('p', { class: 'foot' }, 'לחיצה פותחת עדכון יתרה. מזינים את היתרה מהדוח האחרון, והאפליקציה תציג כמה הקרן עלתה או ירדה מאז העדכון הקודם, בלי ההפקדות.'));
  }

  // ── פילוח לפי סוג ──
  const segs = byType.map((r) => ({ key: r.key, value: r.value, color: TYPE_COLOR(r.key), label: ASSET_TYPES[r.key].label, share: r.share }));
  const d = donut(segs, {
    ariaLabel: 'הרכב התיק לפי סוג נכס',
    center: (active) => active
      ? { label: active.label, value: fmtPct(active.share, { sign: false }), sub: fmtMoney(active.value, 'ILS') }
      : { label: 'סה״כ', value: fmtMoney(totals.value, 'ILS') },
  });
  const legend = h('ul', { class: 'legend' }, byType.map((r) => h('li', null,
    h('button', { class: 'legend__item', type: 'button', onclick: () => d.setActiveKey(r.key) },
      h('span', { class: 'legend__dot', style: { background: TYPE_COLOR(r.key) } }),
      h('span', { class: 'legend__name' }, ASSET_TYPES[r.key].label),
      h('span', { class: 'legend__pct' }, fmtPct(r.share, { sign: false })),
      h('span', { class: 'legend__val' }, fmtMoney(r.value, 'ILS'))))));
  children.push(section('הרכב לפי סוג נכס', h('div', { class: 'card card--chart' }, d.el, legend)));

  // ── לפי חשבון ──
  const maxShare = Math.max(...byAccount.map((r) => r.share), 0.0001);
  const accRows = byAccount.map((r) => {
    const acc = store.getAccount(r.key);
    if (!acc) return null;
    return h('a', { class: 'accrow', href: `#/portfolio?by=account&f=${encodeURIComponent(acc.id)}` },
      h('div', { class: 'accrow__top' },
        h('span', { class: 'accrow__name' }, acc.name),
        h('span', { class: 'accrow__value' }, fmtMoney(r.value, 'ILS'))),
      bar(r.share / maxShare, 'var(--accent)'),
      h('div', { class: 'accrow__bottom' },
        h('span', null, `${ACCOUNT_KINDS[acc.kind]} · ${fmtPct(r.share, { sign: false })} מהתיק`),
        h('span', { class: pnlClass(r.pnl) }, `${fmtMoney(r.pnl, 'ILS', { sign: true })} · ${fmtPct(r.pct)}`)));
  });
  children.push(section('לפי חשבון', h('div', { class: 'card card--list' }, accRows)));

  // ── פעולות אחרונות ──
  const recent = store.recentTx(5);
  if (recent.length) {
    children.push(section('פעולות אחרונות', group(...recent.map((t) => {
      const a = store.getAsset(t.assetId);
      if (!a) return null;
      return listRow({
        leading: h('span', { class: `txicon txicon--${t.type}`, 'aria-hidden': 'true' }, icon(TX_TYPES[t.type].icon, 18)),
        title: a.name,
        subtitle: `${TX_TYPES[t.type].label} · ${fmtDateShort(t.date)}`,
        trailing: fmtMoney(t.amount, a.currency, { d: a.currency === 'USD' ? 2 : 0 }),
        href: `#/asset/${encodeURIComponent(a.id)}`,
        chevron: true,
      });
    }))));
  }

  children.push(noteCard('info', 'הנתונים נשמרים רק בדפדפן שלך. אין שרתים, חשבונות או מעקב. מומלץ לייצא גיבוי מדי פעם מההגדרות.'));
  return screen({ title: 'ההון שלי', children, className: 'screen--dash' });
}
