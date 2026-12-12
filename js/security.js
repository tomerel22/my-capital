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
  removeBio();
}

// ───────── זיהוי פנים (Face ID) דרך WebAuthn ─────────
// המערכת מבצעת את הזיהוי; האפליקציה רק מקבלת "אושר" או "נדחה". אין שרת: אין אימות חתימה מרוחק,
// ולכן זו נוחות על גבי הקוד ולא הגנה חזקה יותר ממנו. הקוד נשאר תמיד כגיבוי.
const BIO_KEY = 'mycapital.bio.v1';
let bioSupported = false;

export async function detectBio() {
  try {
    bioSupported = !!(window.PublicKeyCredential && window.isSecureContext
      && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch { bioSupported = false; }
  return bioSupported;
}
export const bioAvailable = () => bioSupported;
export const hasBio = () => { try { return !!JSON.parse(localStorage.getItem(BIO_KEY))?.id; } catch { return false; } };
export function removeBio() { localStorage.removeItem(BIO_KEY); }

const rand = (n) => crypto.getRandomValues(new Uint8Array(n));

/** רישום פנים. מחזיר true/false; זורק רק על תקלה לא צפויה */
export async function enableBio() {
  try {
    const cred = await navigator.credentials.create({ publicKey: {
      challenge: rand(32),
      rp: { name: 'ההון שלי' },
      user: { id: rand(16), name: 'my-capital', displayName: 'ההון שלי' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      attestation: 'none',
      timeout: 60000,
    } });
    if (!cred) return false;
    localStorage.setItem(BIO_KEY, JSON.stringify({ id: b64(cred.rawId) }));
    return true;
  } catch (e) {
    if (e?.name === 'NotAllowedError' || e?.name === 'AbortError') return false;
    throw e;
  }
}

/** בקשת זיהוי. מחזיר 'ok' | 'cancel' | 'error' */
export async function verifyBio() {
  const rec = (() => { try { return JSON.parse(localStorage.getItem(BIO_KEY)); } catch { return null; } })();
  if (!rec?.id) return 'error';
  try {
    const res = await navigator.credentials.get({ publicKey: {
      challenge: rand(32),
      allowCredentials: [{ type: 'public-key', id: unb64(rec.id), transports: ['internal'] }],
      userVerification: 'required',
      timeout: 60000,
    } });
    return res ? 'ok' : 'cancel';
  } catch (e) {
    return e?.name === 'NotAllowedError' || e?.name === 'AbortError' ? 'cancel' : 'error';
  }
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
