import { h } from '../lib/dom.js';
import { pushStatus, enablePush } from '../lib/push.js';

const NOTE = {
  unsupported: 'This browser cannot get reminders. Install the app to your home screen and try again.',
  unconfigured: 'Reminders not set up yet. Arjun will switch them on soon.',
  denied: 'Notifications are blocked. Allow them for this app in your phone settings.',
  granted: 'Done. Arjun will message you. అతను నిన్ను వదలడు.',
  error: 'That did not work. Try again in a minute.',
  'signed-out': 'Sign in first, then try again.',
};

/** "Let Arjun message you" card. Renders nothing once reminders are on or when the browser can't do them. */
export function pushCard() {
  const note = h('p', { class: 'muted', style: 'font-size:13px;margin:6px 0 0' }, '');
  const btn = h('button', { class: 'btn ghost', type: 'button' }, 'Let Arjun message you');
  const box = h('div', { class: 'push-card', hidden: true }, btn, note);
  pushStatus().then((s) => { if (s !== 'granted' && s !== 'unsupported') box.hidden = false; });
  btn.onclick = async () => {
    btn.disabled = true;
    const r = await enablePush();
    btn.disabled = false;
    note.textContent = NOTE[r.ok ? 'granted' : r.reason] || NOTE.error;
    if (r.ok) btn.hidden = true;
  };
  return box;
}
