// Pure coach card summary. No Firebase, no DOM.
import { deriveState, currentLesson, flattenLessons, lessonCleared, localDate, addDays, DEFAULT_TZ, SKILLS4 } from './progress.js';

/** Pure: everything the coach card shows. */
export function coachSummary({ profile = {}, attempts = [], derived, usage = {}, weeks = [], nowMs = Date.now() }) {
  const tz = profile?.tz || DEFAULT_TZ;
  const d = derived || deriveState(attempts, weeks, tz, nowMs);
  const sorted = [...attempts].sort((a, b) => a.ts - b.ts);
  const flat = flattenLessons(weeks);
  const cur = currentLesson(weeks, d.best);
  const today = localDate(nowMs, tz);
  const aiUsage = { marks: 0, chats: 0 };
  for (let i = 0; i < 7; i++) {
    const u = usage[addDays(today, -i)];
    if (u) { aiUsage.marks += (Number(u.marks) || 0) + (Number(u.mockMarks) || 0); aiUsage.chats += Number(u.chats) || 0; }
  }
  return {
    name: profile?.name || '',
    lastActive: d.lastActiveDate ?? null,
    streak: d.streak.count,
    scores: Object.fromEntries(SKILLS4.map((s) => [s, d.scores[s] ?? null])),
    readiness: d.readiness,
    days: d.days,
    diagnostic: d.diagnostic ?? null,
    diagnosticAt: profile?.diagnosticAt ?? null,
    current: cur ? { week: cur.week.week, lessonId: cur.lesson.id, title: cur.lesson.title?.en ?? '' } : null,
    cleared: flat.filter((x) => lessonCleared(weeks, d.best, x.lesson.id)).length,
    totalLessons: flat.length,
    recent: sorted.slice(-10).reverse().map((a) => ({
      date: localDate(a.ts, tz), kind: a.kind, label: a.taskType || a.skill || a.lessonId || '',
      score: a.score ?? null, pct: a.pct != null ? Math.round(a.pct * 100) : null,
      exam: !!a.examMode, micClosed: a.micClosed ?? null,
    })),
    aiUsage,
    // full mock tests (ESTIMATES), newest first
    mocks: sorted.filter((a) => a.kind === 'mock').slice(-5).reverse().map((a) => ({ date: localDate(a.ts, tz), mockId: a.mockId ?? '', scores: Object.fromEntries(SKILLS4.map((k) => [k, a.scores?.[k] ?? null])) })),
  };
}
