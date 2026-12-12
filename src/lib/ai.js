// Gemini via Firebase AI Logic, Agent Platform backend (formerly Vertex AI; the SDK renamed VertexAIBackend, ADR 0002).
import { getAI, getGenerativeModel, AgentPlatformBackend, Schema, ThinkingLevel } from 'firebase/ai';
import { app } from './firebase.js';
import {
  markingPrompt, markingInput, chatPrompt, parseMarking, parseChat, subKeysFor, isSpeakingTask, isDeterministicTask, chatTurns,
} from './prompts.js';
import { scoreDictation, scoreShortAnswer } from './scoring.js';
import { safeChatReply } from './safety.js';
import { CAP_LINE } from './limits.js';
import { useQuota } from './store.js';

// Audio-capable models per https://firebase.google.com/docs/ai-logic/models.md.txt (fetched 2026-12-07).
// Change them here only; functions/scripts/sync-shared.mjs copies both names into functions/ for the reminders.
export const MARK_MODEL = 'gemini-4-hydrogen';
// Owner decision: chat quality matters, so chat stays on gemini-4-hydrogen too.
// Other valid Firebase AI Logic names (https://firebase.google.com/docs/ai-logic/models.md.txt, 2026-12-07):
//   gemini-3.8-flash, gemini-3.5-flash-lite (cheapest), gemini-4-neon and gemini-4-carbon (billing required).
export const CHAT_MODEL = 'gemini-4-hydrogen';
// Reminder copy (Cloud Functions only, never used by the app) is one short line, so it uses the cheapest listed model:
// gemini-3.5-flash-lite, "High-volume, cost-sensitive workhorse" per the Firebase AI Logic model list above.
// UNVERIFIED on the Vertex global endpoint the function calls; if reminders log "Gemini reminder failed", set this back to gemini-4-hydrogen.
export const REMINDER_MODEL = 'gemini-3.5-flash-lite';

export const MARK_MAX_TOKENS = 1500;
export const CHAT_MAX_TOKENS = 900;
// gemini-4-hydrogen rejects MINIMAL (HTTP 400, checked live 2026-12-07); LOW is its lowest level.
// Thinking tokens count toward maxOutputTokens (~220–340 at LOW), so the caps below leave room for them.
const THINKING = { thinkingLevel: ThinkingLevel.LOW };

// Set by main.js after the invite allowlist check. While false, NO AI call is ever made.
let aiAllowed = false;
export const setAiAllowed = (v) => { aiAllowed = !!v; };

const ai = getAI(app, { backend: new AgentPlatformBackend() });

function markingSchema(taskType) {
  const keys = subKeysFor(taskType);
  const properties = { score: Schema.integer(), fixTe: Schema.string(), fixEn: Schema.string(), line: Schema.string() };
  // Tasks without sub-scores (Answer Short Question) leave "sub" out of the schema entirely.
  if (keys.length) properties.sub = Schema.object({ properties: Object.fromEntries(keys.map((k) => [k, Schema.integer()])) });
  return Schema.object({ properties });
}

const blobToBase64 = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onloadend = () => resolve(String(r.result).split(',')[1]);
  r.onerror = reject;
  r.readAsDataURL(blob);
});

/** MediaRecorder types look like "audio/webm;codecs=opus"; Gemini wants the bare type. */
export const bareMime = (type) => (type || 'audio/webm').split(';')[0];

const refusal = (taskType) => {
  const r = parseMarking('', taskType);
  return { ...r, line: 'Rahul only coaches invited students.' };
};
const capped = (taskType) => ({ ...parseMarking('', taskType), capped: true, fixTe: CAP_LINE.te, fixEn: CAP_LINE.en, line: CAP_LINE.en });

async function mark(taskType, parts, quota = 'marks') {
  if (!aiAllowed) return refusal(taskType);
  if (!(await useQuota(quota))) return capped(taskType);
  const model = getGenerativeModel(ai, {
    model: MARK_MODEL,
    systemInstruction: markingPrompt(taskType),
    generationConfig: {
      responseMimeType: 'application/json', responseSchema: markingSchema(taskType),
      maxOutputTokens: MARK_MAX_TOKENS, thinkingConfig: THINKING,
    },
  });
  try {
    const res = await model.generateContent(parts);
    return parseMarking(res.response.text(), taskType);
  } catch (e) {
    console.warn('marking failed', e);
    return parseMarking('', taskType);
  }
}

/** quota: 'marks' (practice, default) or 'mockMarks' (full mock runner only).
 * -> {score, sub:{per-task keys}, fixTe, fixEn, line} (failed:true on error, capped:true at the daily cap) */
export async function markSpeaking({ taskType, item, audioBlob, quota = 'marks' }) {
  if (!aiAllowed) return refusal(taskType);
  const data = await blobToBase64(audioBlob);
  return mark(taskType, [markingInput({ taskType, item }), { inlineData: { data, mimeType: bareMime(audioBlob.type) } }], quota);
}

/** Writing tasks. Write from Dictation and text Answer Short Question are scored in code (no AI call, no quota). */
export async function markWriting({ taskType, item, text, quota = 'marks' }) {
  if (isDeterministicTask(taskType, { hasText: true })) {
    return taskType === 'write_from_dictation' ? scoreDictation(item?.answer ?? item?.audioText ?? '', text) : scoreShortAnswer(item?.answer, text);
  }
  return mark(taskType, [markingInput({ taskType, item, text })], quota);
}

/**
 * history: [{role:'user'|'arjun', text, audioBlob?}] last item is the new learner message.
 * Only that last message may carry audio; older turns are sent as text (see chatTurns). Last 12 messages only.
 * context: {name, streak, nextTask, scores}. Returns Rahul's reply text.
 */
export async function arjunChat({ history, gateOpen, context = {} }) {
  if (!aiAllowed) return 'Rahul only coaches invited students.';
  if (!(await useQuota('chats'))) return `${CAP_LINE.te}\n${CAP_LINE.en}`;
  const model = getGenerativeModel(ai, {
    model: CHAT_MODEL,
    systemInstruction: chatPrompt({ gateOpen, context }),
    generationConfig: { maxOutputTokens: CHAT_MAX_TOKENS, thinkingConfig: THINKING },
  });
  const turns = chatTurns(history, 12);
  const last = (history || []).at(-1);
  const contents = [];
  for (const [i, t] of turns.entries()) {
    const parts = [];
    if (t.text) parts.push({ text: t.text });
    if (t.audio && i === turns.length - 1 && last?.audioBlob) parts.push({ inlineData: { data: await blobToBase64(last.audioBlob), mimeType: bareMime(last.audioBlob.type) } });
    contents.push({ role: t.role, parts });
  }
  try {
    const res = await model.generateContent({ contents });
    return safeChatReply(parseChat(res.response.text()));
  } catch (e) {
    console.warn('chat failed', e);
    return parseChat('');
  }
}

export { isSpeakingTask };
