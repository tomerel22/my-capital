import { h, icon, openSheet, toast, confirmDialog } from '../ui.js';
import * as security from '../security.js';
import * as store from '../store.js';

/** לוח מספרים (תמיד LTR – 1 2 3 משמאל לימין, כמו בטלפון) */
export function createPinPad({ onComplete, cancelLabel, onCancel }) {
  let pin = '';
  let busy = false;
  const dots = Array.from({ length: 4 }, () => h('span', { class: 'pin__dot' }));
  const msg = h('p', { class: 'pin__msg', role: 'status', 'aria-live': 'polite' });
  const dotsEl = h('div', { class: 'pin__dots', 'aria-hidden': 'true' }, dots);

  const paint = () => dots.forEach((d, i) => d.classList.toggle('is-on', i < pin.length));

  async function push(d) {
    if (busy || pin.length >= 4) return;
    pin += d;
    paint();
    if (pin.length === 4) {
      busy = true;
      await new Promise((r) => setTimeout(r, 140));
      const res = await onComplete(pin);
      if (res && res.ok === false) {
        dotsEl.classList.remove('is-shake');
        void dotsEl.offsetWidth;
        dotsEl.classList.add('is-shake');
        if (res.message) msg.textContent = res.message;
        await new Promise((r) => setTimeout(r, 420));
        pin = '';
        paint();
      } else if (res && res.reset) {
        pin = '';
        paint();
      }
      busy = false;
    }
  }
  function back() {
    if (busy) return;
    pin = pin.slice(0, -1);
    paint();
  }

  const key = (d) => h('button', { class: 'pin__key', type: 'button', onclick: () => push(d), 'aria-label': d }, d);
  const cancelBtn = onCancel
    ? h('button', { class: 'pin__key pin__key--text', type: 'button', onclick: onCancel }, cancelLabel ?? 'ביטול')
    : h('span', { class: 'pin__key pin__key--blank' });
  const delBtn = h('button', { class: 'pin__key pin__key--icon', type: 'button', onclick: back, 'aria-label': 'מחיקה' }, icon('backspace', 26));
  const pad = h('div', { class: 'pin__pad', dir: 'ltr' },
    ...['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(key), cancelBtn, key('0'), delBtn);

  const onKey = (e) => {
    if (/^\d$/.test(e.key)) push(e.key);
    else if (e.key === 'Backspace') back();
  };
  document.addEventListener('keydown', onKey);

  return {
    el: h('div', { class: 'pin' }, dotsEl, msg, pad),
    setMessage: (t) => { msg.textContent = t ?? ''; },
    destroy: () => document.removeEventListener('keydown', onKey),
    reset: () => { pin = ''; paint(); },
  };
}

// ───────── מסך נעילה ─────────
let lockTimer = null;

export function showLock({ onUnlock }) {
  const root = document.getElementById('lock');
  root.hidden = false;
  document.body.classList.add('is-locked');

  const status = h('p', { class: 'lock__sub' }, 'הקלד קוד כדי להיכנס');
  const pad = createPinPad({
    onComplete: async (pin) => {
      const r = await security.verifyPin(pin);
      if (r.ok) {
        hide();
        onUnlock();
        return { ok: true };
      }
      if (r.locked) { startCountdown(); return { ok: false, message: '' }; }
      status.textContent = r.attemptsLeft != null ? `קוד שגוי · נותרו ${r.attemptsLeft} ניסיונות` : 'קוד שגוי';
      return { ok: false };
    },
  });

  function hide() {
    clearInterval(lockTimer);
    pad.destroy();
    root.hidden = true;
    root.replaceChildren();
    document.body.classList.remove('is-locked');
  }

  function startCountdown() {
    clearInterval(lockTimer);
    const tick = () => {
      const ms = security.lockoutRemaining();
      if (ms <= 0) { clearInterval(lockTimer); status.textContent = 'הקלד קוד כדי להיכנס'; root.classList.remove('is-throttled'); return; }
      root.classList.add('is-throttled');
      const s = Math.ceil(ms / 1000);
      status.textContent = `יותר מדי ניסיונות. נסה שוב בעוד ${s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} דקות` : `${s} שניות`}`;
    };
    tick();
    lockTimer = setInterval(tick, 500);
  }

  async function tryBio(silent) {
    const r = await security.verifyBio();
    if (r === 'ok') { hide(); onUnlock(); }
    else if (r === 'error' && !silent) status.textContent = 'זיהוי הפנים לא זמין. הקלד קוד.';
  }
  const bioBtn = security.hasBio()
    ? h('button', { class: 'lock__bio', type: 'button', onclick: () => tryBio(false) }, icon('face', 22), h('span', null, 'פתיחה עם Face ID'))
    : null;

  root.replaceChildren(h('div', { class: 'lock__inner' },
    h('div', { class: 'lock__mark', 'aria-hidden': 'true' }, icon('lock', 28)),
    h('h1', { class: 'lock__title' }, 'ההון שלי'),
    status,
    pad.el,
    bioBtn,
    h('button', {
      class: 'link lock__forgot', type: 'button',
      onclick: async () => {
        const ok = await confirmDialog({
          title: 'איפוס האפליקציה', destructive: true, confirmLabel: 'מחק הכול ואפס',
          message: 'אין דרך לשחזר קוד שנשכח. איפוס ימחק את כל הנתונים במכשיר ואת הקוד. אם יש לך קובץ גיבוי, תוכל לייבא אותו אחר כך.',
        });
        if (!ok) return;
        security.removePin();
        store.clearAll();
        hide();
        onUnlock();
        toast('האפליקציה אופסה. אפשר לייבא גיבוי מההגדרות.');
      },
    }, 'שכחתי את הקוד')));
  if (security.lockoutRemaining() > 0) startCountdown();
  if (bioBtn) tryBio(true); // ב-iOS ייתכן שידרוש לחיצה; אז הכפתור זמין
}

/** כיסוי פרטיות קצר כשהאפליקציה עוברת לרקע (תמונת מחליף האפליקציות) */
export function setPrivacyCover(on) {
  document.body.classList.toggle('is-covered', on);
}

// ───────── זרימות קוד בתוך גיליון ─────────

/** שלב אחד של הזנת קוד בגיליון. handler(pin, api) מחזיר { ok:false, message } / { ok:true, reset? }. api.done(value) סוגר ומחזיר. */
function pinStep({ title, prompt, handler }) {
  return new Promise((resolve) => {
    let finished = false;
    let sheet;
    const subtitle = h('p', { class: 'pinflow__sub' }, prompt);
    const finish = (v) => {
      if (finished) return;
      finished = true;
      pad.destroy();
      resolve(v);
    };
    const api = {
      setPrompt: (t) => { subtitle.textContent = t; pad.setMessage(''); },
      done: (v) => { finish(v); sheet.close(); },
    };
    const pad = createPinPad({
      onComplete: (pin) => handler(pin, api),
    });
    sheet = openSheet({
      title, closeLabel: 'ביטול',
      content: h('div', { class: 'pinflow' }, subtitle, pad.el),
      onClose: () => finish(null),
    });
  });
}

function verifyCurrent(title) {
  return pinStep({
    title, prompt: 'הקלד את הקוד הנוכחי',
    handler: async (pin, api) => {
      const r = await security.verifyPin(pin);
      if (r.ok) { api.done(true); return { ok: true }; }
      if (r.locked) {
        toast('יותר מדי ניסיונות. נסה שוב מאוחר יותר.', { kind: 'error' });
        api.done(null);
        return { ok: true };
      }
      return { ok: false, message: `קוד שגוי · נותרו ${r.attemptsLeft} ניסיונות` };
    },
  });
}

function chooseNew(title) {
  let first = null;
  return pinStep({
    title, prompt: 'בחר קוד בן 4 ספרות',
    handler: async (pin, api) => {
      if (first == null) {
        first = pin;
        api.setPrompt('הקלד שוב לאימות');
        return { ok: true, reset: true };
      }
      if (pin !== first) {
        first = null;
        api.setPrompt('בחר קוד בן 4 ספרות');
        return { ok: false, message: 'הקודים לא תואמים. נסה שוב.' };
      }
      api.done(pin);
      return { ok: true };
    },
  });
}

export async function enablePinFlow() {
  const pin = await chooseNew('הגדרת קוד נעילה');
  if (!pin) return false;
  await security.setPin(pin);
  toast('נעילת הקוד הופעלה', { kind: 'success' });
  return true;
}

export async function changePinFlow() {
  if (!(await verifyCurrent('שינוי קוד'))) return false;
  const pin = await chooseNew('קוד חדש');
  if (!pin) return false;
  await security.setPin(pin);
  toast('הקוד שונה', { kind: 'success' });
  return true;
}

export async function enableBioFlow() {
  try {
    const ok = await security.enableBio();
    toast(ok ? 'Face ID הופעל' : 'ההפעלה בוטלה', { kind: ok ? 'success' : 'info' });
    return ok;
  } catch {
    toast('לא ניתן להפעיל Face ID במכשיר או בדפדפן הזה', { kind: 'error' });
    return false;
  }
}

export async function disablePinFlow() {
  if (!(await verifyCurrent('כיבוי נעילה'))) return false;
  security.removePin();
  toast('נעילת הקוד כובתה');
  return true;
}
