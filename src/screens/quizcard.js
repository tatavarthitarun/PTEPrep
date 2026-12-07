import { h, icons } from '../lib/dom.js';
import { speak } from '../lib/tts.js';

/** "Tap to listen" player that reads text aloud with the browser voice. */
export function listenPlayer(text) {
  const lab = h('span', { class: 'lab' }, 'Tap to listen');
  const btn = h('button', { 'aria-label': 'Play the audio' }, icons.play(14));
  btn.onclick = () => { lab.textContent = 'Playing…'; speak(text, { onEnd: () => { lab.textContent = 'Played, tap to replay'; } }); };
  return h('div', { class: 'listen' }, btn, h('span', { class: 'track' }), lab);
}

/**
 * One auto-marked quiz question (mcq | order | fill). onAnswer(ok) fires once, after the answer is shown.
 * Shared by the lesson quiz, the diagnostic and the daily grammar warm-up.
 */
export function questionCard(q, onAnswer) {
  const card = h('div', { class: 'quiz-card' }, h('span', { class: 'q-te te' }, q.q.te), h('span', { class: 'q-en' }, q.q.en));
  if (q.audioText) card.append(listenPlayer(q.audioText));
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
