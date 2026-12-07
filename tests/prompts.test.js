import { describe, it, expect } from 'vitest';
import { HARD_LIMITS, personaPrompt, markingPrompt, markingInput, chatPrompt, parseMarking, parseChat, subKeysFor, countWords, criteriaFor } from '../src/lib/prompts.js';
import { normaliseDiagnostic } from '../src/lib/content.js';
import { readFileSync } from 'node:fs';

describe('persona and hard limits', () => {
  it('every hard limit from docs/arjun.md is verbatim in the doc and in every prompt', () => {
    const doc = readFileSync('docs/arjun.md', 'utf8').replace(/\*\*/g, '');
    const prompts = [personaPrompt(), markingPrompt('read_aloud'), markingPrompt('write_essay'), chatPrompt({ gateOpen: true }), chatPrompt({ gateOpen: false })];
    for (const limit of HARD_LIMITS) {
      expect(doc).toContain(limit);
      for (const p of prompts) expect(p).toContain(limit);
    }
  });
  it('is Telugu first, strict-flirty, never says failed', () => {
    const p = personaPrompt();
    expect(p).toMatch(/Telugu first/);
    expect(p).toMatch(/59 before flirting/);
    expect(p).toMatch(/Never says "failed"/);
  });
});

describe('marking prompts', () => {
  it('speaking tasks score content, fluency, pronunciation on 10-90', () => {
    for (const t of ['read_aloud', 'repeat_sentence']) {
      const p = markingPrompt(t);
      expect(p).toMatch(/content/i); expect(p).toMatch(/fluency/i); expect(p).toMatch(/pronunciation/i);
      expect(p).toMatch(/10 to 90/);
    }
    expect(subKeysFor('repeat_sentence')).toEqual(['content', 'fluency', 'pronunciation']);
  });
  it('essay prompt covers form 200-300 words, development, grammar, vocabulary, spelling', () => {
    const p = markingPrompt('write_essay');
    for (const w of ['200-300', 'development', 'grammar', 'vocabulary', 'spelling']) expect(p).toContain(w);
    expect(subKeysFor('write_essay')).toEqual(['content', 'grammar', 'vocabulary', 'form']);
  });
  it('summarize written text is one sentence of 5-75 words', () => {
    expect(criteriaFor('summarize_written_text')).toMatch(/ONE sentence/);
    expect(criteriaFor('summarize_written_text')).toMatch(/5-75 words/);
  });
  it('describes the feedback format with one fix, Telugu first', () => {
    const p = markingPrompt('read_aloud');
    expect(p).toMatch(/ONE fix/); expect(p).toMatch(/Telugu first/); expect(p).toMatch(/fixTe/); expect(p).toMatch(/fixEn/);
  });
  it('builds the user input with item text and word count', () => {
    const t = markingInput({ taskType: 'write_essay', item: { prompt: 'Is X good?' }, text: 'one two three' });
    expect(t).toContain('Is X good?'); expect(t).toContain('3 words');
    expect(countWords('  a  b\nc ')).toBe(3);
  });
});

describe('chat prompt gate', () => {
  it('locked mode only teases and steers to practice', () => {
    const p = chatPrompt({ gateOpen: false });
    expect(p).toMatch(/LOCKED/); expect(p).toMatch(/tease/);
  });
  it('open mode allows 5 minutes of chat then nudges to sleep or tomorrow', () => {
    const p = chatPrompt({ gateOpen: true, context: { streak: 4, nextTask: 'Describe Image' } });
    expect(p).toMatch(/OPEN/); expect(p).toMatch(/5 minutes/); expect(p).toMatch(/sleep/);
    expect(p).toContain('Current streak: 4'); expect(p).toContain('Describe Image');
  });
});

describe('response parser', () => {
  const good = JSON.stringify({ score: 61, sub: { content: 70, fluency: 55, pronunciation: 52 }, fixTe: 'తెలుగు', fixEn: 'English', line: "61. That's my girl." });
  it('parses a good response', () => {
    const r = parseMarking(good, 'repeat_sentence');
    expect(r).toMatchObject({ failed: false, score: 61, sub: { content: 70, fluency: 55, pronunciation: 52 }, fixTe: 'తెలుగు', fixEn: 'English' });
  });
  it('clamps scores to 10-90', () => {
    const r = parseMarking(JSON.stringify({ score: 140, sub: { content: -5, fluency: 200, pronunciation: 9 }, fixTe: '', fixEn: '', line: '' }), 'read_aloud');
    expect(r.score).toBe(90); expect(r.sub).toEqual({ content: 10, fluency: 90, pronunciation: 10 });
    expect(r.line).toBe('90.');
  });
  it('strips code fences and ignores unknown or missing sub-scores', () => {
    const r = parseMarking('```json\n' + good + '\n```', 'write_essay');
    expect(r.failed).toBe(false);
    expect(Object.keys(r.sub)).toEqual(['content', 'grammar', 'vocabulary', 'form']);
    expect(r.sub.grammar).toBeNull();
  });
  it('returns a safe fallback on bad JSON, empty, or no score', () => {
    for (const bad of ['not json', '', null, undefined, '{"foo":1}', '[]', '{"score":"abc"}']) {
      const r = parseMarking(bad, 'read_aloud');
      expect(r.failed).toBe(true); expect(r.score).toBeNull(); expect(r.fixTe).toBeTruthy(); expect(r.fixEn).toBeTruthy();
    }
  });
  it('chat parser trims, strips fences and never returns empty', () => {
    expect(parseChat('  hi \n')).toBe('hi'); expect(parseChat('')).toMatch(/\S/); expect(parseChat(null)).toMatch(/\S/);
  });
});

describe('diagnostic normaliser', () => {
  it('accepts items with skill and taskType', () => {
    const d = normaliseDiagnostic({ title: { te: 'a', en: 'b' }, items: [{ id: 'd1', skill: 'speaking', taskType: 'read_aloud', prompt: 'x' }], quiz: [] });
    expect(d.lesson.practice).toHaveLength(1);
  });
  it('accepts a lessons array and ignores unusable data', () => {
    const d = normaliseDiagnostic({ lessons: [{ skill: 'writing', taskType: 'write_essay', practice: [{ id: 'p', prompt: 'y' }], quiz: [{ id: 'q' }] }] });
    expect(d.lesson.practice[0]).toMatchObject({ skill: 'writing', taskType: 'write_essay' }); expect(d.lesson.quiz).toHaveLength(1);
    expect(normaliseDiagnostic(null)).toBeNull(); expect(normaliseDiagnostic({ items: [] })).toBeNull();
  });
});
