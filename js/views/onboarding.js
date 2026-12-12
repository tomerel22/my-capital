import { h, icon } from '../ui.js';
import * as store from '../store.js';
import { enablePinFlow } from './lock.js';

export function showOnboarding({ onDone }) {
  const root = document.getElementById('lock');
  root.hidden = false;
  document.body.classList.add('is-locked');
  const finish = () => {
    store.markOnboarded();
    root.hidden = true;
    root.replaceChildren();
    document.body.classList.remove('is-locked');
    onDone();
  };
  const point = (ic, title, text) => h('li', { class: 'welcome__point' },
    h('span', { class: 'welcome__ico' }, icon(ic, 22)),
    h('div', null, h('strong', null, title), h('p', null, text)));

  root.replaceChildren(h('div', { class: 'welcome' },
    h('div', { class: 'welcome__head' },
      h('div', { class: 'lock__mark lock__mark--lg', 'aria-hidden': 'true' }, icon('dashboard', 32)),
      h('h1', { class: 'welcome__title' }, 'ההון שלי'),
      h('p', { class: 'welcome__lead' }, 'מעקב פרטי אחרי כל ההשקעות שלך, במקום אחד.')),
    h('ul', { class: 'welcome__points' },
      point('phone', 'הכול נשאר אצלך', 'הנתונים נשמרים רק בדפדפן של המכשיר הזה.'),
      point('shield', 'בלי שרתים ובלי מעקב', 'האפליקציה לא פונה לשום שרת ולא אוספת מידע.'),
      point('layers', 'התחלה עם נתוני דמו', 'הוספנו נתונים בדויים, מסומנים בבירור, כדי שתוכל להתרשם. אפשר למחוק אותם בלחיצה.')),
    h('div', { class: 'welcome__actions' },
      h('button', { class: 'btn btn--primary btn--block', type: 'button', onclick: async () => { await enablePinFlow(); finish(); } }, 'הגדרת קוד נעילה'),
      h('button', { class: 'btn btn--ghost btn--block', type: 'button', onclick: finish }, 'דלג בינתיים'))));
}
