// גיבוי: לוגיקה משותפת להגדרות ולמסך הבית.
import { toast, saveFile } from './ui.js';
import * as store from './store.js';

export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

/** מייצא קובץ גיבוי (גיליון שיתוף ב-iOS) ומסמן שגובה. מחזיר true אם הצליח */
export async function doExport() {
  const { json, filename } = store.exportBackup();
  try {
    const r = await saveFile(filename, json);
    if (r === 'cancelled') return false;
    store.markBackedUp();
    toast(r === 'shared' ? 'הגיבוי מוכן' : 'הקובץ הורד', { kind: 'success' });
    return true;
  } catch {
    toast('הייצוא נכשל', { kind: 'error' });
    return false;
  }
}
