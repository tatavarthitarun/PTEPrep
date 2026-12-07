// Gemini via Firebase AI Logic, Agent Platform backend (formerly Vertex AI; the SDK renamed VertexAIBackend, ADR 0002).
import { getAI, getGenerativeModel, AgentPlatformBackend, Schema } from 'firebase/ai';
import { app } from './firebase.js';
import { markingPrompt, markingInput, chatPrompt, parseMarking, parseChat, subKeysFor, isSpeakingTask } from './prompts.js';

// Current audio-capable model per https://firebase.google.com/docs/ai-logic/analyze-audio (fetched 2026-12-07).
// Change it here only.
export const MODEL_NAME = 'gemini-4-hydrogen';

const ai = getAI(app, { backend: new AgentPlatformBackend() });

function markingSchema(taskType) {
  const sub = Object.fromEntries(subKeysFor(taskType).map((k) => [k, Schema.integer()]));
  return Schema.object({
    properties: { score: Schema.integer(), sub: Schema.object({ properties: sub }), fixTe: Schema.string(), fixEn: Schema.string(), line: Schema.string() },
  });
}

const blobToBase64 = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onloadend = () => resolve(String(r.result).split(',')[1]);
  r.onerror = reject;
  r.readAsDataURL(blob);
});

/** MediaRecorder types look like "audio/webm;codecs=opus"; Gemini wants the bare type. */
export const bareMime = (type) => (type || 'audio/webm').split(';')[0];

async function mark(taskType, parts) {
  const model = getGenerativeModel(ai, {
    model: MODEL_NAME,
    systemInstruction: markingPrompt(taskType),
    generationConfig: { responseMimeType: 'application/json', responseSchema: markingSchema(taskType) },
  });
  try {
    const res = await model.generateContent(parts);
    return parseMarking(res.response.text(), taskType);
  } catch (e) {
    console.warn('marking failed', e);
    return parseMarking('', taskType);
  }
}

/** -> {score, sub:{content,fluency,pronunciation}, fixTe, fixEn, line} (failed:true on error) */
export async function markSpeaking({ taskType, item, audioBlob }) {
  const data = await blobToBase64(audioBlob);
  return mark(taskType, [markingInput({ taskType, item }), { inlineData: { data, mimeType: bareMime(audioBlob.type) } }]);
}

/** -> {score, sub:{content,grammar,vocabulary,form}, fixTe, fixEn, line} */
export async function markWriting({ taskType, item, text }) {
  return mark(taskType, [markingInput({ taskType, item, text })]);
}

/**
 * history: [{role:'user'|'arjun', text, audioBlob?}] last item is the new learner message.
 * context: {name, streak, nextTask, scores}. Returns Arjun's reply text.
 */
export async function arjunChat({ history, gateOpen, context = {} }) {
  const model = getGenerativeModel(ai, { model: MODEL_NAME, systemInstruction: chatPrompt({ gateOpen, context }) });
  const contents = [];
  for (const m of history.slice(-30)) {
    const parts = [];
    if (m.text) parts.push({ text: m.text });
    if (m.audioBlob) parts.push({ inlineData: { data: await blobToBase64(m.audioBlob), mimeType: bareMime(m.audioBlob.type) } });
    if (!parts.length) continue;
    contents.push({ role: m.role === 'arjun' ? 'model' : 'user', parts });
  }
  // The API requires the conversation to start with a user turn.
  while (contents.length && contents[0].role !== 'user') contents.shift();
  try {
    const res = await model.generateContent({ contents });
    return parseChat(res.response.text());
  } catch (e) {
    console.warn('chat failed', e);
    return parseChat('');
  }
}

export { isSpeakingTask };
