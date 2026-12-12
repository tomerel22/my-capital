// סט אייקונים קו-דק (24×24), מצויר ידנית. מחרוזות סטטיות בלבד – אין בהן נתוני משתמש.

const P = {
  dashboard: '<path d="M12 3.5a8.5 8.5 0 1 0 8.5 8.5H12z"/><path d="M15.2 3.9A8.5 8.5 0 0 1 20.1 8.8h-4.9z"/>',
  portfolio: '<rect x="3.5" y="7.5" width="17" height="12" rx="3"/><path d="M8.5 7.5V6.3a1.8 1.8 0 0 1 1.8-1.8h3.4a1.8 1.8 0 0 1 1.8 1.8v1.2"/><path d="M3.5 13h17"/>',
  add: '<circle cx="12" cy="12" r="8.75"/><path d="M12 8v8M8 12h8"/>',
  settings: '<path d="M4 7.5h8.5M17.5 7.5H20M4 16.5h2.5M11.5 16.5H20"/><circle cx="15" cy="7.5" r="2.5"/><circle cx="9" cy="16.5" r="2.5"/>',
  chevron: '<path d="M9.5 5.5l6.5 6.5-6.5 6.5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  down: '<path d="M12 4v12M6.5 10.5L12 16l5.5-5.5"/><path d="M5 20h14"/>',
  up: '<path d="M12 20V8M6.5 13.5L12 8l5.5 5.5"/><path d="M5 4h14"/>',
  refresh: '<path d="M19.5 11A7.5 7.5 0 1 0 17.3 16.3"/><path d="M19.8 5v6h-6"/>',
  trend: '<path d="M3.5 17l5.5-6 4 3.5L20.5 6.5"/><path d="M15 6.5h5.5V12"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M9.7 8h3.4a2 2 0 0 1 0 4H9.7m0 0h3.9a2 2 0 0 1 0 4H9.7M9.7 7.5V16.5M11.6 6.3V8M11.6 16v1.7"/>',
  doc: '<path d="M7 3.5h7l4.5 4.5v11A1.5 1.5 0 0 1 17 20.5H7A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5z"/><path d="M13.5 3.8V8.5h4.7M8.5 13h7M8.5 16.5h4.5"/>',
  sprout: '<path d="M12 20.5v-8.5"/><path d="M12 12c0-3.6-2.6-5.7-6.8-5.7 0 3.8 2.5 5.7 6.8 5.7z"/><path d="M12 14.2c0-3.1 2.3-5.2 6.3-5.2 0 3.4-2.3 5.2-6.3 5.2z"/>',
  shield: '<path d="M12 3.5l7 2.6v5.3c0 4.4-2.9 7.6-7 9.1-4.1-1.5-7-4.7-7-9.1V6.1z"/><path d="M9 12l2.2 2.2 3.9-4.2"/>',
  cash: '<rect x="3" y="6.5" width="18" height="11" rx="2.5"/><circle cx="12" cy="12" r="2.6"/><path d="M6.6 12h.01M17.4 12h.01"/>',
  bank: '<path d="M3.5 9.5L12 4l8.5 5.5z"/><path d="M6 12v5.5M10 12v5.5M14 12v5.5M18 12v5.5M3.5 20h17"/>',
  folder: '<path d="M3.5 7.5A2 2 0 0 1 5.5 5.5h3.8l2 2.2h7.2a2 2 0 0 1 2 2v8.3a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  trash: '<path d="M4.5 7h15M9.5 7V5.2a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V7M6.5 7l.8 11.3a1.8 1.8 0 0 0 1.8 1.7h5.8a1.8 1.8 0 0 0 1.8-1.7L17.5 7M10 11v5.5M14 11v5.5"/>',
  pencil: '<path d="M4.5 19.5l.9-4L16.2 4.7a2 2 0 0 1 2.8 0l.3.3a2 2 0 0 1 0 2.8L8.5 18.6z"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  info: '<circle cx="12" cy="12" r="8.75"/><path d="M12 11v5.5M12 7.6v.01"/>',
  alert: '<path d="M12 4.2l8.5 15H3.5z"/><path d="M12 10v4.2M12 17v.01"/>',
  export: '<path d="M12 15V4M8 7.8L12 4l4 3.8"/><path d="M7 11H6a1.5 1.5 0 0 0-1.5 1.5v6A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5v-6A1.5 1.5 0 0 0 18 11h-1"/>',
  import: '<path d="M12 4v11M8 11.2L12 15l4-3.8"/><path d="M7 11H6a1.5 1.5 0 0 0-1.5 1.5v6A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5v-6A1.5 1.5 0 0 0 18 11h-1"/>',
  backspace: '<path d="M9.2 5.5H19a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9.2L3 12z"/><path d="M12.5 9.7l4.6 4.6M17.1 9.7l-4.6 4.6"/>',
  rate: '<path d="M4 9h13.5M14 5.5L17.5 9 14 12.5"/><path d="M20 15H6.5M10 11.5L6.5 15 10 18.5"/>',
  clock: '<circle cx="12" cy="12" r="8.75"/><path d="M12 7.5V12l3 2"/>',
  phone: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>',
  layers: '<path d="M12 4l8.5 4.5L12 13 3.5 8.5z"/><path d="M3.5 12.5L12 17l8.5-4.5"/>',
  empty: '<rect x="4" y="5" width="16" height="14" rx="3"/><path d="M4 10h16M9 14.5h6"/>',
  face: '<path d="M4 8.5V7a3 3 0 0 1 3-3h1.5M15.5 4H17a3 3 0 0 1 3 3v1.5M20 15.5V17a3 3 0 0 1-3 3h-1.5M8.5 20H7a3 3 0 0 1-3-3v-1.5"/><path d="M9 9.5v1.5M15 9.5v1.5M12 9.5v3.2a.8.8 0 0 1-.8.8H11M9 16c.9.8 1.9 1.2 3 1.2s2.1-.4 3-1.2"/>',
  undo: '<path d="M9 8H15a4.5 4.5 0 0 1 0 9H8"/><path d="M11.5 4.5L8 8l3.5 3.5"/>',
};

export function iconSvg(name, size = 22) {
  const body = P[name] ?? P.info;
  const t = document.createElement('template');
  t.innerHTML = `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
  return t.content.firstElementChild;
}

export const hasIcon = (n) => n in P;
