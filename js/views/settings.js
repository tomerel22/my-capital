import { h, icon, openSheet, confirmDialog, toast, switchEl, saveFile, pickFile } from '../ui.js';
import * as store from '../store.js';
import * as security from '../security.js';
import { ACCOUNT_KINDS } from '../finance.js';
import { fmtAgo } from '../format.js';
import { DataError } from '../schema.js';
import { group, listRow, noteCard, screen, section } from '../components.js';
import { openAccountSheet, openRateSheet } from '../sheets.js';
import { refreshRate } from '../rateSync.js';
import { openQuotesSheet } from './quotes.js';
import { changePinFlow, disablePinFlow, enableBioFlow, enablePinFlow } from './lock.js';
import { navigate, rerender } from '../router.js';

export const APP_VERSION = '1.8.0';

const AUTO_LOCK = [
  { value: 0, label: 'מיד' },
  { value: 60, label: 'אחרי דקה' },
  { value: 300, label: 'אחרי 5 דקות' },
  { value: 900, label: 'אחרי 15 דקות' },
];

const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function infoSheet(title, paragraphs) {
  openSheet({
    title,
    content: h('div', { class: 'prose' }, paragraphs.map((p) => (typeof p === 'string' ? h('p', null, p) : h(p.tag, null, p.text)))),
  });
}

function openSecurityInfo() {
  infoSheet('על נעילת הקוד', [
    { tag: 'h3', text: 'ממה היא מגנה' },
    'מי שמחזיק בטלפון שלך כשהוא פתוח, ופותח את האפליקציה, לא יראה כלום בלי הקוד. כשהאפליקציה עוברת לרקע המסך מוסתר, והיא ננעלת מחדש לפי הזמן שבחרת. חמש טעויות רצופות מפעילות המתנה שהולכת וגדלה.',
    'הקוד לא נשמר ולא נשלח לשום מקום. נשמר רק גיבוב (PBKDF2-SHA256 עם מלח אקראי) בדפדפן שלך.',
    'אפשר להוסיף פתיחה עם Face ID. הזיהוי מתבצע במערכת של האייפון והפנים לא עוברות לאפליקציה. זו נוחות בלבד: הקוד נשאר תמיד כגיבוי, והנתונים עצמם עדיין לא מוצפנים.',
    { tag: 'h3', text: 'מה היא לא עושה' },
    'זו נעילת ממשק, לא הצפנה. הנתונים עצמם נשמרים בדפדפן ללא הצפנה. מי שיש לו גישה טכנית למכשיר פתוח (כלי פיתוח, גיבוי מלא של המכשיר) יכול לקרוא אותם. וקוד בן 4 ספרות הוא רק 10,000 אפשרויות.',
    'ההגנה האמיתית היא נעילת המסך של האייפון (קוד ארוך או Face ID). נעילת האפליקציה היא שכבה נוספת מפני עיניים סקרניות.',
    { tag: 'h3', text: 'אם שכחת את הקוד' },
    'אין שחזור. במסך הנעילה יש "שכחתי את הקוד" – זה מוחק את כל הנתונים במכשיר ומאפס את הקוד, ואז אפשר לייבא קובץ גיבוי. לכן כדאי לייצא גיבוי באופן קבוע.',
    'קובץ הגיבוי אינו מוצפן. שמור אותו במקום בטוח.',
  ]);
}

function openInstallSheet() {
  infoSheet('התקנה במסך הבית', [
    'התקנה נותנת חוויה של אפליקציה מלאה (בלי סרגל Safari), עובדת גם בלי אינטרנט, ואחסון יציב יותר.',
    { tag: 'h3', text: 'ב-Safari באייפון' },
    '1. הקש על כפתור השיתוף (ריבוע עם חץ למעלה) בתחתית המסך.',
    '2. גלול ובחר "הוסף למסך הבית".',
    '3. הקש "הוסף". האפליקציה תופיע במסך הבית.',
    'חשוב: האפליקציה המותקנת שומרת נתונים בנפרד מ-Safari. התקן קודם, ורק אז הוסף נתונים. אם כבר הזנת נתונים ב-Safari – ייצא גיבוי וייבא אותו באפליקציה המותקנת.',
  ]);
}

function openAutoLockSheet() {
  const cur = store.getDevice().autoLock;
  let sheet;
  const rows = AUTO_LOCK.map((o) => listRow({
    title: o.label,
    trailing: o.value === cur ? icon('check', 20) : null,
    onClick: () => { store.setAutoLock(o.value); sheet.close(); },
  }));
  sheet = openSheet({
    title: 'נעילה אוטומטית',
    content: h('div', { class: 'form' }, group(...rows), h('p', { class: 'group-note' }, 'כמה זמן האפליקציה יכולה להיות ברקע לפני שתידרש להקליד קוד שוב.')),
  });
}

async function doExport() {
  const { json, filename } = store.exportBackup();
  try {
    const r = await saveFile(filename, json);
    if (r === 'cancelled') return;
    store.markBackedUp();
    toast(r === 'shared' ? 'הגיבוי מוכן' : 'הקובץ הורד', { kind: 'success' });
  } catch {
    toast('הייצוא נכשל', { kind: 'error' });
  }
}

async function doImport() {
  const file = await pickFile();
  if (!file) return;
  let preview;
  try {
    preview = store.previewImport(await file.text());
  } catch (e) {
    await confirmDialog({
      title: 'הקובץ לא נקלט',
      message: e instanceof DataError ? e.message : 'לא ניתן לקרוא את הקובץ.',
      confirmLabel: 'הבנתי', hideCancel: true,
    });
    return;
  }
  const { counts } = preview;
  const ok = await confirmDialog({
    title: 'לשחזר מהגיבוי?',
    message: `הקובץ כולל ${counts.accounts} חשבונות, ${counts.assets} נכסים ו־${counts.transactions} פעולות. כל הנתונים הנוכחיים יוחלפו.`,
    confirmLabel: 'שחזור', destructive: true,
  });
  if (!ok) return;
  try {
    store.applyImport(preview.parsed);
    toast('הנתונים שוחזרו', { kind: 'success' });
    navigate('#/dashboard');
  } catch (e) {
    toast(e.message, { kind: 'error' });
  }
}

export function renderSettings() {
  const dev = store.getDevice();
  const pinOn = security.hasPin();
  const rate = store.getRate();
  const { accounts, assets, transactions } = store.getData();
  const children = [];

  if (!isStandalone()) {
    children.push(noteCard('info',
      h('strong', null, 'עוד לא מותקן במסך הבית. '),
      'התקנה נותנת חוויית אפליקציה ואחסון יציב יותר. ',
      h('button', { class: 'link', type: 'button', onclick: openInstallSheet }, 'איך מתקינים?')));
  }

  children.push(section('כללי', group(
    listRow({
      leading: h('span', { class: 'sicon sicon--blue' }, icon('rate', 18)),
      title: 'שער דולר–שקל', subtitle: 'לסיכומים בשקלים',
      trailing: `₪${rate.toFixed(3)}`, onClick: openRateSheet, chevron: true,
    }),
    h('div', { class: 'row' },
      h('span', { class: 'sicon sicon--blue' }, icon('refresh', 18)),
      h('span', { class: 'row__main' },
        h('span', { class: 'row__title' }, 'עדכון שער אוטומטי'),
        h('span', { class: 'row__sub' }, dev.autoRate ? (dev.rateAt ? `עודכן ${fmtAgo(dev.rateAt)}` : 'מתעדכן כשיש חיבור') : 'כבוי · השער ידני')),
      switchEl({
        label: 'עדכון שער אוטומטי', checked: dev.autoRate,
        onChange: async (on, input) => {
          store.setAutoRate(on);
          if (on) {
            input.disabled = true;
            const r = await refreshRate({ force: true });
            toast(r.ok ? `השער עודכן: ₪${r.rate.toFixed(3)}` : 'אין חיבור כרגע. ננסה שוב בפתיחה הבאה.', r.ok ? { kind: 'success' } : {});
            input.disabled = false;
          }
          rerender();
        },
      })),
    listRow({
      leading: h('span', { class: 'sicon sicon--blue' }, icon('trend', 18)),
      title: 'מחירי מניות אוטומטיים',
      subtitle: (dev.quoteKey || dev.taseUrl) ? (dev.quotesAt ? `עודכן ${fmtAgo(dev.quotesAt)}` : 'פעיל · מתעדכן בפתיחה') : 'דורש מפתח חינמי',
      trailing: (dev.quoteKey || dev.taseUrl) ? 'פעיל' : 'הגדרה', onClick: openQuotesSheet, chevron: true,
    }))));
  children.push(h('p', { class: 'foot' }, 'העדכון פונה לשירות שערים ציבורי בלבד ומבקש את שער הדולר. שום סימול, כמות או נתון אישי לא נשלחים. מחירי מניות (אם הופעלו) שולחים רק סימולים.'));

  const pinSwitch = switchEl({
    label: 'נעילת קוד', checked: pinOn,
    onChange: async (on, input) => {
      input.disabled = true;
      const ok = on ? await enablePinFlow() : await disablePinFlow();
      if (!ok) input.checked = !on;
      input.disabled = false;
      rerender();
    },
  });
  const secRows = [
    h('div', { class: 'row' },
      h('span', { class: 'sicon sicon--green' }, icon('lock', 18)),
      h('span', { class: 'row__main' }, h('span', { class: 'row__title' }, 'נעילת קוד'), h('span', { class: 'row__sub' }, pinOn ? 'מופעלת · קוד בן 4 ספרות' : 'כבויה')),
      pinSwitch),
  ];
  if (pinOn && security.bioAvailable()) {
    secRows.push(h('div', { class: 'row' },
      h('span', { class: 'sicon sicon--green' }, icon('face', 18)),
      h('span', { class: 'row__main' }, h('span', { class: 'row__title' }, 'פתיחה עם Face ID'), h('span', { class: 'row__sub' }, 'הקוד נשאר כגיבוי')),
      switchEl({
        label: 'פתיחה עם Face ID', checked: security.hasBio(),
        onChange: async (on, input) => {
          input.disabled = true;
          if (on) { if (!(await enableBioFlow())) input.checked = false; }
          else { security.removeBio(); toast('Face ID כובה'); }
          input.disabled = false;
          rerender();
        },
      })));
  }
  if (pinOn) {
    secRows.push(
      listRow({ leading: h('span', { class: 'sicon sicon--green' }, icon('pencil', 18)), title: 'שינוי קוד', onClick: async () => { await changePinFlow(); }, chevron: true }),
      listRow({
        leading: h('span', { class: 'sicon sicon--green' }, icon('clock', 18)), title: 'נעילה אוטומטית',
        trailing: AUTO_LOCK.find((o) => o.value === dev.autoLock)?.label ?? 'אחרי דקה', onClick: openAutoLockSheet, chevron: true,
      }));
  }
  secRows.push(listRow({ leading: h('span', { class: 'sicon sicon--gray' }, icon('info', 18)), title: 'ממה הנעילה מגנה, וממה לא', onClick: openSecurityInfo, chevron: true }));
  children.push(section('אבטחה', group(...secRows)));

  const accRows = accounts.map((a) => listRow({
    leading: h('span', { class: 'sicon sicon--gray' }, icon(a.kind === 'bank' ? 'bank' : a.kind === 'crypto' ? 'coin' : a.kind === 'pension' ? 'shield' : a.kind === 'broker' ? 'trend' : 'folder', 18)),
    title: a.name,
    subtitle: `${ACCOUNT_KINDS[a.kind]} · ${store.assetsOf(a.id).length} נכסים`,
    onClick: () => openAccountSheet(a), chevron: true,
  }));
  accRows.push(listRow({ leading: h('span', { class: 'sicon sicon--blue' }, icon('plus', 18)), title: 'חשבון חדש', onClick: () => openAccountSheet(null) }));
  children.push(section('חשבונות', group(...accRows)));

  const overdue = store.backupOverdue();
  children.push(section('גיבוי ושחזור', group(
    listRow({
      leading: h('span', { class: 'sicon sicon--blue' }, icon('export', 18)),
      title: 'ייצוא גיבוי (JSON)',
      subtitle: dev.lastBackupAt ? `גיבוי אחרון: ${fmtAgo(dev.lastBackupAt)}` : 'עוד לא גובה',
      trailing: overdue ? h('span', { class: 'badge badge--warn' }, 'מומלץ') : null,
      onClick: doExport, chevron: true,
    }),
    listRow({ leading: h('span', { class: 'sicon sicon--blue' }, icon('import', 18)), title: 'שחזור מקובץ', subtitle: 'מחליף את כל הנתונים הנוכחיים', onClick: doImport, chevron: true }))));
  children.push(h('p', { class: 'foot' }, 'הגיבוי נשמר כקובץ JSON דרך מסך השיתוף (אפשר לבחור "שמור בקבצים"). הקובץ כולל את כל החשבונות, הנכסים והפעולות, אך לא את קוד הנעילה.'));

  children.push(section('נתונים', group(
    listRow({
      leading: h('span', { class: 'sicon sicon--gray' }, icon('layers', 18)), title: 'טעינת נתוני דמו', subtitle: 'נתונים בדויים להדגמה',
      onClick: async () => {
        if (store.hasData() && !store.isDemo()) {
          const ok = await confirmDialog({ title: 'לטעון נתוני דמו?', message: 'הנתונים הקיימים יוחלפו בנתוני דמו. מומלץ לייצא גיבוי קודם.', confirmLabel: 'טען דמו', destructive: true });
          if (!ok) return;
        }
        store.loadDemo();
        toast('נתוני הדמו נטענו', { kind: 'success' });
        navigate('#/dashboard');
      },
    }),
    listRow({
      leading: h('span', { class: 'sicon sicon--red' }, icon('trash', 18)), title: 'מחיקת כל הנתונים', destructive: true,
      onClick: async () => {
        const ok = await confirmDialog({
          title: 'למחוק את כל הנתונים?',
          message: `יימחקו ${accounts.length} חשבונות, ${assets.length} נכסים ו־${transactions.length} פעולות. אי אפשר לבטל. כדאי לייצא גיבוי קודם.`,
          confirmLabel: 'מחק הכול', destructive: true,
        });
        if (!ok) return;
        store.clearAll();
        toast('כל הנתונים נמחקו');
        navigate('#/dashboard');
      },
    }))));

  children.push(h('div', { class: 'about' },
    h('div', { class: 'about__name' }, 'ההון שלי · My Capital'),
    h('div', { class: 'about__ver' }, `גרסה ${APP_VERSION}`),
    h('p', { class: 'about__txt' }, 'כל הנתונים נשמרים במכשיר בלבד. האפליקציה לא פונה לשום שרת, לא אוספת מידע ולא כוללת מעקב. מחירי שוק אינם נשלפים – כל השוויים מוזנים ידנית.')));

  return screen({ title: 'הגדרות', children, className: 'screen--settings' });
}
