import { h, icon, toast } from '../ui.js';
import * as store from '../store.js';
import { ASSET_TYPES, TX_TYPES, assetMetrics, portfolioTotals, realizedFor, txTypesFor } from '../finance.js';
import { fmtDate, fmtMoney, fmtPct, fmtQty, fmtWhen, daysSince } from '../format.js';
import { CATEGORIES, REGIONS, lookupInfo, resolve } from '../classify.js';
import { assetAvatar, group, listRow, pnlClass, screen, section } from '../components.js';
import { openClassifySheet, openEditAssetSheet, openMonthlySheet, openNewTxSheet, openTxDetailSheet } from '../sheets.js';
import { confirmDeleteAsset } from '../forms.js';
import { navigate } from '../router.js';

export function renderAsset(id) {
  const a = store.getAsset(id);
  if (!a) {
    navigate('#/portfolio', { replace: true });
    return h('div');
  }
  const rate = store.getRate();
  const acc = store.getAccount(a.accountId);
  const m = assetMetrics(a, rate);
  const cur = a.currency;
  const total = portfolioTotals(store.getData().assets, rate).value;
  const txs = store.txOf(a.id);
  const realized = realizedFor(a.id, store.getData().transactions);
  const isFund = a.type === 'hishtalmut' || a.type === 'pension';
  const stale = daysSince(isFund ? (a.balanceAt ?? a.updatedAt) : a.updatedAt);

  const hero = h('section', { class: 'ahero' },
    h('div', { class: 'ahero__id' },
      assetAvatar(a, 'lg'),
      h('div', { class: 'ahero__names' },
        h('h2', { class: 'ahero__name' }, a.name),
        h('p', { class: 'ahero__meta' }, [a.ticker, ASSET_TYPES[a.type].label, acc?.name].filter(Boolean).join(' · ')))),
    h('div', { class: 'ahero__value' }, fmtMoney(a.value, cur, { d: 2 })),
    cur === 'USD' ? h('div', { class: 'ahero__ils' }, `≈ ${fmtMoney(m.valueIls, 'ILS')}`) : null,
    h('div', { class: 'ahero__pnl' },
      h('span', { class: pnlClass(m.pnl) }, fmtMoney(m.pnl, cur, { d: 2, sign: true })),
      h('span', { class: `pill pill--${pnlClass(m.pnl)}` }, fmtPct(m.pct))));

  const actionDefs = txTypesFor(a.type).map((t) => ({ type: t, label: TX_TYPES[t].label, ic: TX_TYPES[t].icon }));
  const actions = h('div', { class: 'actions' }, actionDefs.map((d) => h('button', {
    class: 'action', type: 'button', onclick: () => openNewTxSheet(a.id, d.type),
  }, h('span', { class: 'action__circle' }, icon(d.ic, 22)), h('span', { class: 'action__label' }, d.label))));

  const stat = (label, value, cls) => listRow({ title: label, trailing: value, trailingClass: cls });
  const rows = [
    stat('הון מושקע', fmtMoney(a.invested, cur, { d: 2 })),
    stat('רווח לא ממומש', `${fmtMoney(m.pnl, cur, { d: 2, sign: true })} (${fmtPct(m.pct)})`),
  ];
  if (ASSET_TYPES[a.type].qty) {
    rows.push(stat('כמות', fmtQty(a.quantity)));
    if (m.avgCost != null) rows.push(stat('עלות ממוצעת ליחידה', fmtMoney(m.avgCost, cur, { d: 2 })));
    if (m.price != null) rows.push(stat('שווי ליחידה', fmtMoney(m.price, cur, { d: 2 })));
  }
  if (realized !== 0) rows.push(stat('רווח ממומש (מצטבר)', fmtMoney(realized, cur, { d: 2, sign: true })));
  rows.push(stat('משקל בתיק', total > 0 ? fmtPct(m.valueIls / total, { sign: false }) : '—'));
  if (!ASSET_TYPES[a.type].qty) {
    // כמה הנכס השתנה בעדכון היתרה האחרון: הפקדות כבר נוספו ליתרה, ולכן ההפרש הוא תשואה בפועל
    const lastVal = txs.find((t) => t.type === 'valuation');
    if (lastVal && lastVal.before.value > 0) {
      const gain = lastVal.after.value - lastVal.before.value;
      rows.push(listRow({
        title: 'שינוי בעדכון האחרון', subtitle: `${fmtDate(lastVal.date)} · לא כולל הפקדות`,
        trailing: `${fmtMoney(gain, cur, { d: 0, sign: true })} (${fmtPct(gain / lastVal.before.value)})`, trailingClass: pnlClass(gain),
      }));
    }
    if (a.type !== 'cash') {
      rows.push(listRow({
        title: 'הפקדה חודשית',
        subtitle: a.monthly ? 'נרשמת אוטומטית' : 'לא מוגדרת',
        trailing: a.monthly ? `${fmtMoney(a.monthly.amount, cur, { d: 0 })} · ב־${a.monthly.day} בחודש` : 'הגדרה',
        onClick: () => openMonthlySheet(a.id), chevron: true,
      }));
    }
  }
  if (a.type === 'crypto') {
    rows.push(listRow({
      title: 'קנייה חודשית',
      subtitle: a.monthly ? 'נרשמת אוטומטית לפי מחיר היום' : 'לא מוגדרת',
      trailing: a.monthly ? `${fmtMoney(a.monthly.amount, cur, { d: 0 })} · ב־${a.monthly.day} בחודש` : 'הגדרה',
      onClick: () => openMonthlySheet(a.id), chevron: true,
    }));
  }
  if (a.type === 'stock') {
    const c = resolve(a);
    rows.push(listRow({
      title: 'סיווג', subtitle: c.source === 'user' ? 'נבחר ידנית' : c.source === 'guess' ? 'לא זוהה, לחיצה לבחירה' : 'זוהה אוטומטית',
      trailing: CATEGORIES[c.cat], onClick: () => openClassifySheet([a.id], { title: 'סיווג הנייר' }), chevron: true,
    }));
  }
  rows.push(stat(isFund ? 'יתרה עודכנה' : 'שווי עודכן', fmtWhen(isFund ? (a.balanceAt ?? a.updatedAt) : a.updatedAt)));
  const statsGroup = group(...rows);
  // צבע לשורת הרווח
  const pnlRow = statsGroup.children[1]?.querySelector('.row__value');
  pnlRow?.classList.add(pnlClass(m.pnl));

  const children = [hero, actions];
  if (stale >= 30) {
    children.push(h('div', { class: 'stale' }, icon('clock', 18), h('span', null, isFund ? `היתרה לא עודכנה ${stale} ימים. עדכון יתרה מהדוח האחרון יראה לך כמה הקרן הרוויחה.` : `השווי לא עודכן ${stale} ימים. כדאי לעדכן שווי כדי שהנתונים יישארו מדויקים.`)));
  }
  children.push(section('נתונים', statsGroup));

  const info = lookupInfo(a);
  if (info) {
    children.push(section('על הנכס', h('div', { class: 'card card--about' },
      h('div', { class: 'about__tags' },
        h('span', { class: 'tag' }, CATEGORIES[info.cat]),
        h('span', { class: 'tag' }, REGIONS[info.region] ?? ''),
        ),
      h('div', { class: 'about__name' }, info.name),
      h('p', { class: 'about__text' }, info.note),
      h('p', { class: 'foot' }, 'מידע כללי בלבד, לא מתעדכן בזמן אמת ואינו ייעוץ השקעות.'))));
  }

  if (txs.length) {
    children.push(section(`היסטוריית פעולות (${txs.length})`, group(...txs.map((t) => listRow({
      leading: h('span', { class: `txicon txicon--${t.type}`, 'aria-hidden': 'true' }, icon(TX_TYPES[t.type].icon, 18)),
      title: TX_TYPES[t.type].label,
      subtitle: [fmtDate(t.date), t.quantity != null ? `${fmtQty(t.quantity)} יח׳` : null].filter(Boolean).join(' · '),
      trailing: fmtMoney(t.amount, cur, { d: 2 }),
      trailingSub: t.realized != null && t.realized !== 0 ? `ממומש ${fmtMoney(t.realized, cur, { d: 2, sign: true })}` : null,
      trailingClass: t.realized != null ? pnlClass(t.realized) : '',
      onClick: () => openTxDetailSheet(t.id),
      chevron: true,
    })))));
  } else {
    children.push(section('היסטוריית פעולות', h('div', { class: 'card card--quiet' }, h('p', { class: 'muted' }, 'עוד לא נרשמו פעולות לנכס הזה. השתמש בכפתורים למעלה כדי לתעד קנייה, מכירה, הפקדה או עדכון שווי.'))));
  }

  children.push(h('div', { class: 'danger-zone' }, group(listRow({
    title: 'מחיקת הנכס', destructive: true,
    leading: h('span', { class: 'txicon txicon--danger' }, icon('trash', 18)),
    onClick: async () => {
      if (await confirmDeleteAsset(a)) {
        store.deleteAsset(a.id);
        toast('הנכס נמחק');
        navigate('#/portfolio', { replace: true });
      }
    },
  }))));

  const editBtn = h('button', { class: 'iconbtn', type: 'button', 'aria-label': 'עריכת נכס', onclick: () => openEditAssetSheet(a.id, { onDeleted: () => navigate('#/portfolio', { replace: true }) }) }, icon('pencil', 20));
  return screen({ title: a.name, back: { label: 'התיק', href: '#/portfolio' }, actions: [editBtn], children, compact: true, className: 'screen--asset' });
}
