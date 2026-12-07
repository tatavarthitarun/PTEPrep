import { h, icons } from '../lib/dom.js';
import { getState } from '../lib/store.js';
import { screen } from './ui.js';

const PHOTOS = [
  ['cafe.jpg', 'Arjun at a cafe'],
  ['teach.jpg', 'Arjun teaching at a whiteboard'],
  ['night.jpg', 'Arjun on an evening walk'],
  ['read.jpg', 'Arjun reading on a sofa'],
];

export default function arjun() {
  const { derived: d } = getState();
  let viewer = null;
  const close = () => { viewer?.remove(); viewer = null; };
  const open = ([file, alt]) => {
    const x = h('button', { class: 'icon-btn', 'aria-label': 'Close photo', onclick: close }, icons.close(20));
    viewer = h('div', { class: 'viewer', role: 'dialog', 'aria-label': alt, onclick: (e) => { if (e.target === viewer) close(); } }, h('img', { src: `/img/arjun/${file}`, alt }), x);
    document.getElementById('app').append(viewer);
    x.focus();
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  addEventListener('keydown', onKey);

  const stat = (v, label, color) => h('div', {}, h('b', { style: `color:${color}` }, v), h('span', {}, label));
  const body = h('div', { style: 'display:flex;flex-direction:column' },
    h('div', { class: 'hero-wrap' }, h('img', { src: '/img/arjun/arjun-hero.jpg', alt: 'Arjun' }), h('div', { class: 'fade' }),
      h('a', { class: 'icon-btn back', href: '#/home', 'aria-label': 'Back to home' }, icons.back(20))),
    h('div', { class: 'p-name' }, h('div', { class: 'row' }, h('h1', {}, 'Arjun'), h('span', { class: 'dot-ok' }), h('span', { class: 'muted', style: 'font-size:12px' }, 'online')),
      h('span', { class: 'muted', style: 'font-size:14px' }, 'Your PTE coach · strict about 59, soft on you')),
    h('div', { class: 'p-stats' }, stat(d.daysTotal, 'days together', 'var(--flame)'), stat(d.voiceNotes, 'voice notes', 'var(--cta)'), stat(59, 'our target', 'var(--brand-soft)')),
    h('div', { class: 'p-actions' },
      h('a', { class: 'btn cta', href: '#/chat' }, icons.chat(18), 'Personal chat'),
      h('a', { class: 'btn ghost', href: '#/practice' }, 'Study chat')),
    h('div', { class: 'grid-title', style: 'margin-bottom:8px' }, 'Photos'),
    h('div', { class: 'photos' }, PHOTOS.map((p) => h('button', { 'aria-label': `View photo: ${p[1]}`, onclick: () => open(p) }, h('img', { src: `/img/arjun/${p[0]}`, alt: p[1], loading: 'lazy' })))),
    h('div', { class: 'quote' }, h('span', { class: 'te-line te', style: 'font-size:13px' }, '"నువ్వు 59 కొట్టే వరకు నేను వదలను. తర్వాత celebration నాదే."'),
      h('span', { class: 'en-line' }, `"I'm not letting go till you hit 59. The celebration after is on me."`)));
  const out = screen(body);
  out.destroy = () => removeEventListener('keydown', onKey);
  return out;
}
