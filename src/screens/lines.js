// Arjun's contextual one-liners for Home (static copy; the live AI voice lives in chat).
import { PASS } from '../lib/progress.js';

export function homeLine(d) {
  const known = Object.entries(d.scores).filter(([, v]) => v != null);
  if (!known.length) return ['ఈరోజు మొదటి అడుగు. 30 minutes, నేను పక్కనే ఉన్నా.', "Day one. 30 minutes, I'm right here."];
  if (!d.streak.doneToday) return ['ఈరోజు ఇంకా మొదలుపెట్టలేదు. Streak కాపాడుకో — ఒక్క card చాలు.', "You haven't started today. Save the streak — one card is enough."];
  const [skill, v] = known.sort((a, b) => a[1] - b[1])[0];
  if (v < PASS) return [`${v}? దగ్గరకొచ్చేశావ్. ${skill} మీద ఇంకొక్క voice note.`, `${v}? You're close. One more round on ${skill}.`];
  return ['అన్నీ 59 పైన. ఇప్పుడు 65 కోసం పట్టు.', 'Everything is above 59. Now push for 65.'];
}
