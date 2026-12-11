import { h, icons } from '../lib/dom.js';
import { speak, stopSpeaking } from '../lib/tts.js';
import { quizPreAudioWait } from '../lib/exam.js';

export const AUDIO_FALLBACK_MSG = 'Audio not available on this phone — read it instead';
export const HIDE_AFTER_MS = 3000;

/**
 * Shown when speech cannot play. Always shows the text. With hideAfterMs the text disappears after that long
 * (memory tasks such as Write from Dictation); onShown() fires once the learner can move on (immediately, or after the hide).
 */
export function audioFallbackCard(text, { hideAfterMs = 0, onShown, onDone } = {}) {
  const body = h('span', { class: 'prompt-text', role: 'status' }, text);
  const card = h('div', { class: 'audio-fallback bubble', role: 'group', 'aria-label': 'Audio not available' }, h('b', {}, AUDIO_FALLBACK_MSG), body);
  onShown?.();
  if (hideAfterMs > 0) {
    body.after(h('span', { class: 'hint' }, `The text hides in ${Math.round(hideAfterMs / 1000)} seconds. Remember it.`));
    setTimeout(() => { card.replaceChildren(h('b', {}, AUDIO_FALLBACK_MSG), h('span', { class: 'hint' }, 'Hidden now. Type what you remember.')); onDone?.(); }, hideAfterMs);
  } else if (onDone) {
    card.append(h('button', { class: 'btn ghost', style: 'width:100%;min-height:44px', onclick: (e) => { e.currentTarget.disabled = true; onDone(); } }, 'I have read it'));
  }
  return card;
}

/** "Tap to listen" player that reads text aloud with the browser voice. Falls back to showing the text if audio fails. */
export function listenPlayer(text, { hideAfterMs = 0 } = {}) {
  const lab = h('span', { class: 'lab' }, 'Tap to listen');
  const btn = h('button', { 'aria-label': 'Play the audio' }, icons.play(14));
  const wrap = h('div', { class: 'listen-wrap', style: 'display:flex;flex-direction:column;gap:6px' });
  const showFallback = () => { lab.textContent = 'Audio not available'; wrap.querySelector('.audio-fallback')?.remove(); wrap.append(audioFallbackCard(text, { hideAfterMs })); };
  btn.onclick = () => { lab.textContent = 'Playing…'; speak(text, { onEnd: () => { lab.textContent = 'Played, tap to replay'; }, onFallback: showFallback }); };
  wrap.append(h('div', { class: 'listen' }, btn, h('span', { class: 'track' }), lab));
  return wrap;
}

/**
 * Exam mode clip: wait (by question type), then the clip plays once automatically. No replay button.
 * Returns {node, destroy}.
 */
export function examClip(text, waitSec) {
  const lab = h('span', { class: 'lab' });
  const wrap = h('div', { class: 'listen-wrap', style: 'display:flex;flex-direction:column;gap:6px' }, h('div', { class: 'listen' }, h('span', { class: 'track' }), lab));
  let id = null, left = waitSec;
  const play = () => {
    lab.textContent = 'ఒక్కసారే వినిపిస్తుంది / Playing once…';
    speak(text, { onEnd: () => { lab.textContent = 'అయిపోయింది / Played'; }, onFallback: () => { lab.textContent = 'Audio not available'; wrap.append(audioFallbackCard(text)); } });
  };
  if (left <= 0) play();
  else {
    const paint = () => { lab.textContent = `క్లిప్ ${left} సెకన్లలో మొదలవుతుంది / Clip starts in ${left} s`; };
    paint();
    id = setInterval(() => { left--; if (left <= 0) { clearInterval(id); id = null; play(); } else paint(); }, 1000);
  }
  return { node: wrap, destroy: () => { clearInterval(id); id = null; } };
}

/**
 * One auto-marked quiz question (mcq | order | fill). onAnswer(ok) fires once, after the answer is shown.
 * Shared by the lesson quiz, the diagnostic and the daily grammar warm-up.
 */
export function questionCard(q, onAnswer, { exam = false } = {}) {
  const card = h('div', { class: 'quiz-card' }, h('span', { class: 'q-te te' }, q.q.te), h('span', { class: 'q-en' }, q.q.en));
  let clip = null;
  if (q.audioText && exam) { clip = examClip(q.audioText, quizPreAudioWait(q.type)); card.append(clip.node); }
  else if (q.audioText) card.append(listenPlayer(q.audioText));
  card.cleanup = () => { clip?.destroy(); if (clip) stopSpeaking(); };
  card.lock = () => card.querySelectorAll('button, input').forEach((x) => { x.disabled = true; });
  const body = h('div', { style: 'display:flex;flex-direction:column;gap:8px' });
  card.append(body);
  const done = (ok, shown) => {
    card.append(h('span', { class: 'why', style: `color:${ok ? 'var(--ok)' : 'var(--flame)'};font-weight:700` }, ok ? 'Correct' : `Not this time${shown ? `: ${shown}` : ''}`));
    if (q.why) card.append(h('span', { class: 'why te' }, q.why.te), h('span', { class: 'q-en' }, q.why.en));
    onAnswer(ok);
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
  return card;
}
