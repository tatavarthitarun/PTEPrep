import { describe, it, expect } from 'vitest';
import { PLAN, taskLabel } from '../src/lib/plan.js';
import { TASK_TYPES } from '../content/schema.js';

describe('10-week plan', () => {
  it('has 10 weeks in order', () => { expect(PLAN.map((p) => p.week)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]); });
  it('covers every one of the 22 scored task types (all except grammar and the unscored mock introduction)', () => {
    const covered = new Set(PLAN.flatMap((p) => p.tasks));
    const scored = TASK_TYPES.filter((t) => t !== 'grammar' && t !== 'personal_introduction'); // introduction is unscored, mock-only
    expect(scored).toHaveLength(22);
    expect(scored.filter((t) => !covered.has(t))).toEqual([]);
    for (const t of covered) expect(TASK_TYPES).toContain(t);
  });
  it('follows the score-weight priority order', () => {
    const titles = PLAN.map((p) => p.title);
    expect(titles.slice(0, 3)).toEqual(['Grammar you need', 'Speaking I', 'Speaking II']);
    expect(PLAN[2].tasks).toEqual(['describe_image', 'respond_to_situation']);
    expect(PLAN[8].title).toBe('Full mocks'); expect(PLAN[9].title).toBe('Ready check');
  });
  it('every task type has a readable label', () => {
    for (const t of TASK_TYPES) expect(taskLabel(t)).toMatch(/\S/);
  });
});
