import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

// functions/ gets its model name copied from src/lib/ai.js by functions/scripts/sync-shared.mjs.
describe('functions model constant', () => {
  it('matches src/lib/ai.js', () => {
    const ai = readFileSync('src/lib/ai.js', 'utf8').match(/export const MODEL_NAME = '([^']+)'/)[1];
    const fn = readFileSync('functions/src/shared/model.js', 'utf8').match(/MODEL_NAME = '([^']+)'/)[1];
    expect(fn).toBe(ai);
  });
});
