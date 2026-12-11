// Exam mode: real PTE Academic UKVI timing (Pearson format pages, Dec 2026). Pure helpers, no DOM, no Firebase.
// Default OFF: with it off, practice behaves as before (limits.js values).
import { prepSec, MAX_RECORD_SEC, WRITE_TIMER_SEC } from './limits.js';

export const EXAM_KEY = 'pte.examMode';

/**
 * Per task type: prep = visible countdown before recording, max = answer length (s), audioOnce = clip plays once,
 * preAudioWait = wait before the clip (s), hardStop = clock ends the item, perItemBudget = share of a set clock (s).
 */
export const EXAM = {
  read_aloud: { prep: 35, max: MAX_RECORD_SEC.read_aloud, audioOnce: false, preAudioWait: 0, hardStop: false, perItemBudget: 0 },
  repeat_sentence: { prep: 0, max: 15, audioOnce: true, preAudioWait: 0, hardStop: false, perItemBudget: 0 },
  describe_image: { prep: 25, max: 40, audioOnce: false, preAudioWait: 0, hardStop: false, perItemBudget: 0 },
  retell_lecture: { prep: 10, max: 40, audioOnce: true, preAudioWait: 0, hardStop: false, perItemBudget: 0 },
  respond_to_situation: { prep: 10, max: 40, audioOnce: true, preAudioWait: 0, hardStop: false, perItemBudget: 0 },
  summarize_group_discussion: { prep: 10, max: 120, audioOnce: true, preAudioWait: 0, hardStop: false, perItemBudget: 0 },
  answer_short_question: { prep: 0, max: 10, audioOnce: true, preAudioWait: 0, hardStop: false, perItemBudget: 0 },
  summarize_written_text: { prep: 0, max: 600, audioOnce: false, preAudioWait: 0, hardStop: true, perItemBudget: 0 },
  write_essay: { prep: 0, max: 1200, audioOnce: false, preAudioWait: 0, hardStop: true, perItemBudget: 0 },
  summarize_spoken_text: { prep: 0, max: 600, audioOnce: true, preAudioWait: 0, hardStop: true, perItemBudget: 0 },
  write_from_dictation: { prep: 0, max: 0, audioOnce: true, preAudioWait: 0, hardStop: false, perItemBudget: 0 },
  // quiz sets: one shared clock per practice set
  reading: { prep: 0, max: 0, audioOnce: false, preAudioWait: 0, hardStop: true, perItemBudget: 90 },
  listening: { prep: 0, max: 0, audioOnce: true, preAudioWait: 0, hardStop: true, perItemBudget: 60 },
};
/** Listening clip length used when the item does not say (s, whole item including the clip). */
export const UNKNOWN_CLIP_ITEM_SEC = 90;
/** Wait before the clip, by quiz question type: mcq = MCQ single (5 s), fill = fill blanks (7 s), order = none. */
export const QUIZ_PRE_AUDIO_WAIT = { mcq: 5, fill: 7, order: 0 };
/** Mic rule: the mic closes after this long with no voice, or after this long of quiet once she has spoken. */
export const MIC_GATE_MS = 3000;

export function isExamMode() {
  try { return globalThis.localStorage?.getItem(EXAM_KEY) === '1'; } catch { return false; }
}
export function setExamMode(on) {
  try { if (on) globalThis.localStorage?.setItem(EXAM_KEY, '1'); else globalThis.localStorage?.removeItem(EXAM_KEY); } catch { /* storage blocked */ }
  return !!on;
}

export const examConfig = (taskType) => EXAM[taskType] ?? null;
/** Prep countdown seconds. Exam on: official value. Off: the gentle value from limits.js. */
export const examPrepSec = (taskType, exam = isExamMode()) => (exam ? (EXAM[taskType]?.prep ?? 0) : prepSec(taskType));
/** Longest recording (s). Exam on: official value. Off: limits.js. */
export const examMaxSec = (taskType, exam = isExamMode()) => (exam ? (EXAM[taskType]?.max ?? MAX_RECORD_SEC[taskType] ?? 40) : (MAX_RECORD_SEC[taskType] ?? 40));
/** Typed-task clock (s). Exam on: official limit, hard stop. Off: the soft timer value (0 = none). */
export const examWriteSec = (taskType, exam = isExamMode()) => (exam ? (EXAM[taskType]?.hardStop ? EXAM[taskType].max : 0) : (WRITE_TIMER_SEC[taskType] || 0));
/** Wait (s) before a quiz clip, by question type. */
export const quizPreAudioWait = (type) => QUIZ_PRE_AUDIO_WAIT[type] ?? 0;

/**
 * One shared countdown for a practice set. items: [{skill:'reading'|'listening', clipSec?}].
 * Reading 90 s each. Listening 60 s each + clip length when known, else 90 s per item. Other skills add nothing.
 */
export function setBudgetSec(items = []) {
  let total = 0;
  for (const it of items) {
    if (it?.skill === 'reading') total += EXAM.reading.perItemBudget;
    else if (it?.skill === 'listening') total += Number(it.clipSec) > 0 ? EXAM.listening.perItemBudget + Number(it.clipSec) : UNKNOWN_CLIP_ITEM_SEC;
  }
  return total;
}

/**
 * Pure silence detector for the mic rule. feed(rms, tMs) with a rising clock (ms).
 * Returns null, then once 'no_voice' (never spoke within noVoiceMs of the first sample) or 'silence' (spoke, then quiet for silenceMs).
 */
export function createSilenceGate({ noVoiceMs = MIC_GATE_MS, silenceMs = MIC_GATE_MS, threshold = 0.02 } = {}) {
  let t0 = null, lastVoice = null, fired = false;
  return {
    feed(rms, tMs) {
      if (fired) return null;
      if (t0 == null) t0 = tMs;
      if (rms >= threshold) lastVoice = tMs;
      if (lastVoice == null) { if (tMs - t0 >= noVoiceMs) { fired = true; return 'no_voice'; } return null; }
      if (tMs - lastVoice >= silenceMs) { fired = true; return 'silence'; }
      return null;
    },
    reset() { t0 = lastVoice = null; fired = false; },
  };
}
