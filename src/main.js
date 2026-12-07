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
// "Chat" tab: study chat for the current lesson
route('/practice', () => {
  const cur = currentLesson(getWeeks(), getState().derived.best);
  go(cur ? `/practice/${cur.lesson.id}` : '/home');
  return document.createDocumentFragment();
});

let signedIn = false;
setGuard(() => signedIn);
const entry = () => (localStorage.getItem('pte.welcomed') ? '/home' : '/welcome');

async function boot() {
  finishRedirect();
  // Open instantly from the local cache while Firebase restores the session.
  const cached = lastUid();
  if (cached) { hydrateFromCache(cached); signedIn = true; if (!location.hash) location.hash = '#' + entry(); start(app, entry()); }
  onUser(async (user) => {
    if (!user) {
      signedIn = false;
      app.replaceChildren(signin());
      return;
    }
    const first = !signedIn;
    if (user.uid !== cached || first) hydrateFromCache(user.uid);
    signedIn = true;
    if (first) { if (!location.hash) location.hash = '#' + entry(); start(app, entry()); }
    await syncFromCloud(user);
    refreshPushToken();
    if (!['/lesson', '/practice', '/chat'].some((p) => here().startsWith(p))) render(app, entry()); // refresh tab screens with cloud data
  });
}

boot();
if ('serviceWorker' in navigator && import.meta.env.PROD) addEventListener('load', () => navigator.serviceWorker.register('/sw.js'));
