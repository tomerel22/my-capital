// זיהוי בית השקעות / בנק / בורסת קריפטו לפי שם החשבון, ומטבעות קריפטו לפי סמל.
// אין כאן לוגואים אמיתיים: כל גוף מקבל אות מזהה בצבע קבוע, כדי שיהיה קל לזהות במבט.
// מחרוזות סטטיות בלבד, בלי קריאות רשת.
import { h, icon } from './ui.js';

// [מזהה, שם להצגה, אות, צבע רקע, צבע כתב, סוג חשבון, תבנית זיהוי (על שם מנורמל: אותיות קטנות, בלי רווחים וסימנים)]
const RAW = [
  ['ibi', 'IBI', 'I', '#0f5fa6', '#fff', 'broker', 'ibi|איביאי|אי\\.?בי\\.?אי'],
  ['meitav', 'מיטב', 'מ', '#1c7a5c', '#fff', 'broker', 'meitav|מיטב'],
  ['altshuler', 'אלטשולר שחם', 'א', '#7a3f9d', '#fff', 'broker', 'altshuler|אלטשולר'],
  ['excellence', 'אקסלנס', 'א', '#b4372c', '#fff', 'broker', 'excellence|אקסלנס'],
  ['psagot', 'פסגות', 'פ', '#0c6b8a', '#fff', 'broker', 'psagot|פסגות'],
  ['ibkr', 'Interactive Brokers', 'IB', '#b32424', '#fff', 'broker', 'interactive|ibkr|אינטראקטיב'],
  ['schwab', 'Charles Schwab', 'S', '#0a6ea0', '#fff', 'broker', 'schwab|שוואב'],
  ['fidelity', 'Fidelity', 'F', '#2e7d32', '#fff', 'broker', 'fidelity|פידליטי'],
  ['vanguard', 'Vanguard', 'V', '#8b1e2d', '#fff', 'broker', 'vanguard|ונגארד'],
  ['robinhood', 'Robinhood', 'R', '#17824a', '#fff', 'broker', 'robinhood|רובינהוד'],
  ['etoro', 'eToro', 'e', '#25823a', '#fff', 'broker', 'etoro|איטורו'],
  ['tradestation', 'TradeStation', 'T', '#1b3a5c', '#fff', 'broker', 'tradestation'],
  ['migdal', 'מגדל', 'מ', '#1d4f91', '#fff', 'pension', 'migdal|מגדל'],
  ['harel', 'הראל', 'ה', '#b02a37', '#fff', 'pension', 'harel|הראל'],
  ['menora', 'מנורה', 'מ', '#1a6fb5', '#fff', 'pension', 'menora|מנורה'],
  ['clal', 'כלל', 'כ', '#3a5ec2', '#fff', 'pension', 'clal|כלל'],
  ['phoenix', 'הפניקס', 'ה', '#c2410c', '#fff', 'pension', 'phoenix|הפניקס'],
  ['analyst', 'אנליסט', 'א', '#5a4bb3', '#fff', 'pension', 'analyst|אנליסט'],
  ['mor', 'מור', 'מ', '#2b7a78', '#fff', 'pension', 'mor|מור'],
  ['yelin', 'ילין לפידות', 'י', '#2f5d50', '#fff', 'pension', 'yelin|ילין'],
  ['hapoalim', 'בנק הפועלים', 'ה', '#c0262d', '#fff', 'bank', 'hapoalim|הפועלים'],
  ['leumi', 'בנק לאומי', 'ל', '#1b5fc0', '#fff', 'bank', 'leumi|לאומי'],
  ['discount', 'בנק דיסקונט', 'ד', '#1a7f4b', '#fff', 'bank', 'discount|דיסקונט'],
  ['mizrahi', 'מזרחי טפחות', 'מ', '#c2540d', '#fff', 'bank', 'mizrahi|tefahot|מזרחי|טפחות'],
  ['fibi', 'הבינלאומי', 'ב', '#0d5a8f', '#fff', 'bank', 'fibi|הבינלאומי|בינלאומי'],
  ['mercantile', 'מרכנתיל', 'מ', '#6b4e9b', '#fff', 'bank', 'mercantile|מרכנתיל'],
  ['yahav', 'בנק יהב', 'י', '#2a6f97', '#fff', 'bank', 'yahav|יהב'],
  ['otsar', 'אוצר החייל', 'א', '#7b3f00', '#fff', 'bank', 'otsar|אוצר החייל'],
  ['binance', 'Binance', 'B', '#f0b90b', '#1a1a1a', 'crypto', 'binance|בינאנס'],
  ['coinbase', 'Coinbase', 'C', '#1652f0', '#fff', 'crypto', 'coinbase|קוינבייס'],
  ['kraken', 'Kraken', 'K', '#5741d9', '#fff', 'crypto', 'kraken|קראקן'],
  ['bybit', 'Bybit', 'B', '#2b2f3a', '#f7a600', 'crypto', 'bybit'],
  ['okx', 'OKX', 'O', '#111111', '#fff', 'crypto', 'okx|okex'],
  ['bit2c', 'Bit2C', 'B2', '#1f6fa8', '#fff', 'crypto', 'bit2c|ביט2סי'],
  ['bitstamp', 'Bitstamp', 'B', '#2a7d3f', '#fff', 'crypto', 'bitstamp'],
  ['gemini', 'Gemini', 'G', '#0b7285', '#fff', 'crypto', 'gemini'],
  ['cryptocom', 'Crypto.com', 'C', '#1a3a7a', '#fff', 'crypto', 'crypto\\.?com'],
  ['ledger', 'Ledger', 'L', '#222222', '#fff', 'crypto', 'ledger|לדג׳ר|לדגר'],
  ['trezor', 'Trezor', 'T', '#0f6b3c', '#fff', 'crypto', 'trezor'],
  ['metamask', 'MetaMask', 'M', '#e2761b', '#1a1a1a', 'crypto', 'metamask|מטהמסק'],
];

// מילה שלמה בלבד, כדי ש"כללי" לא יזוהה כ"כלל"
const INSTITUTIONS = RAW.map(([id, label, mono, bg, ink, kind, re]) => ({ id, label, mono, bg, ink, kind, re: new RegExp(`(?<![א-תa-z0-9])(?:${re})(?![א-תa-z0-9])`) }));

const norm = (s) => String(s ?? '').toLowerCase().replace(/["'׳״`’]/g, '').replace(/[-_,()/\\]+/g, ' ').replace(/\s+/g, ' ').trim();

/** מזהה גוף לפי שם חשבון. מחזיר { id, label, mono, bg, ink, kind } או null */
export function detectInstitution(name) {
  const n = norm(name);
  if (n.length < 2) return null;
  return INSTITUTIONS.find((i) => i.re.test(n)) ?? null;
}

const COINS = {
  BTC: ['₿', '#f7931a', '#1a1a1a'], ETH: ['Ξ', '#627eea', '#fff'], SOL: ['S', '#7c3aed', '#fff'], XRP: ['X', '#23292f', '#fff'],
  ADA: ['A', '#0033ad', '#fff'], DOGE: ['Ð', '#c2a633', '#1a1a1a'], USDT: ['₮', '#26a17b', '#fff'], USDC: ['$', '#2775ca', '#fff'],
  BNB: ['B', '#f3ba2f', '#1a1a1a'], DOT: ['D', '#e6007a', '#fff'], LTC: ['Ł', '#345d9d', '#fff'], LINK: ['L', '#2a5ada', '#fff'],
  AVAX: ['A', '#e84142', '#fff'], MATIC: ['M', '#8247e5', '#fff'], TRX: ['T', '#eb0029', '#fff'], XLM: ['X', '#0b5f7a', '#fff'],
  ATOM: ['⚛', '#2e3148', '#fff'], SHIB: ['S', '#d94e1f', '#fff'],
};

function brand(text, bg, ink, size, label) {
  const len = [...text].length;
  const el = h('span', { class: `avatar avatar--${size} brand brand--${Math.min(len, 3)}`, 'aria-hidden': 'true' }, text);
  el.style.background = bg;
  el.style.color = ink;
  if (label) el.title = label;
  return el;
}

const KIND_ICON = { bank: 'bank', crypto: 'coin', pension: 'shield', broker: 'trend', other: 'folder' };

/** אווטאר לחשבון: אות בצבע הגוף אם זוהה, אחרת אייקון לפי סוג החשבון */
export function accountAvatar(account, size = 'md') {
  const inst = detectInstitution(account.name);
  if (inst) return brand(inst.mono, inst.bg, inst.ink, size, inst.label);
  const el = h('span', { class: `avatar avatar--${size} avatar--acct`, 'aria-hidden': 'true' }, icon(KIND_ICON[account.kind] ?? 'folder', size === 'lg' ? 26 : 20));
  return el;
}

/** אווטאר למטבע קריפטו לפי סמל; null אם זה לא קריפטו מוכר */
export function coinAvatar(ticker, size = 'md') {
  const t = String(ticker ?? '').toUpperCase();
  const c = COINS[t];
  if (c) return brand(c[0], c[1], c[2], size, t);
  if (/^[A-Z0-9]{2,6}$/.test(t)) return brand(t.slice(0, 3), '#f47230', '#fff', size, t);
  return null;
}
