// מסקנות על התיק לפי כללים קבועים והרכב התיק בלבד. אין כאן חיזוי, והן אינן ייעוץ השקעות.
import { assetMetrics, breakdown } from './finance.js';
import { CATEGORIES, REGIONS, categoryOf, isClassified, lookupInfo, regionOf } from './classify.js';

const pct = (x) => `${Math.round(x * 100)}%`;
const SEV = { warn: 0, info: 1, good: 2 };

/** מסכם את התיק לשימוש גרפים, מסקנות והפרומפט להשקעה */
export function analyze(assets, rate) {
  const rows = assets.map((a) => ({ a, m: assetMetrics(a, rate), cat: categoryOf(a), region: regionOf(a), info: lookupInfo(a) }));
  const total = rows.reduce((s, r) => s + r.m.valueIls, 0);
  const share = (r) => (total > 0 ? r.m.valueIls / total : 0);
  const sum = (fn) => rows.filter(fn).reduce((s, r) => s + share(r), 0);
  return {
    rows, total, share,
    byCategory: breakdown(assets, categoryOf, rate),
    byRegion: breakdown(assets, regionOf, rate),
    byCurrency: breakdown(assets, (a) => a.currency, rate),
    usd: sum((r) => r.a.currency === 'USD'),
    crypto: sum((r) => r.cat === 'crypto'),
    funds: sum((r) => r.cat === 'funds'),
    gold: sum((r) => r.cat === 'gold'),
    bonds: sum((r) => r.cat === 'bonds'),
    cash: sum((r) => r.cat === 'cash' || r.cat === 'moneymarket'),
    growth: sum((r) => r.cat === 'growth' || r.info?.name?.includes('טכנולוגיה')),
    us: sum((r) => r.region === 'us'),
    il: sum((r) => r.region === 'il'),
  };
}

/** [{ tone: 'warn'|'info'|'good', title, text }] לפי חומרה */
export function buildInsights(assets, rate) {
  if (!assets.length) return [];
  const s = analyze(assets, rate);
  const out = [];
  const add = (tone, title, text) => out.push({ tone, title, text });
  // ריכוז נבדק על נכסי השקעה בלבד: קרן פנסיה או מזומן הם מכשיר חיסכון, לא הימור על נייר אחד
  const liquid = s.rows.filter((r) => r.cat !== 'cash' && r.cat !== 'funds' && r.cat !== 'moneymarket');
  const sorted = [...liquid].sort((x, y) => y.m.valueIls - x.m.valueIls);
  const top = sorted[0];

  // ריכוז
  if (top && s.share(top) > 0.25) {
    const p = s.share(top);
    add(p > 0.4 ? 'warn' : 'info', `ריכוז: ${top.a.name} הוא ${pct(p)} מהתיק`,
      `נכס אחד גדול משפיע חזק על כל התיק. ${p > 0.4 ? 'ירידה של 20% בו לבדו תוריד כ־' + pct(p * 0.2) + ' משווי התיק.' : 'כדאי לוודא שזה מכוון.'}`);
  }
  if (sorted.length >= 4) {
    const t3 = sorted.slice(0, 3).reduce((x, r) => x + s.share(r), 0);
    if (t3 > 0.75) add('info', `שלושת הנכסים הגדולים הם ${pct(t3)} מהתיק`, 'שאר הנכסים משפיעים מעט על התוצאה הכוללת.');
  }
  if (liquid.length > 0 && liquid.length < 3) add('info', 'מעט החזקות בתיק', `יש ${liquid.length} החזקות בלבד. קרן מדד רחבה אחת כבר מפזרת על מאות חברות, אבל החזקה בודדת בלי פיזור היא סיכון גבוה.`);

  // חפיפה
  const groups = new Map();
  for (const r of s.rows) if (r.info?.group) (groups.get(r.info.group) ?? groups.set(r.info.group, []).get(r.info.group)).push(r);
  const usBroad = s.rows.filter((r) => r.info && (r.info.group === 'sp500' || r.info.group === 'ustotal'));
  if (usBroad.length >= 2) {
    add('warn', `חפיפה: ${usBroad.map((r) => r.a.ticker.toUpperCase()).join(' + ')}`,
      `שניים או יותר מהם עוקבים אחרי השוק האמריקאי הרחב, ונחשפים בפועל לאותן חברות. החזקה בכולם לא מוסיפה פיזור, רק מורכבות.`);
  }
  const hasNasdaq = s.rows.some((r) => r.info?.group === 'nasdaq');
  if (hasNasdaq && usBroad.length) add('info', 'חפיפה חלקית בין נאסד״ק לשוק הרחב', 'חברות הענק בנאסד״ק (אפל, מיקרוסופט, אנבידיה ועוד) נמצאות גם ב־S&P 500, ולכן החשיפה אליהן כפולה.');

  // מטבע ואזור
  if (s.usd > 0.7) add('info', `${pct(s.usd)} מהתיק צמוד לדולר`, `שינוי של 10% בשער הדולר־שקל ישנה את שווי התיק בשקלים בכ־${pct(s.usd * 0.1)}. זו חשיפה שמגינה מירידת דולר רק אם ההוצאות שלך בדולר.`);
  else if (s.usd < 0.05 && s.total > 0) add('info', 'כמעט אין חשיפה לדולר', 'כל התיק בשקלים. זה מפשט, אבל הופך אותך תלוי באקונומיה אחת ובמטבע אחד.');
  if (s.us > 0.7 && s.il < 0.15) add('info', `חשיפה גבוהה לארה״ב (${pct(s.us)})`, 'שוק אחד שולט בתיק. מניות בינלאומיות או שווקים מתעוררים יוסיפו פיזור גיאוגרפי.');
  if (s.il > 0.7) add('info', `רוב התיק בישראל (${pct(s.il)})`, 'ההכנסה, הדירה והחיסכון שלך כנראה גם הם תלויים בישראל. פיזור גיאוגרפי יקטין את התלות.');

  // קריפטו
  if (s.crypto > 0.2) add('warn', `קריפטו הוא ${pct(s.crypto)} מהתיק`, 'מטבעות דיגיטליים עלולים לאבד יותר ממחצית ערכם בתקופה קצרה. חלק גדול כל כך מעלה מאוד את התנודתיות.');
  else if (s.crypto > 0.1) add('info', `קריפטו הוא ${pct(s.crypto)} מהתיק`, 'נכס תנודתי מאוד. רבים שמים עליו חלק קטן בלבד.');

  // צמיחה / טכנולוגיה
  if (s.growth > 0.3) add('info', `${pct(s.growth)} מהתיק בצמיחה וטכנולוגיה`, 'מניות כאלה זינקו בתקופות טובות, ונפלו חזק בתקופות ריבית גבוהה. תנודתיות גבוהה מהשוק הרחב.');

  // קרנות
  if (s.funds > 0.4) add('info', `${pct(s.funds)} מההון בפנסיה והשתלמות`, 'כסף שמיועד לפרישה או לתקופת נעילה. נזילות מוגבלת, אבל הטבות מס משמעותיות.');

  // אג"ח ומזומן
  const stocksShare = sum2(s, (r) => ['broad', 'growth', 'global', 'intl', 'em', 'small', 'sector', 'single', 'israel', 'dividend', 'reit'].includes(r.cat));
  if (s.bonds === 0 && stocksShare > 0.7 && s.funds < 0.3) add('info', 'אין אג״ח בתיק', 'התיק כמעט כולו מניות ולכן תנודתי. אג״ח או מזומן מרככים ירידות, ובעיקר קובעים כמה ירידה תוכל להכיל בראש שקט.');
  if (s.cash > 0.3) add('info', `${pct(s.cash)} מהתיק במזומן וקרנות כספיות`, 'נותנים גמישות ויציבות, אבל התשואה צמודה לריבית ונשחקת מול אינפלציה לאורך זמן.');
  if (s.gold > 0.05) add('info', `זהב וסחורות: ${pct(s.gold)}`, 'זהב נחשב גידור בתקופות משבר, אך אינו מייצר דיבידנד או ריבית ומחירו יכול להיות תנודתי.');

  // ביצועים
  const perf = s.rows.filter((r) => r.m.pct != null && r.m.investedIls > 1000);
  if (perf.length >= 3) {
    const best = [...perf].sort((x, y) => y.m.pct - x.m.pct)[0];
    const worst = [...perf].sort((x, y) => x.m.pct - y.m.pct)[0];
    if (best.m.pct > 0.1) add('good', `המוביל: ${best.a.name} (+${pct(best.m.pct)})`, 'הרווח הלא ממומש הגבוה ביותר ביחס להשקעה.');
    if (worst.m.pct < -0.1) add('warn', `בירידה: ${worst.a.name} (${pct(worst.m.pct)})`, 'הפסד לא ממומש. שווה לבדוק אם הסיבה להחזקה בו עדיין נכונה, ולא רק את המחיר.');
  }

  const unclassified = s.rows.filter((r) => !isClassified(r.a));
  if (unclassified.length) {
    add('info', `${unclassified.length} ניירות לא סווגו`, `${unclassified.slice(0, 5).map((r) => r.a.name || r.a.ticker).join(', ')}. מספר נייר ישראלי לא אומר אם זו כספית, אג״ח או מניות, ולכן הם נספרים כ״לא מסווג״ והפילוחים עליהם מקורבים. סיווג ידני לוקח שנייה.`);
    out[out.length - 1].action = 'classify';
  }

  if (!out.some((i) => i.tone === 'warn') && out.length < 4) add('good', 'לא זוהו נקודות חולשה בולטות', 'ההרכב נראה מאוזן לפי הכללים הכלליים. זו בדיקה אוטומטית ולא תחליף למחשבה על המטרות שלך.');

  return out.sort((x, y) => SEV[x.tone] - SEV[y.tone]);
}

const sum2 = (s, fn) => s.rows.filter(fn).reduce((x, r) => x + s.share(r), 0);

export { CATEGORIES, REGIONS };
