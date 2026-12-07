import { h } from '../lib/dom.js';
import { logOut } from '../lib/firebase.js';
import { clearLocal } from '../lib/store.js';
import { AVATAR } from './ui.js';

/** Shown to a signed-in Google account that is not on the invite list. No AI calls are made from here. */
export default function denied() {
  return h('main', { class: 'screen center' },
    h('img', { class: 'avatar', src: AVATAR, alt: 'Arjun' }),
    h('h1', {}, 'Arjun only coaches invited students'),
    h('span', { class: 'muted te' }, 'ఈ account కి ఇంకా invite రాలేదు. నీ coach ని అడుగు.'),
    h('span', { class: 'muted', style: 'font-size:13px' }, 'This Google account is not on the invite list yet. Ask your coach to add it, then sign in again.'),
    h('button', { class: 'btn ghost', onclick: async () => { await logOut(); clearLocal(); } }, 'Sign out'));
}
