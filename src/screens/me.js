import { h } from '../lib/dom.js';
import { getState, updateProfile, clearLocal } from '../lib/store.js';
import { logOut } from '../lib/firebase.js';
import { PASS, SAFE, SKILLS4 } from '../lib/progress.js';
import { screen, SKILL_LABEL, scoreTone } from './ui.js';
import { pushCard } from './pushcard.js';
import { unregisterPush } from '../lib/push.js';
import { isCoach } from '../lib/coach.js';
import { auth } from '../lib/firebase.js';
import { go } from '../lib/router.js';

export default function me() {
  const { derived: d, profile } = getState();
  const pct = (v) => `${(v / 90) * 100}%`;
  const r = d.readiness;
  const onDays = d.days.filter((x) => x.on).length;

  const bars = SKILLS4.map((s) => {
    const v = d.scores[s]; const color = v != null && v >= PASS ? 'var(--ok)' : 'var(--brand-soft)';
    return h('div', {},
      h('div', { class: 'bar-head' }, h('b', {}, SKILL_LABEL[s]), h('b', { style: `color:${scoreTone(v) === 'var(--low)' ? 'var(--brand-soft)' : scoreTone(v)}` }, v ?? '–')),
      h('div', { class: 'bar' }, h('span', { class: 'fill', style: `width:${v ? pct(v) : '0'};background:${color}` }),
        h('span', { class: 'mark pass', style: `left:${pct(PASS)};top:-3px;height:14px` }), h('span', { class: 'mark', style: `left:${pct(SAFE)};top:-3px;height:14px` })));
  });

  const nameIn = h('input', { type: 'text', value: profile.name || '', autocomplete: 'given-name', 'aria-label': 'Your name' });
  nameIn.value = profile.name || '';
  nameIn.onchange = () => updateProfile({ name: nameIn.value.trim() });
  const toneBtns = [];
  const tone = (t, label) => {
    const b = h('button', { 'aria-pressed': String((profile.tone || 'dusk') === t), onclick: () => { updateProfile({ tone: t }); toneBtns.forEach(([k, x]) => x.setAttribute('aria-pressed', String(k === t))); } }, label);
    toneBtns.push([t, b]);
    return b;
  };

  const body = h('div', {},
    h('div', { class: 'title-block' }, h('h1', {}, 'Visa readiness'), h('p', {}, 'Official B2 is 59+ in every skill. Ready in this app = 65+ in every skill, twice (our extra buffer). Then book the official mock.')),
    h('div', { class: 'ready-card' },
      h('div', { class: 'donut', role: 'img', 'aria-label': `Readiness ${r.percent} percent`, style: `background:conic-gradient(var(--cta) 0 ${r.percent}%, var(--track) ${r.percent}% 100%)` }, h('div', {}, `${r.percent}%`)),
      h('div', {}, h('b', {}, r.ready ? 'Ready. Book the official mock.' : `${r.mocksPassed} of 2 mock passes at 65+`),
        h('p', {}, r.ready ? 'Two mocks at 65+ in every skill.' : "You're closer than you think. Keep the streak going."),
        h('a', { class: 'go-link', href: '#/mock' }, 'పూర్తి mock test తీసుకో / Take a full mock test'))),
    h('div', { class: 'skill-bars' }, ...bars,
      h('div', { class: 'legend' }, h('span', {}, h('i'), '59 pass'), h('span', {}, h('i', { class: 'safe' }), '65 app buffer'))),
    h('div', { class: 'grid-title' }, `Last 4 weeks · ${onDays} of 28 days`),
    h('div', { class: 'days', role: 'img', 'aria-label': `${onDays} active days out of the last 28` }, d.days.map((x) => h('span', { class: x.on ? 'on' : '' }))),
    h('div', { class: 'settings' },
      h('h2', {}, 'Settings'),
      h('label', {}, 'Name', nameIn),
      h('div', {}, h('div', { class: 'muted', style: 'font-size:13px;margin-bottom:4px' }, 'Look'), h('div', { class: 'seg' }, tone('dusk', 'Dusk'), tone('day', 'Day'))),
      pushCard(),
      h('button', { class: 'btn ghost', onclick: async () => { await unregisterPush(); await logOut(); clearLocal(); } }, 'Sign out')));
  const settings = body.querySelector('.settings');
  isCoach(auth.currentUser?.uid).then((ok) => {
    if (ok) settings.insertBefore(h('button', { class: 'btn ghost', onclick: () => go('/coach') }, 'Coach view'), settings.lastElementChild);
  }).catch(() => {});
  return screen(body, { nav: 'me' });
}
