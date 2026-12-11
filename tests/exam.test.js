import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { EXAM, createSilenceGate, examPrepSec, examMaxSec, examWriteSec, setBudgetSec, isExamMode, setExamMode, quizPreAudioWait } from '../src/lib/exam.js';
import { PREP_SEC, MAX_RECORD_SEC, WRITE_TIMER_SEC } from '../src/lib/limits.js';
import { isSpeakingTask } from '../src/lib/prompts.js';

/** Feed a gate every 100 ms. levels(t) gives the rms at time t. Returns [reason, atMs] of the first firing, or null. */
function run(gate, levels, untilMs) {
  for (let t = 0; t <= untilMs; t += 100) { const r = gate.feed(levels(t), t); if (r) return [r, t]; }
  return null;
}
const LOUD = 0.2, QUIET = 0.001;

describe('silence gate', () => {
  it('fires no_voice at 3 s when she never speaks', () => {
    expect(run(createSilenceGate(), () => QUIET, 10000)).toEqual(['no_voice', 3000]);
  });
  it('fires silence 3 s after the last voice', () => {
    expect(run(createSilenceGate(), (t) => (t < 1500 ? LOUD : QUIET), 10000)).toEqual(['silence', 4400]);
  });
  it('does not fire on short pauses under 3 s', () => {
    // 2.5 s quiet gaps between 1 s bursts of voice
    const gate = createSilenceGate();
    expect(run(gate, (t) => (t % 3500 < 1000 ? LOUD : QUIET), 30000)).toBeNull();
  });
  it('never fires while speech continues', () => {
    expect(run(createSilenceGate(), () => LOUD, 120000)).toBeNull();
  });
  it('late first voice (2.9 s) avoids no_voice', () => {
    expect(run(createSilenceGate(), (t) => (t >= 2900 ? LOUD : QUIET), 5000)).toBeNull();
  });
  it('fires once, then stays quiet until reset', () => {
    const gate = createSilenceGate();
    run(gate, () => QUIET, 3000);
    expect(gate.feed(QUIET, 3100)).toBeNull();
    gate.reset();
    expect(run(gate, () => QUIET, 3000)).toEqual(['no_voice', 3000]);
  });
  it('honours custom windows and threshold', () => {
    expect(run(createSilenceGate({ noVoiceMs: 1000, threshold: 0.5 }), () => 0.4, 5000)).toEqual(['no_voice', 1000]);
  });
});

describe('exam config', () => {
  const taskTypes = new Set();
  for (const f of readdirSync(new URL('../content/weeks', import.meta.url))) {
    const w = JSON.parse(readFileSync(new URL(`../content/weeks/${f}`, import.meta.url), 'utf8'));
    for (const l of w.lessons || []) {
      if (l.taskType) taskTypes.add(l.taskType);
      for (const p of l.practice || []) taskTypes.add(p.taskType || l.taskType);
    }
  }
  const WRITING = ['summarize_written_text', 'write_essay', 'summarize_spoken_text', 'write_from_dictation'];
  const used = [...taskTypes].filter((t) => isSpeakingTask(t) || WRITING.includes(t));

  it('content actually uses speaking and writing task types', () => { expect(used.length).toBeGreaterThanOrEqual(10); });
  it('covers every speaking and writing task type in content/', () => {
    for (const t of used) expect(EXAM[t], t).toBeTruthy();
  });
  it('official timings', () => {
    expect(examPrepSec('read_aloud', true)).toBe(35);
    expect(examPrepSec('describe_image', true)).toBe(25);
    expect(examPrepSec('retell_lecture', true)).toBe(10);
    expect(examPrepSec('repeat_sentence', true)).toBe(0);
    expect(examMaxSec('repeat_sentence', true)).toBe(15);
    expect(examMaxSec('answer_short_question', true)).toBe(10);
    expect(examMaxSec('summarize_group_discussion', true)).toBe(120);
    expect(examWriteSec('summarize_written_text', true)).toBe(600);
    expect(examWriteSec('write_essay', true)).toBe(1200);
    expect(examWriteSec('summarize_spoken_text', true)).toBe(600);
    expect(examWriteSec('write_from_dictation', true)).toBe(0);
  });
  it('audio plays once for the official tasks', () => {
    for (const t of ['repeat_sentence', 'retell_lecture', 'respond_to_situation', 'summarize_group_discussion', 'answer_short_question', 'summarize_spoken_text']) expect(EXAM[t].audioOnce, t).toBe(true);
    expect(EXAM.read_aloud.audioOnce).toBe(false);
  });
  it('exam max never exceeds the existing recording limit', () => {
    for (const t of Object.keys(MAX_RECORD_SEC)) if (EXAM[t] && t !== 'chat') expect(EXAM[t].max).toBeLessThanOrEqual(MAX_RECORD_SEC[t]);
  });
  it('quiz clip waits: MCQ single 5, fill blanks 7, others 0', () => {
    expect([quizPreAudioWait('mcq'), quizPreAudioWait('fill'), quizPreAudioWait('order')]).toEqual([5, 7, 0]);
  });
});

describe('set budget', () => {
  it('reading is 90 s per item', () => { expect(setBudgetSec(Array(5).fill({ skill: 'reading' }))).toBe(450); });
  it('listening is 60 s + clip, or 90 s when the clip length is unknown', () => {
    expect(setBudgetSec([{ skill: 'listening', clipSec: 40 }])).toBe(100);
    expect(setBudgetSec([{ skill: 'listening' }])).toBe(90);
    expect(setBudgetSec([{ skill: 'listening', clipSec: 30 }, { skill: 'listening' }])).toBe(180);
  });
  it('other skills and empty sets add nothing', () => {
    expect(setBudgetSec([])).toBe(0);
    expect(setBudgetSec([{ skill: 'grammar' }])).toBe(0);
  });
});

describe('exam mode off keeps today\'s behaviour', () => {
  it('prep, max and write timers equal limits.js', () => {
    for (const t of Object.keys(MAX_RECORD_SEC)) {
      expect(examPrepSec(t, false), t).toBe(PREP_SEC[t] ?? 0);
      expect(examMaxSec(t, false), t).toBe(MAX_RECORD_SEC[t]);
    }
    for (const t of Object.keys(WRITE_TIMER_SEC)) expect(examWriteSec(t, false)).toBe(WRITE_TIMER_SEC[t]);
  });
});

describe('exam flag storage', () => {
  beforeEach(() => {
    const m = new Map();
    globalThis.localStorage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  });
  it('defaults off, toggles, and follows the stored flag', () => {
    expect(isExamMode()).toBe(false);
    setExamMode(true);
    expect(isExamMode()).toBe(true);
    expect(examPrepSec('read_aloud')).toBe(35);
    setExamMode(false);
    expect(isExamMode()).toBe(false);
    expect(examPrepSec('read_aloud')).toBe(0);
  });
});
