// נתוני דמו בדויים לחלוטין – לצורך הדגמה ובדיקה של כל המסכים בלבד.
// נבנים דרך אותו מנוע חישוב כמו פעולות אמיתיות, כך שהמספרים תמיד עקביים.

import { buildTransaction, newId } from './finance.js';
import { isoFromDate } from './format.js';

const DAY = 86400000;

export function buildDemoData() {
  const now = Date.now();
  const at = (daysAgo) => {
    const d = new Date(now - daysAgo * DAY);
    d.setHours(9, 30, 0, 0);
    return d;
  };

  const accounts = [
    { id: newId(), name: 'IBI', kind: 'broker', createdAt: at(600).getTime() },
    { id: newId(), name: 'בנק – עו״ש וחיסכון', kind: 'bank', createdAt: at(600).getTime() },
    { id: newId(), name: 'בורסת קריפטו', kind: 'crypto', createdAt: at(400).getTime() },
    { id: newId(), name: 'פנסיה והשתלמות', kind: 'pension', createdAt: at(600).getTime() },
  ];
  const [ibi, bank, crypto, inst] = accounts.map((a) => a.id);

  // [חשבון, סוג, שם, סימול, מטבע, [[ימים אחורה, סוג פעולה, פרמטרים]]]
  const plan = [
    [ibi, 'stock', 'אפל', 'AAPL', 'USD', [
      [420, 'buy', { quantity: 10, price: 148.2 }],
      [210, 'buy', { quantity: 5, price: 171.5 }],
      [2, 'valuation', { value: 3441 }],
    ]],
    [ibi, 'stock', 'S&P 500 ETF', 'VOO', 'USD', [
      [380, 'buy', { quantity: 6, price: 455 }],
      [120, 'buy', { quantity: 2, price: 498.3 }],
      [2, 'valuation', { value: 4481.6 }],
    ]],
    [ibi, 'stock', 'קרן סל ת״א 125', '1234567', 'ILS', [
      [300, 'buy', { quantity: 100, price: 305 }],
      [90, 'buy', { quantity: 40, price: 321.4 }],
      [30, 'valuation', { value: 44800 }],
      [20, 'sell', { quantity: 20, price: 355 }],
      [2, 'valuation', { value: 42984 }],
    ]],
    [ibi, 'bond', 'אג״ח ממשלתי שקלי', '', 'ILS', [
      [250, 'buy', { quantity: 150, price: 101.2 }],
      [3, 'valuation', { value: 15920 }],
    ]],
    [bank, 'cash', 'עו״ש', '', 'ILS', [
      [200, 'deposit', { amount: 30000 }],
      [45, 'deposit', { amount: 8000 }],
      [20, 'withdrawal', { amount: 3000 }],
    ]],
    [bank, 'cash', 'חיסכון דולרי', '', 'USD', [
      [150, 'deposit', { amount: 3000 }],
    ]],
    [crypto, 'crypto', 'ביטקוין', 'BTC', 'USD', [
      [340, 'buy', { quantity: 0.03, price: 61000 }],
      [100, 'buy', { quantity: 0.015, price: 88500 }],
      [1, 'valuation', { value: 4374 }],
    ]],
    [crypto, 'crypto', 'את׳ריום', 'ETH', 'USD', [
      [260, 'buy', { quantity: 0.9, price: 3350 }],
      [70, 'valuation', { value: 2655 }],
      [60, 'sell', { quantity: 0.2, price: 2900 }],
      [1, 'valuation', { value: 1974 }],
    ]],
    [inst, 'hishtalmut', 'קרן השתלמות', '', 'ILS', [
      [540, 'deposit', { amount: 48000 }],
      [300, 'deposit', { amount: 9750 }],
      [60, 'deposit', { amount: 4250 }],
      [4, 'valuation', { value: 71340 }],
    ]],
    [inst, 'pension', 'קרן פנסיה', '', 'ILS', [
      [600, 'deposit', { amount: 105000 }],
      [180, 'deposit', { amount: 13000 }],
      [4, 'valuation', { value: 131420 }],
    ]],
  ];

  const assets = [];
  const transactions = [];
  let counter = 0;
  for (const [accountId, type, name, ticker, currency, steps] of plan) {
    const first = at(steps[0][0]);
    let asset = {
      id: newId(), accountId, type, name, ticker, currency,
      quantity: 0, invested: 0, value: 0,
      createdAt: first.getTime() - 3600000, updatedAt: first.getTime(),
    };
    for (const [daysAgo, txType, params] of steps) {
      const when = at(daysAgo);
      const res = buildTransaction(asset, { type: txType, ...params }, {
        date: isoFromDate(when),
        note: '',
        now: when.getTime() + counter++,
      });
      if (!res.ok) throw new Error(`Demo data invalid: ${name} ${JSON.stringify(res.errors)}`);
      transactions.push(res.tx);
      asset = res.asset;
    }
    assets.push(asset);
  }

  return { settings: { usdIls: 3.62, demo: true }, accounts, assets, transactions };
}
