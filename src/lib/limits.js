// Soft daily caps and recording limits. Pure helpers here; the Firestore counter lives in store.js (useQuota).
export const DAILY_CAPS = { marks: 40, chats: 30 };
/** Full mock tests use their own AI counter ('mockMarks', used only by the mock runner) so a mock never eats the daily practice cap. */
export const MOCK_MARKS_CAP = 60;
const CAPS = { ...DAILY_CAPS, mockMarks: MOCK_MARKS_CAP };

/** Max recording length in seconds per task (chat voice notes use 'chat'). */
export const MAX_RECORD_SEC = {
  read_aloud: 40, repeat_sentence: 15, describe_image: 40, respond_to_situation: 40, retell_lecture: 40,
  summarize_group_discussion: 120, answer_short_question: 10, chat: 30,
};
/** Visible prep countdown (seconds) before recording starts, per task. 0 = none. */
export const PREP_SEC = { describe_image: 25, respond_to_situation: 10, retell_lecture: 10, summarize_group_discussion: 10, answer_short_question: 0 };
export const prepSec = (taskType) => PREP_SEC[taskType] ?? 0;
/** Soft timers for typed tasks (seconds); the learner is warned, never cut off. */
export const WRITE_TIMER_SEC = { summarize_written_text: 600, write_essay: 1200, summarize_spoken_text: 600 };
export const maxRecordSec = (taskType) => MAX_RECORD_SEC[taskType] ?? 40;

/** usage = {marks, chats} for one local date. Returns {ok, usage}: usage with the kind incremented, or unchanged when capped. */
export function consume(usage = {}, kind) {
  const cap = CAPS[kind];
  const used = Number(usage?.[kind]) || 0;
  if (!cap || used >= cap) return { ok: false, usage: { ...usage, [kind]: used } };
  return { ok: true, usage: { ...usage, [kind]: used + 1 } };
}

export const CAP_LINE = { te: 'ఈరోజుకి చాలు, పడుకో. రేపు మళ్ళీ test చేస్తా.', en: "That's enough for today — sleep, I'll test you tomorrow." };
