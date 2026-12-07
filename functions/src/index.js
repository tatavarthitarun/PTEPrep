// PTEPrep Cloud Functions (2nd gen, europe-west2). Deploy with `firebase deploy --only functions`.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions/v2';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { GoogleGenAI } from '@google/genai';
import { planReminder, daysMissed, shouldAlertCoach, localParts, DEFAULT_TZ } from './planner.js';
import { reminderPrompt, cleanMessage, fallbackMessage } from './messages.js';
import { MODEL_NAME } from './shared/model.js';
import { localDate, streak as calcStreak, currentLesson } from './shared/progress.js';

initializeApp();
const db = getFirestore();
const REGION = 'europe-west2';
const SLOT_ORDER = ['morning', 'midday', 'usual', 'late'];
const BAD_TOKEN = ['messaging/registration-token-not-registered', 'messaging/invalid-registration-token', 'messaging/invalid-argument'];

const weeksDir = join(dirname(fileURLToPath(import.meta.url)), 'shared', 'weeks');
const weeks = readdirSync(weeksDir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(weeksDir, f), 'utf8')));

/** Gemini on Vertex AI (global endpoint). Returns a cleaned line or null on any problem. */
async function aiMessage(ctx) {
  try {
    const ai = new GoogleGenAI({ vertexai: true, project: process.env.GCLOUD_PROJECT, location: 'global' });
    const { system, user } = reminderPrompt(ctx);
    const res = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: user,
      config: { systemInstruction: system, maxOutputTokens: 200, temperature: 0.9 },
    });
    return cleanMessage(res.text);
  } catch (e) {
    logger.warn('Gemini reminder failed, using fallback', e?.message);
    return null;
  }
}

/** Send a data-only push (public/sw.js shows it). Deletes tokens FCM says are dead. Returns success count. */
async function push(refs, { body, url }) {
  if (!refs.length) return 0;
  const res = await getMessaging().sendEachForMulticast({
    tokens: refs.map((r) => r.id),
    data: { title: 'Arjun sent you a message', body, url },
    webpush: { headers: { Urgency: 'high', TTL: '7200' } },
  });
  await Promise.all(res.responses.map((r, i) => (!r.success && BAD_TOKEN.includes(r.error?.code) ? refs[i].delete() : null)));
  return res.successCount;
}

async function coachDevices() {
  const cfg = await db.doc('config/app').get();
  const uids = cfg.data()?.coachUids ?? [];
  const refs = [];
  for (const uid of uids) {
    // coach tokens live under coaches/{uid}/devices; a coach who also enabled reminders as a user has users/{uid}/devices.
    for (const col of [`coaches/${uid}/devices`, `users/${uid}/devices`]) refs.push(...(await db.collection(col).get()).docs.map((d) => d.ref));
  }
  return refs;
}

async function processUser(uid, deviceRefs, nowMs, coachRefs) {
  const userSnap = await db.doc(`users/${uid}`).get();
  const u = userSnap.data() ?? {};
  const tz = u.tz || DEFAULT_TZ;
  const { date: today } = localParts(nowMs, tz);

  const attempts = (await db.collection(`users/${uid}/attempts`).orderBy('ts', 'desc').limit(300).get()).docs.map((d) => d.data());
  const dates = [...new Set(attempts.map((a) => localDate(a.ts, tz)))].sort();
  const last = dates.at(-1) ?? null;
  const missed = daysMissed(last, today);

  // Coach alert: once per streak break.
  if (shouldAlertCoach({ missed, lastActiveDate: last, alertedFor: u.alertedFor })) {
    await db.collection('alerts').add({ uid, name: u.name || '', daysMissed: missed, createdAt: FieldValue.serverTimestamp() });
    await db.doc(`users/${uid}`).set({ alertedFor: last }, { merge: true });
    logger.info('missed-days alert', { uid, missed });
    await push(coachRefs, { body: `${u.name || 'A learner'} has missed ${missed} days in a row.`, url: '#/home' });
  }

  const remRef = db.doc(`users/${uid}/reminders/${today}`);
  const sent = (await remRef.get()).data()?.sent ?? [];
  const plan = planReminder({ nowMs, tz, studyHours: u.studyHours, todayDoneDate: u.todayDoneDate, sent });
  if (!plan.send) return;

  const best = {};
  for (const a of attempts) if (a.kind === 'quiz' && a.lessonId) best[a.lessonId] = Math.max(best[a.lessonId] ?? 0, a.pct ?? 0);
  const cur = currentLesson(weeks, best);
  const streakCount = calcStreak(dates, today).count;
  const ctx = { slot: plan.slot, streak: streakCount, nextLesson: cur?.lesson.title.en ?? '', missed };
  const dayNumber = Math.floor(Date.parse(today) / 86400000);
  const body = (await aiMessage(ctx)) ?? fallbackMessage({ streak: streakCount, dayNumber, slotIndex: SLOT_ORDER.indexOf(plan.slot) });

  // Record first so a crash mid-send can never double-send.
  await remRef.set({ sent: FieldValue.arrayUnion(plan.slot), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  const ok = await push(deviceRefs, { body, url: '#/home' });
  logger.info('reminder', { uid, slot: plan.slot, delivered: ok });
}

export const reminderTick = onSchedule({ schedule: 'every 30 minutes', region: REGION, timeZone: 'Europe/London', timeoutSeconds: 300, memory: '512MiB' }, async () => {
  const nowMs = Date.now();
  const byUser = new Map();
  for (const d of (await db.collectionGroup('devices').get()).docs) {
    const parts = d.ref.path.split('/'); // users/{uid}/devices/{token}
    if (parts[0] !== 'users') continue;
    if (!byUser.has(parts[1])) byUser.set(parts[1], []);
    byUser.get(parts[1]).push(d.ref);
  }
  if (!byUser.size) return;
  const coachRefs = await coachDevices();
  for (const [uid, refs] of byUser) {
    try { await processUser(uid, refs, nowMs, coachRefs); } catch (e) { logger.error('reminder failed for user', { uid, err: e?.message }); }
  }
});
