import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  flattenMock, newRun, parseRun, startPartClock, partClockLeftSec, partClockExpired, startItemTimer, itemTimerLeftSec, skipExpired, nextIndex,
  isPartStart, resumePolicy, usesPartClock, seededShuffle, splitBlanks, responsesFromRun, itemTimerSec, runKey,
} from '../src/lib/mock-run.js';
import { AI_TASKS } from '../src/lib/mock-scoring.js';

const mock = JSON.parse(readFileSync('tests/fixtures/mock-mini.json', 'utf8'));
const flat = flattenMock(mock);
const T0 = 1_000_000_000_000;

describe('flatten and part boundaries', () => {
  it('keeps order, numbers items from 1, carries part and clock', () => {
    expect(flat).toHaveLength(23);
    expect(flat[0]).toMatchObject({ part: 1, n: 1 });
    expect(flat.at(-1)).toMatchObject({ part: 3, n: 23, clockSec: 1560 });
    expect(flat.filter((_, i) => isPartStart(flat, i)).map((f) => f.part)).toEqual([1, 2, 3]);
  });
  it('part clock applies to reading and to listening after Summarize Spoken Text only', () => {
    expect(usesPartClock(flat.find((f) => f.item.id === 'm-ra'))).toBe(false);
    expect(usesPartClock(flat.find((f) => f.item.id === 'm-rmm'))).toBe(true);
    expect(usesPartClock(flat.find((f) => f.item.id === 'm-sst'))).toBe(false);
    expect(usesPartClock(flat.find((f) => f.item.id === 'm-wfd'))).toBe(true);
  });
});

describe('deadline math (resume keeps counting)', () => {
  it('starts once and never restarts', () => {
    const run = newRun('mock-mini', T0);
    expect(partClockLeftSec(run, 2, T0)).toBeNull();
    expect(startPartClock(run, 2, 1740, T0)).toBe(T0 + 1_740_000);
    startPartClock(run, 2, 1740, T0 + 600_000); // a reload does not reset it
    expect(partClockLeftSec(run, 2, T0 + 600_000)).toBe(1140);
  });
  it('time passes while the page is closed', () => {
    const run = newRun('mock-mini', T0);
    startPartClock(run, 2, 1740, T0);
    const back = parseRun(JSON.stringify(run), 'mock-mini');
    expect(partClockLeftSec(back, 2, T0 + 1_000_000)).toBe(740);
    expect(partClockExpired(back, 2, T0 + 1_739_999)).toBe(false);
    expect(partClockExpired(back, 2, T0 + 1_740_000)).toBe(true);
    expect(partClockLeftSec(back, 2, T0 + 9_999_999)).toBe(0);
  });
  it('item timers: essay 20 min, SWT and SST 10 min, others none', () => {
    expect(itemTimerSec('write_essay')).toBe(1200);
    expect(itemTimerSec('summarize_written_text')).toBe(600);
    expect(itemTimerSec('summarize_spoken_text')).toBe(600);
    expect(itemTimerSec('read_aloud')).toBe(0);
    const run = newRun('mock-mini', T0);
    const essay = flat.find((f) => f.item.id === 'm-we').item;
    startItemTimer(run, essay, T0);
    startItemTimer(run, essay, T0 + 300_000);
    expect(itemTimerLeftSec(run, essay, T0 + 300_000)).toBe(900);
    expect(startItemTimer(run, flat[0].item, T0)).toBeNull();
  });
});

describe('skipping items after a clock ends', () => {
  it('items left on an expired clock are skipped (score 0) and the next part continues', () => {
    const run = newRun('mock-mini', T0);
    const firstP2 = flat.findIndex((f) => f.part === 2);
    run.idx = firstP2 + 1;
    startPartClock(run, 2, 1740, T0);
    expect(nextIndex(flat, run, T0 + 1000)).toBe(firstP2 + 2);
    const firstP3 = flat.findIndex((f) => f.part === 3);
    expect(nextIndex(flat, run, T0 + 1_800_000)).toBe(firstP3); // rest of part 2 skipped, part 3 has not started
  });
  it('Summarize Spoken Text is never skipped by the Listening clock; the rest are', () => {
    const run = newRun('mock-mini', T0);
    startPartClock(run, 3, 1560, T0);
    const firstP3 = flat.findIndex((f) => f.part === 3);
    expect(skipExpired(flat, run, firstP3, T0 + 2_000_000)).toBe(firstP3);
    expect(skipExpired(flat, run, firstP3 + 1, T0 + 2_000_000)).toBe(flat.length);
  });
  it('part 1 has no shared clock', () => {
    const run = newRun('mock-mini', T0);
    expect(skipExpired(flat, run, 0, T0 + 99_999_999)).toBe(0);
  });
});

describe('resume policy', () => {
  it('fresh items start normally', () => { expect(resumePolicy('read_aloud', false)).toBe('fresh'); });
  it('speaking is lost, listening has no audio, reading and writing are restored', () => {
    expect(resumePolicy('describe_image', true)).toBe('lose');
    expect(resumePolicy('personal_introduction', true)).toBe('lose');
    expect(resumePolicy('listening_fib', true)).toBe('noaudio');
    expect(resumePolicy('write_from_dictation', true)).toBe('noaudio');
    expect(resumePolicy('summarize_spoken_text', true)).toBe('noaudio');
    expect(resumePolicy('reading_fib', true)).toBe('restore');
    expect(resumePolicy('write_essay', true)).toBe('restore');
  });
});

describe('saved run parsing', () => {
  it('round-trips and rejects corrupt, wrong-mock or wrong-version data', () => {
    const run = newRun('mock-mini', T0);
    run.idx = 7; run.responses['m-ra'] = { audio: true };
    expect(parseRun(JSON.stringify(run), 'mock-mini')).toMatchObject({ idx: 7, startedAt: T0 });
    expect(parseRun('{nope', 'mock-mini')).toBeNull();
    expect(parseRun(null, 'mock-mini')).toBeNull();
    expect(parseRun(JSON.stringify(run), 'mock-02')).toBeNull();
    expect(parseRun(JSON.stringify({ ...run, v: 99 }), 'mock-mini')).toBeNull();
    expect(runKey('mock-01')).toBe('pte.mockrun.mock-01');
  });
});

describe('helpers', () => {
  it('seededShuffle is a stable permutation that is never the original order', () => {
    const a = seededShuffle(['a', 'b', 'c', 'd'], 'm-rop');
    expect(a).toEqual(seededShuffle(['a', 'b', 'c', 'd'], 'm-rop'));
    expect([...a].sort()).toEqual([0, 1, 2, 3]);
    for (let i = 0; i < 50; i++) expect(seededShuffle([1, 2, 3, 4, 5], `seed${i}`)).not.toEqual([0, 1, 2, 3, 4]);
  });
  it('splitBlanks', () => {
    expect(splitBlanks('A {{0}} b {{1}}')).toEqual([{ t: 'text', v: 'A ' }, { t: 'blank', i: 0 }, { t: 'text', v: ' b ' }, { t: 'blank', i: 1 }]);
    expect(splitBlanks('no blanks')).toEqual([{ t: 'text', v: 'no blanks' }]);
  });
  it('responsesFromRun: marks, no-answer, lost marks and unreached items', () => {
    const run = newRun('mock-mini', T0);
    run.responses['m-ra'] = { audio: true }; run.marks['m-ra'] = { score: 70 };
    run.responses['m-rs'] = { zero: true };
    run.responses['m-di'] = { audio: true };                       // mark never arrived
    run.responses['m-we'] = { text: 'x' }; run.marks['m-we'] = { failed: true };
    run.responses['m-rms'] = 2;
    const r = responsesFromRun(run, flat, AI_TASKS);
    expect(r['m-ra']).toEqual({ score: 70 });
    expect(r['m-rs']).toEqual({ zero: true });
    expect(r['m-di']).toEqual({ failed: true });
    expect(r['m-we']).toEqual({ failed: true });
    expect(r['m-rl']).toBeUndefined();
    expect(r['m-rms']).toBe(2);
  });
});
