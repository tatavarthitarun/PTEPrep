// Full mock test scoring. PURE: no DOM, no Firebase. Unit-tested in tests/mock-scoring.test.js.
//
// ESTIMATE ONLY. Pearson partial-credit rules are applied per item, but the real PTE weights every item by a hidden
// scoring model. We combine items by "percent of max points" per skill and map that to 10-90. It is a practice
// estimate for the learner, never an official or predicted Pearson score. The UI must say so everywhere it shows it.
import { clampScore, MIN_SCORE, MAX_SCORE, SKILLS4 } from './progress.js';
import { toWords } from './scoring.js';

/** Tasks marked by the AI marker (score 10-90). Answer Short Question is AI-heard but counts as right/wrong. */
export const AI_TASKS = [
  'read_aloud', 'repeat_sentence', 'describe_image', 'retell_lecture', 'answer_short_question', 'summarize_group_discussion',
  'respond_to_situation', 'summarize_written_text', 'write_essay', 'summarize_spoken_text',
];
/** Rough weight (max points) of one AI-marked item inside a skill. Estimate only. */
export const AI_MAX = {
  read_aloud: 5, repeat_sentence: 5, describe_image: 6, retell_lecture: 6, summarize_group_discussion: 6, respond_to_situation: 5,
  summarize_written_text: 7, write_essay: 12, summarize_spoken_text: 10,
};
export const ASQ_RIGHT_AT = 50; // AI score at or above this counts as a right Answer Short Question

/** Which skills each task type feeds (integrated tasks feed two). personal_introduction feeds none (unscored). */
export const TASK_SKILLS = {
  personal_introduction: [],
  read_aloud: ['speaking', 'reading'],
  repeat_sentence: ['speaking', 'listening'],
  describe_image: ['speaking'],
  retell_lecture: ['speaking', 'listening'],
  answer_short_question: ['speaking', 'listening'],
  summarize_group_discussion: ['speaking', 'listening'],
  respond_to_situation: ['speaking', 'listening'],
  summarize_written_text: ['writing', 'reading'],
  write_essay: ['writing'],
  reading_writing_fib: ['reading', 'writing'],
  reading_mcq_multiple: ['reading'],
  reorder_paragraphs: ['reading'],
  reading_fib: ['reading'],
  reading_mcq_single: ['reading'],
  summarize_spoken_text: ['writing', 'listening'],
  listening_mcq_multiple: ['listening'],
  listening_fib: ['listening'],
  highlight_correct_summary: ['listening', 'reading'],
  listening_mcq_single: ['listening'],
  select_missing_word: ['listening'],
  highlight_incorrect_words: ['listening', 'reading'],
  write_from_dictation: ['listening', 'writing'],
};

const r2 = (n) => Math.round(n * 100) / 100;
const norm = (v) => String(v ?? '').trim().toLowerCase();
const uniqInts = (a) => [...new Set((Array.isArray(a) ? a : []).filter(Number.isInteger))];

/** Fill-in-the-blanks: 1 point per correct blank. Dropdown answers are option indexes, others are words. */
function fibPoints(item, resp) {
  const r = Array.isArray(resp) ? resp : [];
  if (item.taskType === 'reading_writing_fib') {
    const answers = (item.blanks || []).map((b) => b.answer);
    return { points: answers.filter((a, i) => r[i] === a).length, max: answers.length };
  }
  const answers = item.answers || [];
  return { points: answers.filter((a, i) => norm(r[i]) === norm(a) && norm(a) !== '').length, max: answers.length };
}

/** Multiple answers: +1 per correct pick, -1 per wrong pick, never below 0. */
export function multiPoints(answer, picked) {
  const right = new Set(answer);
  const picks = uniqInts(picked);
  const good = picks.filter((p) => right.has(p)).length;
  return { points: Math.max(0, good - (picks.length - good)), max: answer.length };
}

/** Re-order Paragraphs: 1 point per adjacent pair in the right order. order = original indexes as the learner arranged them. */
export function reorderPoints(order, n) {
  const max = Math.max(0, n - 1);
  const o = Array.isArray(order) ? order : [];
  if (o.length !== n || new Set(o).size !== n || !o.every((x) => Number.isInteger(x) && x >= 0 && x < n)) return { points: 0, max };
  let points = 0;
  for (let i = 0; i < n - 1; i++) if (o[i + 1] === o[i] + 1) points++;
  return { points, max };
}

/** Highlight Incorrect Words: +1 per correctly clicked wrong word, -1 per click on a right word, never below 0. */
export function highlightPoints(wrong, clicked) {
  const bad = new Set(wrong);
  const picks = uniqInts(clicked);
  const good = picks.filter((p) => bad.has(p)).length;
  return { points: Math.max(0, good - (picks.length - good)), max: wrong.length };
}

/** Write from Dictation: 1 point per correct word, ignoring case, punctuation and word order (like Pearson). */
export function dictationPoints(reference, typed) {
  const pool = new Map();
  for (const w of toWords(typed)) pool.set(w, (pool.get(w) || 0) + 1);
  let points = 0;
  const ref = toWords(reference);
  for (const w of ref) if ((pool.get(w) || 0) > 0) { points++; pool.set(w, pool.get(w) - 1); }
  return { points, max: ref.length };
}

/**
 * Score one item. resp is what the runner saved:
 *  - auto-marked types: the learner's picks (see each rule above); undefined = not answered = 0
 *  - AI-marked types: undefined (never reached) = 0, {zero:true} (no answer) = 0, {failed:true} (marking failed, excluded),
 *    {score: 10-90} (marked)
 * Returns {id, taskType, points, max, ai}. points === null means "could not be marked": left out of every total.
 */
export function scoreItem(item, resp) {
  const t = item.taskType;
  const base = { id: item.id, taskType: t, ai: AI_TASKS.includes(t) };
  if (t === 'personal_introduction') return { ...base, points: 0, max: 0 };
  if (t === 'answer_short_question') {
    if (!resp || resp.zero) return { ...base, points: 0, max: 1 };
    if (resp.failed || !Number.isFinite(Number(resp.score))) return { ...base, points: null, max: 1 };
    return { ...base, points: Number(resp.score) >= ASQ_RIGHT_AT ? 1 : 0, max: 1 };
  }
  if (base.ai) {
    const max = AI_MAX[t];
    if (!resp || resp.zero) return { ...base, points: 0, max };
    if (resp.failed || !Number.isFinite(Number(resp.score))) return { ...base, points: null, max };
    return { ...base, points: r2(((clampScore(resp.score) - MIN_SCORE) / (MAX_SCORE - MIN_SCORE)) * max), max };
  }
  let res;
  switch (t) {
    case 'reading_writing_fib': case 'reading_fib': case 'listening_fib': res = fibPoints(item, resp); break;
    case 'reading_mcq_multiple': case 'listening_mcq_multiple': res = multiPoints(item.answer, resp); break;
    case 'reorder_paragraphs': res = reorderPoints(resp, item.paragraphs?.length ?? 0); break;
    case 'highlight_incorrect_words': res = highlightPoints(item.wrong || [], resp); break;
    case 'write_from_dictation': res = dictationPoints(item.answer ?? item.audioText, resp); break;
    default: res = { points: resp === item.answer && Number.isInteger(resp) ? 1 : 0, max: 1 }; // single choice, HCS, SMW
  }
  return { ...base, ...res };
}

/** Skill estimates 10-90 (ESTIMATE) from scored items: percent of max points per skill. null = no scored items for that skill. */
export function skillEstimates(items) {
  const got = {}, max = {};
  for (const it of items) {
    if (it.points == null || !it.max) continue;
    for (const s of TASK_SKILLS[it.taskType] || []) { got[s] = (got[s] || 0) + it.points; max[s] = (max[s] || 0) + it.max; }
  }
  return Object.fromEntries(SKILLS4.map((s) => [s, max[s] ? clampScore(MIN_SCORE + (MAX_SCORE - MIN_SCORE) * (got[s] / max[s])) : null]));
}

/** {taskType: {got, max, pct, n, unmarked}} - pct is 0-100 over items that could be marked; null when nothing could be marked. */
export function perTaskBreakdown(items) {
  const out = {};
  for (const it of items) {
    if (it.taskType === 'personal_introduction') continue;
    const o = (out[it.taskType] ||= { got: 0, max: 0, n: 0, unmarked: 0 });
    o.n++;
    if (it.points == null) { o.unmarked++; continue; }
    o.got = r2(o.got + it.points); o.max = r2(o.max + it.max);
  }
  for (const o of Object.values(out)) o.pct = o.max ? Math.round((o.got / o.max) * 100) : null;
  return out;
}

/** Weakest task types first (lowest percent). Ties break by name so the order is stable. */
export function weakestTasks(perTask, n = 3) {
  return Object.entries(perTask)
    .filter(([, v]) => v.pct != null)
    .sort((a, b) => a[1].pct - b[1].pct || a[0].localeCompare(b[0]))
    .slice(0, n)
    .map(([taskType, v]) => ({ taskType, ...v }));
}

/** mock = parsed mock file, responses = {itemId: resp}. Returns {items, perTask, skills, unmarked}. */
export function scoreMock(mock, responses = {}) {
  const items = mock.parts.flatMap((p) => p.items).map((it) => scoreItem(it, responses[it.id]));
  return { items, perTask: perTaskBreakdown(items), skills: skillEstimates(items), unmarked: items.filter((i) => i.points == null).length };
}

/** Compact perTask for the saved attempt: {taskType: {got, max, pct}}. */
export const compactPerTask = (perTask) => Object.fromEntries(Object.entries(perTask).map(([k, v]) => [k, { got: v.got, max: v.max, pct: v.pct }]));
