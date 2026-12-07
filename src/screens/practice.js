import { h, icons, waveSvg, fmtSec } from '../lib/dom.js';
import { findLesson, getDiagnostic } from '../lib/content.js';
import { getState, addAttempt, updateProfile } from '../lib/store.js';
import { markSpeaking, markWriting } from '../lib/ai.js';
import { isSpeakingTask, countWords } from '../lib/prompts.js';
import { holdToRecord, playBlob } from '../lib/recorder.js';
import { speak, stopSpeaking } from '../lib/tts.js';
import { clampScore, PASS } from '../lib/progress.js';
import { taskLabel } from '../lib/plan.js';
import { avatarLink, bubbleTeEn } from './ui.js';

const WRITING_LIMITS = { write_essay: [200, 300], summarize_written_text: [5, 75], summarize_spoken_text: [50, 70] };
const chipClass = (v) => (v >= PASS ? 'good' : v >= 50 ? 'mid' : 'low');
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export default function practice({ lessonId }) {
  const isDiag = lessonId === 'diagnostic';
  const hit = isDiag ? (getDiagnostic() ? { lesson: getDiagnostic().lesson, week: { week: 0 } } : null) : findLesson(lessonId);
  if (!hit) return h('main', { class: 'screen center' }, h('p', {}, isDiag ? 'Your check is not ready yet.' : 'Lesson not found.'), h('a', { class: 'btn cta', href: '#/home' }, 'Back home'));
  const { lesson, week } = hit;
  const items = lesson.practice || [];
  const quiz = lesson.quiz || [];
  const before = getState().derived.scores[lesson.skill];
  let idx = 0, destroyed = false, rec = null;

  const sub = h('span', {});
  const pill = h('span', { class: 'pill' });
  const thread = h('div', { class: 'thread', 'aria-live': 'polite' });
  const composer = h('div', { class: 'composer' });
  const scroll = () => requestAnimationFrame(() => { thread.scrollTop = thread.scrollHeight; });
  const add = (n) => { thread.append(n); scroll(); return n; };

  const root = h('main', { class: 'screen', style: 'overflow:hidden;padding:0' },
    h('div', { class: 'chat-head' }, avatarLink(42),
      h('div', { class: 'who' }, h('b', {}, 'Arjun · practice'), sub), pill,
      h('a', { class: 'icon-btn', href: isDiag ? '#/welcome' : '#/home', 'aria-label': 'Leave practice' }, icons.close(20))),
    thread, composer);

  const refreshPill = () => { const m = getState().derived.plan.minLeft; pill.textContent = m ? `${m} min left` : 'Day done'; };
  const typing = () => add(h('div', { class: 'bubble' }, h('span', { class: 'typing' }, 'Arjun is listening…')));

  /* ---------- practice items ---------- */
  function listenPlayer(text) {
    const lab = h('span', { class: 'lab' }, 'Tap to listen');
    const btn = h('button', { 'aria-label': 'Play the audio' }, icons.play(16));
    btn.onclick = () => { lab.textContent = 'Playing…'; speak(text, { onEnd: () => { lab.textContent = 'Played, tap to replay'; } }); };
    return h('div', { class: 'listen' }, btn, h('span', { class: 'track' }), lab);
  }

  function postItem() {
    const item = items[idx];
    const taskType = item.taskType || lesson.taskType;
    sub.textContent = `${taskLabel(taskType)} · ${idx + 1} of ${items.length}`;
    refreshPill();
    const speaking = isSpeakingTask(taskType);
    const intro = item.audioText && speaking
      ? ['ఒక్కసారి విను, తర్వాత అలాగే చెప్పు. Ready?', 'Listen once, then repeat. Ready?']
      : speaking ? ['ఇది గట్టిగా చెప్పు. Ready?', 'Say this out loud. Ready?']
      : ['నీ answer రాయి. Ready?', 'Write your answer. Ready?'];
    const b = bubbleTeEn(...intro);
    if (item.prompt) b.append(h('span', { class: 'prompt-text' }, item.prompt));
    if (item.audioText) b.append(listenPlayer(item.audioText));
    add(b);
    composer.replaceChildren(speaking ? speakingComposer(item, taskType) : writingComposer(item, taskType));
  }

  function feedbackBubble(res) {
    if (res.failed) return bubbleTeEn(res.fixTe, res.fixEn);
    const line = res.line.startsWith(String(res.score)) ? res.line : `${res.score}. ${res.line}`;
    const b = h('div', { class: 'bubble' }, h('span', { style: `font-size:15px;font-weight:700;${res.score >= PASS ? 'color:var(--cta)' : ''}` }, line));
    const chips = Object.entries(res.sub).filter(([, v]) => v != null);
    if (chips.length) b.append(h('div', { class: 'chips' }, chips.map(([k, v]) => h('span', { class: `chip ${chipClass(v)}` }, `${cap(k)} ${v}`))));
    if (res.fixTe) b.append(h('span', { class: 'te-line' }, res.fixTe));
    if (res.fixEn) b.append(h('span', { class: 'en-line' }, res.fixEn));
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
      maxSec: item.timeLimitSec || 40,
      onState: (s) => {
        btn.classList.toggle('live', s === 'recording');
        hint.textContent = { recording: 'Recording… let go to send', denied: 'Microphone is blocked. Allow it in your browser settings.', short: 'Too short. Hold a little longer.', idle: 'Hold to answer' }[s];
      },
      onDone: async (blob, secs) => {
        btn.disabled = true; slot.replaceChildren();
        add(voiceNote(blob, secs));
        const t = typing();
        const res = await markSpeaking({ taskType, item, audioBlob: blob });
        t.remove();
        if (destroyed) return;
        add(feedbackBubble(res));
        record(item, taskType, res, { audio: true });
        btn.disabled = false; hint.textContent = 'Hold to try again';
        slot.replaceChildren(nextRow(nextLabel()));
      },
    });
    return h('div', { style: 'display:flex;flex-direction:column;align-items:center;gap:6px;width:100%' }, slot, btn, hint);
  }

  function voiceNote(blob, secs) {
    const b = h('button', { 'aria-label': 'Play your recording' }, icons.play(14));
    b.onclick = () => playBlob(blob);
    return h('div', { class: 'voice-note' }, b, waveSvg(), h('span', {}, fmtSec(secs)));
  }

  function writingComposer(item, taskType) {
    const [lo, hi] = WRITING_LIMITS[taskType] || [0, 0];
    const ta = h('textarea', { 'aria-label': 'Your answer', placeholder: 'Type your answer here…' });
    const count = h('span', { class: 'count' }, '0 words');
    const send = h('button', { class: 'btn cta', disabled: true }, 'Send to Arjun');
    const slot = h('div', { style: 'width:100%' });
    ta.oninput = () => {
      const n = countWords(ta.value);
      count.textContent = `${n} words${hi ? ` · aim ${lo}–${hi}` : ''}`;
      count.classList.toggle('bad', !!hi && n > 0 && (n < lo || n > hi));
      send.disabled = n === 0;
    };
    send.onclick = async () => {
      const text = ta.value.trim(); if (!text) return;
      send.disabled = true; slot.replaceChildren();
      add(h('div', { class: 'bubble mine' }, text));
      const t = typing();
      const res = await markWriting({ taskType, item, text });
      t.remove();
      if (destroyed) return;
      add(feedbackBubble(res));
      record(item, taskType, res);
      send.disabled = false; send.textContent = 'Send again';
      slot.replaceChildren(nextRow(nextLabel()));
    };
    return h('div', { class: 'write-box' }, slot, ta, h('div', { class: 'write-row' }, count, send));
  }

  /* ---------- quiz ---------- */
  let qi = 0, correct = 0;
  const perSkill = {};

  function startQuiz() {
    rec?.destroy();
    if (!quiz.length) return finish();
    add(bubbleTeEn('ఇప్పుడు చిన్న quiz. 70% కొడితే next level.', 'Quick quiz now. Hit 70% to unlock the next level.'));
    showQuestion();
  }

  function showQuestion() {
    const q = quiz[qi];
    sub.textContent = `Quiz · ${qi + 1} of ${quiz.length}`;
    composer.replaceChildren();
    const card = h('div', { class: 'quiz-card' }, h('span', { class: 'q-te te' }, q.q.te), h('span', { class: 'q-en' }, q.q.en));
    const body = h('div', { style: 'display:flex;flex-direction:column;gap:8px' });
    card.append(body);
    add(card);
    const done = (ok, shown) => {
      correct += ok ? 1 : 0;
      if (q.skill) { const s = (perSkill[q.skill] ||= { ok: 0, n: 0 }); s.n++; s.ok += ok ? 1 : 0; }
      card.append(h('span', { class: 'why', style: `color:${ok ? 'var(--ok)' : 'var(--flame)'};font-weight:700` }, ok ? 'Correct' : `Not this time${shown ? `: ${shown}` : ''}`));
      if (q.why) card.append(h('span', { class: 'why te' }, q.why.te), h('span', { class: 'q-en' }, q.why.en));
      composer.replaceChildren(h('button', { class: 'btn cta', style: 'width:100%', onclick: () => { qi++; qi < quiz.length ? showQuestion() : finish(); } }, qi < quiz.length - 1 ? 'Next' : 'See result'));
      scroll();
    };
    if (q.type === 'mcq') {
      q.options.forEach((o, k) => {
        const b = h('button', { class: 'opt' }, o);
        b.onclick = () => {
          body.querySelectorAll('.opt').forEach((x, j) => { x.disabled = true; x.classList.toggle('right', j === q.answer); x.classList.toggle('wrong', j === k && k !== q.answer); });
          done(k === q.answer, q.options[q.answer]);
        };
        body.append(b);
      });
    } else if (q.type === 'order') {
      const picked = [];
      const line = h('span', { class: 'q-en' }, 'Tap in the right order.');
      const btns = q.options.map((o, k) => {
        const b = h('button', { class: 'opt' }, o);
        b.onclick = () => {
          picked.push(k); b.disabled = true; b.classList.add('sel'); b.textContent = `${picked.length}. ${o}`;
          if (picked.length === q.options.length) {
            const ok = picked.every((p, j) => p === q.answer[j]);
            btns.forEach((x) => { x.disabled = true; });
            done(ok, q.answer.map((a) => q.options[a]).join(' → '));
          }
        };
        return b;
      });
      body.append(line, ...btns);
    } else {
      const input = h('input', { class: 'fill-input', 'aria-label': 'Your answer', autocomplete: 'off', autocapitalize: 'none' });
      const check = h('button', { class: 'btn ghost', style: 'min-height:44px', onclick: () => {
        input.disabled = check.disabled = true;
        done(input.value.trim().toLowerCase() === String(q.answer).trim().toLowerCase(), q.answer);
      } }, 'Check');
      body.append(input, check);
    }
  }

  function finish() {
    const pct = quiz.length ? correct / quiz.length : 1;
    if (isDiag) {
      for (const [skill, s] of Object.entries(perSkill)) addAttempt({ kind: 'diagnostic', lessonId, skill, score: clampScore(10 + 80 * (s.ok / s.n)) });
      updateProfile({ diagnosticAt: Date.now() });
      location.hash = '#/welcome';
      return;
    }
    if (quiz.length) addAttempt({ kind: 'quiz', lessonId, skill: lesson.skill, pct });
    sessionStorage.setItem('pte.lastResult', JSON.stringify({ lessonId, correct, total: quiz.length, pct, before, skill: lesson.skill, week: week.week }));
    location.hash = `#/result/${lessonId}`;
  }

  if (items.length) postItem(); else startQuiz();
  root.destroy = () => { destroyed = true; rec?.destroy(); stopSpeaking(); };
  return root;
}
