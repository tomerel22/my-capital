// גרפי SVG/CSS קלים – בלי ספריות. הצבעים מגיעים ממשתני CSS (תואמי מצב כהה).

const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
};

/**
 * טבעת פילוח אינטראקטיבית.
 * segments: [{ key, color, value }]; center(active|null) מחזיר { label, value, sub } לאמצע.
 */
export function donut(segments, { size = 184, thickness = 20, center, ariaLabel, onActive } = {}) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  const r = (size - thickness) / 2;
  const C = 2 * Math.PI * r;
  const gap = segments.length > 1 ? 3 : 0;
  const svg = svgEl('svg', { viewBox: `0 0 ${size} ${size}`, width: size, height: size, role: 'img', 'aria-label': ariaLabel ?? 'תרשים פילוח' });
  const g = svgEl('g', { transform: `rotate(-90 ${size / 2} ${size / 2})` });
  svg.append(g);
  g.append(svgEl('circle', { cx: size / 2, cy: size / 2, r, fill: 'none', 'stroke-width': thickness, class: 'donut__track' }));

  const arcs = [];
  let acc = 0;
  segments.forEach((seg, i) => {
    const len = total > 0 ? (seg.value / total) * C : 0;
    const dash = Math.max(0, len - gap);
    const c = svgEl('circle', {
      cx: size / 2, cy: size / 2, r, fill: 'none', 'stroke-width': thickness, class: 'donut__arc',
      'data-key': seg.key,
    });
    c.style.stroke = seg.color;
    c.style.strokeDasharray = `0 ${C}`;
    c.style.strokeDashoffset = String(-(acc + gap / 2));
    acc += len;
    g.append(c);
    arcs.push({ c, dash });
  });
  requestAnimationFrame(() => requestAnimationFrame(() => {
    arcs.forEach(({ c, dash }) => { c.style.strokeDasharray = `${dash} ${C}`; });
  }));

  const centerEl = document.createElement('div');
  centerEl.className = 'donut__center';
  const wrap = document.createElement('div');
  wrap.className = 'donut';
  wrap.style.setProperty('--donut-size', `${size}px`);
  wrap.append(svg, centerEl);

  let active = -1;
  function paintCenter() {
    const info = center(active >= 0 ? segments[active] : null);
    centerEl.replaceChildren();
    for (const [cls, text] of [['donut__label', info.label], ['donut__value', info.value], ['donut__sub', info.sub]]) {
      if (!text) continue;
      const d = document.createElement('div');
      d.className = cls;
      d.textContent = text;
      centerEl.append(d);
    }
  }
  function setActive(i) {
    active = i === active ? -1 : i;
    arcs.forEach(({ c }, idx) => c.classList.toggle('is-dim', active >= 0 && idx !== active));
    paintCenter();
    onActive?.(active >= 0 ? segments[active].key : null);
  }
  arcs.forEach(({ c }, i) => c.addEventListener('click', () => setActive(i)));
  paintCenter();
  return { el: wrap, setActiveKey: (key) => setActive(segments.findIndex((s) => s.key === key)) };
}

/** פס הרכב דק (כמו בכרטיס הראשי) */
export function strip(segments) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  const el = document.createElement('div');
  el.className = 'strip';
  el.setAttribute('aria-hidden', 'true');
  if (total <= 0) return el;
  for (const s of segments) {
    const part = document.createElement('span');
    part.className = 'strip__part';
    part.style.flexGrow = String(Math.max(s.value, total * 0.004));
    part.style.background = s.color;
    el.append(part);
  }
  return el;
}

/** מסלול התקדמות אופקי (0..1) */
export function bar(fraction, color) {
  const track = document.createElement('div');
  track.className = 'bar';
  const fill = document.createElement('div');
  fill.className = 'bar__fill';
  fill.style.background = color;
  fill.style.transform = 'scaleX(0)';
  track.append(fill);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    fill.style.transform = `scaleX(${Math.max(0.012, Math.min(1, fraction))})`;
  }));
  return track;
}
