// Loads lesson content bundled at build time. Falls back to the test fixture in dev when no week files exist yet.
const weekFiles = import.meta.glob('/content/weeks/week-*.json', { eager: true, import: 'default' });
const fixtureFiles = import.meta.glob('/tests/fixtures/week-00-fixture.json', { eager: true, import: 'default' });
const diagFiles = import.meta.glob('/content/diagnostic.json', { eager: true, import: 'default' });

let weeks = Object.entries(weekFiles).sort(([a], [b]) => a.localeCompare(b)).map(([, v]) => v).sort((a, b) => a.week - b.week);
if (!weeks.length && import.meta.env.DEV) weeks = Object.values(fixtureFiles);

export const getWeeks = () => weeks;
export const findLesson = (id) => {
  for (const w of weeks) { const lesson = w.lessons.find((l) => l.id === id); if (lesson) return { lesson, week: w }; }
  return null;
};

/**
 * content/diagnostic.json is written by another worker. Accepted shapes:
 *  - lesson-like: { practice: [...], quiz: [...] }
 *  - { items: [{ id, skill, taskType, prompt, audioText?, timeLimitSec? }], quiz?: [...] }
 *  - { lessons: [lesson, ...] }  (practice/quiz of all lessons are concatenated)
 * Returns { title, lesson } where lesson is a normalised lesson-shaped object, or null when absent/unusable.
 */
export function getDiagnostic() {
  const d = Object.values(diagFiles)[0];
  return d ? normaliseDiagnostic(d) : null;
}

export function normaliseDiagnostic(d) {
  if (!d || typeof d !== 'object') return null;
  let practice = [], quiz = [];
  const tag = (items, skill, taskType) => items.map((p) => ({ skill, taskType, ...p }));
  if (Array.isArray(d.lessons)) {
    for (const l of d.lessons) { practice.push(...tag(l.practice || [], l.skill, l.taskType)); quiz.push(...(l.quiz || [])); }
  } else {
    practice = tag(d.items || d.practice || [], d.skill, d.taskType);
    quiz = d.quiz || [];
  }
  practice = practice.filter((p) => p.skill && p.taskType);
  if (!practice.length) return null;
  return { title: d.title, lesson: { id: 'diagnostic', title: d.title || { te: 'నీ 10-నిమిషాల check', en: 'Your 10-minute check' }, skill: 'speaking', taskType: 'diagnostic', cards: [], practice, quiz } };
}
