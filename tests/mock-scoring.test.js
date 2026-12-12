import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  scoreItem, scoreMock, multiPoints, reorderPoints, highlightPoints, dictationPoints, skillEstimates, perTaskBreakdown, weakestTasks,
  TASK_SKILLS, AI_TASKS, AI_MAX,
} from '../src/lib/mock-scoring.js';
import { TASK_TYPES } from '../content/schema.js';

const mock = JSON.parse(readFileSync('tests/fixtures/mock-mini.json', 'utf8'));
const item = (id) => mock.parts.flatMap((p) => p.items).find((i) => i.id === id);

describe('fill in the blanks: 1 per correct blank', () => {
  it('dropdown (indexes)', () => {
    expect(scoreItem(item('m-rwfib'), [0, 0])).toMatchObject({ points: 2, max: 2 });
    expect(scoreItem(item('m-rwfib'), [0, 2])).toMatchObject({ points: 1, max: 2 });
    expect(scoreItem(item('m-rwfib'), [null, null])).toMatchObject({ points: 0, max: 2 });
  });
  it('drag and drop and typed blanks (words, case-insensitive)', () => {
    expect(scoreItem(item('m-rfib'), ['fly', 'cold'])).toMatchObject({ points: 1, max: 2 });
    expect(scoreItem(item('m-lfib'), ['Leaves', ' NOON '])).toMatchObject({ points: 2, max: 2 });
    expect(scoreItem(item('m-lfib'), ['', ''])).toMatchObject({ points: 0, max: 2 });
  });
  it('unanswered scores 0, not an error', () => {
    expect(scoreItem(item('m-rfib'), undefined)).toMatchObject({ points: 0, max: 2 });
  });
});

describe('multiple answers: +1 right, -1 wrong, min 0', () => {
  it('counts', () => {
    expect(multiPoints([0, 2], [0, 2])).toEqual({ points: 2, max: 2 });
    expect(multiPoints([0, 2], [0])).toEqual({ points: 1, max: 2 });
    expect(multiPoints([0, 2], [0, 1])).toEqual({ points: 0, max: 2 }); // +1 -1
    expect(multiPoints([0, 2], [1, 3])).toEqual({ points: 0, max: 2 }); // never below 0
    expect(multiPoints([0, 2], [0, 2, 1])).toEqual({ points: 1, max: 2 });
    expect(multiPoints([0, 2], [0, 0, 0])).toEqual({ points: 1, max: 2 }); // duplicates ignored
  });
  it('works for reading and listening items', () => {
    expect(scoreItem(item('m-rmm'), [0, 2]).points).toBe(2);
    expect(scoreItem(item('m-lmm'), [1, 3]).points).toBe(0);
  });
});

describe('reorder: 1 per correct adjacent pair', () => {
  it('perfect, partial, none', () => {
    expect(reorderPoints([0, 1, 2, 3], 4)).toEqual({ points: 3, max: 3 });
    expect(reorderPoints([0, 1, 3, 2], 4)).toEqual({ points: 1, max: 3 }); // only 0-1 is a right pair
    expect(reorderPoints([1, 0, 3, 2], 4)).toEqual({ points: 0, max: 3 });
    expect(reorderPoints([2, 3, 0, 1], 4)).toEqual({ points: 2, max: 3 }); // 2-3 and 0-1 are right pairs
  });
  it('invalid orders score 0', () => {
    expect(reorderPoints([0, 0, 1, 2], 4).points).toBe(0);
    expect(reorderPoints(null, 4)).toEqual({ points: 0, max: 3 });
    expect(scoreItem(item('m-rop'), [0, 1, 2, 3])).toMatchObject({ points: 3, max: 3 });
  });
});

describe('highlight incorrect words: +1 right click, -1 wrong click, min 0', () => {
  it('counts', () => {
    expect(highlightPoints([5], [5])).toEqual({ points: 1, max: 1 });
    expect(highlightPoints([5], [5, 1])).toEqual({ points: 0, max: 1 });
    expect(highlightPoints([5], [1, 2, 3])).toEqual({ points: 0, max: 1 });
    expect(highlightPoints([2, 5], [2, 5, 0])).toEqual({ points: 1, max: 2 });
    expect(scoreItem(item('m-hiw'), [5])).toMatchObject({ points: 1, max: 1 });
  });
});

describe('write from dictation: 1 per correct word, case/punctuation/order-insensitive', () => {
  const ref = 'The weather is very nice today';
  it('full, partial, order, case', () => {
    expect(dictationPoints(ref, 'The weather is very nice today.')).toEqual({ points: 6, max: 6 });
    expect(dictationPoints(ref, 'today NICE very is weather the')).toEqual({ points: 6, max: 6 });
    expect(dictationPoints(ref, 'The weather was very nice')).toEqual({ points: 4, max: 6 });
    expect(dictationPoints(ref, '')).toEqual({ points: 0, max: 6 });
  });
  it('repeated words are not double counted', () => {
    expect(dictationPoints('the cat', 'the the the the')).toEqual({ points: 1, max: 2 });
    expect(dictationPoints('the cat the', 'the the')).toEqual({ points: 2, max: 3 });
  });
});

describe('single choice items: 1 or 0', () => {
  it('mcq single, HCS, SMW', () => {
    expect(scoreItem(item('m-rms'), 0).points).toBe(1);
    expect(scoreItem(item('m-rms'), 2).points).toBe(0);
    expect(scoreItem(item('m-rms'), null).points).toBe(0);
    expect(scoreItem(item('m-lms'), 1).points).toBe(1);
    expect(scoreItem(item('m-hcs'), 0).points).toBe(1);
    expect(scoreItem(item('m-smw'), 1).points).toBe(0);
  });
});

describe('AI-marked items', () => {
  it('10-90 maps to 0..max, 10 = 0 points', () => {
    expect(scoreItem(item('m-we'), { score: 90 })).toMatchObject({ points: AI_MAX.write_essay, max: AI_MAX.write_essay, ai: true });
    expect(scoreItem(item('m-we'), { score: 10 }).points).toBe(0);
    expect(scoreItem(item('m-we'), { score: 50 }).points).toBe(AI_MAX.write_essay / 2);
  });
  it('no answer and never reached = 0, failed marking = left out (null)', () => {
    expect(scoreItem(item('m-ra'), { zero: true }).points).toBe(0);
    expect(scoreItem(item('m-ra'), undefined).points).toBe(0);
    expect(scoreItem(item('m-ra'), { failed: true }).points).toBeNull();
  });
  it('answer short question is right/wrong from the AI score', () => {
    expect(scoreItem(item('m-asq'), { score: 90 })).toMatchObject({ points: 1, max: 1 });
    expect(scoreItem(item('m-asq'), { score: 10 })).toMatchObject({ points: 0, max: 1 });
    expect(scoreItem(item('m-asq'), { failed: true }).points).toBeNull();
  });
  it('personal introduction is never scored', () => {
    expect(scoreItem(item('m-intro'), { done: true })).toMatchObject({ points: 0, max: 0 });
  });
});

describe('skill estimates (ESTIMATE, 10-90)', () => {
  it('every task type has a skill mapping', () => {
    for (const t of TASK_TYPES.filter((x) => x !== 'grammar')) expect(TASK_SKILLS[t], t).toBeDefined();
    for (const t of AI_TASKS) expect(t === 'answer_short_question' || AI_MAX[t] > 0, t).toBe(true);
  });
  it('integrated tasks feed both skills', () => {
    expect(TASK_SKILLS.read_aloud).toEqual(['speaking', 'reading']);
    expect(TASK_SKILLS.repeat_sentence).toEqual(['speaking', 'listening']);
    expect(TASK_SKILLS.summarize_written_text).toEqual(['writing', 'reading']);
    expect(TASK_SKILLS.summarize_spoken_text).toEqual(['writing', 'listening']);
    expect(TASK_SKILLS.reading_writing_fib).toEqual(['reading', 'writing']);
    expect(TASK_SKILLS.write_from_dictation).toEqual(['listening', 'writing']);
    expect(TASK_SKILLS.highlight_correct_summary).toEqual(['listening', 'reading']);
    expect(TASK_SKILLS.write_essay).toEqual(['writing']);
  });
  it('0% maps to 10, 100% maps to 90, 50% maps to 50', () => {
    const all = (frac) => [{ taskType: 'reading_mcq_single', points: frac * 4, max: 4 }];
    expect(skillEstimates(all(0)).reading).toBe(10);
    expect(skillEstimates(all(1)).reading).toBe(90);
    expect(skillEstimates(all(0.5)).reading).toBe(50);
  });
  it('a skill with no items is null; unmarked items are left out of the percent', () => {
    const items = [{ taskType: 'reading_mcq_single', points: 1, max: 1 }, { taskType: 'read_aloud', points: null, max: 5 }];
    const s = skillEstimates(items);
    expect(s.reading).toBe(90); // read_aloud (also reading) was not marked, so it does not drag reading down
    expect(s.speaking).toBeNull(); expect(s.writing).toBeNull();
  });
  it('integrated item counts in both of its skills', () => {
    const s = skillEstimates([{ taskType: 'write_from_dictation', points: 3, max: 6 }]);
    expect(s.listening).toBe(50); expect(s.writing).toBe(50);
  });
  it('skills are always inside 10..90', () => {
    const s = skillEstimates([{ taskType: 'reading_mcq_single', points: 99, max: 1 }]);
    expect(s.reading).toBe(90);
  });
});

describe('scoreMock on the fixture', () => {
  it('no answers: every skill is the floor 10', () => {
    const r = scoreMock(mock, {});
    expect(r.skills).toEqual({ speaking: 10, writing: 10, reading: 10, listening: 10 });
    expect(r.unmarked).toBe(0);
  });
  it('perfect answers give 90s', () => {
    const resp = {
      'm-rwfib': [0, 0], 'm-rmm': [0, 2], 'm-rop': [0, 1, 2, 3], 'm-rfib': ['fly', 'high'], 'm-rms': 0,
      'm-lmm': [0, 2], 'm-lfib': ['leaves', 'noon'], 'm-hcs': 0, 'm-lms': 1, 'm-smw': 0, 'm-hiw': [5], 'm-wfd': 'The weather is very nice today',
    };
    for (const id of ['m-ra', 'm-rs', 'm-di', 'm-rl', 'm-asq', 'm-sgd', 'm-rts', 'm-swt', 'm-we', 'm-sst']) resp[id] = { score: 90 };
    expect(scoreMock(mock, resp).skills).toEqual({ speaking: 90, writing: 90, reading: 90, listening: 90 });
  });
  it('per-task breakdown and weakest tasks', () => {
    const items = [
      { taskType: 'write_essay', points: 12, max: 12 }, { taskType: 'reading_fib', points: 0, max: 4 },
      { taskType: 'reorder_paragraphs', points: 1, max: 3 }, { taskType: 'personal_introduction', points: 0, max: 0 },
      { taskType: 'read_aloud', points: null, max: 5 },
    ];
    const pt = perTaskBreakdown(items);
    expect(pt.write_essay.pct).toBe(100);
    expect(pt.reading_fib.pct).toBe(0);
    expect(pt.personal_introduction).toBeUndefined();
    expect(pt.read_aloud).toMatchObject({ pct: null, unmarked: 1 });
    expect(weakestTasks(pt, 2).map((w) => w.taskType)).toEqual(['reading_fib', 'reorder_paragraphs']);
  });
});
