// Pure helpers for the full mock runner: item order, shared clocks, resume after a reload. No DOM, no Firebase.
// Unit-tested in tests/mock-run.test.js. The clock is always a saved DEADLINE (ms since epoch), so a reload keeps counting.
import { EXAM } from './exam.js';

export const RUN_VERSION = 1;
export const runKey = (mockId) => `pte.mockrun.${mockId}`;

/** Flat ordered list [{part, n, item}] with the part number and 1-based position inside the whole test. */
export function flattenMock(mock) {
  const out = [];
  for (const p of mock.parts) for (const item of p.items) out.push({ part: p.part, clockSec: p.clockSec ?? 0, n: out.length + 1, item });
  return out;
}

/** Own 10/20-minute timers (s) for typed tasks with a hard stop. Summarize Spoken Text has its own 10 min before the Listening clock. */
export const itemTimerSec = (taskType) => (['summarize_written_text', 'write_essay', 'summarize_spoken_text'].includes(taskType) ? EXAM[taskType].max : 0);

/** True when the item runs on its part's shared clock (Reading, and Listening after Summarize Spoken Text). */
export const usesPartClock = (flatEntry) => flatEntry.part >= 2 && flatEntry.item.taskType !== 'summarize_spoken_text';

export function newRun(mockId, nowMs) {
  return {
    v: RUN_VERSION, mockId, startedAt: nowMs, idx: 0, introSeen: {}, deadlines: {}, itemDeadlines: {},
    started: {}, responses: {}, marks: {}, drafts: {}, finished: false, finishedAt: null, result: null,
  };
}

/** Parse a saved run; null when it is missing, corrupt or from another version/mock. */
export function parseRun(raw, mockId) {
  try {
    const r = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!r || r.v !== RUN_VERSION || r.mockId !== mockId || !Number.isInteger(r.idx) || r.idx < 0) return null;
    return { ...newRun(mockId, r.startedAt), ...r };
  } catch { return null; }
}

/** Start a part's shared clock once (idempotent). */
export function startPartClock(run, part, clockSec, nowMs) {
  if (!run.deadlines[part]) run.deadlines[part] = nowMs + clockSec * 1000;
  return run.deadlines[part];
}
/** Seconds left on a part clock; null when it has not started yet. Never below 0. */
export function partClockLeftSec(run, part, nowMs) {
  const d = run.deadlines[part];
  return d == null ? null : Math.max(0, Math.ceil((d - nowMs) / 1000));
}
export const partClockExpired = (run, part, nowMs) => run.deadlines[part] != null && nowMs >= run.deadlines[part];

/** Own timer for the current item (writing tasks): set once at first view, then reused after a reload. */
export function startItemTimer(run, item, nowMs) {
  const sec = itemTimerSec(item.taskType);
  if (!sec) return null;
  if (!run.itemDeadlines[item.id]) run.itemDeadlines[item.id] = nowMs + sec * 1000;
  return run.itemDeadlines[item.id];
}
export const itemTimerLeftSec = (run, item, nowMs) => (run.itemDeadlines[item.id] == null ? null : Math.max(0, Math.ceil((run.itemDeadlines[item.id] - nowMs) / 1000)));

/** First index at or after `from` that is not on an expired shared clock. Items skipped this way score 0. flat.length = finished. */
export function skipExpired(flat, run, from, nowMs) {
  let i = from;
  while (i < flat.length && usesPartClock(flat[i]) && partClockExpired(run, flat[i].part, nowMs)) i++;
  return i;
}
export const nextIndex = (flat, run, nowMs) => skipExpired(flat, run, run.idx + 1, nowMs);

/** True when this item is the first of its part (the part intro screen shows before it). */
export const isPartStart = (flat, i) => i === 0 || flat[i - 1].part !== flat[i].part;

const SPEAKING = ['personal_introduction', 'read_aloud', 'repeat_sentence', 'describe_image', 'retell_lecture', 'answer_short_question', 'summarize_group_discussion', 'respond_to_situation'];
const HAS_AUDIO = ['summarize_spoken_text', 'listening_mcq_multiple', 'listening_fib', 'highlight_correct_summary', 'listening_mcq_single', 'select_missing_word', 'highlight_incorrect_words', 'write_from_dictation'];

/**
 * What to do with an item that was already on screen when the page reloaded.
 *  'fresh'   - first time: show normally
 *  'lose'    - speaking: the recording and the one-time audio are gone, so the item scores 0 and we move on
 *  'noaudio' - listening: the clip already played once and cannot play again; show the answer area (draft restored)
 *  'restore' - reading and writing: show it again with the saved draft and the same deadline
 */
export function resumePolicy(taskType, wasStarted) {
  if (!wasStarted) return 'fresh';
  if (SPEAKING.includes(taskType)) return 'lose';
  if (HAS_AUDIO.includes(taskType)) return 'noaudio';
  return 'restore';
}

/** Seeded shuffle (same order after a reload). Never returns the original order for 2+ items. */
export function seededShuffle(arr, seed) {
  let h = 2166136261;
  for (const c of String(seed)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  const rnd = () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const a = arr.map((_, i) => i);
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  if (a.length > 1 && a.every((v, i) => v === i)) a.push(a.shift());
  return a; // permutation of original indexes
}

/** Split "text {{0}} more {{1}}" into [{t:'text',v}|{t:'blank',i}]. */
export function splitBlanks(text) {
  const out = [];
  let last = 0;
  for (const m of String(text ?? '').matchAll(/\{\{(\d+)\}\}/g)) {
    if (m.index > last) out.push({ t: 'text', v: text.slice(last, m.index) });
    out.push({ t: 'blank', i: Number(m[1]) });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ t: 'text', v: text.slice(last) });
  return out;
}

/**
 * Build the responses map scoring needs from a saved run. AI items: no-answer -> {zero}, marked -> mark, answered but the
 * mark never arrived (reload, error, daily cap) -> {failed} (left out of the totals, never counted as a 0).
 */
export function responsesFromRun(run, flat, aiTasks) {
  const out = {};
  for (const { item } of flat) {
    const r = run.responses[item.id];
    if (!aiTasks.includes(item.taskType)) { if (r !== undefined) out[item.id] = r; continue; }
    if (r === undefined) continue;               // never reached: 0
    if (r?.zero) { out[item.id] = { zero: true }; continue; }
    const m = run.marks[item.id];
    out[item.id] = m && !m.failed && Number.isFinite(m.score) ? { score: m.score } : { failed: true };
  }
  return out;
}
