import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

// functions/ gets its model names copied from src/lib/ai.js by functions/scripts/sync-shared.mjs.
describe('functions model constants', () => {
  for (const name of ['MARK_MODEL', 'CHAT_MODEL', 'REMINDER_MODEL']) {
    it(`${name} matches src/lib/ai.js`, () => {
      const re = new RegExp(`${name} = '([^']+)'`);
      const ai = readFileSync('src/lib/ai.js', 'utf8').match(re)[1];
      const fn = readFileSync('functions/src/shared/model.js', 'utf8').match(re)[1];
      expect(fn).toBe(ai);
    });
  }
  it('marking and chat stay on gemini-4-hydrogen (owner decision)', () => {
    const ai = readFileSync('src/lib/ai.js', 'utf8');
    expect(ai).toContain("MARK_MODEL = 'gemini-4-hydrogen'"); expect(ai).toContain("CHAT_MODEL = 'gemini-4-hydrogen'");
  });
});
