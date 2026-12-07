// Deterministic scoring done in code, no AI: Write from Dictation (PTE: 1 point per correct, correctly spelled word)
// and Answer Short Question when we have the answer as text (right or wrong). Pure, unit-tested in tests/scoring.test.js.
import { clampScore, MIN_SCORE, MAX_SCORE } from './progress.js';

/** Lowercase, curly quotes -> straight, punctuation removed (apostrophes kept inside words), split into words. */
export function toWords(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[-–—/]/g, ' ')
    .replace(/[^\p{L}\p{N}'\s]/gu, ' ')
    .replace(/(^|\s)'+|'+(?=\s|$)/g, '$1')
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Word-sequence match (longest common subsequence). A word counts when it is spelled exactly and appears in the
 * reference order; extra or missing words do not score. Returns {correct, total, missed:[...], extra:[...]}.
 */
export function wordMatch(reference, answer) {
  const ref = toWords(reference), ans = toWords(answer);
  const dp = Array.from({ length: ref.length + 1 }, () => new Array(ans.length + 1).fill(0));
  for (let i = 1; i <= ref.length; i++) {
    for (let j = 1; j <= ans.length; j++) {
      dp[i][j] = ref[i - 1] === ans[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
    }
  }
  const hitRef = new Set(), hitAns = new Set();
  for (let i = ref.length, j = ans.length; i > 0 && j > 0;) {
    if (ref[i - 1] === ans[j - 1]) { hitRef.add(i - 1); hitAns.add(j - 1); i--; j--; }
    else if (dp[i - 1][j] >= dp[i][j - 1]) i--;
    else j--;
  }
  return {
    correct: dp[ref.length][ans.length],
    total: ref.length,
    missed: ref.filter((_, i) => !hitRef.has(i)),
    extra: ans.filter((_, j) => !hitAns.has(j)),
  };
}

/** Raw fraction 0..1 -> PTE display scale 10..90. */
export const rawToScore = (fraction) => clampScore(MIN_SCORE + (MAX_SCORE - MIN_SCORE) * Math.max(0, Math.min(1, Number(fraction) || 0)));

const list = (words) => words.slice(0, 6).join(', ');

/** Write from Dictation -> marking-shaped result (same fields as parseMarking). */
export function scoreDictation(reference, answer) {
  const m = wordMatch(reference, answer);
  if (!m.total) return { failed: true, score: null, sub: {}, fixTe: 'ఈ item లో sentence లేదు.', fixEn: 'This item has no sentence to check.', line: 'Hmm, that one slipped past me.' };
  const score = rawToScore(m.correct / m.total);
  const slip = m.missed.length ? list(m.missed) : '';
  return {
    failed: false, score, sub: {}, deterministic: true,
    line: `${score}. ${m.correct} of ${m.total} words right.`,
    fixTe: slip ? `ఈ words మిస్ అయ్యాయి లేదా spelling తప్పు: ${slip}. Spelling exact గా ఉండాలి.` : 'అన్ని words సరిగ్గా ఉన్నాయి. Spelling కూడా perfect.',
    fixEn: slip ? `Missed or misspelled: ${slip}. Every word must be spelled exactly.` : 'Every word is right and spelled correctly.',
  };
}

/** Answer Short Question as text. accepted = string or array; "a|b" lists alternatives. Right = 90, wrong = 10. */
export function scoreShortAnswer(accepted, answer) {
  const options = (Array.isArray(accepted) ? accepted : String(accepted ?? '').split('|')).map((a) => toWords(a).join(' ')).filter(Boolean);
  const given = toWords(answer).join(' ');
  const right = !!given && options.includes(given);
  const score = right ? MAX_SCORE : MIN_SCORE;
  return {
    failed: false, score, sub: {}, deterministic: true,
    line: right ? `${score}. Right answer.` : `${score}. Not that one.`,
    fixTe: right ? 'సరైన answer. ఇదే speed తో కొనసాగించు.' : `సరైన answer: ${String(options[0] ?? '')}.`,
    fixEn: right ? 'Correct. Keep that pace.' : `The answer was: ${String(options[0] ?? '')}.`,
  };
}

/** Accepted ASQ answers as a clean list of display strings ("a|b" strings and arrays both work). */
export const acceptedList = (accepted) => (Array.isArray(accepted) ? accepted : String(accepted ?? '').split('|')).map((a) => String(a).trim()).filter(Boolean);

/** True when `answer` equals any accepted answer, ignoring case and punctuation. */
export function answerMatches(accepted, answer) {
  const given = toWords(answer).join(' ');
  return !!given && acceptedList(accepted).some((a) => toWords(a).join(' ') === given);
}

/**
 * Ordered word diff for Write from Dictation: [{word, status:'ok'|'missed'|'extra'}].
 * 'ok' = right word in order, 'missed' = reference word not typed (or misspelled), 'extra' = typed word that is not in the reference.
 */
export function diffWords(reference, answer) {
  const ref = toWords(reference), ans = toWords(answer);
  const dp = Array.from({ length: ref.length + 1 }, () => new Array(ans.length + 1).fill(0));
  for (let i = ref.length - 1; i >= 0; i--) for (let j = ans.length - 1; j >= 0; j--) {
    dp[i][j] = ref[i] === ans[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  }
  const out = [];
  let i = 0, j = 0;
  while (i < ref.length || j < ans.length) {
    if (i < ref.length && j < ans.length && ref[i] === ans[j]) { out.push({ word: ref[i], status: 'ok' }); i++; j++; }
    else if (i < ref.length && (j >= ans.length || dp[i + 1][j] >= dp[i][j + 1])) { out.push({ word: ref[i], status: 'missed' }); i++; }
    else { out.push({ word: ans[j], status: 'extra' }); j++; }
  }
  return out;
}
