import { h, icon, segmented } from '../ui.js';
import * as store from '../store.js';
import { ACCOUNT_KINDS, ASSET_TYPES, ASSET_TYPE_KEYS, assetMetrics, breakdown, portfolioTotals } from '../finance.js';
import { fmtMoney, fmtPct } from '../format.js';
import { assetAvatar, emptyState, listRow, pnlClass, screen } from '../components.js';
import { accountAvatar } from '../institutions.js';
import { openAccountSheet } from '../sheets.js';
import { navigate } from '../router.js';

// מצב התצוגה נשמר בזיכרון בין ניווטים
const view = { by: 'account', filter: 'all' };

export function setPortfolioView(by, filter) {
  if (by === 'account' || by === 'type' || by === 'flat') view.by = by;
  view.filter = filter || 'all';
}

export function renderPortfolio() {
  const data = store.getData();
  const rate = store.getRate();
  const addBtn = h('a', { class: 'iconbtn', href: '#/add?mode=asset', 'aria-label': 'הוספת נכס' }, icon('plus', 22));

  if (!data.assets.length) {
    return screen({
      title: 'התיק', actions: [addBtn],
      children: [emptyState({
        iconName: 'portfolio', title: 'התיק ריק',
        text: 'הוסף נכסים כדי לראות אותם כאן, מקובצים לפי חשבון או סוג.',
        action: { label: 'הוספת נכס', onClick: () => navigate(data.accounts.length ? '#/add?mode=asset' : '#/add?mode=account') },
      })],
    });
  }

  const host = h('div', { class: 'pf' });
  const seg = segmented({
    label: 'קיבוץ', value: view.by,
    options: [{ value: 'account', label: 'חשבונות' }, { value: 'type', label: 'סוגים' }, { value: 'flat', label: 'הכול' }],
    onChange: (v) => { view.by = v; view.filter = 'all'; paint(); },
  });

  function chips() {
    let items;
    if (view.by === 'account') items = data.accounts.filter((a) => data.assets.some((x) => x.accountId === a.id)).map((a) => ({ id: a.id, label: a.name }));
    else items = ASSET_TYPE_KEYS.filter((k) => data.assets.some((a) => a.type === k)).map((k) => ({ id: k, label: ASSET_TYPES[k].label }));
    if (view.by === 'flat') items = [];
    if (!items.length) return null;
    const all = [{ id: 'all', label: 'הכול' }, ...items];
    return h('div', { class: 'chips', role: 'group', 'aria-label': 'סינון' }, all.map((c) => h('button', {
      class: `chip${view.filter === c.id ? ' is-on' : ''}`, type: 'button', 'aria-pressed': String(view.filter === c.id),
      onclick: () => { view.filter = c.id; paint(); },
    }, c.label)));
  }

  function assetRow(a, ctx) {
    const m = assetMetrics(a, rate);
    const acc = store.getAccount(a.accountId);
    const parts = [];
    if (ctx === 'account') { if (ASSET_TYPES[a.type].label !== a.name) parts.push(ASSET_TYPES[a.type].label); }
    else if (ctx === 'type') parts.push(acc?.name);
    else parts.push(acc?.name, ASSET_TYPES[a.type].label);
    if (a.ticker) parts.unshift(a.ticker);
    if (a.currency === 'USD') parts.push(fmtMoney(a.value, 'USD'));
    return listRow({
      leading: assetAvatar(a),
      title: a.name,
      subtitle: parts.filter(Boolean).join(' · '),
      trailing: fmtMoney(m.valueIls, 'ILS'),
      trailingSub: fmtPct(m.pct),
      trailingClass: pnlClass(m.pnl),
      href: `#/asset/${encodeURIComponent(a.id)}`,
      ariaLabel: `${a.name}, שווי ${fmtMoney(m.valueIls, 'ILS')}`,
    });
  }

  function paint() {
    let list = [...data.assets];
    if (view.by === 'account' && view.filter !== 'all') list = list.filter((a) => a.accountId === view.filter);
    if ((view.by === 'type') && view.filter !== 'all') list = list.filter((a) => a.type === view.filter);
    if (!list.length && view.filter !== 'all') { view.filter = 'all'; list = [...data.assets]; }

    const t = portfolioTotals(list, rate);
    const body = [];
    body.push(h('div', { class: 'pf__total' },
      h('div', null,
        h('span', { class: 'pf__total-label' }, `${list.length} נכסים`),
        h('strong', { class: 'pf__total-value' }, fmtMoney(t.value, 'ILS'))),
      h('div', { class: 'pf__total-pnl' },
        h('span', { class: pnlClass(t.pnl) }, fmtMoney(t.pnl, 'ILS', { sign: true })),
        h('span', { class: `pill pill--${pnlClass(t.pnl)}` }, fmtPct(t.pct)))));

    const sortByValue = (arr) => arr.sort((a, b) => assetMetrics(b, rate).valueIls - assetMetrics(a, rate).valueIls);
    if (view.by === 'flat') {
      body.push(h('div', { class: 'group' }, sortByValue(list).map((a) => assetRow(a, 'flat'))));
    } else {
      const keyFn = view.by === 'account' ? (a) => a.accountId : (a) => a.type;
      const groups = breakdown(list, keyFn, rate);
      for (const g of groups) {
        const items = sortByValue(list.filter((a) => keyFn(a) === g.key));
        const acc = view.by === 'account' ? store.getAccount(g.key) : null;
        const title = acc ? acc.name : ASSET_TYPES[g.key].plural;
        const head = h(acc ? 'button' : 'div', {
          class: `ghead${acc ? ' ghead--tap' : ''}`, type: acc ? 'button' : null,
          onclick: acc ? () => openAccountSheet(acc) : null,
          'aria-label': acc ? `עריכת חשבון ${acc.name}` : null,
        },
          h('span', { class: 'ghead__lead' },
            acc ? accountAvatar(acc) : null,
            h('span', { class: 'ghead__main' },
              h('span', { class: 'ghead__title' }, title),
              h('span', { class: 'ghead__sub' }, acc ? `${ACCOUNT_KINDS[acc.kind]} · ${items.length} נכסים` : `${items.length} נכסים`))),
          h('span', { class: 'ghead__end' },
            h('span', { class: 'ghead__value' }, fmtMoney(g.value, 'ILS')),
            h('span', { class: `ghead__pnl ${pnlClass(g.pnl)}` }, `${fmtMoney(g.pnl, 'ILS', { sign: true })} · ${fmtPct(g.pct)}`)));
        body.push(h('section', { class: 'pgroup' }, head, h('div', { class: 'group' }, items.map((a) => assetRow(a, view.by)))));
      }
      if (view.by === 'account') {
        const empty = data.accounts.filter((a) => !data.assets.some((x) => x.accountId === a.id) && (view.filter === 'all'));
        for (const acc of empty) {
          body.push(h('section', { class: 'pgroup' },
            h('button', { class: 'ghead ghead--tap', type: 'button', onclick: () => openAccountSheet(acc) },
              h('span', { class: 'ghead__main' }, h('span', { class: 'ghead__title' }, acc.name), h('span', { class: 'ghead__sub' }, `${ACCOUNT_KINDS[acc.kind]} · ריק`))),
            h('div', { class: 'group group--empty' }, h('a', { class: 'row row--tap', href: `#/add?mode=asset&account=${encodeURIComponent(acc.id)}` }, h('span', { class: 'row__main' }, h('span', { class: 'row__title link-like' }, 'הוספת נכס לחשבון זה'))))));
        }
      }
    }
    const c = chips();
    host.replaceChildren(c ?? '', ...body);
  }

  seg.set(view.by);
  paint();
  return screen({ title: 'התיק', actions: [addBtn], children: [h('div', { class: 'pf__seg' }, seg.el), host] });
}
