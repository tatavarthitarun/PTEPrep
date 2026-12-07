// Pure helpers for the typed tasks: word/sentence counts and the colour band for the live counter.
import { countWords } from './prompts.js';

export { countWords };

/** Sentences = terminators (. ! ?) followed by space/end, plus a trailing unterminated sentence. Decimals like 3.5 do not count. */
export function countSentences(text) {
  const t = String(text ?? '').trim();
  let n = 0, last = 0;
  for (const m of t.matchAll(/[.!?]+(?=\s|$)/g)) { n++; last = m.index + m[0].length; }
  return /[\p{L}\p{N}]/u.test(t.slice(last)) ? n + 1 : n;
}

// [ok lo, ok hi, partial lo, partial hi] from the PTE score guide (see prompts.js CRITERIA).
export const WORD_BANDS = {
  write_essay: [200, 300, 120, 380],
  summarize_written_text: [5, 75, 5, 75],
  summarize_spoken_text: [50, 70, 40, 100],
};

/** 'good' | 'mid' | 'low' for the live word counter. */
export function wordBand(taskType, n) {
  const b = WORD_BANDS[taskType];
  if (!b) return 'good';
  if (n >= b[0] && n <= b[1]) return 'good';
  if (n >= b[2] && n <= b[3]) return 'mid';
  return 'low';
}

/** Warning for Summarize Written Text when the answer is not one sentence; '' when fine. */
export function oneSentenceWarning(text) {
  const n = countSentences(text);
  return n > 1 ? `That is ${n} sentences. Join them into ONE sentence with a full stop only at the end.` : '';
}

/** Target hint shown beside the counter. */
export const wordTarget = (taskType) => ({ write_essay: 'aim 200–300', summarize_written_text: 'one sentence, 5–75', summarize_spoken_text: 'aim 50–70' })[taskType] || '';
