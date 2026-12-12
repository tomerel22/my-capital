// זיהוי אחזקות מצילום מסך, במכשיר בלבד. מנוע OCR (Tesseract) נטען מהאתר עצמו (vendor/tesseract)
// רק כשמשתמשים בו, ושום תמונה לא נשלחת לשום מקום.
//
// שלושה מעברים: (1) טקסט מלא – מאתר סימולים (2) ספרות בלבד – מחירים
// (3) חיתוך צמוד של הכמות מתחת לכל סימול (מיושרת לקצה הסימול) וזיהוי ספרות בלבד.

import { parseHoldings } from './importText.js';

const BASE = new URL('../vendor/tesseract/', import.meta.url).href;
const STOP = new Set(['USD', 'ILS', 'NIS', 'ETF', 'USA', 'NYSE', 'TASE', 'NASDAQ', 'AM', 'PM', 'US']);
const DIGITS = '0123456789.,+-%$';

let libPromise = null;
function loadLib() {
  if (globalThis.Tesseract) return Promise.resolve();
  libPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `${BASE}tesseract.min.js`;
    s.onload = resolve;
    s.onerror = () => { libPromise = null; reject(new Error('טעינת מנוע הזיהוי נכשלה. בדוק חיבור בפעם הראשונה (הקבצים נשמרים אחר כך).')); };
    document.head.append(s);
  });
  return libPromise;
}

async function loadBitmap(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* ננסה דרך Image */ }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
}

/** קנבס בגווני אפור; מסך כהה הופך לטקסט כהה על רקע בהיר (OCR מדויק יותר) */
async function prepare(file) {
  const bmp = await loadBitmap(file);
  const w0 = bmp.width;
  const scale = w0 > 1100 ? 1100 / w0 : w0 < 800 ? 1000 / w0 : 1;
  const c = document.createElement('canvas');
  c.width = Math.round(w0 * scale);
  c.height = Math.round(bmp.height * scale);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) {
    const g = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) | 0;
    d[i] = d[i + 1] = d[i + 2] = g;
    sum += g;
  }
  if (sum / (d.length / 4) < 128) for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = 255 - d[i];
  ctx.putImageData(img, 0, 0);
  return c;
}

const wordsOf = (data) => (data.words ?? (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words))))
  .map((w) => ({ text: w.text.trim(), conf: w.confidence, x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1 }))
  .filter((w) => w.text);

async function pass(worker, canvas, whitelist, psm) {
  await worker.setParameters({ tessedit_char_whitelist: whitelist, tessedit_pageseg_mode: psm });
  const r = await worker.recognize(canvas, {}, { blocks: true });
  return { words: wordsOf(r.data), text: r.data.text };
}

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const cy = (w) => (w.y0 + w.y1) / 2;

/** מוצא את מקבץ הספרות הימני ביותר באזור (כמות מיושרת לקצה הסימול) ומחזיר קנבס מוגדל שלו */
function numberCrop(canvas, region) {
  const x0 = Math.max(0, Math.round(region.x0)), y0 = Math.max(0, Math.round(region.y0));
  const x1 = Math.min(canvas.width, Math.round(region.x1)), y1 = Math.min(canvas.height, Math.round(region.y1));
  const w = x1 - x0, h = y1 - y0;
  if (w < 8 || h < 8) return null;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const px = ctx.getImageData(x0, y0, w, h).data;
  const ink = (x, y) => px[(y * w + x) * 4] < 140;
  const cols = new Array(w).fill(0);
  const rowsInk = new Array(h).fill(0);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (ink(x, y)) { cols[x]++; rowsInk[y]++; }
  const ys = rowsInk.map((v, i) => (v > 0 ? i : -1)).filter((i) => i >= 0);
  if (!ys.length) return null;
  const textH = ys[ys.length - 1] - ys[0] + 1;
  const maxGap = Math.max(4, textH * 0.55);
  // מקבצי עמודות עם דיו, ממוזגים כשהרווח קטן מרווח בין ספרות
  let end = -1;
  for (let x = w - 1; x >= 0; x--) if (cols[x] > 0) { end = x; break; }
  if (end < 0) return null;
  let start = end, gap = 0;
  for (let x = end; x >= 0; x--) {
    if (cols[x] > 0) { start = x; gap = 0; } else if (++gap > maxGap) break;
  }
  const pad = 5;
  return zoomCrop(canvas, x0 + Math.max(0, start - pad), y0 + Math.max(0, ys[0] - pad), x0 + Math.min(w, end + 1 + pad), y0 + Math.min(h, ys[ys.length - 1] + 1 + pad));
}

/** חיתוך מוגדל פי 4 עם רקע לבן נקי וטקסט שחור (מסיר רקע אפור ומחזק ניגודיות) */
function zoomCrop(canvas, x0, y0, x1, y1, k = 4) {
  x0 = Math.max(0, Math.round(x0)); y0 = Math.max(0, Math.round(y0));
  x1 = Math.min(canvas.width, Math.round(x1)); y1 = Math.min(canvas.height, Math.round(y1));
  const out = document.createElement('canvas');
  out.width = Math.round((x1 - x0) * k) + 40;
  out.height = Math.round((y1 - y0) * k) + 40;
  const octx = out.getContext('2d', { willReadFrequently: true });
  octx.fillStyle = '#fff';
  octx.fillRect(0, 0, out.width, out.height);
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(canvas, x0, y0, x1 - x0, y1 - y0, 20, 20, Math.round((x1 - x0) * k), Math.round((y1 - y0) * k));
  const id = octx.getImageData(0, 0, out.width, out.height);
  for (let i = 0; i < id.data.length; i += 4) {
    const v = id.data[i] < 150 ? 0 : id.data[i] > 200 ? 255 : (id.data[i] - 150) * 5;
    id.data[i] = id.data[i + 1] = id.data[i + 2] = v;
  }
  octx.putImageData(id, 0, 0);
  return out;
}

const PRICE = /^\d{1,3}(?:,\d{3})*\.\d{1,4}$/;

/** מנתח צילום מסך אחד. מחזיר { rows, currency } */
/**
 * מסך בנוי כרטיסים (אפליקציות ברוקר ישראליות): מספר נייר בן 6-8 ספרות, ומתחתיו שורת מספרים:
 * אחרון (משמאל, באגורות), שינוי יומי, שווי נוכחי בשקלים (מימין). הכמות לא מוצגת ולכן נגזרת: שווי ÷ (אחרון ÷ 100).
 */
const NUM = /^(\d{1,3}(?:,\d{3})*(?:\.\d+)?|\d+(?:\.\d+)?)$/;
const cleanNum = (t) => { const m = /(\d[\d,]*(?:\.\d+)?)$/.exec(t); return m && !/[%()]/.test(t) && !/^[-+(]/.test(t) ? m[1] : null; };

function analyzeCards(A, width) {
  const ids = A.words.filter((w) => /^\d{6,8}$/.test(w.text) && w.conf >= 50 && w.x0 > width * 0.4).sort((a, b) => a.y0 - b.y0);
  if (!ids.length) return null;
  const pitch = median(ids.slice(1).map((w, i) => w.y0 - ids[i].y0).filter((d) => d > 40)) || 300;
  const rows = [];
  for (const id of ids) {
    const nums = A.words
      .filter((w) => w.y0 >= id.y1 - 4 && w.y0 <= id.y1 + pitch * 0.45 && w.conf >= 25)
      .map((w) => ({ w, n: cleanNum(w.text) })).filter((x) => x.n && NUM.test(x.n));
    if (!nums.length) continue;
    const last = nums.filter((x) => x.w.x0 < width * 0.4).sort((a, b) => a.w.x0 - b.w.x0)[0];
    const val = nums.filter((x) => x.w.x1 > width * 0.6).sort((a, b) => b.w.x1 - a.w.x1)[0];
    if (!last || !val) continue;
    const L = Number(last.n.replace(/,/g, '')), V = Number(val.n.replace(/,/g, ''));
    if (!(L > 0) || !(V > 0)) continue;
    // המחיר מוצג באגורות: מנסים כמות שלמה כך ש-כמות × (אחרון ÷ 100) ≈ שווי
    const q = V / (L / 100);
    const qi = Math.round(q);
    const fits = qi >= 1 && Math.abs(qi * L / 100 - V) <= Math.max(0.06, V * 0.0006);
    rows.push({ ticker: id.text, quantity: fits ? qi : null, price: L / 100, value: V, currency: 'ILS', box: { x1: id.x1, y0: id.y0, h: id.y1 - id.y0 } });
  }
  return rows.length ? rows : null;
}

const NAME_ZOOM = 1.5; // שמות הם טקסט גדול: הגדלה מתונה מדויקת יותר מפי 4

/** שם הנייר: שורת הטקסט מעל מספר הנייר (עברית + אנגלית). נכשל בשקט, והשורה נשארת בלי שם */
async function readNames(getNameWorker, canvas, rows) {
  let nw;
  try { nw = await getNameWorker(); } catch { return; }
  await nw.setParameters({ tessedit_char_whitelist: '', tessedit_pageseg_mode: '7' });
  for (const r of rows) {
    const { x1, y0, h } = r.box;
    const crop = zoomCrop(canvas, canvas.width * 0.03, y0 - h * 2.7, Math.min(canvas.width, x1 + canvas.width * 0.02), y0 - h * 0.2, NAME_ZOOM);
    try {
      const res = await nw.recognize(crop);
      const name = cleanName(res.data.text);
      if (name) r.name = name;
    } catch { /* ממשיכים בלי שם */ }
  }
}

/** מנקה פלט OCR של שם: מסיר תווי רעש, מקפל רווחים, מוריד שמות קצרים או לא קריאים */
export function cleanName(text) {
  const t = String(text ?? '').replace(/[\u200E\u200F\u202A-\u202E]/g, '').replace(/[|\\_~`^{}<>[\]]+/g, ' ').replace(/[…]+/g, ' ').replace(/\s+/g, ' ').trim();
  const letters = (t.match(/[A-Za-z\u05D0-\u05EA]/g) ?? []).length;
  return letters >= 3 && letters >= t.length * 0.5 ? t.slice(0, 60) : '';
}

async function analyzeCanvas(worker, canvas, getNameWorker) {
  const A = await pass(worker, canvas, '', '3');
  const cards = analyzeCards(A, canvas.width);
  if (cards) {
    await readNames(getNameWorker, canvas, cards);
    return { rows: cards.map(({ box, ...r }) => r), currency: 'ILS' };
  }
  const B = await pass(worker, canvas, DIGITS, '11');

  const tickers = A.words
    .filter((w) => /^[A-Z][A-Z0-9.]{1,5}$/.test(w.text) && !STOP.has(w.text) && w.conf >= 35)
    .sort((a, b) => cy(a) - cy(b));
  const pitch = median(tickers.slice(1).map((t, i) => cy(t) - cy(tickers[i])).filter((d) => d > 20)) || 150;

  // מועמדי מחיר משני המעברים; אחר כך מאמתים בחיתוך צמוד
  const prices = [...B.words, ...A.words].filter((w) => PRICE.test(w.text) && w.conf >= 30)
    .sort((x, y) => y.conf - x.conf)
    .filter((w, i, all) => !all.slice(0, i).some((o) => Math.abs(cy(o) - cy(w)) < 12 && Math.abs(o.x0 - w.x0) < 40));
  const used = new Set();
  const rows = [];
  for (const t of tickers) {
    let best = null;
    for (const p of prices) {
      if (used.has(p) || p.x1 > t.x0 + 4) continue;
      const dy = Math.abs(cy(p) - cy(t));
      if (dy > pitch * 0.5) continue;
      if (!best || dy < best.dy) best = { p, dy };
    }
    if (!best) continue;
    used.add(best.p);
    // כמות: מתחת לסימול, מיושרת לקצהו הימני
    const crop = numberCrop(canvas, { x0: t.x0 - 40, x1: t.x1 + 12, y0: t.y1 + 2, y1: t.y1 + pitch * 0.55 });
    let quantity = null;
    if (crop) {
      for (const psm of ['7', '8', '6']) {
        const Q = await pass(worker, crop, '0123456789.', psm);
        const m = /\d+(?:\.\d+)?/.exec(Q.text.replace(/\s/g, ''));
        if (m) { quantity = Number(m[0]); break; }
      }
    }
    // אימות מחיר: חיתוך צמוד סביב כל המועמדים באותה שורה, זיהוי ספרות בלבד
    const near = [...B.words, ...A.words].filter((w) => PRICE.test(w.text) && Math.abs(cy(w) - cy(best.p)) < 12 && Math.abs(w.x0 - best.p.x0) < 40);
    const hgt = Math.max(...near.map((w) => w.y1 - w.y0));
    const pc = zoomCrop(canvas, Math.min(...near.map((w) => w.x0)) - hgt * 0.5, Math.min(...near.map((w) => w.y0)) - 4,
      Math.max(...near.map((w) => w.x1)) + hgt * 0.3, Math.max(...near.map((w) => w.y1)) + 4);
    const V = await pass(worker, pc, '0123456789.,', '7');
    const vt = V.text.replace(/\s/g, '');
    const price = Number((PRICE.test(vt) ? vt : best.p.text).replace(/,/g, ''));
    rows.push({ ticker: t.text, quantity: quantity > 0 ? quantity : null, price });
  }

  let currency = /\$/.test(A.text) || B.words.some((w) => w.text.includes('$')) ? 'USD' : null;
  if (!rows.length) {
    // גיבוי: ניתוח הטקסט הגולמי באותו מנגנון של "הדבקה"
    const res = parseHoldings(A.text);
    return { rows: res.rows.map((r) => ({ ticker: r.ticker, quantity: r.quantity, price: r.price })), currency: res.currency ?? currency };
  }
  return { rows, currency };
}

/**
 * files: File[]; onProgress(message). מאחד כמה צילומים (נייר שמופיע פעמיים נספר פעם אחת).
 * מחזיר { rows:[{ticker, quantity|null, price, value|null}], currency }
 */
export async function recognizeHoldings(files, onProgress = () => {}) {
  onProgress('טוען מנוע זיהוי…');
  await loadLib();
  const worker = await globalThis.Tesseract.createWorker('eng', 1, {
    workerPath: `${BASE}worker.min.js`, corePath: BASE, langPath: BASE, workerBlobURL: false, cacheMethod: 'none',
  });
  let nameWorker = null;
  const getNameWorker = async () => {
    onProgress('טוען זיהוי עברית לשמות…');
    nameWorker ??= globalThis.Tesseract.createWorker('heb+eng', 1, {
      workerPath: `${BASE}worker.min.js`, corePath: BASE, langPath: BASE, workerBlobURL: false, cacheMethod: 'none',
    });
    return nameWorker;
  };
  const merged = new Map();
  let currency = null;
  try {
    for (let i = 0; i < files.length; i++) {
      onProgress(files.length > 1 ? `מנתח תמונה ${i + 1} מתוך ${files.length}…` : 'מנתח את התמונה…');
      const canvas = await prepare(files[i]);
      const res = await analyzeCanvas(worker, canvas, getNameWorker);
      currency ??= res.currency;
      for (const r of res.rows) {
        const prev = merged.get(r.ticker);
        // אם הנייר כבר קיים – משלימים רק שדות חסרים
        if (!prev) merged.set(r.ticker, r);
        else { prev.quantity ??= r.quantity; prev.price ??= r.price; prev.name ??= r.name; }
      }
    }
  } finally {
    await worker.terminate();
    if (nameWorker) { try { (await nameWorker).terminate(); } catch { /* ignore */ } }
  }
  const rows = [...merged.values()].map((r) => ({ ...r, value: r.quantity && r.price ? Math.round(r.quantity * r.price * 100) / 100 : (r.value ?? null) }));
  return { rows, currency };
}
