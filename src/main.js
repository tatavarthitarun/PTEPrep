import './styles/app.css';
import { route, start, go, render, here, setGuard } from './lib/router.js';
import { onUser, finishRedirect } from './lib/firebase.js';
import { refreshPushToken } from './lib/push.js';
import { hydrateFromCache, syncFromCloud, getState, lastUid } from './lib/store.js';
import { currentLesson } from './lib/progress.js';
import { getWeeks } from './lib/content.js';
import signin from './screens/signin.js';
import welcome from './screens/welcome.js';
import home from './screens/home.js';
import lesson from './screens/lesson.js';
import practice from './screens/practice.js';
import result from './screens/result.js';
import learn from './screens/learn.js';
import me from './screens/me.js';
import arjun from './screens/arjun.js';
import chat from './screens/chat.js';
import warmup from './screens/warmup.js';
import coach from './screens/coach.js';
import denied from './screens/denied.js';
import mock, { mockRunner } from './screens/mock.js';
import { setAiAllowed } from './lib/ai.js';
import { isAllowedEmail } from './lib/allow.js';
import { db } from './lib/firebase.js';
import { doc, getDoc } from 'firebase/firestore';

const app = document.getElementById('app');

route('/welcome', welcome);
route('/home', home);
route('/lesson/:id', lesson);
route('/practice/:lessonId', practice);
route('/result/:lessonId', result);
route('/learn', learn);
route('/me', me);
route('/arjun', arjun);
route('/chat', chat);
route('/warmup', warmup);
route('/coach', coach);
route('/mock', mock);
route('/mock/:id', mockRunner);
// "Chat" tab: study chat for the current lesson
route('/practice', () => {
  const cur = currentLesson(getWeeks(), getState().derived.best);
  go(cur ? `/practice/${cur.lesson.id}` : '/home');
  return document.createDocumentFragment();
});

let signedIn = false;
setGuard(() => signedIn);
const entry = () => (localStorage.getItem('pte.welcomed') ? '/home' : '/welcome');

const allowKey = (uid) => `pte.allowed.${uid}`;

/** Invite allowlist (Firestore config/app.allowedEmails). Offline or unreachable: trust the last known answer. */
async function checkAllowed(user) {
  try {
    const snap = await getDoc(doc(db, 'config', 'app'));
    const ok = isAllowedEmail(user.email, snap.data()?.allowedEmails);
    if (ok) localStorage.setItem(allowKey(user.uid), '1'); else localStorage.removeItem(allowKey(user.uid));
    return ok;
  } catch (e) {
    console.warn('allowlist check failed', e);
    return localStorage.getItem(allowKey(user.uid)) === '1';
  }
}

async function boot() {
  finishRedirect();
  // Open instantly from the local cache while Firebase restores the session.
  const cached = lastUid();
  if (cached) {
    setAiAllowed(localStorage.getItem(allowKey(cached)) === '1');
    hydrateFromCache(cached); signedIn = true; if (!location.hash) location.hash = '#' + entry(); start(app, entry());
  }
  onUser(async (user) => {
    if (!user) {
      signedIn = false;
      setAiAllowed(false);
      app.replaceChildren(signin());
      return;
    }
    // Not on the invite list: no data sync, no push, and no AI calls at all.
    if (!(await checkAllowed(user))) {
      signedIn = false;
      setAiAllowed(false);
      app.replaceChildren(denied());
      return;
    }
    setAiAllowed(true);
    const first = !signedIn;
    if (user.uid !== cached || first) hydrateFromCache(user.uid);
    signedIn = true;
    if (first) { if (!location.hash) location.hash = '#' + entry(); start(app, entry()); }
    await syncFromCloud(user);
    refreshPushToken();
    if (!['/lesson', '/practice', '/chat', '/warmup', '/mock/'].some((p) => here().startsWith(p))) render(app, entry()); // refresh tab screens with cloud data
  });
}

boot();
if ('serviceWorker' in navigator && import.meta.env.PROD) addEventListener('load', () => navigator.serviceWorker.register('/sw.js'));
