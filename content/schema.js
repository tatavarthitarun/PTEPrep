// Validates content JSON. Used by tests and `npm run check:content`.
export const TASK_TYPES = [
  'grammar',
  // speaking (personal_introduction is unscored; it only appears in full mocks)
  'personal_introduction',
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

/* ---------- full mock tests: content/mocks/mock-NN.json ---------- */

/** Task types allowed in each part of a mock (Pearson Test Taker Score Guide, Jul 2025). */
export const MOCK_PART_TYPES = {
  1: ['personal_introduction', 'read_aloud', 'repeat_sentence', 'describe_image', 'retell_lecture', 'answer_short_question',
    'summarize_group_discussion', 'respond_to_situation', 'summarize_written_text', 'write_essay'],
  2: ['reading_writing_fib', 'reading_mcq_multiple', 'reorder_paragraphs', 'reading_fib', 'reading_mcq_single'],
  3: ['summarize_spoken_text', 'listening_mcq_multiple', 'listening_fib', 'highlight_correct_summary', 'listening_mcq_single',
    'select_missing_word', 'highlight_incorrect_words', 'write_from_dictation'],
};
const CHART_TYPES = ['bar', 'line', 'pie', 'table', 'process'];
const str = (v) => typeof v === 'string' && v.trim().length > 0;
const wc = (v) => (String(v ?? '').trim().match(/\S+/g) || []).length;
const isIdx = (n, len) => Number.isInteger(n) && n >= 0 && n < len;
/** Blank numbers found as {{n}} in a text, in order of appearance. */
const blankNums = (text) => [...String(text ?? '').matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1]));
const blanksOk = (nums) => nums.length > 0 && nums.every((n, i) => n === i);

/** Returns an array of error strings ([] = valid). */
export function validateMock(m) {
  const errors = [];
  const err = (m2) => errors.push(`mock ${m?.id}: ${m2}`);
  if (!/^[a-z0-9-]+$/.test(m?.id || '')) err('bad id');
  if (!bi(m?.title)) err('title needs te + en');
  if (!Array.isArray(m?.parts) || m.parts.length !== 3) { err('needs exactly 3 parts'); return errors; }
  const ids = new Set();
  m.parts.forEach((p, pi) => {
    const part = pi + 1;
    if (p?.part !== part) err(`parts[${pi}].part must be ${part}`);
    if (part > 1 && !(Number.isInteger(p?.clockSec) && p.clockSec > 0)) err(`part ${part}: clockSec must be a positive integer`);
    if (!Array.isArray(p?.items) || !p.items.length) { err(`part ${part}: no items`); return; }
    for (const it of p.items) {
      const at = `item ${it?.id}`;
      if (!str(it?.id)) { err(`part ${part}: item without id`); continue; }
      if (ids.has(it.id)) err(`${at}: duplicate id`); ids.add(it.id);
      if (!TASK_TYPES.includes(it.taskType)) { err(`${at}: unknown taskType ${it.taskType}`); continue; }
      if (!MOCK_PART_TYPES[part].includes(it.taskType)) err(`${at}: ${it.taskType} does not belong in part ${part}`);
      checkMockItem(it, (msg) => err(`${at} (${it.taskType}): ${msg}`));
    }
  });
  return errors;
}

function checkMockItem(it, e) {
  const opts = (min, max) => { if (!(Array.isArray(it.options) && it.options.length >= min && it.options.length <= max && it.options.every(str))) e(`options must be ${min}-${max} strings`); };
  const need = (...keys) => { for (const k of keys) if (!str(it[k])) e(`needs ${k}`); };
  switch (it.taskType) {
    case 'personal_introduction': need('prompt'); break;
    case 'read_aloud': need('prompt'); if (wc(it.prompt) > 60) e('prompt over 60 words'); break;
    case 'repeat_sentence':
      need('audioText', 'answer');
      if (wc(it.audioText) < 8 || wc(it.audioText) > 14) e('audioText must be 8-14 words');
      break;
    case 'describe_image':
      if (!(it.chart && typeof it.chart === 'object' && CHART_TYPES.includes(it.chart.type) && str(it.chart.title))) e('needs a chart object (type, title)');
      need('answer');
      break;
    case 'retell_lecture':
      need('audioText', 'answer');
      if (wc(it.audioText) < 150 || wc(it.audioText) > 200) e('audioText must be 150-200 words');
      break;
    case 'answer_short_question':
      need('audioText', 'answer');
      if (!(Array.isArray(it.accepted) && it.accepted.length && it.accepted.every(str))) e('accepted must be a non-empty array of strings');
      break;
    case 'summarize_group_discussion':
      if (!(Array.isArray(it.speakers) && it.speakers.length === 3 && it.speakers.every((s) => str(s?.name) && ['f', 'm'].includes(s?.voice) && str(s?.text)))) e('speakers must be 3 of {name, voice f|m, text}');
      need('answer');
      break;
    case 'respond_to_situation': need('prompt', 'audioText', 'answer'); break;
    case 'summarize_written_text':
      need('prompt', 'answer');
      if (wc(it.prompt) < 200 || wc(it.prompt) > 300) e('prompt must be 200-300 words');
      break;
    case 'write_essay': need('prompt', 'answer'); break;
    case 'reading_writing_fib': {
      need('text');
      const nums = blankNums(it.text);
      if (!blanksOk(nums)) e('text blanks must be {{0}}, {{1}}, ... in order');
      if (!(Array.isArray(it.blanks) && it.blanks.length === nums.length)) e('blanks count must match the {{n}} markers');
      else it.blanks.forEach((b, i) => { if (!(Array.isArray(b?.options) && b.options.length === 4 && b.options.every(str) && isIdx(b.answer, 4))) e(`blank ${i}: needs 4 options and an answer index`); });
      break;
    }
    case 'reading_mcq_multiple': case 'reading_mcq_single': {
      need('passage', 'question'); opts(4, 5);
      const n = it.options?.length ?? 0;
      if (it.taskType === 'reading_mcq_multiple') { if (!(Array.isArray(it.answer) && it.answer.length >= 2 && new Set(it.answer).size === it.answer.length && it.answer.every((a) => isIdx(a, n)))) e('answer must be an array of 2+ option indexes'); }
      else if (!isIdx(it.answer, n)) e('answer must be an option index');
      break;
    }
    case 'reorder_paragraphs':
      if (!(Array.isArray(it.paragraphs) && it.paragraphs.length >= 4 && it.paragraphs.length <= 5 && it.paragraphs.every(str))) e('paragraphs must be 4-5 strings in correct order');
      break;
    case 'reading_fib': {
      need('text');
      const nums = blankNums(it.text);
      if (!blanksOk(nums)) e('text blanks must be {{0}}, {{1}}, ... in order');
      if (!(Array.isArray(it.answers) && it.answers.length === nums.length && it.answers.every(str))) e('answers must have one word per blank');
      else if (!(Array.isArray(it.bank) && it.bank.every(str) && it.answers.every((a) => it.bank.includes(a)) && it.bank.length > it.answers.length)) e('bank must contain every answer plus distractors');
      break;
    }
    case 'summarize_spoken_text': need('audioText', 'answer'); break;
    case 'listening_mcq_multiple': case 'listening_mcq_single': {
      need('audioText', 'question'); opts(3, 5);
      const n = it.options?.length ?? 0;
      if (it.taskType === 'listening_mcq_multiple') { if (!(Array.isArray(it.answer) && it.answer.length >= 2 && new Set(it.answer).size === it.answer.length && it.answer.every((a) => isIdx(a, n)))) e('answer must be an array of 2+ option indexes'); }
      else if (!isIdx(it.answer, n)) e('answer must be an option index');
      break;
    }
    case 'listening_fib': {
      need('audioText', 'transcript');
      const nums = blankNums(it.transcript);
      if (!blanksOk(nums)) e('transcript blanks must be {{0}}, {{1}}, ... in order');
      if (!(Array.isArray(it.answers) && it.answers.length === nums.length && it.answers.every(str))) e('answers must have one word per blank');
      break;
    }
    case 'highlight_correct_summary': need('audioText'); opts(3, 4); if (!isIdx(it.answer, it.options?.length ?? 0)) e('answer must be an option index'); break;
    case 'select_missing_word': need('audioText'); opts(3, 5); if (!isIdx(it.answer, it.options?.length ?? 0)) e('answer must be an option index'); break;
    case 'highlight_incorrect_words': {
      need('audioText', 'transcript');
      const n = String(it.transcript ?? '').split(' ').length;
      if (!(Array.isArray(it.wrong) && it.wrong.length && new Set(it.wrong).size === it.wrong.length && it.wrong.every((w) => isIdx(w, n)))) e('wrong must list indexes into transcript.split(" ")');
      break;
    }
    case 'write_from_dictation': need('audioText', 'answer'); break;
    default: break;
  }
}
