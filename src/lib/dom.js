// Tiny DOM helpers. h('div', {class:'x', onclick: fn}, child, 'text')
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k in el && k !== 'list' && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, children);
  return el;
}

export function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return el;
}

/** Trusted static SVG strings only (icons below). */
export function svg(markup) {
  const t = document.createElement('template');
  t.innerHTML = markup.trim();
  return t.content.firstChild;
}

const S = (inner, size = 20, extra = 'fill="none" stroke="currentColor" stroke-width="2.2"') =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" ${extra} aria-hidden="true">${inner}</svg>`;

export const icons = {
  mic: (n = 24) => svg(S('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>', n)),
  play: (n = 16) => svg(S('<path d="M8 5v14l11-7z"/>', n, 'fill="currentColor"')),
  flame: (n = 36) => svg(S('<path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 2-8 1.5 1 2.5 2.5 2.5 4.5C12 8 12.5 5 12 2z"/>', n, 'fill="currentColor"')),
  close: (n = 20) => svg(S('<path d="M6 6l12 12M18 6L6 18"/>', n)),
  back: (n = 20) => svg(S('<path d="M15 5l-7 7 7 7"/>', n)),
  lock: (n = 22) => svg(S('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>', n)),
  chat: (n = 18) => svg(S('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>', n)),
  send: (n = 20) => svg(S('<path d="M4 12l16-8-6 16-3-7z"/>', n)),
};

const WAVE = [7, 14, 20, 10, 16, 6, 18, 12, 6, 16, 10, 20, 8, 14, 6];
export const waveSvg = () => svg(`<svg class="wave" width="110" height="20" viewBox="0 0 110 20" aria-hidden="true"><g>${WAVE.map((hh, i) => `<rect x="${i * 7}" y="${(20 - hh) / 2}" width="3" height="${hh}" rx="1.5"/>`).join('')}</g></svg>`);

export const fmtSec = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
