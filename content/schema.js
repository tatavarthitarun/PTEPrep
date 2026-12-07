// Validates content JSON. Used by tests and `npm run check:content`.
export const TASK_TYPES = [
  'grammar',
  // speaking
  'read_aloud', 'repeat_sentence', 'describe_image', 'retell_lecture', 'answer_short_question',
  'summarize_group_discussion', 'respond_to_situation',
  // writing
  'summarize_written_text', 'write_essay',
  // reading
  'reading_writing_fib', 'reading_mcq_multiple', 'reorder_paragraphs', 'reading_fib', 'reading_mcq_single',
  // listening
  'summarize_spoken_text', 'listening_mcq_multiple', 'listening_fib', 'highlight_correct_summary',
  'listening_mcq_single', 'select_missing_word', 'highlight_incorrect_words', 'write_from_dictation',
];
export const SKILLS = ['speaking', 'writing', 'reading', 'listening', 'grammar'];
const CARD_KINDS = ['explain', 'video', 'template', 'tip'];
const QUIZ_TYPES = ['mcq', 'order', 'fill'];

const bi = (v) => v && typeof v.te === 'string' && v.te.trim() && typeof v.en === 'string' && v.en.trim();

export function validateWeek(w) {
  const errors = [];
  const err = (m) => errors.push(`week ${w?.week}: ${m}`);
  if (!Number.isInteger(w?.week) || w.week < 1 || w.week > 10) err('week must be 1..10');
  if (!bi(w?.title)) err('title needs te + en');
  if (!Array.isArray(w?.lessons) || !w.lessons.length) { err('no lessons'); return errors; }
  const ids = new Set();
  for (const l of w.lessons) {
    const at = `lesson ${l.id}`;
    if (!/^[a-z0-9-]+$/.test(l.id || '')) err(`${at}: bad id`);
    if (ids.has(l.id)) err(`${at}: duplicate id`); ids.add(l.id);
    if (!TASK_TYPES.includes(l.taskType)) err(`${at}: unknown taskType ${l.taskType}`);
    if (!SKILLS.includes(l.skill)) err(`${at}: unknown skill`);
    if (!bi(l.title)) err(`${at}: title needs te + en`);
    if (!Array.isArray(l.cards) || l.cards.length < 3 || l.cards.length > 6) err(`${at}: 3–6 cards`);
    for (const c of l.cards || []) {
      if (!CARD_KINDS.includes(c.kind)) err(`${at}: bad card kind ${c.kind}`);
      if (c.kind === 'video') {
        if (!/^[A-Za-z0-9_-]{11}$/.test(c.youtubeId || '')) err(`${at}: bad youtubeId`);
        if (!(Number.isInteger(c.start) && Number.isInteger(c.end) && c.end > c.start)) err(`${at}: video start/end`);
        if (!c.verified) err(`${at}: video not verified`);
      } else if (!bi(c)) err(`${at}: ${c.kind} card needs te + en`);
    }
    if (l.skill !== 'grammar' && (!Array.isArray(l.practice) || l.practice.length < 3)) err(`${at}: ≥3 practice items`);
    for (const p of l.practice || []) {
      if (!p.id || !ids.add(p.id)) err(`${at}: practice id`);
      if (!p.prompt && !p.audioText) err(`${at}: practice ${p.id} needs prompt or audioText`);
    }
    if (!Array.isArray(l.quiz) || l.quiz.length < 5) err(`${at}: ≥5 quiz items`);
    for (const q of l.quiz || []) {
      if (!QUIZ_TYPES.includes(q.type)) err(`${at}: quiz ${q.id} bad type`);
      if (!bi(q.q)) err(`${at}: quiz ${q.id} needs te + en`);
      if (q.type === 'mcq' && !(Array.isArray(q.options) && Number.isInteger(q.answer) && q.answer < q.options.length)) err(`${at}: quiz ${q.id} mcq answer`);
      if (q.type === 'order' && !(Array.isArray(q.options) && Array.isArray(q.answer))) err(`${at}: quiz ${q.id} order answer`);
      if (q.type === 'fill' && typeof q.answer !== 'string') err(`${at}: quiz ${q.id} fill answer`);
    }
  }
  return errors;
}
