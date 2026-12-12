import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { validateMock, TASK_TYPES } from '../content/schema.js';
import { consume, DAILY_CAPS, MOCK_MARKS_CAP } from '../src/lib/limits.js';

const fx = () => JSON.parse(readFileSync('tests/fixtures/mock-mini.json', 'utf8'));
const find = (m, id) => m.parts.flatMap((p) => p.items).find((i) => i.id === id);

describe('validateMock', () => {
  it('accepts the fixture (one item of every task type)', () => {
    expect(validateMock(fx())).toEqual([]);
    const types = new Set(fx().parts.flatMap((p) => p.items.map((i) => i.taskType)));
    expect([...types].sort()).toEqual(TASK_TYPES.filter((t) => t !== 'grammar').sort());
  });
  it('personal_introduction is a task type', () => { expect(TASK_TYPES).toContain('personal_introduction'); });
  it('rejects structure problems', () => {
    const m = fx(); m.parts.pop();
    expect(validateMock(m).join('\n')).toMatch(/exactly 3 parts/);
    const m2 = fx(); delete m2.parts[1].clockSec; delete m2.title.te;
    expect(validateMock(m2).join('\n')).toMatch(/clockSec/);
    expect(validateMock(m2).join('\n')).toMatch(/title needs te \+ en/);
    const m3 = fx(); find(m3, 'm-rs').id = 'm-ra';
    expect(validateMock(m3).join('\n')).toMatch(/duplicate id/);
    const m4 = fx(); m4.parts[0].items.push({ id: 'x', taskType: 'reading_fib' });
    expect(validateMock(m4).join('\n')).toMatch(/does not belong in part 1/);
  });
  it('rejects bad item fields', () => {
    const cases = [
      ['m-ra', (i) => { i.prompt = Array(70).fill('w').join(' '); }, /over 60 words/],
      ['m-rs', (i) => { i.audioText = 'too short'; }, /8-14 words/],
      ['m-rl', (i) => { i.audioText = 'short'; }, /150-200 words/],
      ['m-swt', (i) => { i.prompt = 'short'; }, /200-300 words/],
      ['m-asq', (i) => { i.accepted = []; }, /accepted/],
      ['m-sgd', (i) => { i.speakers.pop(); }, /speakers/],
      ['m-di', (i) => { delete i.chart; }, /chart/],
      ['m-rwfib', (i) => { i.blanks.pop(); }, /blanks count/],
      ['m-rwfib', (i) => { i.blanks[0].answer = 7; }, /blank 0/],
      ['m-rmm', (i) => { i.answer = 0; }, /array/],
      ['m-rms', (i) => { i.answer = [0]; }, /option index/],
      ['m-rop', (i) => { i.paragraphs = ['a', 'b']; }, /paragraphs/],
      ['m-rfib', (i) => { i.answers = ['fly', 'nope']; }, /bank/],
      ['m-rfib', (i) => { i.bank = ['fly', 'high']; }, /bank/],
      ['m-lfib', (i) => { i.transcript = 'no blanks'; }, /blanks/],
      ['m-hcs', (i) => { i.options = ['a']; }, /options/],
      ['m-hiw', (i) => { i.wrong = [99]; }, /wrong/],
      ['m-wfd', (i) => { delete i.answer; }, /answer/],
    ];
    for (const [id, edit, re] of cases) {
      const m = fx(); edit(find(m, id));
      expect(validateMock(m).join('\n'), id).toMatch(re);
    }
  });
});

describe('every real mock file passes validateMock', () => {
  const dir = 'content/mocks';
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => /^mock-.*\.json$/.test(f)) : [];
  it.skipIf(!files.length)('content/mocks/*.json', () => {
    for (const f of files) expect(validateMock(JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'))), f).toEqual([]);
  });
});

describe('mockMarks quota is separate', () => {
  it('own cap of 60, practice caps untouched', () => {
    expect(MOCK_MARKS_CAP).toBe(60);
    expect(DAILY_CAPS).toEqual({ marks: 40, chats: 30 });
    let usage = { marks: 40 };
    expect(consume(usage, 'marks').ok).toBe(false);
    expect(consume(usage, 'mockMarks').ok).toBe(true); // a full practice day does not block a mock
    usage = { mockMarks: 59 };
    const r = consume(usage, 'mockMarks');
    expect(r.ok).toBe(true); expect(r.usage.mockMarks).toBe(60);
    expect(consume(r.usage, 'mockMarks').ok).toBe(false);
    expect(r.usage.marks).toBeUndefined();
  });
});
