// Static 10-week plan (titles for weeks that have no content file yet). Matches docs/screens/LearnMap.
export const PLAN = [
  { week: 1, title: 'Grammar you need', sub: '12 rules only · not a full course' },
  { week: 2, title: 'Speaking I', sub: 'Read Aloud · Repeat Sentence' },
  { week: 3, title: 'Speaking II', sub: 'Describe Image · Retell Lecture' },
  { week: 4, title: 'Writing I', sub: 'Summarize Text · email templates' },
  { week: 5, title: 'Writing II', sub: 'Essay template · 200–300 words' },
  { week: 6, title: 'Reading', sub: 'Fill blanks · reorder paragraphs' },
  { week: 7, title: 'Listening I', sub: 'Write from Dictation · Fill blanks' },
  { week: 8, title: 'Listening II', sub: 'Summarize Spoken Text · MCQs' },
  { week: 9, title: 'Full mocks', sub: 'Real timing · all 4 skills' },
  { week: 10, title: 'Ready check', sub: '65+ twice → book official mock' },
];

export const TASK_LABEL = {
  read_aloud: 'Read Aloud', repeat_sentence: 'Repeat Sentence', describe_image: 'Describe Image', retell_lecture: 'Re-tell Lecture',
  answer_short_question: 'Answer Short Question', summarize_group_discussion: 'Summarize Group Discussion', respond_to_situation: 'Respond to a Situation',
  summarize_written_text: 'Summarize Written Text', write_essay: 'Write Essay', summarize_spoken_text: 'Summarize Spoken Text',
  write_from_dictation: 'Write from Dictation', grammar: 'Grammar',
};
export const taskLabel = (t) => TASK_LABEL[t] ?? String(t || '').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
