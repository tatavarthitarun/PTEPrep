// Pure progress logic. No DOM, no Firebase. Unit-tested in tests/progress.test.js.
export const PASS = 59;          // real exam target
export const SAFE = 65;          // app readiness buffer over the official 59 (B2). NOT an official requirement.
export const UNLOCK_AT = 0.7;    // quiz share needed to clear a lesson
export const GATE_N = 3;         // practice items needed today to open personal chat
export const DEFAULT_TZ = 'Europe/London';
export const SKILLS4 = ['speaking', 'writing', 'reading', 'listening'];
export const MIN_SCORE = 10;
export const MAX_SCORE = 90;
const KEEP = 5;

export const clampScore = (n) => Math.max(MIN_SCORE, Math.min(MAX_SCORE, Math.round(Number(n) || MIN_SCORE)));

/* ---------- dates ---------- */

/** Learner-local calendar date (YYYY-MM-DD) for a timestamp in ms. */
export function localDate(ms, tz = DEFAULT_TZ) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
}

export function addDays(dateStr, n) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/**
 * Consecutive active days ending today. If today has no activity yet the streak is
 * still alive when yesterday was active (it only breaks after a fully missed day).
 */
export function streak(dates, today) {
  const set = new Set(dates);
  const doneToday = set.has(today);
  let cursor = doneToday ? today : addDays(today, -1);
  let count = 0;
  while (set.has(cursor)) { count++; cursor = addDays(cursor, -1); }
  return { count, doneToday };
}

/** Last n days, oldest first: [{date, on}] */
export function recentDays(dates, today, n = 28) {
  const set = new Set(dates);
  return Array.from({ length: n }, (_, i) => { const date = addDays(today, i - (n - 1)); return { date, on: set.has(date) }; });
}

/* ---------- skill scores ---------- */

/** Append an attempt score, keeping only the last 5. */
export function recordSkill(list = [], score) {
  return [...list, clampScore(score)].slice(-KEEP);
}

/** Rolling best of the last 5 attempts, clamped 10-90. null when no attempts. */
export function skillScore(list = []) {
  if (!list.length) return null;
  return clampScore(Math.max(...list.slice(-KEEP)));
}

/* ---------- lessons & weeks ---------- */

export const isCleared = (pct, unlockAt = UNLOCK_AT) => pct >= unlockAt;

/* ---------- daily grammar warm-up ---------- */

export const WARMUP_N = 5;

/**
 * Spaced revisit of the Week 1 grammar rules: five quiz questions a day, walking through the whole Week 1 quiz pool
 * so every rule comes back every pool/5 days. Deterministic per date. [] when Week 1 has no quiz items.
 */
export function warmupItems(weeks, dateStr, n = WARMUP_N) {
  const w1 = (weeks || []).find((w) => w.week === 1);
  const pool = (w1?.lessons ?? []).flatMap((l) => (l.quiz ?? []).map((q) => ({ ...q, skill: 'grammar' })));
  if (!pool.length) return [];
  const day = Math.floor(Date.parse(dateStr) / 86400000);
  const count = Math.min(n, pool.length);
  return Array.from({ length: count }, (_, i) => pool[(((day * n) + i) % pool.length + pool.length) % pool.length]);
}

/** Compact summary the client writes to users/{uid}.activity so reminders never scan attempts. */
export function activitySummary({ derived, weeks, studyHours = [], todayDoneDate = null }) {
  const cur = currentLesson(weeks, derived.best);
  return {
    lastActiveDate: derived.lastActiveDate ?? null,
    streak: derived.streak.count,
    nextLessonTitle: cur?.lesson.title?.en ?? '',
    studyHours: (studyHours || []).slice(-14),
    todayDoneDate: todayDoneDate ?? null,
  };
}

/** Flat ordered list [{lesson, week}] */
export function flattenLessons(weeks) {
  return [...weeks].sort((a, b) => a.week - b.week).flatMap((w) => w.lessons.map((lesson) => ({ lesson, week: w })));
}

/** best: {lessonId: best quiz fraction 0..1} */
export function lessonCleared(weeks, best, lessonId) {
  const hit = flattenLessons(weeks).find((x) => x.lesson.id === lessonId);
  return !!hit && isCleared(best[lessonId] ?? 0, hit.week.unlockAt ?? UNLOCK_AT);
}

/** First lesson is open; every other lesson opens when the one before it is cleared. */
export function lessonUnlocked(weeks, best, lessonId) {
  const flat = flattenLessons(weeks);
  const i = flat.findIndex((x) => x.lesson.id === lessonId);
  if (i < 0) return false;
  return i === 0 || lessonCleared(weeks, best, flat[i - 1].lesson.id);
}

/** Next lesson the learner should do: first not-yet-cleared lesson, else null. */
export function currentLesson(weeks, best) {
  return flattenLessons(weeks).find((x) => !lessonCleared(weeks, best, x.lesson.id)) ?? null;
}

export function nextLesson(weeks, lessonId) {
  const flat = flattenLessons(weeks);
  const i = flat.findIndex((x) => x.lesson.id === lessonId);
  return i >= 0 && flat[i + 1] ? flat[i + 1] : null;
}

export function weekDone(weeks, best, weekNo) {
  const w = weeks.find((x) => x.week === weekNo);
  return !!w && w.lessons.every((l) => lessonCleared(weeks, best, l.id));
}

/** A week unlocks when every lesson of the week before it is cleared. */
export function weekUnlocked(weeks, best, weekNo) {
  if (weekNo <= 1) return true;
  const prev = weeks.find((x) => x.week === weekNo - 1);
  return !!prev && weekDone(weeks, best, weekNo - 1);
}

/** 'done' | 'now' | 'locked' for week numbers 1..10 (weeks without content are locked). */
export function weekStatus(weeks, best, weekNo) {
  if (!weeks.some((w) => w.week === weekNo)) return 'locked';
  if (weekDone(weeks, best, weekNo)) return 'done';
  return weekUnlocked(weeks, best, weekNo) ? 'now' : 'locked';
}

/* ---------- readiness ---------- */

/**
 * scores: {speaking, writing, reading, listening} current skill scores (null = none yet)
 * mocks: [{scores: {...}}] mock attempts.
 * ready = at least two separate mocks with all four skills >= 65.
 * percent = mean(min(score,65)/65) over four skills, 0-100.
 */
export function readiness(scores = {}, mocks = []) {
  const passed = mocks.filter((m) => SKILLS4.every((s) => (m.scores?.[s] ?? 0) >= SAFE)).length;
  const mean = SKILLS4.reduce((sum, s) => sum + Math.min(scores[s] ?? 0, SAFE) / SAFE, 0) / SKILLS4.length;
  return { ready: passed >= 2, mocksPassed: passed, percent: Math.round(mean * 100) };
}

/* ---------- today's 30 minutes & chat gate ---------- */

export const PLAN_STEPS = [
  { key: 'warmup', min: 5 },
  { key: 'lesson', min: 8 },
  { key: 'practice', min: 12 },
  { key: 'quiz', min: 5 },
];

/** done: {warmup, lesson, practice, quiz} booleans. Returns steps with done flag + the next step. */
export function todayPlan(done = {}) {
  const steps = PLAN_STEPS.map((s) => ({ ...s, done: !!done[s.key] }));
  const next = steps.find((s) => !s.done) ?? null;
  return { steps, next, index: next ? steps.indexOf(next) + 1 : steps.length, minLeft: steps.filter((s) => !s.done).reduce((a, s) => a + s.min, 0) };
}

export function chatGate(practiceToday) {
  return { open: practiceToday >= GATE_N, n: Math.min(practiceToday, GATE_N), need: GATE_N };
}

/* ---------- derive everything from the attempt log ---------- */

/**
 * attempt: {id, kind: 'open'|'lesson'|'warmup'|'practice'|'quiz'|'diagnostic'|'mock', ts, lessonId?, skill?, score?, pct?, scores?}
 */
export function deriveState(attempts, weeks, tz = DEFAULT_TZ, nowMs = Date.now()) {
  const today = localDate(nowMs, tz);
  const sorted = [...attempts].sort((a, b) => a.ts - b.ts);
  const dates = [...new Set(sorted.map((a) => localDate(a.ts, tz)))];
  const best = {};
  const skillLists = {};
  const mocks = [];
  const diagnostic = {};
  const todays = sorted.filter((a) => localDate(a.ts, tz) === today);
  for (const a of sorted) {
    if (a.kind === 'quiz' && a.lessonId) best[a.lessonId] = Math.max(best[a.lessonId] ?? 0, a.pct ?? 0);
    if (a.kind === 'mock' && a.scores) { mocks.push(a); for (const s of SKILLS4) if (a.scores[s] != null) skillLists[s] = recordSkill(skillLists[s], a.scores[s]); }
    if (['practice', 'diagnostic'].includes(a.kind) && a.skill && a.score != null) {
      skillLists[a.skill] = recordSkill(skillLists[a.skill], a.score);
      if (a.kind === 'diagnostic') (diagnostic[a.skill] ||= []).push(a.score);
    }
  }
  const scores = Object.fromEntries(SKILLS4.map((s) => [s, skillScore(skillLists[s])]));
  const diag = Object.fromEntries(Object.entries(diagnostic).map(([k, v]) => [k, clampScore(v.reduce((a, b) => a + b, 0) / v.length)]));
  const practiceToday = todays.filter((a) => a.kind === 'practice').length;
  const done = {
    // 5-minute grammar warm-up: done once a warm-up is logged today (nothing to ask when Week 1 has no quiz items).
    warmup: todays.some((a) => a.kind === 'warmup') || !warmupItems(weeks, today).length,
    lesson: todays.some((a) => ['lesson', 'practice', 'quiz'].includes(a.kind)),
    practice: practiceToday >= GATE_N,
    quiz: todays.some((a) => a.kind === 'quiz'),
  };
  return {
    today,
    streak: streak(dates, today),
    lastActiveDate: dates.at(-1) ?? null,
    days: recentDays(dates, today, 28),
    best,
    scores,
    diagnostic: Object.keys(diag).length ? diag : null,
    skillsToday: new Set(todays.filter((a) => a.skill).map((a) => a.skill)),
    practiceToday,
    gate: chatGate(practiceToday),
    plan: todayPlan(done),
    readiness: readiness(scores, mocks),
    voiceNotes: sorted.filter((a) => a.kind === 'practice' && a.audio).length,
    daysTotal: dates.length,
  };
}
