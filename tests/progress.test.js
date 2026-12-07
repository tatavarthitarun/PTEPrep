import { describe, it, expect } from 'vitest';
import {
  localDate, addDays, streak, recentDays, recordSkill, skillScore, clampScore, isCleared, lessonUnlocked, weekUnlocked, weekStatus,
  currentLesson, readiness, todayPlan, chatGate, deriveState, flattenLessons, warmupItems, activitySummary,
} from '../src/lib/progress.js';

const L = (id) => ({ id });
const weeks = [
  { week: 1, unlockAt: 0.7, lessons: [L('a'), L('b')] },
  { week: 2, unlockAt: 0.7, lessons: [L('c')] },
];

describe('dates and streak', () => {
  it('uses the learner timezone, not UTC', () => {
    const ms = Date.UTC(2026, 11, 7, 23, 30); // 23:30 UTC
    expect(localDate(ms, 'Europe/London')).toBe('2026-12-07');
    expect(localDate(ms, 'Asia/Kolkata')).toBe('2026-12-08'); // already past midnight in India
  });
  it('handles DST in London', () => {
    expect(localDate(Date.UTC(2026, 6, 1, 23, 30), 'Europe/London')).toBe('2026-07-02'); // BST = UTC+1
  });
  it('adds days across month ends', () => { expect(addDays('2026-12-31', 1)).toBe('2027-01-01'); expect(addDays('2026-03-01', -1)).toBe('2026-02-28'); });
  it('counts consecutive days ending today', () => {
    expect(streak(['2026-12-05', '2026-12-06', '2026-12-07'], '2026-12-07')).toEqual({ count: 3, doneToday: true });
  });
  it('keeps the streak alive until a full day is missed', () => {
    expect(streak(['2026-12-05', '2026-12-06'], '2026-12-07')).toEqual({ count: 2, doneToday: false });
    expect(streak(['2026-12-04', '2026-12-05'], '2026-12-07')).toEqual({ count: 0, doneToday: false });
  });
  it('a gap resets the count', () => { expect(streak(['2026-12-03', '2026-12-06', '2026-12-07'], '2026-12-07').count).toBe(2); });
  it('is zero with no activity', () => { expect(streak([], '2026-12-07').count).toBe(0); });
  it('builds the 28-day grid oldest first', () => {
    const g = recentDays(['2026-12-07', '2026-11-10'], '2026-12-07');
    expect(g).toHaveLength(28);
    expect(g[0]).toEqual({ date: '2026-11-10', on: true });
    expect(g[27]).toEqual({ date: '2026-12-07', on: true });
  });
});

describe('skill scores', () => {
  it('clamps to 10-90', () => { expect(clampScore(3)).toBe(10); expect(clampScore(120)).toBe(90); expect(clampScore(NaN)).toBe(10); });
  it('rolling best of the last 5 attempts', () => {
    let l = [];
    for (const s of [80, 40, 41, 42, 43]) l = recordSkill(l, s);
    expect(skillScore(l)).toBe(80);
    l = recordSkill(l, 44); // 80 falls out of the window
    expect(l).toHaveLength(5);
    expect(skillScore(l)).toBe(44);
  });
  it('is null with no attempts and clamps stored values', () => { expect(skillScore([])).toBeNull(); expect(skillScore([95])).toBe(90); });
});

describe('unlocking', () => {
  it('70% clears a lesson, 69% does not', () => { expect(isCleared(0.7)).toBe(true); expect(isCleared(0.69)).toBe(false); });
  it('first lesson open, next opens only after the previous is cleared at 70%', () => {
    expect(lessonUnlocked(weeks, {}, 'a')).toBe(true);
    expect(lessonUnlocked(weeks, {}, 'b')).toBe(false);
    expect(lessonUnlocked(weeks, { a: 0.6 }, 'b')).toBe(false);
    expect(lessonUnlocked(weeks, { a: 0.7 }, 'b')).toBe(true);
    expect(lessonUnlocked(weeks, { a: 0.7 }, 'zzz')).toBe(false);
  });
  it('a week unlocks when every lesson of the previous week is cleared', () => {
    expect(weekUnlocked(weeks, { a: 1 }, 2)).toBe(false);
    expect(weekUnlocked(weeks, { a: 0.8, b: 0.7 }, 2)).toBe(true);
    expect(weekUnlocked(weeks, {}, 1)).toBe(true);
  });
  it('week status done/now/locked, missing weeks locked', () => {
    expect(weekStatus(weeks, {}, 1)).toBe('now');
    expect(weekStatus(weeks, {}, 2)).toBe('locked');
    expect(weekStatus(weeks, { a: 1, b: 1 }, 1)).toBe('done');
    expect(weekStatus(weeks, { a: 1, b: 1 }, 2)).toBe('now');
    expect(weekStatus(weeks, {}, 5)).toBe('locked');
  });
  it('currentLesson is the first uncleared one', () => {
    expect(currentLesson(weeks, {}).lesson.id).toBe('a');
    expect(currentLesson(weeks, { a: 1 }).lesson.id).toBe('b');
    expect(currentLesson(weeks, { a: 1, b: 1, c: 1 })).toBeNull();
    expect(flattenLessons(weeks).map((x) => x.lesson.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('readiness', () => {
  const all = (n) => ({ scores: { speaking: n, writing: n, reading: n, listening: n } });
  it('needs two separate mocks with all four skills at 65+', () => {
    expect(readiness({}, [all(70)]).ready).toBe(false);
    expect(readiness({}, [all(70), all(65)]).ready).toBe(true);
    expect(readiness({}, [all(70), { scores: { speaking: 90, writing: 90, reading: 90, listening: 64 } }]).ready).toBe(false);
  });
  it('percent is the mean of min(score,65)/65', () => {
    expect(readiness({ speaking: 65, writing: 65, reading: 65, listening: 65 }).percent).toBe(100);
    expect(readiness({ speaking: 90, writing: 32.5, reading: 0, listening: null }).percent).toBe(38); // (1 + .5 + 0 + 0)/4
    expect(readiness({}).percent).toBe(0);
  });
});

describe('plan and gate', () => {
  it('plan is 30 minutes in four steps', () => {
    const p = todayPlan({});
    expect(p.steps.map((s) => s.key)).toEqual(['warmup', 'lesson', 'practice', 'quiz']);
    expect(p.minLeft).toBe(30);
    expect(p.next.key).toBe('warmup');
  });
  it('tracks the next step as steps complete', () => {
    const p = todayPlan({ warmup: true, lesson: true });
    expect(p.next.key).toBe('practice'); expect(p.index).toBe(3); expect(p.minLeft).toBe(17);
    expect(todayPlan({ warmup: true, lesson: true, practice: true, quiz: true }).next).toBeNull();
  });
  it('personal chat opens at 3 practice items today', () => {
    expect(chatGate(2)).toEqual({ open: false, n: 2, need: 3 });
    expect(chatGate(3).open).toBe(true);
    expect(chatGate(7).n).toBe(3);
  });
});

describe('deriveState', () => {
  const now = Date.UTC(2026, 11, 7, 12, 0);
  const at = (d, kind, extra = {}) => ({ id: `${d}-${kind}-${Math.random()}`, kind, ts: Date.UTC(2026, 11, d, 10), ...extra });
  it('builds streak, scores, gate and cleared lessons from the log', () => {
    const attempts = [
      at(6, 'practice', { skill: 'speaking', score: 50 }),
      at(7, 'practice', { skill: 'speaking', score: 61, audio: true }),
      at(7, 'practice', { skill: 'speaking', score: 55, audio: true }),
      at(7, 'practice', { skill: 'writing', score: 48 }),
      at(7, 'quiz', { lessonId: 'a', pct: 0.8 }),
    ];
    const s = deriveState(attempts, weeks, 'Europe/London', now);
    expect(s.streak).toEqual({ count: 2, doneToday: true });
    expect(s.scores.speaking).toBe(61);
    expect(s.scores.writing).toBe(48);
    expect(s.scores.reading).toBeNull();
    expect(s.practiceToday).toBe(3);
    expect(s.gate.open).toBe(true);
    expect(s.best.a).toBe(0.8);
    expect(s.skillsToday.has('speaking')).toBe(true);
    expect(s.voiceNotes).toBe(2);
    expect(s.plan.next).toBeNull(); // quiz + 3 practice done
  });
  it('diagnostic attempts feed skills but not the chat gate', () => {
    const s = deriveState([at(7, 'diagnostic', { skill: 'speaking', score: 48 }), at(7, 'diagnostic', { skill: 'speaking', score: 52 })], weeks, 'Europe/London', now);
    expect(s.diagnostic.speaking).toBe(50);
    expect(s.scores.speaking).toBe(52);
    expect(s.gate.open).toBe(false);
  });
  it('is empty and safe with no attempts', () => {
    const s = deriveState([], weeks, 'Europe/London', now);
    expect(s.streak.count).toBe(0);
    expect(s.diagnostic).toBeNull();
    expect(s.readiness.percent).toBe(0);
  });
});

describe('grammar warm-up', () => {
  const q = (id) => ({ id, type: 'mcq', q: { te: 't', en: 'e' }, options: ['a', 'b'], answer: 0 });
  const w = [{ week: 1, lessons: [{ id: 'g1', quiz: Array.from({ length: 12 }, (_, i) => q(`q${i}`)) }] }];
  it('gives 5 questions a day, a different set the next day, wrapping through the pool', () => {
    const d1 = warmupItems(w, '2026-12-07'), d2 = warmupItems(w, '2026-12-08');
    expect(d1).toHaveLength(5); expect(d1[0].skill).toBe('grammar');
    expect(d1.map((x) => x.id)).not.toEqual(d2.map((x) => x.id));
    expect(warmupItems(w, '2026-12-07').map((x) => x.id)).toEqual(d1.map((x) => x.id)); // deterministic
    const seen = new Set(Array.from({ length: 12 }, (_, i) => warmupItems(w, `2026-12-${String(i + 1).padStart(2, '0')}`).map((x) => x.id)).flat());
    expect(seen.size).toBe(12);
  });
  it('is empty without week 1 quiz items', () => { expect(warmupItems([], '2026-12-07')).toEqual([]); expect(warmupItems([{ week: 2, lessons: [] }], '2026-12-07')).toEqual([]); });
  it('warm-up step is done only after a warmup attempt (when there is something to ask)', () => {
    const now = Date.UTC(2026, 11, 7, 12, 0);
    const lesson = { id: 'a', quiz: [q('x')] };
    const wk = [{ week: 1, lessons: [lesson] }];
    const open = { id: '1', kind: 'open', ts: Date.UTC(2026, 11, 7, 10) };
    expect(deriveState([open], wk, 'Europe/London', now).plan.next.key).toBe('warmup');
    const withWarm = deriveState([open, { id: '2', kind: 'warmup', skill: 'grammar', pct: 1, ts: Date.UTC(2026, 11, 7, 11) }], wk, 'Europe/London', now);
    expect(withWarm.plan.steps[0].done).toBe(true);
  });
  it('builds the compact activity summary', () => {
    const now = Date.UTC(2026, 11, 7, 12, 0);
    const wk = [{ week: 1, lessons: [{ id: 'a', title: { en: 'Articles' } }] }];
    const derived = deriveState([{ id: '1', kind: 'practice', skill: 'speaking', score: 50, ts: Date.UTC(2026, 11, 7, 10) }], wk, 'Europe/London', now);
    expect(activitySummary({ derived, weeks: wk, studyHours: [20], todayDoneDate: null })).toEqual({ lastActiveDate: '2026-12-07', streak: 1, nextLessonTitle: 'Articles', studyHours: [20], todayDoneDate: null });
  });
});
