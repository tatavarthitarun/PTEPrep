// Coach view data. Read-only. Never touches the private study chat. Pure summary logic is unit-tested in tests/coach.test.js.
import { doc, getDoc, collection, getDocs, query, orderBy, limit } from 'firebase/firestore';
import { db } from './firebase.js';
import { deriveState, DEFAULT_TZ } from './progress.js';
import { coachSummary } from './coach-summary.js';

export { coachSummary };

const coachKey = (uid) => `pte.coach.${uid}`;

/** Is this uid listed in config/app.coachUids? Offline: trust the last known answer, else fail closed. */
export async function isCoach(uid) {
  if (!uid) return false;
  try {
    const snap = await getDoc(doc(db, 'config', 'app'));
    const ok = Array.isArray(snap.data()?.coachUids) && snap.data().coachUids.includes(uid);
    if (ok) localStorage.setItem(coachKey(uid), '1'); else localStorage.removeItem(coachKey(uid));
    return ok;
  } catch (e) {
    console.warn('coach check failed', e);
    return localStorage.getItem(coachKey(uid)) === '1';
  }
}

/** Every other user profile: [{uid, profile}] */
export async function listLearners(myUid) {
  const snap = await getDocs(collection(db, 'users'));
  return snap.docs.filter((d) => d.id !== myUid).map((d) => ({ uid: d.id, profile: d.data() }));
}

/** Attempts + last 7 days of usage for one learner, with progress derived exactly like the learner's own Me screen. */
export async function loadLearner(uid, profile, weeks, nowMs = Date.now()) {
  const tz = profile?.tz || DEFAULT_TZ;
  const [a, u] = await Promise.all([
    getDocs(query(collection(db, 'users', uid, 'attempts'), orderBy('ts', 'desc'), limit(600))),
    getDocs(collection(db, 'users', uid, 'usage')),
  ]);
  const attempts = a.docs.map((d) => ({ ...d.data(), id: d.id })).sort((x, y) => x.ts - y.ts);
  const usage = {};
  u.forEach((d) => { usage[d.id] = d.data(); });
  const derived = deriveState(attempts, weeks, tz, nowMs);
  return { profile, attempts, derived, usage, summary: coachSummary({ profile, attempts, derived, usage, weeks, nowMs }) };
}
