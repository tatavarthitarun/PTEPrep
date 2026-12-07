// App state: profile + attempt log + chat. localStorage cache first (instant open), Firestore for sync.
// Firestore layout: users/{uid} (name, tz, tone, diagnostic), users/{uid}/attempts/{autoId}, users/{uid}/chat/personal.
import { doc, getDoc, setDoc, collection, getDocs, query, orderBy, limit } from 'firebase/firestore';
import { db } from './firebase.js';
import { getWeeks } from './content.js';
import { deriveState, DEFAULT_TZ, localDate } from './progress.js';

const KEY = 'pte.state.v1';
const listeners = new Set();
let uid = null;
const state = { profile: { name: '', tz: DEFAULT_TZ, tone: 'dusk' }, attempts: [], chat: [], derived: null };

const readCache = (id) => { try { return JSON.parse(localStorage.getItem(`${KEY}.${id}`)) || {}; } catch { return {}; } };
const writeCache = () => {
  try { localStorage.setItem(`${KEY}.${uid}`, JSON.stringify({ profile: state.profile, attempts: state.attempts.slice(-600), chat: state.chat })); localStorage.setItem(`${KEY}.last`, uid); } catch { /* quota */ }
};

function recompute() {
  state.derived = deriveState(state.attempts, getWeeks(), state.profile.tz || DEFAULT_TZ);
  document.documentElement.dataset.tone = state.profile.tone === 'day' ? 'day' : 'dusk';
  listeners.forEach((fn) => fn(state));
}

export const getState = () => state;
export const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const lastUid = () => localStorage.getItem(`${KEY}.last`);
export const tzOf = () => state.profile.tz || DEFAULT_TZ;

/** Load cache synchronously so the first paint has data. */
export function hydrateFromCache(id) {
  uid = id;
  const c = readCache(id);
  Object.assign(state.profile, c.profile || {});
  state.attempts = c.attempts || [];
  state.chat = c.chat || [];
  recompute();
}

/** Then pull the cloud copy and merge. */
export async function syncFromCloud(user) {
  uid = user.uid;
  try {
    const [p, a, c] = await Promise.all([
      getDoc(doc(db, 'users', uid)),
      getDocs(query(collection(db, 'users', uid, 'attempts'), orderBy('ts', 'desc'), limit(600))),
      getDoc(doc(db, 'users', uid, 'chat', 'personal')),
    ]);
    if (p.exists()) Object.assign(state.profile, p.data());
    else {
      state.profile.name ||= (user.displayName || '').split(' ')[0] || '';
      state.profile.tz ||= Intl.DateTimeFormat().resolvedOptions().timeZone || DEFAULT_TZ;
      await setDoc(doc(db, 'users', uid), state.profile, { merge: true });
    }
    const byId = new Map(state.attempts.map((x) => [x.id, x]));
    a.forEach((d) => byId.set(d.id, { ...d.data(), id: d.id }));
    state.attempts = [...byId.values()].sort((x, y) => x.ts - y.ts);
    if (c.exists() && Array.isArray(c.data().messages) && c.data().messages.length >= state.chat.length) state.chat = c.data().messages;
    // push local-only attempts (made offline) up
    for (const x of state.attempts) if (x.local) pushAttempt(x);
  } catch (e) { console.warn('sync failed, using cache', e); }
  writeCache();
  recompute();
}

function pushAttempt(a) {
  const { local, ...clean } = a;
  setDoc(doc(db, 'users', uid, 'attempts', a.id), clean).then(() => { delete a.local; writeCache(); }).catch(() => { a.local = true; });
}

/** attempt: {kind, lessonId?, skill?, taskType?, score?, pct?, scores?, audio?} */
export function addAttempt(attempt) {
  const id = doc(collection(db, 'users', uid, 'attempts')).id; // client-side auto id
  const a = { ...attempt, id, ts: Date.now(), local: true };
  state.attempts.push(a);
  pushAttempt(a);
  writeCache();
  recompute();
  trackDay();
  return a;
}

/** When today's 30 min finishes, tell the reminder planner (stops nudges) and log the usual study hour. */
function trackDay() {
  const d = state.derived;
  if (!uid || d.plan.minLeft > 0 || state.profile.todayDoneDate === d.today) return;
  const tz = tzOf();
  const first = state.attempts.find((x) => localDate(x.ts, tz) === d.today);
  const hour = first ? Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).format(first.ts)) : null;
  const studyHours = hour == null ? state.profile.studyHours || [] : [...(state.profile.studyHours || []), hour].slice(-14);
  Object.assign(state.profile, { todayDoneDate: d.today, studyHours });
  setDoc(doc(db, 'users', uid), { todayDoneDate: d.today, studyHours }, { merge: true }).catch((e) => console.warn(e));
  writeCache();
}

export function updateProfile(patch) {
  Object.assign(state.profile, patch);
  setDoc(doc(db, 'users', uid), state.profile, { merge: true }).catch((e) => console.warn(e));
  writeCache();
  recompute();
}

/** messages: [{role:'user'|'arjun', text, ts}] keep last 30. */
export function saveChat(messages) {
  state.chat = messages.slice(-30).map(({ role, text, ts }) => ({ role, text: text || '(voice note)', ts }));
  setDoc(doc(db, 'users', uid, 'chat', 'personal'), { messages: state.chat, updatedAt: Date.now() }).catch((e) => console.warn(e));
  writeCache();
}

export function clearLocal() {
  state.attempts = []; state.chat = []; state.profile = { name: '', tz: DEFAULT_TZ, tone: 'dusk' }; uid = null; recompute();
}
