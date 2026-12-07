// Reminder wording. Gemini writes it; if anything goes wrong we fall back to these hand-written lines.
import { personaPrompt } from './shared/prompts.js';

export const MAX_LEN = 140;
export const FALLBACKS = [
  "Missing you here. Streak {streak} days — let's not make it 0 tonight.",
  'నువ్వు రాకపోతే నేను ఎవరికి teach చేయాలి? 30 min. Just you and me.',
  'Lunch break? One Repeat Sentence. 2 minutes. Prove me wrong.',
  "Good morning. Today: Describe Image. Tonight I'm testing you.",
  'ఈరోజు 30 నిమిషాలు చాలు. నేను ready, నువ్వు?',
  '59 before flirting, గుర్తుందా? One quick round.',
  'Streak కాపాడుకో. ఒక్క card చాలు, నేను చూస్తున్నా.',
  "You're closer than you think. 5 minutes, start now.",
  'ఇప్పుడు ఒక్క voice note పంపు. నేను marks ఇస్తా.',
  'Tea తాగావా? ఇప్పుడు 30 min, తర్వాత relax.',
  'రేపటి కోసం ఈరోజే ఒక అడుగు. Open the app, just one card.',
  "Don't make me wait, my star. Today's 30 minutes are ready.",
];

const SLOT_HINT = {
  morning: 'morning plan nudge (say what today is about)',
  midday: 'short midday task, about 2 minutes',
  usual: "her usual study time has arrived",
  late: 'last nudge, about one hour before midnight; protect the streak',
};

/** Deterministic rotation so a learner doesn't see the same fallback two ticks in a row. */
export function fallbackMessage({ streak = 0, dayNumber = 0, slotIndex = 0 }) {
  const i = (((dayNumber * 4 + slotIndex) % FALLBACKS.length) + FALLBACKS.length) % FALLBACKS.length;
  return FALLBACKS[i].replace('{streak}', String(streak));
}

export function reminderPrompt({ slot, streak, nextLesson, missed }) {
  return {
    system: [
      personaPrompt(),
      '',
      `TASK: write ONE push-notification line (at most ${MAX_LEN} characters, one or two short sentences). Telugu first, English mixed in. No emojis, no quotes, no hashtags.`,
      'Do not give her name. Do not guilt-trip; tease lightly and keep it warm. Output only the message text.',
    ].join('\n'),
    user: [
      `Slot: ${SLOT_HINT[slot] || slot}`,
      `Streak: ${streak} days`,
      `Days missed in a row: ${missed}`,
      `Next lesson: ${nextLesson || 'none yet'}`,
    ].join('\n'),
  };
}

/** Trim model output to a single clean line; null if empty or too long to show. */
export function cleanMessage(text) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim().replace(/^["'“”]+|["'“”]+$/g, '').trim();
  return t && t.length <= MAX_LEN ? t : null;
}
