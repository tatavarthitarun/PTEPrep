import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { coachSummary } from '../src/lib/coach-summary.js';
import { deriveState } from '../src/lib/progress.js';

const weeks = [{ week: 1, unlockAt: 0.7, lessons: [{ id: 'a', title: { en: 'Lesson A' } }, { id: 'b', title: { en: 'Lesson B' } }] }];
const NOW = Date.UTC(2026, 11, 9, 12, 0);
const DAY = 86400000;
const sum = (attempts, extra = {}) => {
  const profile = extra.profile ?? { name: 'X', tz: 'Europe/London' };
  return coachSummary({ profile, attempts, derived: deriveState(attempts, weeks, profile.tz, NOW), usage: extra.usage ?? {}, weeks, nowMs: NOW });
};

describe('coachSummary', () => {
  it('handles an empty learner', () => {
    const s = sum([]);
    expect(s.lastActive).toBeNull();
    expect(s.streak).toBe(0);
    expect(s.scores).toEqual({ speaking: null, writing: null, reading: null, listening: null });
    expect(s.days).toHaveLength(28);
    expect(s.recent).toEqual([]);
    expect(s.cleared).toBe(0);
    expect(s.current).toEqual({ week: 1, lessonId: 'a', title: 'Lesson A' });
    expect(s.aiUsage).toEqual({ marks: 0, chats: 0 });
  });

  it('summarises an active learner', () => {
    const attempts = [
      { id: '1', kind: 'quiz', lessonId: 'a', pct: 0.8, ts: NOW - DAY },
      { id: '2', kind: 'practice', skill: 'speaking', taskType: 'read-aloud', score: 62, ts: NOW - 1000 },
      { id: '3', kind: 'diagnostic', skill: 'writing', score: 50, ts: NOW - 2 * DAY },
    ];
    const s = sum(attempts, { usage: { '2026-12-09': { marks: 3, chats: 2 }, '2026-12-05': { marks: 1 }, '2026-11-01': { marks: 99 } } });
    expect(s.lastActive).toBe('2026-12-09');
    expect(s.streak).toBe(3);
    expect(s.scores.speaking).toBe(62);
    expect(s.cleared).toBe(1);
    expect(s.current.lessonId).toBe('b');
    expect(s.diagnostic).toEqual({ writing: 50 });
    expect(s.aiUsage).toEqual({ marks: 4, chats: 2 });
    expect(s.recent[0]).toMatchObject({ kind: 'practice', label: 'read-aloud', score: 62 });
    expect(s.recent.find((r) => r.kind === 'quiz').pct).toBe(80);
    expect(s.recent[0]).toMatchObject({ exam: false, micClosed: null });
  });

  it('flags exam-mode attempts and mic closures', () => {
    const s = sum([
      { id: '1', kind: 'practice', skill: 'speaking', taskType: 'read_aloud', score: 10, examMode: true, micClosed: 'no_voice', ts: NOW - 1000 },
      { id: '2', kind: 'practice', skill: 'speaking', taskType: 'read_aloud', score: 55, examMode: true, micClosed: 'silence', ts: NOW - 2000 },
      { id: '3', kind: 'quiz', lessonId: 'a', pct: 0.5, examMode: true, ts: NOW - 3000 },
      { id: '4', kind: 'practice', skill: 'speaking', taskType: 'read_aloud', score: 60, ts: NOW - 4000 },
    ]);
    expect(s.recent.map((r) => [r.exam, r.micClosed])).toEqual([[true, 'no_voice'], [true, 'silence'], [true, null], [false, null]]);
  });

  it('lists the 10 newest attempts, newest first', () => {
    const attempts = Array.from({ length: 15 }, (_, i) => ({ id: String(i), kind: 'warmup', ts: NOW - (15 - i) * 1000 }));
    const s = sum(attempts.reverse());
    expect(s.recent).toHaveLength(10);
    expect(s.recent[0].kind).toBe('warmup');
  });

  it('reports lastActive from the latest attempt', () => {
    expect(sum([{ id: '1', kind: 'lesson', ts: NOW - 3 * DAY }, { id: '2', kind: 'lesson', ts: NOW - 5 * DAY }]).lastActive).toBe('2026-12-06');
  });

  it('diagnostic missing gives null', () => {
    const s = sum([{ id: '1', kind: 'lesson', ts: NOW }]);
    expect(s.diagnostic).toBeNull();
    expect(s.diagnosticAt).toBeNull();
  });
});

describe('coach.js privacy', () => {
  it('never references the chat collection', () => {
    const src = readFileSync(new URL('../src/lib/coach.js', import.meta.url), 'utf8');
    expect(src).not.toMatch(/['"`]chat['"`]/);
  });

  it('lists mock test estimates, newest first', () => {
    const attempts = [
      { id: 'a', kind: 'mock', mockId: 'mock-01', ts: Date.UTC(2026, 11, 1, 10), scores: { speaking: 60, writing: 55, reading: 62, listening: 58 } },
      { id: 'b', kind: 'mock', mockId: 'mock-02', ts: Date.UTC(2026, 11, 8, 10), scores: { speaking: 66, writing: 64, reading: 70, listening: null } },
    ];
    const s = coachSummary({ profile: {}, attempts, weeks: [], nowMs: Date.UTC(2026, 11, 9) });
    expect(s.mocks.map((m) => m.mockId)).toEqual(['mock-02', 'mock-01']);
    expect(s.mocks[0].scores).toEqual({ speaking: 66, writing: 64, reading: 70, listening: null });
  });
});
