import { h, icons, waveSvg, fmtSec } from '../lib/dom.js';
import { findLesson, getDiagnostic } from '../lib/content.js';
import { getState, addAttempt, updateProfile } from '../lib/store.js';
import { markSpeaking, markWriting } from '../lib/ai.js';
import { isSpeakingTask, subLabel } from '../lib/prompts.js';
import { diffWords, acceptedList } from '../lib/scoring.js';
import { maxRecordSec } from '../lib/limits.js';
import { isExamMode, setExamMode, examWriteSec, setBudgetSec } from '../lib/exam.js';
import { holdToRecord, playBlob } from '../lib/recorder.js';
import { stopSpeaking } from '../lib/tts.js';
import { clampScore, PASS } from '../lib/progress.js';
import { taskLabel } from '../lib/plan.js';
import { avatarLink, bubbleTeEn } from './ui.js';
import { listenPlayer, questionCard, HIDE_AFTER_MS } from './quizcard.js';
import { chartNode, guidedSpeaking, listenOnce, softTimer, hardTimer, wordCounter, notesBox, audioSource, isGuided, isListenOnce, LISTEN_ONCE_TASKS, HAS_NOTES } from './practice-tasks.js';

const INTRO = {
  describe_image: ['ఈ image ని 25 సెకన్లు చూడు, తర్వాత 40 సెకన్లు మాట్లాడు.', 'Study the image for 25 seconds, then speak for 40.'],
  respond_to_situation: ['Situation విని, 10 సెకన్లు ఆలోచించి, 40 సెకన్లు సమాధానం చెప్పు.', 'Listen to the situation, think for 10 seconds, then reply for 40.'],
  retell_lecture: ['Lecture ఒక్కసారి విను. Notes రాసుకో, తర్వాత retell చెయ్యి.', 'Listen once, take notes, then retell it.'],
  summarize_group_discussion: ['ముగ్గురి discussion విను. Notes రాసుకో, తర్వాత summary చెప్పు.', 'Listen to the discussion, take notes, then summarize it.'],
  answer_short_question: ['ప్రశ్న విను, ఒక్క మాటలో సమాధానం చెప్పు.', 'Listen to the question and answer in a word or two.'],
  write_from_dictation: ['ఒక్కసారి విను, విన్నది exact గా టైప్ చెయ్యి. Spelling ముఖ్యం.', 'Listen once, then type exactly what you hear. Spelling counts.'],
  summarize_written_text: ['Passage చదివి ఒకే ఒక sentence లో summary రాయి.', 'Read the passage and summarize it in ONE sentence.'],
  write_essay: ['20 నిమిషాల్లో 200–300 words essay రాయి.', 'Write a 200–300 word essay in 20 minutes.'],
  summarize_spoken_text: ['Lecture ఒక్కసారి విను, notes రాసుకో, 50–70 words లో summarize చెయ్యి.', 'Listen once, take notes, then summarize in 50–70 words.'],
};
const MIC_MSG = {
  silence: ['మైక్ మూసుకుంది: 3 సెకన్లు ఆగావు', 'Mic closed: you paused 3 seconds'],
  no_voice: ['మైక్ మూసుకుంది: 3 సెకన్లలో మాట్లాడలేదు', 'Mic closed: no voice in 3 seconds'],
};
/** Minimum-score result for an answer that never happened (no AI call). */
const noAnswerRes = (fixTe, fixEn) => ({ score: 10, sub: {}, line: 'No answer, so the lowest score.', fixTe, fixEn });
const chipClass = (v) => (v >= PASS ? 'good' : v >= 50 ? 'mid' : 'low');

export default function practice({ lessonId }) {
  const isDiag = lessonId === 'diagnostic';
  const hit = isDiag ? (getDiagnostic() ? { lesson: getDiagnostic().lesson, week: { week: 0 } } : null) : findLesson(lessonId);
  if (!hit) return h('main', { class: 'screen center' }, h('p', {}, isDiag ? 'Your check is not ready yet.' : 'Lesson not found.'), h('a', { class: 'btn cta', href: '#/home' }, 'Back home'));
  const { lesson, week } = hit;
  const items = lesson.practice || [];
  const quiz = lesson.quiz || [];
  const before = getState().derived.scores[lesson.skill];
  let idx = 0, destroyed = false, rec = null, exam = isExamMode(), phase = 'items', itemStart = 0, busy = false;

  const sub = h('span', {});
  const pill = h('span', { class: 'pill' });
  const thread = h('div', { class: 'thread', 'aria-live': 'polite' });
  const composer = h('div', { class: 'composer' });
  const scroll = () => requestAnimationFrame(() => { thread.scrollTop = thread.scrollHeight; });
  const add = (n) => { thread.append(n); scroll(); return n; };

  /* exam mode switch (default off) */
  const sw = h('input', { type: 'checkbox', role: 'switch', id: 'exam-switch', checked: exam, 'aria-label': 'పరీక్ష మోడ్ / Exam mode' });
  const setClock = h('span', { class: 'soft-timer exam-timer', role: 'timer', hidden: true });
  const examBar = h('div', { class: 'exam-bar' },
    h('div', { class: 'exam-row' }, h('label', { class: 'exam-switch', for: 'exam-switch' }, sw, h('span', {}, 'పరీక్ష మోడ్ / Exam mode')), setClock),
    h('span', { class: 'exam-note te-line' }, 'అసలు పరీక్ష టైమింగ్. skip లేదు. 3 సెకన్లు మాట్లాడకపోతే మైక్ మూసుకుంటుంది.'),
    h('span', { class: 'exam-note en-line' }, 'Real exam timing, no skipping, mic closes after 3 seconds of silence.'));
  const busyOn = () => { busy = true; sw.disabled = true; };
  const busyOff = () => { busy = false; sw.disabled = false; };
  sw.onchange = () => {
    if (busy) { sw.checked = exam; return; }
    exam = setExamMode(sw.checked);
    stopSpeaking();
    if (phase === 'items') { while (thread.childNodes.length > itemStart) thread.lastChild.remove(); postItem(); } else if (phase === 'quiz') quizExamToggled();
  };

  const root = h('main', { class: 'screen', style: 'overflow:hidden;padding:0' },
    h('div', { class: 'chat-head' }, avatarLink(42),
      h('div', { class: 'who' }, h('b', {}, 'Rahul · practice'), sub), pill,
      h('a', { class: 'icon-btn', href: isDiag ? '#/welcome' : '#/home', 'aria-label': 'Leave practice' }, icons.close(20))),
    examBar, thread, composer);

  const refreshPill = () => { const m = getState().derived.plan.minLeft; pill.textContent = m ? `${m} min left` : 'Day done'; };
  const typing = () => add(h('div', { class: 'bubble' }, h('span', { class: 'typing' }, 'Rahul is listening…')));

  /* ---------- practice items ---------- */
  function postItem() {
    phase = 'items';
    itemStart = thread.childNodes.length;
    const item = items[idx];
    const taskType = item.taskType || lesson.taskType;
    sub.textContent = `${taskLabel(taskType)} · ${idx + 1} of ${items.length}`;
    refreshPill();
    const speaking = isSpeakingTask(taskType);
    const intro = INTRO[taskType] || (item.audioText && speaking
      ? ['ఒక్కసారి విను, తర్వాత అలాగే చెప్పు. Ready?', 'Listen once, then repeat. Ready?']
      : speaking ? ['ఇది గట్టిగా చెప్పు. Ready?', 'Say this out loud. Ready?']
      : ['నీ answer రాయి. Ready?', 'Write your answer. Ready?']);
    const b = bubbleTeEn(...intro);
    if (item.prompt) b.append(h('span', { class: 'prompt-text' }, item.prompt));
    if (item.chart) b.append(chartNode(item.chart));
    if (item.audioText && !isListenOnce(taskType, exam)) b.append(listenPlayer(item.audioText, { hideAfterMs: taskType === 'repeat_sentence' ? HIDE_AFTER_MS : 0 }));
    add(b);
    rec?.destroy(); rec = null;
    composer.replaceChildren(isGuided(taskType, exam) ? guidedComposer(item, taskType) : speaking ? speakingComposer(item, taskType) : writingComposer(item, taskType));
  }

  function feedbackBubble(res, ...extra) {
    if (res.failed) return bubbleTeEn(res.fixTe, res.fixEn);
    const line = res.line.startsWith(String(res.score)) ? res.line : `${res.score}. ${res.line}`;
    const b = h('div', { class: 'bubble' }, h('span', { style: `font-size:15px;font-weight:700;${res.score >= PASS ? 'color:var(--cta)' : ''}` }, line));
    const chips = Object.entries(res.sub).filter(([, v]) => v != null);
    if (chips.length) b.append(h('div', { class: 'chips' }, chips.map(([k, v]) => h('span', { class: `chip ${chipClass(v)}` }, `${subLabel(k)} ${v}`))));
    if (res.fixTe) b.append(h('span', { class: 'te-line' }, res.fixTe));
    if (res.fixEn) b.append(h('span', { class: 'en-line' }, res.fixEn));
    for (const x of extra) if (x) b.append(x);
    return b;
  }

  function record(item, taskType, res, extra = {}) {
    if (res.failed) return;
    addAttempt({ kind: isDiag ? 'diagnostic' : 'practice', lessonId, itemId: item.id, skill: item.skill || lesson.skill, taskType, score: res.score, ...extra });
    refreshPill();
  }

  function nextRow(label) {
    return h('button', { class: 'btn ghost', style: 'width:100%;min-height:44px', onclick: advance }, label);
  }
  function advance() {
    stopSpeaking();
    if (idx < items.length - 1) { idx++; postItem(); } else startQuiz();
  }
  const nextLabel = () => (idx < items.length - 1 ? 'Next item' : quiz.length ? 'Start the quiz' : 'Finish');

  function speakingComposer(item, taskType) {
    const btn = h('button', { class: 'rec-btn', 'aria-label': 'Hold to record your answer' }, icons.mic(26));
    const hint = h('span', { class: 'hint' }, 'Hold to answer');
    const slot = h('div', { style: 'width:100%' });
    rec?.destroy();
    rec = holdToRecord(btn, {
      maxSec: maxRecordSec(taskType),
      onState: (s) => {
        btn.classList.toggle('live', s === 'recording');
        hint.textContent = { recording: 'Recording… let go to send', denied: 'Microphone is blocked. Allow it in your browser settings.', short: 'Too short. Hold a little longer.', idle: 'Hold to answer' }[s];
      },
      onDone: async (blob, secs) => {
        btn.disabled = true; slot.replaceChildren();
        add(voiceNote(blob, secs));
        const t = typing(); busyOn();
        const res = await markSpeaking({ taskType, item, audioBlob: blob });
        t.remove(); busyOff();
        if (destroyed) return;
        add(feedbackBubble(res));
        record(item, taskType, res, { audio: true });
        btn.disabled = false; hint.textContent = 'Hold to try again';
        slot.replaceChildren(nextRow(nextLabel()));
      },
    });
    return h('div', { style: 'display:flex;flex-direction:column;align-items:center;gap:6px;width:100%' }, slot, btn, hint);
  }

  /** Describe Image, Respond to a Situation, Retell Lecture, Group Discussion, Short Question: prep timer, auto-record. */
  function guidedComposer(item, taskType) {
    const slot = h('div', { style: 'width:100%;display:flex;flex-direction:column;gap:6px' });
    const useExam = exam;
    const guide = guidedSpeaking({
      taskType, item, exam: useExam,
      onRecorded: async (blob, secs, info = {}) => {
        guide.node.hidden = true;
        const micClosed = useExam ? info.micClosed || null : null;
        const examExtra = useExam ? { examMode: true, ...(micClosed ? { micClosed } : {}) } : {};
        if (micClosed) add(bubbleTeEn(...MIC_MSG[micClosed]));
        const noAnswer = micClosed === 'no_voice';
        let res;
        if (noAnswer) res = noAnswerRes('మైక్ తెరిచిన వెంటనే మాట్లాడు.', 'Start speaking as soon as the mic opens.');
        else {
          add(voiceNote(blob, secs));
          const t = typing(); busyOn();
          res = await markSpeaking({ taskType, item, audioBlob: blob });
          t.remove(); busyOff();
          if (destroyed) return;
        }
        add(feedbackBubble(res, taskType === 'answer_short_question' && !res.failed ? shortAnswerVerdict(item, res) : null));
        record(item, taskType, res, noAnswer ? examExtra : { audio: true, ...examExtra });
        slot.replaceChildren(nextRow(nextLabel()), useExam ? null : h('button', { class: 'btn ghost', style: 'width:100%;min-height:44px', onclick: () => { slot.replaceChildren(); guide.node.hidden = false; guide.restart(); } }, 'Try again'));
        scroll();
      },
    });
    rec = guide;
    return h('div', { style: 'display:flex;flex-direction:column;gap:6px;width:100%' }, slot, guide.node);
  }

  /** Right or wrong only, with the accepted answer(s). */
  function shortAnswerVerdict(item, res) {
    const ok = res.score >= 50;
    return h('div', { class: `verdict ${ok ? 'ok' : 'no'}` }, h('b', {}, ok ? '✓ Correct' : '✗ Not this one'), h('span', {}, `Accepted: ${acceptedList(item.answer).join(' / ')}`));
  }

  function voiceNote(blob, secs) {
    const b = h('button', { 'aria-label': 'Play your recording' }, icons.play(14));
    b.onclick = () => playBlob(blob);
    return h('div', { class: 'voice-note' }, b, waveSvg(), h('span', {}, fmtSec(secs)));
  }

  function diffNode(item, text) {
    return h('div', { class: 'diff', role: 'group', 'aria-label': 'Word by word check' },
      diffWords(item.answer ?? item.audioText, text).map((d) => h('span', { class: `dw ${d.status}` }, d.status === 'ok' ? '✓ ' : '✗ ', d.word)));
  }

  function writingComposer(item, taskType) {
    const dictation = taskType === 'write_from_dictation';
    const listens = LISTEN_ONCE_TASKS.includes(taskType);
    const useExam = exam;
    const timerSec = examWriteSec(taskType, useExam);
    const timer = timerSec ? (useExam ? hardTimer(timerSec, () => expire()) : softTimer(timerSec)) : null;
    const counter = dictation ? null : wordCounter(taskType);
    const player = listens ? listenOnce(audioSource(taskType, item), { onDone: () => timer?.start(), hideAfterMs: dictation ? HIDE_AFTER_MS : 0 }) : null;
    if (timer && !listens) timer.start();
    const notes = HAS_NOTES.includes(taskType) ? notesBox() : null; // notes are never sent to the marker
    const ta = h('textarea', { 'aria-label': 'Your answer', placeholder: 'Type your answer here…' });
    const count = counter?.node ?? h('span', { class: 'count' });
    const send = h('button', { class: 'btn cta', disabled: true }, 'Send to Rahul');
    const slot = h('div', { style: 'width:100%;display:flex;flex-direction:column;gap:6px' });
    let submitted = false;
    ta.oninput = () => {
      const n = counter ? counter.update(ta.value) : ta.value.trim().split(/\s+/).filter(Boolean).length;
      send.disabled = n === 0;
    };
    async function submit(text, timedOut = false) {
      if (!text && !timedOut) return;
      if (submitted) return;
      if (useExam) { submitted = true; timer?.destroy(); ta.disabled = true; }
      send.disabled = true; slot.replaceChildren();
      if (text) add(h('div', { class: 'bubble mine' }, text));
      const t = typing(); busyOn();
      const res = text ? await markWriting({ taskType, item, text }) : noAnswerRes('సమయం లోపల ఏమీ రాయలేదు.', 'Nothing was typed before time ran out.');
      t.remove(); busyOff();
      if (destroyed) return;
      add(feedbackBubble(res, dictation && !res.failed ? diffNode(item, text) : null));
      record(item, taskType, res, useExam ? { examMode: true } : {});
      timer?.destroy();
      if (!dictation && (!useExam || res.failed)) { submitted = false; send.disabled = false; send.textContent = 'Send again'; }
      const model = item.answer && !dictation && !res.failed
        ? h('button', { class: 'btn ghost', style: 'width:100%;min-height:44px', onclick: (e) => {
          e.currentTarget.disabled = true;
          add(h('div', { class: 'bubble' }, h('b', {}, taskType === 'write_essay' ? "Rahul's model essay" : "Rahul's model answer"), h('span', { class: 'prompt-text' }, item.answer)));
        } }, taskType === 'write_essay' ? "See Rahul's model essay" : "See Rahul's model answer")
        : null;
      slot.replaceChildren(...[model, nextRow(nextLabel())].filter(Boolean));
    }
    /** Exam mode hard stop: lock the box and send whatever is typed. */
    function expire() { ta.disabled = true; if (notes) notes.disabled = true; submit(ta.value.trim(), true); }
    send.onclick = () => submit(ta.value.trim());
    rec = { destroy: () => { player?.destroy(); timer?.destroy(); } };
    return h('div', { class: 'write-box' }, slot, player?.node, notes, timer?.node, ta, counter?.warn,
      h('div', { class: 'write-row' }, count, send));
  }

  /* ---------- quiz ---------- */
  let qi = 0, correct = 0;
  const perSkill = {};
  // Exam mode, reading/listening sets: one shared countdown for the whole quiz (budget from lib/exam.js).
  let clockId = null, clockLeft = 0, curCard = null, answeredCur = false, qStart = 0, quizExamUsed = false, setEnded = false;
  const clockApplies = () => exam && !isDiag && (lesson.skill === 'reading' || lesson.skill === 'listening');
  const paintClock = () => { setClock.textContent = `సెట్ సమయం ${fmtSec(clockLeft)} / Set time ${fmtSec(clockLeft)}`; setClock.classList.toggle('bad', clockLeft <= 60); };
  const stopClock = () => { clearInterval(clockId); clockId = null; setClock.hidden = true; };
  function startClock(fromIdx) {
    stopClock();
    if (!clockApplies()) return;
    quizExamUsed = true;
    clockLeft = setBudgetSec(quiz.slice(fromIdx).map((q) => ({ skill: lesson.skill, clipSec: q.clipSec })));
    if (clockLeft <= 0) return;
    setClock.hidden = false; paintClock();
    clockId = setInterval(() => { clockLeft = Math.max(0, clockLeft - 1); paintClock(); if (clockLeft <= 0) endSet(); }, 1000);
  }
  /** Set clock hit zero: lock the card, count the rest as wrong, go to the normal result flow. */
  function endSet() {
    setEnded = true; stopClock(); stopSpeaking();
    curCard?.cleanup?.(); curCard?.lock?.();
    for (let k = answeredCur ? qi + 1 : qi; k < quiz.length; k++) if (quiz[k].skill) (perSkill[quiz[k].skill] ||= { ok: 0, n: 0 }).n++;
    add(bubbleTeEn('సమయం అయిపోయింది. మిగిలిన ప్రశ్నలు తప్పుగా లెక్క.', "Time's up. Unanswered questions count as wrong."));
    composer.replaceChildren(h('button', { class: 'btn cta', style: 'width:100%', onclick: finish }, 'See result'));
  }
  function quizExamToggled() {
    if (setEnded) return;
    curCard?.cleanup?.();
    if (!answeredCur) { while (thread.childNodes.length > qStart) thread.lastChild.remove(); }
    startClock(answeredCur ? qi + 1 : qi);
    if (!answeredCur) showQuestion();
  }

  function startQuiz() {
    rec?.destroy();
    phase = 'quiz';
    if (!quiz.length) return finish();
    add(bubbleTeEn('ఇప్పుడు చిన్న quiz. 70% కొడితే next level.', 'Quick quiz now. Hit 70% to unlock the next level.'));
    startClock(0);
    showQuestion();
  }

  function showQuestion() {
    const q = quiz[qi];
    sub.textContent = `Quiz · ${qi + 1} of ${quiz.length}`;
    composer.replaceChildren();
    answeredCur = false;
    qStart = thread.childNodes.length;
    curCard = questionCard(q, (ok) => {
      answeredCur = true;
      correct += ok ? 1 : 0;
      if (q.skill) { const s = (perSkill[q.skill] ||= { ok: 0, n: 0 }); s.n++; s.ok += ok ? 1 : 0; }
      composer.replaceChildren(h('button', { class: 'btn cta', style: 'width:100%', onclick: () => { qi++; qi < quiz.length ? showQuestion() : finish(); } }, qi < quiz.length - 1 ? 'Next' : 'See result'));
      scroll();
    }, { exam: clockApplies() });
    add(curCard);
  }

  function finish() {
    stopClock(); curCard?.cleanup?.();
    const pct = quiz.length ? correct / quiz.length : 1;
    if (isDiag) {
      for (const [skill, s] of Object.entries(perSkill)) addAttempt({ kind: 'diagnostic', lessonId, skill, score: clampScore(10 + 80 * (s.ok / s.n)) });
      updateProfile({ diagnosticAt: Date.now() });
      location.hash = '#/welcome';
      return;
    }
    if (quiz.length) addAttempt({ kind: 'quiz', lessonId, skill: lesson.skill, pct, ...(quizExamUsed ? { examMode: true } : {}) });
    sessionStorage.setItem('pte.lastResult', JSON.stringify({ lessonId, correct, total: quiz.length, pct, before, skill: lesson.skill, week: week.week }));
    location.hash = `#/result/${lessonId}`;
  }

  if (items.length) postItem(); else startQuiz();
  root.destroy = () => { destroyed = true; rec?.destroy(); clearInterval(clockId); curCard?.cleanup?.(); stopSpeaking(); };
  return root;
}
