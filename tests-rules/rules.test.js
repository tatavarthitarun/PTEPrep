// Firestore security rules tests. Run with: npm run test:rules (starts the Firestore emulator).
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, setDoc, collection } from 'firebase/firestore';

let env;
const COACH = 'coach1', LEARNER = 'learner1', STRANGER = 'stranger1', EXCOACH = 'excoach1';
const as = (uid, email) => env.authenticatedContext(uid, { email, email_verified: true }).firestore();

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-pteprep-rules',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'config/app'), {
      allowedEmails: ['coach@example.com', 'learner@example.com', 'excoach@example.com'],
      coachUids: [COACH, STRANGER], // STRANGER is a coach uid but NOT invited
    });
    await setDoc(doc(db, `users/${LEARNER}`), { name: 'L' });
    await setDoc(doc(db, `users/${LEARNER}/attempts/a1`), { ts: 1, score: 50 });
    await setDoc(doc(db, `users/${LEARNER}/usage/2026-12-09`), { marks: 1 });
    await setDoc(doc(db, `users/${LEARNER}/chat/personal`), { messages: [] });
  });
});

describe('coach (invited + in coachUids)', () => {
  const db = () => as(COACH, 'coach@example.com');
  it('reads and lists learner profiles', async () => {
    await assertSucceeds(getDoc(doc(db(), `users/${LEARNER}`)));
    await assertSucceeds(getDocs(collection(db(), 'users')));
  });
  it('reads attempts and usage', async () => {
    await assertSucceeds(getDocs(collection(db(), `users/${LEARNER}/attempts`)));
    await assertSucceeds(getDocs(collection(db(), `users/${LEARNER}/usage`)));
  });
  it('cannot read the learner chat', async () => {
    await assertFails(getDoc(doc(db(), `users/${LEARNER}/chat/personal`)));
    await assertFails(getDocs(collection(db(), `users/${LEARNER}/chat`)));
  });
  it('cannot write anything of the learner', async () => {
    await assertFails(setDoc(doc(db(), `users/${LEARNER}`), { name: 'X' }));
    await assertFails(setDoc(doc(db(), `users/${LEARNER}/attempts/a2`), { ts: 2 }));
    await assertFails(setDoc(doc(db(), `users/${LEARNER}/usage/2026-12-10`), { marks: 0 }));
  });
});

describe('non-coaches', () => {
  it('invited learner cannot read another user', async () => {
    const db = as(EXCOACH, 'excoach@example.com');
    await assertFails(getDoc(doc(db, `users/${LEARNER}`)));
    await assertFails(getDocs(collection(db, 'users')));
  });
  it('coach uid without an invited email is denied', async () => {
    const db = as(STRANGER, 'stranger@example.com');
    await assertFails(getDoc(doc(db, `users/${LEARNER}`)));
  });
  it('signed-out user is denied', async () => {
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), `users/${LEARNER}`)));
  });
});

describe('learner own tree unchanged', () => {
  const db = () => as(LEARNER, 'learner@example.com');
  it('reads and writes own profile, attempts and chat', async () => {
    await assertSucceeds(getDoc(doc(db(), `users/${LEARNER}/chat/personal`)));
    await assertSucceeds(setDoc(doc(db(), `users/${LEARNER}/attempts/a3`), { ts: 3 }));
    await assertSucceeds(setDoc(doc(db(), `users/${LEARNER}`), { name: 'L2' }, { merge: true }));
  });
});
