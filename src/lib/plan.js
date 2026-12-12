// Static 10-week plan (titles for weeks that have no content file yet). Matches docs/screens/LearnMap.
// Static 10-week plan, ordered by how much each task type contributes to the PTE skill scores (Pearson Score Guide, Dec 2026).
// `tasks` lists every scored task type taught that week; together weeks 2-8 cover all 22 task types (tests/plan.test.js).
export const PLAN = [
  { week: 1, title: 'Grammar you need', sub: '12 rules only · not a full course', tasks: ['grammar'] },
  { week: 2, title: 'Speaking I', sub: 'Read Aloud · Repeat Sentence', tasks: ['read_aloud', 'repeat_sentence'] },
  { week: 3, title: 'Speaking II', sub: 'Describe Image · Respond to a Situation', tasks: ['describe_image', 'respond_to_situation'] },
  { week: 4, title: 'Writing I', sub: 'Summarize Written Text · Write from Dictation', tasks: ['summarize_written_text', 'write_from_dictation'] },
  { week: 5, title: 'Writing II', sub: 'Essay · Summarize Spoken Text', tasks: ['write_essay', 'summarize_spoken_text'] },
  { week: 6, title: 'Speaking III', sub: 'Retell Lecture · Summarize Group Discussion · Answer Short Question', tasks: ['retell_lecture', 'summarize_group_discussion', 'answer_short_question'] },
  { week: 7, title: 'Reading', sub: 'Fill blanks (dropdown, drag & drop) · Reorder · MCQs', tasks: ['reading_fib', 'reading_writing_fib', 'reorder_paragraphs', 'reading_mcq_single', 'reading_mcq_multiple'] },
  { week: 8, title: 'Listening', sub: 'Highlight Incorrect Words · Highlight Correct Summary · Select Missing Word · Fill blanks · MCQs', tasks: ['highlight_incorrect_words', 'highlight_correct_summary', 'select_missing_word', 'listening_fib', 'listening_mcq_single', 'listening_mcq_multiple'] },
  { week: 9, title: 'Full mocks', sub: 'Real timing · all 4 skills', tasks: [] },
  { week: 10, title: 'Ready check', sub: 'App buffer 65+ twice → book official mock', tasks: [] },
];

export const TASK_LABEL = {
  read_aloud: 'Read Aloud', repeat_sentence: 'Repeat Sentence', describe_image: 'Describe Image', retell_lecture: 'Re-tell Lecture',
  answer_short_question: 'Answer Short Question', summarize_group_discussion: 'Summarize Group Discussion', respond_to_situation: 'Respond to a Situation',
  summarize_written_text: 'Summarize Written Text', write_essay: 'Write Essay', summarize_spoken_text: 'Summarize Spoken Text',
  write_from_dictation: 'Write from Dictation', grammar: 'Grammar', personal_introduction: 'Personal Introduction',
  reading_fib: 'Fill in the Blanks (dropdown)', reading_writing_fib: 'Fill in the Blanks (drag & drop)', reorder_paragraphs: 'Re-order Paragraphs',
  reading_mcq_single: 'Reading MCQ (one answer)', reading_mcq_multiple: 'Reading MCQ (many answers)', highlight_incorrect_words: 'Highlight Incorrect Words',
  highlight_correct_summary: 'Highlight Correct Summary', select_missing_word: 'Select Missing Word', listening_fib: 'Fill in the Blanks (type in)',
  listening_mcq_single: 'Listening MCQ (one answer)', listening_mcq_multiple: 'Listening MCQ (many answers)',
};
export const taskLabel = (t) => TASK_LABEL[t] ?? String(t || '').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
