import { h } from '../lib/dom.js';
import { getState } from '../lib/store.js';

export const AVATAR = '/img/arjun/arjun-avatar.jpg';

/** Tap target to Arjun's profile. */
export const avatarLink = (size = 34) =>
  h('a', { class: 'avatar-link', href: '#/arjun', 'aria-label': "Open Arjun's profile" },
    h('img', { class: 'avatar', src: AVATAR, alt: 'Arjun, your coach', width: size, height: size, style: `width:${size}px;height:${size}px` }));

export const avatarImg = (size = 28) => h('img', { class: 'avatar', src: AVATAR, alt: '', width: size, height: size, style: `width:${size}px;height:${size}px` });

/** Arjun bubble from a plain reply: first paragraph is Telugu-first line, the rest muted English. */
export function arjunBubble(text, extra) {
  const [first, ...rest] = String(text).split('\n').filter((l) => l.trim());
  return h('div', { class: 'bubble' }, h('span', { class: 'te-line' }, first || ''), rest.length ? h('span', { class: 'en-line' }, rest.join('\n')) : null, extra);
}

export const bubbleTeEn = (te, en) => h('div', { class: 'bubble' }, h('span', { class: 'te-line' }, te), en ? h('span', { class: 'en-line' }, en) : null);

const TABS = [
  ['home', '#/home', 'Home'],
  ['learn', '#/learn', 'Learn'],
  ['chat', '#/practice', 'Chat'],
];

export function bottomNav(active) {
  const link = ([key, href, label]) => h('a', { href, 'aria-current': key === active ? 'page' : null }, label);
  return h('nav', { class: 'nav', 'aria-label': 'Main' },
    ...TABS.map(link),
    h('span', { class: 'soon', 'aria-disabled': 'true' }, 'Mock', h('span', { class: 'badge' }, 'Sunday')),
    link(['me', '#/me', 'Me']));
}

/** Screen scaffold: scrolling body + optional bottom nav. Returns a fragment. */
export function screen(body, { nav, cls = '' } = {}) {
  const frag = document.createDocumentFragment();
  const main = h('main', { class: `screen ${cls}` }, body);
  frag.append(main);
  if (nav) frag.append(bottomNav(nav));
  return frag;
}

export const SKILL_LABEL = { speaking: 'Speaking', writing: 'Writing', reading: 'Reading', listening: 'Listening', grammar: 'Grammar' };
export const SKILL_TAG = { speaking: 'Sp', writing: 'Wr', reading: 'Re', listening: 'Li', grammar: 'Gr' };
export const scoreTone = (v) => (v == null ? 'var(--muted)' : v >= 59 ? 'var(--ok)' : 'var(--low)');
export const name = () => getState().profile.name || 'there';
