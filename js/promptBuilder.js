// בונה פרומפט מפורט להדבקה אצל עוזר AI חיצוני לפי תיק ההשקעות והעדפות המשתמש.
// הכול נבנה במכשיר. שום דבר לא נשלח לשום מקום: המשתמש מעתיק ומדביק בעצמו.
import { ASSET_TYPES, ACCOUNT_KINDS } from './finance.js';
import { CATEGORIES, REGIONS, lookupInfo } from './classify.js';
import { analyze, buildInsights } from './insights.js';

export const HORIZONS = { short: 'קצר (עד 3 שנים)', mid: 'בינוני (3 עד 10 שנים)', long: 'ארוך (10 שנים ומעלה)' };
export const RISKS = { low: 'שמרני: חשוב לי לא להפסיד', mid: 'מאוזן', high: 'אגרסיבי: מוכן לתנודתיות גבוהה בשביל תשואה' };
export const GOALS = { growth: 'צמיחה של ההון', income: 'הכנסה שוטפת (דיבידנדים וריבית)', preserve: 'שמירת ערך מול אינפלציה', diversify: 'שיפור הפיזור של התיק' };
export const SCOPES = {
  existing: 'להגדיל החזקות קיימות',
  newEtf: 'קרנות סל ומדדים חדשים',
  newStock: 'מניות בודדות חדשות',
  bonds: 'אג״ח',
  gold: 'זהב וסחורות',
  crypto: 'קריפטו',
};

export const DEFAULT_OPTS = {
  amount: '', currency: 'ILS', accountId: '', horizon: 'long', risk: 'mid', goal: 'growth',
  scope: ['existing', 'newEtf', 'newStock', 'bonds', 'gold'],
  notes: '', exact: true, names: true, tax: true,
};

const SYM = { ILS: '₪', USD: '$' };
const money = (n, cur) => `${SYM[cur] ?? ''}${Math.round(n).toLocaleString('en-US')}`;
const pct = (x, d = 1) => `${(x * 100).toFixed(d)}%`;
const sgn = (x) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%`;

/** { text, stats } */
export function buildInvestPrompt({ assets, accounts, rate, opts, today = new Date(), demo = false }) {
  const o = { ...DEFAULT_OPTS, ...opts };
  const an = analyze(assets, rate);
  const insights = buildInsights(assets, rate);
  const accName = (id) => {
    const i = accounts.findIndex((a) => a.id === id);
    if (i < 0) return '—';
    return o.names ? accounts[i].name : `חשבון ${String.fromCharCode(65 + (i % 26))}`;
  };
  const amount = Number(o.amount);
  const hasAmount = amount > 0;
  const amountIls = hasAmount ? (o.currency === 'USD' ? amount * rate : amount) : 0;
  const pref = o.accountId ? accounts.find((a) => a.id === o.accountId) : null;
  const dateStr = today.toISOString().slice(0, 10);
  const val = (r) => (o.exact ? money(r.m.valueIls, 'ILS') : '—');

  const L = [];
  const push = (...x) => L.push(...x);

  push('# תפקיד ומשימה',
    'אתה יועץ השקעות בכיר ואנליסט שוק עם גישה לחיפוש ברשת. אני משקיע פרטי בישראל. אני רוצה המלצה מבוססת ונתונים להשקעה חדשה, על סמך תיק ההשקעות המצורף, ההעדפות שלי ומחקר עדכני.',
    '',
    `תאריך היום: ${dateStr}. השתמש בחיפוש ברשת (אם יש לך גישה) כדי להביא נתונים עדכניים, ושלב רק מידע שאימתת. אם אין לך חיפוש ברשת, אמור זאת בפתיחה, וסמן בבירור כל מה שמבוסס על ידע ישן.`,
    '');

  push('# מה אני רוצה להשקיע',
    hasAmount ? `- סכום להשקעה: ${money(amount, o.currency)}${o.currency === 'USD' ? ` (בערך ${money(amountIls, 'ILS')} בשער ${rate.toFixed(3)})` : ''}` : '- סכום להשקעה: לא נקבע. הצע טווח סביר או אסטרטגיה לפי אחוזים מהתיק.',
    `- חשבון מועדף להשקעה: ${pref ? `${o.names ? pref.name : accName(pref.id)} (${ACCOUNT_KINDS[pref.kind]})` : 'אין העדפה. הצע באיזה חשבון כדאי, לפי עמלות, מטבע והמגבלות של כל חשבון.'}`,
    `- אופק השקעה: ${HORIZONS[o.horizon]}`,
    `- יחס לסיכון: ${RISKS[o.risk]}`,
    `- מטרה עיקרית: ${GOALS[o.goal]}`,
    `- אפשר לשקול: ${o.scope.length ? o.scope.map((k) => SCOPES[k]).join(', ') : 'כל סוג נכס'}`,
    `- לא לשקול: ${Object.keys(SCOPES).filter((k) => !o.scope.includes(k)).map((k) => SCOPES[k]).join(', ') || 'אין הגבלה'}`);
  if (o.notes.trim()) push(`- מגבלות והערות שלי: ${o.notes.trim()}`);
  push('');

  push('# התיק הנוכחי שלי',
    `שווי כולל: ${o.exact ? money(an.total, 'ILS') : '(לא מצוין, ראה אחוזים)'}. שער דולר־שקל בשימוש: ${rate.toFixed(3)}. הערכים בשקלים אלא אם צוין אחרת.`,
    demo ? 'הערה: אלה נתוני דמו להמחשה.' : '',
    '',
    '| נכס | סימול | סוג | חשבון | מטבע | שווי | % מהתיק | רווח/הפסד |',
    '|---|---|---|---|---|---|---|---|');
  for (const r of [...an.rows].sort((x, y) => y.m.valueIls - x.m.valueIls)) {
    const c = CATEGORIES[r.cat];
    push(`| ${r.a.name} | ${r.a.ticker || '—'} | ${ASSET_TYPES[r.a.type].label} · ${c} | ${accName(r.a.accountId)} | ${r.a.currency} | ${val(r)} | ${pct(an.share(r))} | ${r.m.pct == null ? '—' : sgn(r.m.pct)} |`);
  }
  push('');

  const dist = (rows, labels) => rows.filter((r) => r.value > 0).map((r) => `${labels[r.key] ?? r.key} ${pct(r.share, 0)}`).join(' · ');
  push('פילוחים:',
    `- לפי סוג נכס: ${an.byCategory.filter((r) => r.value > 0).map((r) => `${CATEGORIES[r.key]} ${pct(r.share, 0)}`).join(' · ')}`,
    `- לפי אזור: ${dist(an.byRegion, REGIONS)}`,
    `- לפי מטבע: ${an.byCurrency.map((r) => `${r.key} ${pct(r.share, 0)}`).join(' · ')}`);
  const plans = assets.filter((a) => a.monthly);
  if (plans.length) push(`- הפקדות/קניות חודשיות קבועות: ${plans.map((a) => `${a.name} (${money(a.monthly.amount, a.currency)} בחודש)`).join(', ')}`);
  const classified = an.rows.filter((r) => lookupInfo(r.a));
  if (classified.length) push('', 'מה זה מה (מהקטלוג של האפליקציה, לא מחליף בדיקה שלך):', ...classified.slice(0, 12).map((r) => `- ${r.a.ticker.toUpperCase()}: ${r.info.name}. ${r.info.note}`));
  if (insights.length) push('', 'ממצאים אוטומטיים של האפליקציה (כללים פשוטים, לא ייעוץ):', ...insights.slice(0, 8).map((i) => `- ${i.title}. ${i.text}`));
  push('');

  push('# מה לעשות: מחקר בשלושה שלבים',
    '',
    '## שלב 1: תמונת שוק עדכנית (חפש ברשת, ציין תאריכים ומקורות)',
    '- מצב המאקרו: ריבית הפד וריבית בנק ישראל ומגמת השינוי הצפויה, אינפלציה, ביצועי המדדים המרכזיים (S&P 500, נאסד״ק, ת״א 125, אג״ח) מתחילת השנה ובשנה האחרונה, שער הדולר־שקל והתחזיות סביבו.',
    '- מה חם עכשיו: הסקטורים, הנושאים והנכסים שמושכים כסף ותשומת לב בחודש האחרון (למשל בינה מלאכותית, שבבים, אנרגיה, זהב, קריפטו), ובמקביל מה נחשב יקר או ״עמוס״. הפרד בין מומנטום, לבין שווי הוגן. אל תמליץ על משהו רק כי הוא חם.',
    '- סיכונים שעל הפרק: אירועים גיאופוליטיים, רגולציה, דוחות ונתונים קרובים בלוח השנה.',
    '',
    '## שלב 2: דוחות ויסודות',
    '- לכל החזקה קיימת משמעותית: סכם את הדוח הרבעוני האחרון (הכנסות, רווח, תחזית ההנהלה, הפתעות), מכפילי שווי מול ההיסטוריה והמתחרים. לקרנות סל: הרכב, 10 ההחזקות הגדולות, דמי ניהול, ריכוז בענקיות.',
    '- לכל מועמד חדש שאתה שוקל: אותם נתונים, בתוספת מתי הדוח הבא (והאם כדאי לחכות לו), ומה הסיכון העיקרי.',
    '- בדוק חפיפה: אילו מההחזקות שלי וממה שאתה מציע חופפים (למשל שתי קרנות על אותן חברות), והאם ההמלצה מוסיפה פיזור אמיתי או רק מורכבות.',
    '',
    '## שלב 3: אסטרטגיה והתאמה אישית',
    '- נתח את הפערים בתיק שלי לעומת המטרה, האופק ויחס הסיכון שציינתי: ריכוזים, חשיפה למטבע, אזור, סקטור, אג״ח מול מניות.',
    '- הכרע: האם להגדיל החזקות קיימות, לקנות משהו חדש, או לשלב. נמק לכל אחת.',
    '- הצע איך להיכנס: הכול בבת אחת או בתשלומים לאורך חודשים, ומה ישנה את ההחלטה.',
    '- התחשב בעלויות: עמלות קנייה ומכירה בחשבון שבו אשקיע, עמלת המרת מטבע, דמי ניהול של הקרן, והשפעת המס.');
  if (o.tax) push('- מיסוי לתושב ישראל: מס רווח הון, מס על דיבידנד מניירות זרים, והשפעה של קרן סל מאוגדת בחו״ל או בישראל, וסיכון מס עיזבון אמריקאי על ניירות אמריקאיים בסכומים גבוהים. אמת מול המקורות הרשמיים העדכניים, אל תסתמך על הזיכרון, וציין שיש להתייעץ עם רו״ח.');
  push('');

  push('# פורמט התשובה (בעברית, ברור וקצר ככל האפשר)',
    '1. **סיכום מנהלים**: ההמלצה בשלוש עד חמש שורות, כולל הרמה שבה אתה בטוח בה.',
    '2. **טבלת הקצאה**: לכל שורה: נייר או קרן, סימול, חשבון מומלץ, סכום ואחוז מהסכום החדש, תפקיד בתיק, נימוק, סיכון עיקרי, חלופה.',
    '3. **נתונים שמצאת**: מה נמצא בכל שלב, עם תאריך ומקור. הפרד עובדות מדעה שלך.',
    '4. **תרחישים**: מה יקרה לשווי התיק בתרחיש טוב, בסיסי ורע, והאם אוכל לעמוד בירידה כזו לפי יחס הסיכון שלי.',
    '5. **תוכנית ביצוע**: צעדים לפי סדר, מתי לקנות, ומה לבדוק בעוד 3 חודשים.',
    '6. **מה היה משנה את דעתי**: אירועים או נתונים שאחריהם כדאי לחשוב מחדש.',
    '7. **מה לא ידוע**: הנחות שהנחת, מידע שחסר, ושאלות שהיית רוצה לשאול אותי (אבל תן המלצה גם בלי תשובות).',
    '',
    '# כללים',
    '- אל תמציא נתונים, מחירים או דוחות. אם לא מצאת, כתוב שלא מצאת.',
    '- תן המלצות ספציפיות עם סימולים ואחוזים, לא עצות כלליות.',
    '- התחשב בכך שהתיק שלי כבר קיים: אל תמליץ כאילו אני מתחיל מאפס.',
    '- ציין סיכונים בגלוי, גם כשההמלצה חיובית. ההחלטה הסופית שלי.');

  return { text: L.filter((x) => x !== undefined).join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n', stats: { chars: 0, holdings: an.rows.length, total: an.total } };
}
