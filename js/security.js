// נעילת קוד מקומית. הקוד לא נשמר ולא נשלח לשום מקום – נשמר רק גיבוב (PBKDF2-SHA256 + מלח אקראי).
// חשוב: זו נעילת ממשק, לא הצפנה. ראו הסבר בהגדרות.

const KEY = 'mycapital.sec.v1';
const ITER = 200000;
const enc = new TextEncoder();

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; }
}
function write(rec) {
  localStorage.setItem(KEY, JSON.stringify(rec));
}

async function derive(pin, salt, iter = ITER) {
  const material = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, material, 256);
}

function sameBytes(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export const hasPin = () => !!read()?.hash;
export const isValidPinFormat = (pin) => /^\d{4}$/.test(pin);

export async function setPin(pin) {
  if (!isValidPinFormat(pin)) throw new Error('הקוד חייב להכיל 4 ספרות');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(pin, salt);
  write({ v: 1, iter: ITER, salt: b64(salt), hash: b64(hash), fails: 0, lockedUntil: 0 });
}

export function removePin() {
  localStorage.removeItem(KEY);
}

/** מחזיר זמן המתנה שנותר (ms) אם הנעילה חסומה זמנית */
export function lockoutRemaining() {
  const rec = read();
  if (!rec) return 0;
  return Math.max(0, (rec.lockedUntil || 0) - Date.now());
}

/** בדיקת קוד. אחרי 5 ניסיונות כושלים – חסימה זמנית שגדלה בכל כישלון נוסף. */
export async function verifyPin(pin) {
  const rec = read();
  if (!rec?.hash) return { ok: true };
  const wait = lockoutRemaining();
  if (wait > 0) return { ok: false, locked: true, remainingMs: wait };
  const calc = new Uint8Array(await derive(pin, unb64(rec.salt), rec.iter || ITER));
  if (sameBytes(calc, unb64(rec.hash))) {
    write({ ...rec, fails: 0, lockedUntil: 0 });
    return { ok: true };
  }
  const fails = (rec.fails || 0) + 1;
  let lockedUntil = 0;
  if (fails >= 5) lockedUntil = Date.now() + Math.min(15 * 60000, 30000 * 2 ** (fails - 5));
  write({ ...rec, fails, lockedUntil });
  return { ok: false, locked: lockedUntil > 0, remainingMs: Math.max(0, lockedUntil - Date.now()), attemptsLeft: Math.max(0, 5 - fails) };
}
