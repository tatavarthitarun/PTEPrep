import { h } from '../lib/dom.js';
import { signIn } from '../lib/firebase.js';
import { AVATAR } from './ui.js';

export default function signinScreen() {
  const err = h('span', { class: 'err', role: 'alert' });
  const btn = h('button', { class: 'btn cta', onclick: async () => {
    err.textContent = ''; btn.disabled = true;
    try { await signIn(); } catch (e) { err.textContent = 'Sign-in did not work. Try again.'; console.warn(e); }
    btn.disabled = false;
  } }, 'Continue with Google');
  const root = h('main', { class: 'screen center' },
    h('img', { class: 'avatar', src: AVATAR, alt: 'Rahul' }),
    h('h1', {}, 'PTE with Rahul'),
    h('span', { class: 'muted te' }, 'నీ 59 కోసం నేను ఇక్కడే ఉన్నా.'),
    h('span', { class: 'muted', style: 'font-size:13px' }, "I'm here for your 59."),
    btn, err);
  return root;
}
