import { h, icon, confirmDialog, toast } from '../ui.js';
import * as store from '../store.js';
import { ACCOUNT_KINDS, ASSET_TYPES, TX_TYPES, breakdown, portfolioTotals } from '../finance.js';
import { fmtDateShort, fmtMoney, fmtPct, fmtWhen } from '../format.js';
import { donut, strip, bar } from '../charts.js';
import { emptyState, group, listRow, noteCard, pnlClass, screen, section } from '../components.js';
import { openRateSheet, openNewTxSheet, openClassifySheet } from '../sheets.js';
import { isClassified } from '../classify.js';
import { accountAvatar } from '../institutions.js';
import { navigate, rerender } from '../router.js';
import { doExport, isStandalone } from '../backup.js';
import { analyze, buildInsights } from '../insights.js';
import { CATEGORIES, REGIONS } from '../classify.js';
import { openInstallSheet } from './settings.js';

const TYPE_COLOR = (k) => `var(--c-${k})`;
const REGION_COLOR = { us: 'var(--c-stock)', il: 'var(--c-bond)', world: 'var(--c-pension)', mixed: 'var(--c-hishtalmut)', crypto: 'var(--c-crypto)', commodity: 'var(--c-cash)' };
const CUR_COLOR = { USD: 'var(--c-stock)', ILS: 'var(--c-bond)' };
const REGION_LABEL = { ...REGIONS, world: 'עולם (שווקים אחרים)' };

/** תרשים עוגה עם מקרא לחיץ. rows: [{key,label,color,value,share}] */
function donutCard(rows, ariaLabel, totalText) {
  const segs = rows.map((r) => ({ key: r.key, value: r.value, color: r.color, label: r.label, share: r.share }));
  const d = donut(segs, {
    ariaLabel,
    center: (active) => active
      ? { label: active.label, value: fmtPct(active.share, { sign: false }), sub: fmtMoney(active.value, 'ILS') }
      : { label: 'סה״כ', value: totalText },
  });
  const legend = h('ul', { class: 'legend' }, rows.map((r) => h('li', null,
    h('button', { class: 'legend__item', type: 'button', onclick: () => d.setActiveKey(r.key) },
      h('span', { class: 'legend__dot', style: { background: r.color } }),
      h('span', { class: 'legend__name' }, r.label),
      h('span', { class: 'legend__pct' }, fmtPct(r.share, { sign: false })),
      h('span', { class: 'legend__val' }, fmtMoney(r.value, 'ILS'))))));
  return h('div', { class: 'card card--chart' }, d.el, legend);
}

/** עד 6 פריטים: האחרים מתקפלים ל"אחר" (הפלטה מאומתת ל־6 צבעים) */
function foldRows(rows, max = 6, mk) {
  if (rows.length <= max) return rows;
  const head = rows.slice(0, max - 1);
  const rest = rows.slice(max - 1);
  const value = rest.reduce((x, r) => x + r.value, 0);
  const share = rest.reduce((x, r) => x + r.share, 0);
  return [...head, { ...mk, key: 'rest', label: `אחר (${rest.length})`, value, share }];
}

function hbars(rows, total) {
  const max = Math.max(...rows.map((r) => r.share), 0.0001);
  return h('div', { class: 'card card--list' }, rows.map((r) => h('div', { class: 'hbar' },
    h('div', { class: 'hbar__top' },
      h('span', { class: 'hbar__name' }, r.label),
      h('span', { class: 'hbar__val' }, `${fmtPct(r.share, { sign: false })} · ${fmtMoney(r.value, 'ILS', { d: 0 })}`)),
    bar(r.share / max, 'var(--accent)'))));
}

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

  // ── הגנה על הנתונים ──
  if (!store.isDemo()) {
    if (!isStandalone()) {
      children.push(h('div', { class: 'note note--warn note--top' }, icon('alert', 20), h('div', { class: 'note__body' },
        h('strong', null, 'האפליקציה פתוחה בדפדפן. '),
        'ב-Safari הנתונים עלולים להימחק אחרי שבוע בלי שימוש. הוסף למסך הבית כדי לשמור אותם. ',
        h('button', { class: 'link', type: 'button', onclick: openInstallSheet }, 'איך מתקינים?'))));
    }
    if (store.backupOverdue()) {
      const last = store.getDevice().lastBackupAt;
      const n = store.changesSinceBackup();
      children.push(h('div', { class: 'note note--warn note--top' }, icon('alert', 20), h('div', { class: 'note__body' },
        h('strong', null, last ? 'הגיבוי האחרון כבר לא עדכני. ' : 'עוד לא גיבית את הנתונים. '),
        n ? `${n} שינויים לא מגובים. ` : '',
        'גיבוי לקובץ ב"קבצים" (iCloud Drive) לוקח שנייה. ',
        h('button', { class: 'btn btn--primary btn--small', type: 'button', onclick: async () => { if (await doExport()) rerender(); } }, 'גבה עכשיו'))));
    }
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

  // ── כניסה ל"לאן להשקיע" ──
  children.push(h('a', { class: 'cta', href: '#/invest' },
    h('span', { class: 'cta__ic', 'aria-hidden': 'true' }, icon('trend', 22)),
    h('span', { class: 'cta__main' }, h('span', { class: 'cta__title' }, 'לאן להשקיע?'), h('span', { class: 'cta__sub' }, 'בונה פרומפט חכם לעוזר ה־AI שלך לפי התיק')),
    h('span', { class: 'row__chev' }, icon('chevron', 18))));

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
  children.push(section('הרכב לפי סוג נכס', donutCard(byType.map((r) => ({ key: r.key, label: ASSET_TYPES[r.key].label, color: TYPE_COLOR(r.key), value: r.value, share: r.share })), 'הרכב התיק לפי סוג נכס', fmtMoney(totals.value, 'ILS'))));

  // ── מסקנות ──
  const insights = buildInsights(assets, rate);
  if (insights.length) {
    children.push(section('מסקנות על התיק', h('div', { class: 'insights' },
      insights.slice(0, 8).map((i) => h('div', { class: `insight insight--${i.tone}` },
        h('span', { class: 'insight__ic', 'aria-hidden': 'true' }, icon(i.tone === 'warn' ? 'alert' : i.tone === 'good' ? 'check' : 'info', 18)),
        h('div', { class: 'insight__body' }, h('div', { class: 'insight__title' }, i.title), h('p', { class: 'insight__text' }, i.text),
          i.action === 'classify' ? h('button', { class: 'btn btn--secondary btn--small', type: 'button', onclick: () => openClassifySheet(assets.filter((a) => a.type === 'stock' && !isClassified(a)).map((a) => a.id), { title: 'ניירות לא מסווגים' }) }, 'סיווג עכשיו') : null))),
      h('p', { class: 'foot' }, 'המסקנות מחושבות במכשיר לפי כללים כלליים והרכב התיק בלבד. הן אינן ייעוץ השקעות ואינן מתחשבות במטרות, בגיל או בצרכים שלך.'))));
  }

  const an = analyze(assets, rate);

  // ── אזור וקטגוריה ──
  const regionRows = an.byRegion.filter((r) => r.value > 0).map((r) => ({ key: r.key, label: REGION_LABEL[r.key] ?? r.key, color: REGION_COLOR[r.key] ?? 'var(--c-cash)', value: r.value, share: r.share }));
  if (regionRows.length > 1) children.push(section('חשיפה לפי אזור', donutCard(regionRows, 'הרכב התיק לפי אזור חשיפה', fmtMoney(totals.value, 'ILS'))));

  const catRows = foldRows(an.byCategory.filter((r) => r.value > 0).map((r) => ({ key: r.key, label: CATEGORIES[r.key] ?? r.key, value: r.value, share: r.share })), 7, {});
  if (catRows.length > 1) children.push(section('חשיפה לפי סוג השקעה', hbars(catRows)));

  const curRows = an.byCurrency.filter((r) => r.value > 0).map((r) => ({ key: r.key, label: r.key === 'USD' ? 'דולר ($)' : 'שקל (₪)', color: CUR_COLOR[r.key] ?? 'var(--c-cash)', value: r.value, share: r.share }));
  if (curRows.length > 1) {
    children.push(section('מטבע', h('div', { class: 'card card--chart' },
      strip(curRows.map((r) => ({ value: r.value, color: r.color }))),
      h('ul', { class: 'legend' }, curRows.map((r) => h('li', null, h('div', { class: 'legend__item' },
        h('span', { class: 'legend__dot', style: { background: r.color } }),
        h('span', { class: 'legend__name' }, r.label),
        h('span', { class: 'legend__pct' }, fmtPct(r.share, { sign: false })),
        h('span', { class: 'legend__val' }, fmtMoney(r.value, 'ILS')))))))));
  }

  const topRows = [...an.rows].sort((x, y) => y.m.valueIls - x.m.valueIls).slice(0, 5)
    .map((r) => ({ key: r.a.id, label: r.a.ticker ? `${r.a.ticker.toUpperCase()} · ${r.a.name}` : r.a.name, value: r.m.valueIls, share: an.share(r) }));
  if (an.rows.length > 5) children.push(section('ההחזקות הגדולות', hbars(topRows)));

  // ── לפי חשבון ──
  const maxShare = Math.max(...byAccount.map((r) => r.share), 0.0001);
  const accRows = byAccount.map((r) => {
    const acc = store.getAccount(r.key);
    if (!acc) return null;
    return h('a', { class: 'accrow', href: `#/portfolio?by=account&f=${encodeURIComponent(acc.id)}` },
      h('div', { class: 'accrow__head' },
        accountAvatar(acc),
        h('div', { class: 'accrow__top' },
          h('span', { class: 'accrow__name' }, acc.name),
          h('span', { class: 'accrow__value' }, fmtMoney(r.value, 'ILS')))),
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
