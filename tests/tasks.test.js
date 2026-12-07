import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { chartToSvg, chartText, esc } from '../src/lib/chart.js';
import { countSentences, wordBand, oneSentenceWarning } from '../src/lib/writing.js';
import { countWords } from '../src/lib/prompts.js';
import { answerMatches, acceptedList, diffWords, scoreShortAnswer } from '../src/lib/scoring.js';
import { assignSpeakerVoices, splitSentences, buildParts, voiceGender } from '../src/lib/tts.js';
import { prepSec, maxRecordSec, WRITE_TIMER_SEC } from '../src/lib/limits.js';
import { markingInput, subKeysFor } from '../src/lib/prompts.js';

const fx = JSON.parse(readFileSync('tests/fixtures/practice-items.json', 'utf8'));
const count = (s, re) => (s.match(re) || []).length;

describe('chart svg', () => {
  it('bar: title, one bar per value, labels and values shown', () => {
    const s = chartToSvg(fx.charts.bar);
    expect(s).toContain('<svg'); expect(s).toContain('role="img"');
    expect(count(s, /class="bar"/g)).toBe(3);
    expect(s).toContain('Mon'); expect(s).toContain('5 cups');
  });
  it('line: one point per value', () => { expect(count(chartToSvg(fx.charts.line), /class="pt"/g)).toBe(4); });
  it('pie: one slice and one legend key per value, with % values', () => {
    const s = chartToSvg(fx.charts.pie);
    expect(count(s, /class="slice"/g)).toBe(3); expect(count(s, /class="key"/g)).toBe(3); expect(s).toContain('50%');
  });
  it('pie with a single 100% value still draws one slice', () => {
    expect(count(chartToSvg({ type: 'pie', title: 't', labels: ['all'], values: [100], unit: '%' }), /class="slice"/g)).toBe(1);
  });
  it('table: one row per value', () => { expect(count(chartToSvg(fx.charts.table), /class="row"/g)).toBe(2); });
  it('process: one box per step', () => { expect(count(chartToSvg(fx.charts.process), /class="step"/g)).toBe(4); });
  it('every type carries the title in <title>', () => {
    for (const c of Object.values(fx.charts)) expect(chartToSvg(c)).toContain(`<title`), expect(chartToSvg(c)).toContain(esc(c.title));
  });
  it('escapes content text so markup cannot be injected', () => {
    const s = chartToSvg(fx.charts.bar);
    expect(s).not.toContain('<per day>'); expect(s).toContain('&lt;per day&gt; &amp; more');
    const p = chartToSvg(fx.charts.process);
    expect(p).not.toContain('<sheets>'); expect(p).toContain('&lt;sheets&gt;');
    expect(chartToSvg({ type: 'bar', title: '</title><script>x</script>', labels: ['<img onerror=1>'], values: [1] })).not.toMatch(/<script|<img/);
  });
  it('unknown type gives empty string; chartText feeds the marker', () => {
    expect(chartToSvg({ type: 'radar', title: 'x' })).toBe('');
    expect(chartText(fx.charts.bar)).toContain('Tue 5 cups');
    expect(markingInput({ taskType: 'describe_image', item: { chart: fx.charts.bar } })).toContain('Tue 5 cups');
  });
});

describe('writing helpers', () => {
  it('counts words', () => { expect(countWords('  one two\nthree ')).toBe(3); expect(countWords('')).toBe(0); });
  it('counts sentences', () => {
    expect(countSentences('')).toBe(0);
    expect(countSentences('One sentence only.')).toBe(1);
    expect(countSentences('No full stop yet')).toBe(1);
    expect(countSentences('First one. Second one! Third?')).toBe(3);
    expect(countSentences('It grew by 3.5 percent, which is a lot.')).toBe(1);
    expect(countSentences('Done. and then trailing words')).toBe(2);
  });
  it('warns when Summarize Written Text has more than one sentence', () => {
    expect(oneSentenceWarning('Just one sentence here.')).toBe('');
    expect(oneSentenceWarning('One. Two.')).toMatch(/2 sentences/);
  });
  it('essay band: green 200-300, amber 120-199 / 301-380, red otherwise', () => {
    expect(wordBand('write_essay', 250)).toBe('good'); expect(wordBand('write_essay', 200)).toBe('good'); expect(wordBand('write_essay', 300)).toBe('good');
    expect(wordBand('write_essay', 150)).toBe('mid'); expect(wordBand('write_essay', 199)).toBe('mid'); expect(wordBand('write_essay', 301)).toBe('mid'); expect(wordBand('write_essay', 380)).toBe('mid');
    expect(wordBand('write_essay', 119)).toBe('low'); expect(wordBand('write_essay', 381)).toBe('low');
  });
  it('SST bands 50-70 good, 40-49 / 71-100 mid; SWT 5-75', () => {
    expect(wordBand('summarize_spoken_text', 60)).toBe('good'); expect(wordBand('summarize_spoken_text', 45)).toBe('mid'); expect(wordBand('summarize_spoken_text', 101)).toBe('low');
    expect(wordBand('summarize_written_text', 30)).toBe('good'); expect(wordBand('summarize_written_text', 80)).toBe('low');
  });
});

describe('answer short question matching', () => {
  it('ignores case and punctuation', () => { expect(answerMatches('Library', ' library! ')).toBe(true); expect(answerMatches('Library', 'books')).toBe(false); });
  it('accepts any of an array and "a|b" lists', () => {
    expect(answerMatches(['doctor', 'physician'], 'Physician.')).toBe(true);
    expect(answerMatches('ice|snow', 'snow')).toBe(true);
    expect(acceptedList(['a', ' b ', ''])).toEqual(['a', 'b']);
  });
  it('empty answer never matches; consistent with scoreShortAnswer', () => {
    expect(answerMatches('x', '')).toBe(false);
    expect(scoreShortAnswer(['doctor', 'physician'], 'physician').score).toBe(90);
  });
  it('ASQ has no sub-score keys and marker is told the accepted answers', () => {
    expect(subKeysFor('answer_short_question')).toEqual([]);
    expect(markingInput({ taskType: 'answer_short_question', item: { answer: ['doctor', 'physician'] } })).toContain('doctor | physician');
  });
});

describe('dictation diff', () => {
  it('marks each reference word ok / missed and typed extras', () => {
    const d = diffWords('The cat sat down', 'the cat sit down now');
    expect(d.map((x) => x.status)).toEqual(['ok', 'ok', 'missed', 'extra', 'ok', 'extra']);
    expect(d.filter((x) => x.status === 'ok').map((x) => x.word)).toEqual(['the', 'cat', 'down']);
  });
  it('perfect answer is all ok; empty answer is all missed', () => {
    expect(diffWords('a b c', 'A, b. C').every((x) => x.status === 'ok')).toBe(true);
    expect(diffWords('a b', '').map((x) => x.status)).toEqual(['missed', 'missed']);
  });
});

describe('speaker voices', () => {
  it('picks gendered en-GB voices by name', () => {
    const [a, b, c] = assignSpeakerVoices(fx.voices, fx.speakers);
    expect(a.voice.name).toBe('Google UK English Female');
    expect(b.voice.name).toBe('Google UK English Male');
    expect(voiceGender(fx.voices[0])).toBe('f'); expect(voiceGender(fx.voices[1])).toBe('m');
    expect(c.voice).toBeTruthy();
  });
  it('falls back to pitch changes when no voice names a gender', () => {
    const plain = [{ name: 'English United Kingdom', lang: 'en-GB' }];
    const [f, m, f2] = assignSpeakerVoices(plain, fx.speakers);
    expect(f.voice).toBe(plain[0]); expect(m.voice).toBe(plain[0]);
    expect(f.pitch).toBeGreaterThan(1); expect(m.pitch).toBeLessThan(1);
    expect(f2.pitch).not.toBe(f.pitch);   // two same-gender speakers still sound different
  });
  it('works with no voices at all (default voice, pitch only)', () => {
    const r = assignSpeakerVoices([], fx.speakers);
    expect(r).toHaveLength(3); expect(r.every((x) => x.voice === null)).toBe(true); expect(r[0].pitch).not.toBe(r[1].pitch);
  });
  it('builds an ordered queue of sentence chunks tagged by speaker', () => {
    expect(splitSentences('One. Two! Three')).toEqual(['One.', 'Two!', 'Three']);
    const parts = buildParts({ speakers: fx.speakers }, fx.voices);
    expect(parts.map((p) => p.speaker)).toEqual([0, 0, 1, 2]);
    expect(parts[0].name).toBe('A');
    expect(buildParts({ text: 'Hello there. Bye.' }, []).map((p) => p.text)).toEqual(['Hello there.', 'Bye.']);
  });
});

describe('limits for weeks 3-6', () => {
  it('prep and recording caps match the exam', () => {
    expect([prepSec('describe_image'), prepSec('respond_to_situation'), prepSec('retell_lecture'), prepSec('summarize_group_discussion'), prepSec('answer_short_question')]).toEqual([25, 10, 10, 10, 0]);
    expect(maxRecordSec('describe_image')).toBe(40); expect(maxRecordSec('summarize_group_discussion')).toBe(120); expect(maxRecordSec('answer_short_question')).toBe(10);
    expect(WRITE_TIMER_SEC).toEqual({ summarize_written_text: 600, write_essay: 1200, summarize_spoken_text: 600 });
  });
});

import { ttsDecision, VOICE_WAIT_MS } from '../src/lib/tts.js';
describe('TTS fallback decision', () => {
  it('falls back when speechSynthesis is unavailable', () => {
    expect(ttsDecision({ supported: false })).toBe('fallback:unsupported');
  });
  it('plays when voices are loaded', () => {
    expect(ttsDecision({ supported: true, voiceCount: 3 })).toBe('play');
  });
  it('waits for voices, then falls back after 2 s', () => {
    expect(ttsDecision({ supported: true, voiceCount: 0, waitedMs: 500 })).toBe('wait');
    expect(ttsDecision({ supported: true, voiceCount: 0, waitedMs: VOICE_WAIT_MS })).toBe('fallback:no-voices');
    expect(VOICE_WAIT_MS).toBe(2000);
  });
  it('falls back when a speak attempt errored', () => {
    expect(ttsDecision({ supported: true, voiceCount: 2, errored: true })).toBe('fallback:error');
  });
});
