// הגדרת מחירי מניות אוטומטיים (מפתח חינמי של שירות Finnhub, נשמר במכשיר בלבד).
import { h, openSheet, button, toast, confirmDialog } from '../ui.js';
import * as store from '../store.js';
import { fetchQuote } from '../prices.js';
import { refreshQuotes, quotableTickers } from '../quoteSync.js';

export function openQuotesSheet() {
  const has = !!store.getDevice().quoteKey;
  const input = h('input', {
    class: 'field__input', type: 'text', dir: 'ltr', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
    'aria-label': 'מפתח Finnhub', placeholder: has ? '•••••••• (מפתח שמור)' : 'הדבק כאן את המפתח',
  });
  const err = h('div', { class: 'field__error', role: 'alert' });
  const n = quotableTickers().length;
  const save = button({ label: 'בדיקה ושמירה', type: 'submit' });
  const form = h('form', { class: 'form', novalidate: true },
    h('div', { class: 'prose' },
      h('p', null, 'קריפטו מתעדכן אוטומטית בלי שום הגדרה. כדי שגם מחירי המניות וה־ETF יתעדכנו לבד צריך מפתח חינמי משירות Finnhub (לוקח כדקה):'),
      h('ol', null,
        h('li', null, 'נכנסים ל־', h('a', { href: 'https://finnhub.io/register', target: '_blank', rel: 'noopener noreferrer', dir: 'ltr' }, 'finnhub.io/register'), ' ונרשמים בחינם.'),
        h('li', null, 'בלוח הבקרה מעתיקים את ה־API Key.'),
        h('li', null, 'חוזרים לכאן, מדביקים ושומרים.'))),
    h('div', { class: 'group group--form' }, h('div', { class: 'field' }, h('label', { class: 'field__row' }, h('span', { class: 'field__label' }, 'מפתח'), h('span', { class: 'field__control' }, input)), err)),
    save,
    h('p', { class: 'group-note' }, `מתעדכנות מניות ו־ETF אמריקאיים בדולר (${n ? `${n} אצלך כרגע` : 'עוד אין אצלך'}). בכל עדכון נשלחים לשירות רק הסימולים, בלי כמויות או פרטים אישיים. המפתח נשמר במכשיר בלבד ולא נכלל בגיבוי. המחירים בשירות החינמי עשויים להתעכב מעט.`));
  const taseInput = h('input', {
    class: 'field__input', type: 'text', dir: 'ltr', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
    'aria-label': 'כתובת שרת ת"א', placeholder: 'https://….workers.dev', value: store.getDevice().taseUrl,
  });
  const taseErr = h('div', { class: 'field__error', role: 'alert' });
  const taseBlock = h('div', { class: 'form' },
    h('h3', { class: 'form__heading' }, 'ניירות ישראליים (אופציונלי)'),
    h('div', { class: 'prose' },
      h('p', null, 'אין מקור חינמי לבורסה בתל אביב שאפשר לקרוא ישירות מהאפליקציה, ולכן צריך שרת קטן משלך ב־Cloudflare (חינמי, בלי כרטיס אשראי):'),
      h('ol', null,
        h('li', null, 'נרשמים ב־', h('a', { href: 'https://dash.cloudflare.com/sign-up', target: '_blank', rel: 'noopener noreferrer', dir: 'ltr' }, 'dash.cloudflare.com'), ' ובוחרים Workers & Pages ← Create ← Hello World ← Deploy ← Edit code.'),
        h('li', null, 'מוחקים את הקוד שם ומדביקים את ', h('a', { href: 'https://raw.githubusercontent.com/tomerel22/my-capital/main/worker/tase-proxy.js', target: '_blank', rel: 'noopener noreferrer' }, 'הקוד הזה'), ' (לחיצה ארוכה ← בחר הכול ← העתק). לוחצים Deploy.'),
        h('li', null, 'מעתיקים את הכתובת שנגמרת ב־workers.dev ומדביקים כאן.'))),
    h('div', { class: 'group group--form' }, h('div', { class: 'field' }, h('label', { class: 'field__row' }, h('span', { class: 'field__label' }, 'כתובת'), h('span', { class: 'field__control' }, taseInput)), taseErr)),
    button({
      label: 'שמירת שרת ת״א', kind: 'secondary',
      onClick: async () => {
        taseErr.textContent = '';
        const r = store.setTaseUrl(taseInput.value);
        if (!r.ok) { taseErr.textContent = r.error; return; }
        if (!taseInput.value.trim()) { toast('השרת הוסר'); sheet.close(); return; }
        const res = await refreshQuotes({ force: true });
        sheet.close();
        report(res, true);
      },
    }),
    h('p', { class: 'group-note' }, 'השרת מקבל רק סימול נייר (למשל 1159250.TA או TEVA.TA) ומחזיר מחיר. הוא רץ בחשבון שלך, ואין בו שמירת נתונים. השירות שהוא פונה אליו (Yahoo Finance) אינו רשמי ועלול להשתנות או לחסום, ואז המחיר נשאר ידני.'));
  const sheet = openSheet({ title: 'מחירי מניות אוטומטיים', content: h('div', null, form, taseBlock) });
  if (has) {
    form.append(
      button({
        label: 'רענון מחירים עכשיו', kind: 'secondary',
        onClick: async (e) => {
          const b = e.currentTarget; b.disabled = true;
          const r = await refreshQuotes({ force: true });
          b.disabled = false;
          report(r);
        },
      }),
      button({
        label: 'הסרת המפתח', kind: 'secondary',
        onClick: async () => {
          if (!(await confirmDialog({ title: 'להסיר את המפתח?', message: 'המחירים יפסיקו להתעדכן לבד. הנתונים הקיימים נשארים.', confirmLabel: 'הסרה', destructive: true }))) return;
          store.setQuoteKey('');
          toast('המפתח הוסר');
          sheet.close();
        },
      }));
  }
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const key = input.value.trim();
    if (!/^[A-Za-z0-9]{10,60}$/.test(key)) { err.textContent = 'מפתח לא תקין. העתק אותו שוב במלואו.'; return; }
    err.textContent = '';
    save.disabled = true;
    try {
      await fetchQuote('AAPL', key);
    } catch (ex) {
      err.textContent = ex.code === 'auth' ? 'המפתח לא התקבל. בדוק שהעתקת אותו נכון.' : ex.message;
      save.disabled = false;
      return;
    }
    store.setQuoteKey(key);
    const r = await refreshQuotes({ force: true });
    sheet.close();
    report(r, true);
  });
}

function report(r, saved = false) {
  if (r.ok) toast(r.total ? `המחירים עודכנו (${r.updated} מתוך ${r.total} שינו שווי)${r.failed ? `, ${r.failed} לא נמצאו` : ''}` : 'המפתח נשמר. אין עדיין מניות לעדכון.', { kind: 'success' });
  else if (r.reason === 'auth') toast('המפתח נדחה. הגדר אותו מחדש.', { kind: 'error' });
  else if (r.reason === 'limit') toast('חרגת ממגבלת הבקשות, נסה שוב בעוד דקה.', { kind: 'error' });
  else if (saved && r.total === 0) toast('המפתח נשמר. אין עדיין מניות לעדכון.', { kind: 'success' });
  else toast(r.failed ? 'לא נמצאו מחירים לסימולים שלך.' : 'אין חיבור כרגע.', { kind: 'error' });
}
