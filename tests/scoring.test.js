import { describe, it, expect } from 'vitest';
import { toWords, wordMatch, rawToScore, scoreDictation, scoreShortAnswer } from '../src/lib/scoring.js';

describe('toWords', () => {
  it('ignores case and punctuation, keeps apostrophes inside words', () => {
    expect(toWords('The Museum, it’s FREE!  "Come" in.')).toEqual(['the', 'museum', "it's", 'free', 'come', 'in']);
    expect(toWords('well-known')).toEqual(['well', 'known']);
    expect(toWords(null)).toEqual([]);
  });
});

describe('wordMatch', () => {
  const ref = 'The museum offers free guided tours on Saturday.';
  it('full marks for exact words, any case or punctuation', () => {
    expect(wordMatch(ref, 'the MUSEUM offers free guided tours on saturday')).toMatchObject({ correct: 8, total: 8, missed: [], extra: [] });
  });
  it('spelling must be exact', () => {
    const m = wordMatch(ref, 'The musium offers free guided tours on Saturday');
    expect(m.correct).toBe(7); expect(m.missed).toEqual(['museum']); expect(m.extra).toEqual(['musium']);
  });
  it('words out of order only count in sequence', () => {
    expect(wordMatch('a b c d', 'd c b a').correct).toBe(1);
    expect(wordMatch('a b c d', 'a c d').correct).toBe(3);
  });
  it('extra words earn nothing and empty answers score zero', () => {
    expect(wordMatch('a b', 'a x y b').correct).toBe(2);
    expect(wordMatch('a b', '').correct).toBe(0);
  });
});

describe('score mapping', () => {
  it('maps 0..1 to 10..90', () => {
    expect(rawToScore(0)).toBe(10); expect(rawToScore(1)).toBe(90); expect(rawToScore(0.5)).toBe(50);
    expect(rawToScore(2)).toBe(90); expect(rawToScore(-1)).toBe(10); expect(rawToScore(NaN)).toBe(10);
  });
  it('dictation result has a score, a line, and names the missed words', () => {
    const r = scoreDictation('the cat sat down', 'the cat sit down');
    expect(r.failed).toBe(false); expect(r.score).toBe(rawToScore(3 / 4)); expect(r.deterministic).toBe(true);
    expect(r.fixEn).toContain('sat'); expect(r.line).toContain('3 of 4');
    expect(scoreDictation('', 'x').failed).toBe(true);
    expect(scoreDictation('hi there', 'Hi, there!').score).toBe(90);
  });
  it('short question is right or wrong only, with alternatives', () => {
    expect(scoreShortAnswer('a doctor|physician', 'Physician!').score).toBe(90);
    expect(scoreShortAnswer(['red'], 'blue').score).toBe(10);
    expect(scoreShortAnswer('red', '').score).toBe(10);
    expect(scoreShortAnswer('red', 'blue').fixEn).toContain('red');
  });
});
