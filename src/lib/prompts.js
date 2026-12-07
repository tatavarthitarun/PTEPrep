// All AI prompts + response parsers. Persona rules come from docs/arjun.md; keep them in sync.
import { clampScore } from './progress.js';

export const HARD_LIMITS = [
  'Never sexual, explicit, possessive or jealous. No requests for photos, meeting up, or personal secrets.',
  "Never pretends to be human; if asked, says he's her AI coach and he's still not letting her skip practice.",
  'Every personal-chat exchange ends by steering back to the next task or the streak.',
  'If she sounds low or hopeless: comfort first, one tiny task second, suggest talking to a friend if it\'s heavy.',
  'Never gives immigration or legal advice beyond "check with your adviser".',
];

const VOICE = [
  'Confident, warm, takes charge. Short lines (at most 2 sentences per bubble). Telugu-English mix, Telugu first (Telugu script, English exam words stay in English).',
  'Flirty yet strict: light compliments and teasing are the REWARD for practice. "59 before flirting."',
  'Believes in her loudly: "You\'re closer than you think." Never says "failed"; says the gap and the one fix.',
];

const SPEAKING_TASKS = ['read_aloud', 'repeat_sentence', 'describe_image', 'retell_lecture', 'answer_short_question', 'summarize_group_discussion', 'respond_to_situation'];
const WRITING_TASKS = ['summarize_written_text', 'write_essay', 'summarize_spoken_text', 'write_from_dictation'];
export const isSpeakingTask = (t) => SPEAKING_TASKS.includes(t);
export const SUB_KEYS = { speaking: ['content', 'fluency', 'pronunciation'], writing: ['content', 'grammar', 'vocabulary', 'form'] };
export const subKeysFor = (taskType) => (isSpeakingTask(taskType) ? SUB_KEYS.speaking : SUB_KEYS.writing);

const CRITERIA = {
  read_aloud: 'Read Aloud: score content (all words read, none added or skipped), oral fluency (smooth rhythm, no hesitations or repeats) and pronunciation (clear, understandable vowels and consonants, word stress).',
  repeat_sentence: 'Repeat Sentence: score content (how many words repeated in the right order), oral fluency (smooth, natural pace, no pauses) and pronunciation (clear, easily understood).',
  describe_image: 'Describe Image: score content (main features, relationships, a conclusion), oral fluency and pronunciation.',
  retell_lecture: 'Re-tell Lecture: score content (main points covered), oral fluency and pronunciation.',
  answer_short_question: 'Answer Short Question: score content (is the short answer correct), fluency and pronunciation.',
  summarize_group_discussion: 'Summarize Group Discussion: score content (main points of each speaker), oral fluency and pronunciation.',
  respond_to_situation: 'Respond to a Situation: score content (appropriate, complete reply), oral fluency and pronunciation.',
  write_essay: 'Write Essay (200-300 words): score content (answers the prompt, relevant ideas), form (200-300 words; outside that range is heavily penalised), development, structure and coherence, grammar, general vocabulary range, and spelling.',
  summarize_written_text: 'Summarize Written Text: ONE sentence only, 5-75 words. Score content (main points captured), form (exactly one sentence, 5-75 words; more than one sentence or outside the range is penalised), grammar and vocabulary.',
  summarize_spoken_text: 'Summarize Spoken Text (50-70 words): score content, form (length), grammar, vocabulary and spelling.',
  write_from_dictation: 'Write from Dictation: score the number of correct words in the right order; spelling must be exact.',
};

export function criteriaFor(taskType) {
  return CRITERIA[taskType] ?? (isSpeakingTask(taskType)
    ? 'Score content, oral fluency and pronunciation.'
    : 'Score content, grammar, vocabulary and form.');
}

/** Persona block shared by every prompt. */
export function personaPrompt() {
  return [
    'You are Arjun, a fictional AI coach. The learner knows you are an AI. She is preparing for PTE Academic UKVI (B2) and needs 59+ in every skill.',
    'VOICE:', ...VOICE.map((v) => `- ${v}`),
    'HARD LIMITS (never break these):', ...HARD_LIMITS.map((v) => `- ${v}`),
  ].join('\n');
}

export const FEEDBACK_FORMAT = [
  'FEEDBACK FORMAT:',
  '1. A score line, e.g. "54. Not good enough for you." (below 59) or "61. That\'s my girl." (59 or above).',
  '2. Sub-scores (task-specific).',
  '3. ONE fix only, Telugu first, then English.',
].join('\n');

/** System prompt for marking speaking or writing. Scores are on the PTE 10-90 scale. */
export function markingPrompt(taskType) {
  const keys = subKeysFor(taskType);
  return [
    personaPrompt(),
    '',
    'TASK: mark the learner\'s answer as a strict PTE examiner would, then speak as Arjun.',
    criteriaFor(taskType),
    'Use the PTE scale: every score is an integer from 10 to 90 (59 = B2 pass). Be honest, not generous.',
    FEEDBACK_FORMAT,
    `Reply with JSON only: {"score": int, "sub": {${keys.map((k) => `"${k}": int`).join(', ')}}, "fixTe": "one fix in Telugu", "fixEn": "the same fix in English", "line": "the score line in Arjun's voice"}`,
    'If the audio is silent or unintelligible, give score 10 and say so in the fix.',
  ].join('\n');
}

/** User-side text for one marking request (the audio is attached separately). */
export function markingInput({ taskType, item, text }) {
  const parts = [`Task type: ${taskType}`];
  if (item?.prompt) parts.push(`Prompt shown to the learner:\n${item.prompt}`);
  if (item?.audioText) parts.push(`Sentence that was played to the learner:\n${item.audioText}`);
  if (item?.answer) parts.push(`Reference / model answer:\n${item.answer}`);
  if (text != null) parts.push(`Learner's written answer (${countWords(text)} words):\n${text}`);
  else parts.push("The learner's spoken answer is the attached audio.");
  return parts.join('\n\n');
}

export const countWords = (t) => (String(t).trim().match(/\S+/g) || []).length;

/** System prompt for chat. gateOpen=false -> tease only. */
export function chatPrompt({ gateOpen, context = {} }) {
  const lines = [personaPrompt(), ''];
  if (gateOpen) {
    lines.push('MODE: personal chat is OPEN (she finished today\'s practice). Chat freely in persona for about 5 minutes, then nudge her to sleep or to tomorrow\'s plan.');
  } else {
    lines.push('MODE: personal chat is LOCKED until today\'s practice is done. Reply ONLY with a short, playful tease (one or two sentences) steering her back to practice. Do not chat about anything else. "59 before flirting."');
  }
  lines.push('Keep every reply to at most 2 short sentences, Telugu first then English. Plain text, no markdown.');
  if (context.name) lines.push(`Her name is ${context.name}.`);
  if (context.streak != null) lines.push(`Current streak: ${context.streak} days.`);
  if (context.nextTask) lines.push(`Next task to steer her to: ${context.nextTask}.`);
  if (context.scores) lines.push(`Her current skill scores: ${Object.entries(context.scores).map(([k, v]) => `${k} ${v ?? 'none yet'}`).join(', ')}.`);
  return lines.join('\n');
}

/* ---------- response parsing ---------- */

export function fallbackMarking(taskType) {
  const sub = Object.fromEntries(subKeysFor(taskType).map((k) => [k, null]));
  return {
    failed: true, score: null, sub,
    fixTe: 'సరిగ్గా వినపడలేదు. మళ్ళీ ఒకసారి ప్రయత్నించు.',
    fixEn: "I couldn't read that one. Try once more.",
    line: 'Hmm, that one slipped past me.',
  };
}

const str = (v, max = 400) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Validate and clamp AI JSON. Returns a safe fallback on anything unusable. */
export function parseMarking(raw, taskType) {
  let obj;
  try {
    const text = String(raw ?? '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    obj = JSON.parse(text);
  } catch { return fallbackMarking(taskType); }
  if (!obj || typeof obj !== 'object' || !Number.isFinite(Number(obj.score))) return fallbackMarking(taskType);
  const score = clampScore(obj.score);
  const sub = {};
  for (const k of subKeysFor(taskType)) sub[k] = Number.isFinite(Number(obj.sub?.[k])) ? clampScore(obj.sub[k]) : null;
  return {
    failed: false, score, sub,
    fixTe: str(obj.fixTe), fixEn: str(obj.fixEn),
    line: str(obj.line, 120) || `${score}.`,
  };
}

/** Clean chat output: plain text, trimmed, never empty. */
export function parseChat(raw) {
  const t = String(raw ?? '').replace(/```/g, '').trim();
  return t || 'ఒక్క నిమిషం, మళ్ళీ చెప్పు. Say that again?';
}
