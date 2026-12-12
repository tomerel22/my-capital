// סיווג נכסים לפי סימול: סוג חשיפה, אזור והסבר קצר. נתונים כלליים וידועים בלבד, בלי קריאות רשת.
// נכס שלא מופיע בקטלוג מסווג לפי סוג הנכס והמטבע, ומסומן כ"לא מסווג" כדי שלא נמציא עליו מידע.

export const CATEGORIES = {
  broad: 'מדדים רחבים בארה״ב',
  growth: 'צמיחה וטכנולוגיה',
  global: 'מניות עולמיות',
  intl: 'מניות בינלאומיות (ללא ארה״ב)',
  em: 'שווקים מתעוררים',
  small: 'חברות קטנות',
  sector: 'סקטורים',
  reit: 'נדל״ן',
  gold: 'זהב וסחורות',
  moneymarket: 'קרנות כספיות',
  bonds: 'אג״ח',
  dividend: 'דיבידנדים וערך',
  single: 'מניות בודדות',
  israel: 'מניות ישראל',
  crypto: 'קריפטו',
  funds: 'פנסיה והשתלמות',
  cash: 'מזומן',
  other: 'לא מסווג',
};

export const REGIONS = {
  us: 'ארה״ב',
  il: 'ישראל',
  world: 'עולם (ללא ישראל וארה״ב בנפרד)',
  mixed: 'קרנות פנסיה והשתלמות',
  crypto: 'קריפטו',
  commodity: 'זהב וסחורות',
};

// [סימולים, קטגוריה, אזור, קבוצת חפיפה, שם, הסבר]
const E = [
  [['VOO', 'SPY', 'IVV', 'SPLG'], 'broad', 'us', 'sp500', 'S&P 500', 'עוקב אחרי 500 החברות הגדולות בארה״ב. הבסיס של רוב תיקי המדדים.'],
  [['VTI', 'ITOT', 'SCHB'], 'broad', 'us', 'ustotal', 'שוק המניות האמריקאי המלא', 'מאות עד אלפי חברות בארה״ב בכל הגדלים. חופף כמעט לגמרי ל־S&P 500.'],
  [['QQQ', 'QQQM'], 'growth', 'us', 'nasdaq', 'נאסד״ק 100', '100 החברות הלא־פיננסיות הגדולות בנאסד״ק, בדגש על טכנולוגיה. תנודתי יותר מ־S&P 500.'],
  [['ARKK'], 'growth', 'us', null, 'ARK Innovation', 'קרן מנוהלת באופן אקטיבי שמתמקדת בחברות חדשנות וטכנולוגיה. תנודתיות גבוהה.'],
  [['VUG', 'IWF', 'SCHG'], 'growth', 'us', null, 'מניות צמיחה בארה״ב', 'חברות אמריקאיות בצמיחה מהירה, בעיקר טכנולוגיה. תנודתי יותר מהשוק הרחב.'],
  [['VTV', 'IWD', 'SCHV'], 'dividend', 'us', null, 'מניות ערך בארה״ב', 'חברות אמריקאיות מבוססות שנסחרות במכפילים נמוכים יחסית.'],
  [['SCHD', 'VYM', 'DVY', 'HDV'], 'dividend', 'us', null, 'מניות דיבידנד', 'חברות שמחלקות דיבידנד קבוע. פחות תנודתי בדרך כלל מהשוק הרחב.'],
  [['DIA'], 'broad', 'us', null, 'דאו ג׳ונס', '30 חברות ענק בארה״ב. מדד צר יותר מ־S&P 500.'],
  [['IWM', 'VB', 'IJR', 'VBR'], 'small', 'us', null, 'חברות קטנות בארה״ב', 'חברות קטנות לעומת הענקיות. תנודתי יותר, ורגיש יותר לריבית ולמיתון.'],
  [['PSCF'], 'sector', 'us', null, 'פיננסים בחברות קטנות', 'חברות פיננסים קטנות בארה״ב (בנקים אזוריים, ביטוח). רגיש לריבית.'],
  [['XLK', 'VGT', 'FTEC'], 'sector', 'us', null, 'סקטור הטכנולוגיה', 'חברות טכנולוגיה בארה״ב. חפיפה גבוהה עם נאסד״ק 100.'],
  [['SMH', 'SOXX'], 'sector', 'us', null, 'מוליכים למחצה', 'חברות שבבים. סקטור צר ותנודתי מאוד.'],
  [['XLF', 'VFH'], 'sector', 'us', null, 'סקטור הפיננסים', 'בנקים, ביטוח וחברות פיננסיות. רגיש לריבית.'],
  [['XLE', 'VDE'], 'sector', 'us', null, 'סקטור האנרגיה', 'חברות נפט וגז. תלוי במחירי האנרגיה.'],
  [['XLV', 'VHT'], 'sector', 'us', null, 'סקטור הבריאות', 'חברות תרופות, ציוד רפואי ובריאות. נחשב יציב יחסית.'],
  [['VNQ', 'IYR', 'XLRE', 'SCHH'], 'reit', 'us', null, 'נדל״ן (REIT)', 'קרנות נדל״ן סחירות. מחלקות דיבידנד, ורגישות לריבית.'],
  [['IAU', 'GLD', 'GLDM', 'SGOL'], 'gold', 'commodity', null, 'זהב', 'עוקב אחרי מחיר הזהב. משמש לעיתים כגידור, אבל אינו מייצר תזרים.'],
  [['SLV'], 'gold', 'commodity', null, 'כסף', 'עוקב אחרי מחיר הכסף. תנודתי יותר מזהב.'],
  [['USO', 'DBC'], 'gold', 'commodity', null, 'סחורות', 'חשיפה למחירי סחורות כמו נפט. תנודתי ולא מייצר תזרים.'],
  [['EIS'], 'israel', 'il', null, 'מניות ישראל (MSCI Israel)', 'חברות ישראליות גדולות הנסחרות בבורסות בארה״ב ובתל אביב. נסחר בדולרים.'],
  [['EFA', 'VEA', 'IEFA', 'SCHF'], 'intl', 'world', null, 'שווקים מפותחים ללא ארה״ב', 'אירופה, יפן, אוסטרליה ועוד. פיזור גיאוגרפי מחוץ לארה״ב.'],
  [['VGK'], 'intl', 'world', null, 'אירופה', 'מניות אירופה. פיזור גיאוגרפי מחוץ לארה״ב.'],
  [['VXUS', 'IXUS', 'ACWX'], 'intl', 'world', null, 'כל העולם ללא ארה״ב', 'שווקים מפותחים ומתעוררים מחוץ לארה״ב.'],
  [['EEM', 'VWO', 'IEMG'], 'em', 'world', null, 'שווקים מתעוררים', 'סין, הודו, טייוואן, ברזיל ועוד. פוטנציאל צמיחה גבוה, ותנודתיות גבוהה.'],
  [['MCHI', 'FXI', 'KWEB'], 'em', 'world', null, 'סין', 'חשיפה לסין בלבד: ריכוז גיאוגרפי ופוליטי גבוה.'],
  [['INDA', 'EPI'], 'em', 'world', null, 'הודו', 'חשיפה להודו בלבד: ריכוז גיאוגרפי גבוה.'],
  [['URTH', 'VT', 'ACWI', 'IWDA', 'SWDA'], 'global', 'world', null, 'מניות עולמיות', 'מאות חברות מכל העולם, כשארה״ב היא כ־60–70% מהן. פיזור רחב בקרן אחת.'],
  [['AGG', 'BND', 'SCHZ'], 'bonds', 'us', null, 'אג״ח אמריקאי כללי', 'אגרות חוב ממשלתיות וקונצרניות בארה״ב. יציב יותר ממניות, ורגיש לריבית.'],
  [['TLT', 'VGLT'], 'bonds', 'us', null, 'אג״ח ממשלתי ארוך', 'אג״ח ממשלת ארה״ב ל־20 שנה ומעלה. רגיש מאוד לשינויי ריבית.'],
  [['IEF', 'VGIT'], 'bonds', 'us', null, 'אג״ח ממשלתי בינוני', 'אג״ח ממשלת ארה״ב ל־7 עד 10 שנים.'],
  [['SHY', 'BIL', 'SGOV', 'SHV'], 'bonds', 'us', null, 'אג״ח קצר', 'אג״ח ממשלתי קצר טווח. קרוב למזומן, עם תנודתיות נמוכה.'],
  [['LQD', 'VCIT'], 'bonds', 'us', null, 'אג״ח קונצרני', 'אג״ח של חברות איכותיות בארה״ב.'],
  [['HYG', 'JNK'], 'bonds', 'us', null, 'אג״ח קונצרני בסיכון גבוה', 'אג״ח של חברות פחות יציבות. תשואה גבוהה יותר ותנודתיות דומה למניות.'],
  [['IBIT', 'FBTC', 'GBTC', 'BITB'], 'crypto', 'crypto', null, 'ביטקוין (קרן סחירה)', 'חשיפה לביטקוין דרך הבורסה. תנודתי מאוד.'],
  [['AAPL', 'MSFT', 'GOOGL', 'GOOG', 'AMZN', 'NVDA', 'META', 'TSLA', 'NFLX', 'AMD', 'INTC', 'AVGO', 'ORCL', 'CRM', 'ADBE', 'JPM', 'V', 'MA', 'WMT', 'KO', 'DIS', 'PYPL', 'UBER', 'BRK.B'], 'single', 'us', null, 'מניה בודדת', 'חשיפה לחברה אחת: סיכון גבוה יותר מקרן מדד.'],
  [['TCAI'], 'sector', 'us', null, 'Tortoise AI Infrastructure', 'קרן סל שמתמקדת בחברות שמספקות תשתית לבינה מלאכותית (מרכזי נתונים, חשמל, רשתות). סקטור צר ותנודתי.'],
  [['TEVA', 'CHKP', 'NICE', 'WIX', 'MNDY', 'CYBR'], 'single', 'il', null, 'מניה ישראלית', 'חברה ישראלית הנסחרת בארה״ב. חשיפה לחברה אחת.'],
];

const COINS = {
  BTC: ['ביטקוין', 'המטבע הדיגיטלי הראשון והגדול. משמש לעיתים כ״זהב דיגיטלי״, אך תנודתי מאוד.'],
  ETH: ['אתריום', 'פלטפורמת חוזים חכמים. המטבע השני בגודלו, ותנודתי מאוד.'],
  SOL: ['סולנה', 'רשת בלוקצ׳יין מהירה. מטבע צעיר יחסית ותנודתי מאוד.'],
  XRP: ['ריפל', 'מטבע לתשלומים בין־בנקאיים. חשוף לאירועים רגולטוריים.'],
  ADA: ['קרדנו', 'פלטפורמת בלוקצ׳יין. תנודתי מאוד.'],
  DOGE: ['דוגקוין', 'מטבע שנוצר כבדיחה. תלוי מאוד בתשומת לב ציבורית ותנודתי מאוד.'],
  USDT: ['טת׳ר', 'סטייבלקוין: מטבע שנועד לעקוב אחרי הדולר. תנודתיות נמוכה, אך תלוי באמינות המנפיק.'],
  USDC: ['USD Coin', 'סטייבלקוין: מטבע שנועד לעקוב אחרי הדולר. תנודתיות נמוכה, אך תלוי באמינות המנפיק.'],
};

const CATALOG = new Map();
for (const [tickers, cat, region, group, name, note] of E) {
  for (const t of tickers) CATALOG.set(t, { ticker: t, cat, region, group, name, note });
}

const isFund = (a) => a.type === 'hishtalmut' || a.type === 'pension';

/** מידע קטלוגי על סימול (מניה/ETF/מטבע), או null */
export function lookupInfo(asset) {
  const t = String(asset.ticker ?? '').toUpperCase();
  if (asset.type === 'crypto') {
    const c = COINS[t];
    return { ticker: t, cat: 'crypto', region: 'crypto', group: null, name: c ? c[0] : t, note: c ? c[1] : 'מטבע דיגיטלי. שוק קריפטו תנודתי מאוד ונסחר סביב השעון.', known: !!c };
  }
  if (asset.type !== 'stock') return null;
  const hit = CATALOG.get(t);
  return hit ? { ...hit, known: true } : null;
}

// ───────── סיווג חכם ─────────
// סדר העדיפויות: בחירה ידנית של המשתמש ← קטלוג לפי סימול ← מילות מפתח בשם ← ניחוש (נייר ישראלי = לא מסווג, לא ״מניה ישראלית״).
// קרן כספית, אג״ח או מחקה מדד אמריקאי שנסחרים בבורסת ת״א נושאים מספר נייר, ולכן המספר לבדו אינו אומר איזה נכס זה.

const norm = (s) => String(s ?? '').toLowerCase().replace(/["״'׳`.\-_,()/\\\s]+/g, '');

// [תבנית על שם מנורמל, קטגוריה, אזור (או null = לפי מטבע)]
const NAME_RULES = [
  [/כספית|כספי|moneymarket|cashfund|מקמ|ultrashort/, 'moneymarket', null],
  [/אגח|bond|treasur|ממשלתי|קונצרני|תלבונד|fixedincome|משולבת/, 'bonds', null],
  [/זהב|gold/, 'gold', 'commodity'],
  [/נדלן|reit|realestate/, 'reit', null],
  [/נאסדק|nasdaq|ndx/, 'growth', 'us'],
  [/sp500|s&p|אסאנדפי|dowjones|דאוג׳ונס|russell|רסל|ארהב|אמריקאי|usequity|ustotal/, 'broad', 'us'],
  [/עולמי|msciworld|worldindex|acwi|allworld|כלהעולם/, 'global', 'world'],
  [/מתעוררים|emerging|סין|china|הודו|india/, 'em', 'world'],
  [/אירופה|europe|יפן|japan|stoxx|ללאארהב/, 'intl', 'world'],
  [/תא(125|35|90|בנקים|נדלן|טק)|תלאביב|ישראל|israel|tase|ta125/, 'israel', 'il'],
  [/דיבידנד|dividend/, 'dividend', null],
  [/טכנולוגי|הייטק|tech|בינהמלאכותית|semiconduct|שבבים|אנרגיה|בריאות|healthcare|ביטחוני|פיננסים|סקטור/, 'sector', null],
  [/small|חברותקטנות|רסל2000/, 'small', null],
];

const FUNDISH = /סל|מחקה|קרן|קרנות|etf|ptf|mtf|ktf|מדד|תעודה|אינדקס|קסם|תכלית|ילין|פסגות|אקסלנס|מיטב|אלטשולר|אייבי/;
const isNumericId = (t) => /^\d{4,9}$/.test(String(t ?? '').trim());
const FIXED_REGION = { gold: 'commodity', crypto: 'crypto', funds: 'mixed', israel: 'il' };
const byCurrency = (a) => (a.currency === 'ILS' ? 'il' : 'us');

/** קטגוריות שמותר לבחור ידנית לנייר סחיר (מניה / קרן סל) */
export const MANUAL_CATEGORIES = ['broad', 'growth', 'global', 'intl', 'em', 'small', 'sector', 'reit', 'dividend', 'single', 'israel', 'bonds', 'moneymarket', 'gold'];

/** { cat, region, source: 'user' | 'catalog' | 'name' | 'type' | 'guess' } */
export function resolve(a) {
  if (a.type === 'hishtalmut' || a.type === 'pension') return { cat: 'funds', region: 'mixed', source: 'type' };
  if (a.type === 'cash') return { cat: 'cash', region: byCurrency(a), source: 'type' };
  if (a.type === 'bond') return { cat: 'bonds', region: byCurrency(a), source: 'type' };
  if (a.type === 'crypto') return { cat: 'crypto', region: 'crypto', source: 'type' };
  if (a.cls && CATEGORIES[a.cls]) {
    const hint = NAME_RULES.find(([re, cat]) => cat === a.cls && re.test(norm(a.name)));
    return { cat: a.cls, region: FIXED_REGION[a.cls] ?? hint?.[2] ?? byCurrency(a), source: 'user' };
  }
  const info = lookupInfo(a);
  if (info) return { cat: info.cat, region: info.region, source: 'catalog' };
  const hit = NAME_RULES.find(([re]) => re.test(norm(a.name)));
  if (hit) return { cat: hit[1], region: hit[2] ?? byCurrency(a), source: 'name' };
  // שם בעברית שאינו שם של קרן או תעודת סל: כנראה מניה ישראלית בודדת (טבע, לאומי, אלביט)
  if (a.currency === 'ILS' && /[א-ת]{3,}/.test(a.name ?? '') && a.name !== a.ticker && !FUNDISH.test(norm(a.name))) return { cat: 'single', region: 'il', source: 'name' };
  return { cat: 'other', region: byCurrency(a), source: 'guess' };
}

/** קטגוריית חשיפה של נכס */
export const categoryOf = (a) => resolve(a).cat;

/** אזור חשיפה של נכס. נכסים שלא זוהו מסווגים לפי מטבע */
export const regionOf = (a) => resolve(a).region;

/** האם הסיווג מבוסס על מידע (ולא ניחוש) */
export const isClassified = (a) => resolve(a).source !== 'guess';

/** נייר סחיר שאפשר לסווג ידנית */
export const isManualClassifiable = (a) => a.type === 'stock';

export { isNumericId };
