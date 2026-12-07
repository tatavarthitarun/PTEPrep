import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { validateWeek } from '../content/schema.js';

const fixture = () => JSON.parse(readFileSync('tests/fixtures/week-00-fixture.json', 'utf8'));

describe('content schema', () => {
  it('accepts the fixture week', () => { expect(validateWeek(fixture())).toEqual([]); });

  it('rejects missing Telugu, bad video id, short quiz and bad mcq answer', () => {
    const w = fixture();
    delete w.title.te;
    w.lessons[0].cards[1].youtubeId = 'short';
    w.lessons[0].quiz = w.lessons[0].quiz.slice(0, 2);
    w.lessons[1].quiz[0].answer = 9;
    const errors = validateWeek(w).join('\n');
    expect(errors).toMatch(/title needs te \+ en/);
    expect(errors).toMatch(/bad youtubeId/);
    expect(errors).toMatch(/≥5 quiz items/);
    expect(errors).toMatch(/mcq answer/);
  });

  it('rejects unverified video and unknown task type', () => {
    const w = fixture();
    delete w.lessons[0].cards[1].verified;
    w.lessons[1].taskType = 'nope';
    const errors = validateWeek(w).join('\n');
    expect(errors).toMatch(/not verified/);
    expect(errors).toMatch(/unknown taskType/);
  });

  const dir = 'content/weeks';
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => /^week-\d+\.json$/.test(f)) : [];
  for (const f of files) {
    it(`content/weeks/${f} is valid`, () => { expect(validateWeek(JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')))).toEqual([]); });
  }
});
