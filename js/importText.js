// זיהוי אחזקות מטקסט שהועתק מצילום מסך של מסך תיק (Live Text של iOS).
// הכול רץ במכשיר. הפונקציה טהורה ולא נוגעת ב-DOM או באחסון.
//
// שורה אופיינית במסך תיק: סימול, כמות יחידות, מחיר אחרון, אחוז שינוי יומי, רווח/הפסד יומי.
// הסדר בטקסט המועתק משתנה בין אפליקציות, ולכן מנסים גם "סימול קודם" וגם "סימול אחרון".

const STOP = new Set(['USD', 'ILS', 'NIS', 'ETF', 'USA', 'NYSE', 'TASE', 'NASDAQ', 'AM', 'PM', 'US']);

const RE = {
  // כמות: "16 יחידות" / "יחידות 16" / "16 יח׳"
  qty: /(\d[\d,]*(?:\.\d+)?)\s*(?:יחידות|יחידה|יח['׳’])|(?:יחידות|יחידה|יח['׳’])\s*[:\-]?\s*(\d[\d,]*(?:\.\d+)?)/,
  pct: /[+\-]?\d+(?:\.\d+)?\s*%/,
  money: /[+\-]\s*\$\s*\d[\d,]*(?:\.\d+)?|\$\s*[+\-]\s*\d[\d,]*(?:\.\d+)?|[+\-]\s*₪\s*\d[\d,]*(?:\.\d+)?/,
  price: /(?<![\d.,$+\-])\d{1,3}(?:,\d{3})*\.\d{1,4}(?![\d%])/,
  ticker: /^[A-Z][A-Z0-9.]{0,5}$/,
};

function normalize(text) {
  return String(text)
    .replace(/[‎‏‪-‮⁦-⁩]/g, '')
    .replace(/[−–—]/g, '-')
    .replace(/ /g, ' ')
    .replace(/[\u{1F1E6}-\u{1F1FF}]{2}/gu, ' ') // דגלים
    .replace(/\r/g, '');
}

const toNum = (s) => Number(String(s).replace(/[,\s]/g, ''));

/** פירוק הטקסט לאסימונים לפי סדר הופעתם */
function tokenize(text) {
  const tokens = [];
  const lines = normalize(text).split('\n');
  for (const raw of lines) {
    let line = raw.trim();
    if (!line) continue;
    // ניקוי שאריות: מוציאים אסימונים בסדר, מהתחלה לסוף
    let guard = 0;
    while (line && guard++ < 50) {
      line = line.trim();
      const candidates = [];
      for (const [type, re] of Object.entries({ qty: RE.qty, money: RE.money, pct: RE.pct, price: RE.price })) {
        const g = new RegExp(re.source, re.flags.replace('g', ''));
        const m = g.exec(line);
        if (m) candidates.push({ type, m });
      }
      // סימול: מילה שלמה באותיות לטיניות גדולות
      const t = /(?:^|[^A-Za-z0-9.])([A-Z][A-Z0-9.]{0,5})(?![A-Za-z0-9])/.exec(line);
      if (t && RE.ticker.test(t[1]) && !STOP.has(t[1])) {
        candidates.push({ type: 'ticker', m: { index: t.index + t[0].indexOf(t[1]), 0: t[1], 1: t[1] } });
      }
      if (!candidates.length) break;
      candidates.sort((a, b) => a.m.index - b.m.index);
      const { type, m } = candidates[0];
      const len = m[0].length;
      let value;
      if (type === 'qty') value = toNum(m[1] ?? m[2]);
      else if (type === 'ticker') value = m[1];
      else if (type === 'pct') value = toNum(m[0].replace('%', ''));
      else if (type === 'money') value = toNum(m[0].replace(/[\$₪\s]/g, ''));
      else value = toNum(m[0]);
      tokens.push({ type, value });
      line = line.slice(m.index + len);
    }
  }
  return tokens;
}

function group(tokens, mode) {
  const groups = [];
  if (mode === 'ticker-first') {
    let cur = null;
    for (const t of tokens) {
      if (t.type === 'ticker') { cur = { ticker: t.value, items: [] }; groups.push(cur); }
      else if (cur) cur.items.push(t);
    }
  } else {
    let buf = [];
    for (const t of tokens) {
      if (t.type === 'ticker') { groups.push({ ticker: t.value, items: buf }); buf = []; }
      else buf.push(t);
    }
  }
  return groups.map((g) => {
    const first = (type) => g.items.find((i) => i.type === type)?.value;
    return {
      ticker: g.ticker,
      quantity: first('qty'),
      price: first('price'),
      dayPct: first('pct'),
      dayAmount: first('money'),
    };
  });
}

const complete = (r) => Number.isFinite(r.quantity) && r.quantity > 0 && Number.isFinite(r.price) && r.price > 0;

/**
 * מחזיר { rows, currency, skipped }.
 * rows: [{ ticker, quantity, price, value, dayPct, dayAmount }] – רק שורות עם כמות ומחיר.
 */
export function parseHoldings(text) {
  const norm = normalize(text);
  const tokens = tokenize(norm);
  const a = group(tokens, 'ticker-first');
  const b = group(tokens, 'ticker-last');
  const pick = a.filter(complete).length >= b.filter(complete).length ? a : b;

  const seen = new Map();
  let skipped = 0;
  for (const r of pick) {
    if (!complete(r)) { skipped++; continue; }
    const value = Math.round(r.quantity * r.price * 100) / 100;
    const prev = seen.get(r.ticker);
    if (prev) continue; // אותו נייר מופיע פעמיים (צילומים חופפים) – לא מסכמים
    seen.set(r.ticker, { ticker: r.ticker, quantity: r.quantity, price: r.price, value, dayPct: r.dayPct ?? null, dayAmount: r.dayAmount ?? null });
  }
  const currency = /\$/.test(norm) ? 'USD' : /₪|ש"ח|שקל/.test(norm) ? 'ILS' : null;
  return { rows: [...seen.values()], currency, skipped };
}
