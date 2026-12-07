// UI pieces for the week 3-6 task types. practice.js owns the chat thread and marking; these build the interactive parts.
import { h, icons, svg, fmtSec } from '../lib/dom.js';
import { chartToSvg } from '../lib/chart.js';
import { speakParts, buildParts, allVoices } from '../lib/tts.js';
import { tapRecorder } from '../lib/recorder.js';
import { prepSec, maxRecordSec, WRITE_TIMER_SEC } from '../lib/limits.js';
import { audioFallbackCard, HIDE_AFTER_MS } from './quizcard.js';
import { countWords, countSentences, wordBand, oneSentenceWarning, wordTarget } from '../lib/writing.js';

/** Tasks whose audio is played inside the composer (once) instead of the replayable listen button in the bubble. */
export const LISTEN_ONCE_TASKS = ['respond_to_situation', 'retell_lecture', 'summarize_group_discussion', 'answer_short_question', 'write_from_dictation', 'summarize_spoken_text'];
/** Speaking tasks with a prep countdown and auto-recording. */
export const GUIDED_SPEAKING = ['describe_image', 'respond_to_situation', 'retell_lecture', 'summarize_group_discussion', 'answer_short_question'];
export const HAS_NOTES = ['retell_lecture', 'summarize_group_discussion', 'summarize_spoken_text'];

/** What TTS should say for an item. */
export function audioSource(taskType, item) {
  if (item.speakers?.length) return { speakers: item.speakers };
  if (taskType === 'respond_to_situation') return { text: item.prompt || item.audioText };
  return { text: item.audioText };
}

/** The chart as an accessible inline SVG (all content text is escaped inside chartToSvg). */
export function chartNode(chart) {
  const markup = chartToSvg(chart);
  const el = markup ? svg(markup) : null;
  return el ? h('div', { class: 'chart-box' }, el) : null;
}

/** Notes box for listening tasks. Its text is never sent to the marker. */
export const notesBox = () => h('textarea', { class: 'notes', 'aria-label': 'Notes (not sent to Arjun)', placeholder: 'Notes for you only. Arjun does not see these.', rows: 3 });

/** Play-once audio panel. Speaker chips light up while each speaker talks. Calls onDone() when playback ends. */
export function listenOnce(source, { onStart, onDone, hideAfterMs = 0 } = {}) {
  let stop = null, started = false;
  const fill = h('i');
  const lab = h('span', { class: 'lab' }, 'Plays once, like the exam');
  const btn = h('button', { class: 'play-btn', 'aria-label': 'Play the audio once' }, icons.play(16));
  const names = (source.speakers || []).map((s) => s.name);
  const chips = names.length ? h('div', { class: 'spk-chips', 'aria-live': 'polite' }, names.map((n) => h('span', { class: 'spk-chip' }, `Speaker ${n}`))) : null;
  const node = h('div', { class: 'player-wrap' }, h('div', { class: 'player' }, btn, h('span', { class: 'bar' }, fill), lab), chips);
  const finish = () => { fill.style.width = '100%'; lab.textContent = 'Played'; chips?.querySelectorAll('.spk-chip').forEach((c) => c.classList.remove('on')); onDone?.(); };
  btn.onclick = () => {
    if (started) return;
    started = true; btn.disabled = true; onStart?.();
    const parts = buildParts(source, allVoices());
    const total = parts.reduce((a, p) => a + p.text.length, 0) || 1;
    let before = 0;
    lab.textContent = 'Playing…';
    stop = speakParts(parts, {
      onPart: (p, i) => {
        before = parts.slice(0, i).reduce((a, q) => a + q.text.length, 0);
        fill.style.width = `${Math.round((before / total) * 100)}%`;
        chips?.querySelectorAll('.spk-chip').forEach((c, k) => c.classList.toggle('on', k === p.speaker));
      },
      onEnd: finish,
      onFallback: () => {
        // never skip silently: show the text (WFD: for 3 s, then hide) and carry on once it has been read
        lab.textContent = 'Audio not available';
        const text = source.speakers?.length ? source.speakers.map((s) => `${s.name}: ${s.text}`).join('\n') : source.text;
        node.append(audioFallbackCard(text || '', { hideAfterMs, onDone: finish }));
      },
    });
  };
  return { node, destroy: () => stop?.() };
}

/** Soft countdown label (never cuts the learner off). start() begins it; at zero it asks her to wrap up. */
export function softTimer(sec) {
  let id = null, left = sec;
  const node = h('span', { class: 'soft-timer', role: 'timer' }, `Time ${fmtSec(sec)}`);
  const paint = () => { node.textContent = left > 0 ? `Time left ${fmtSec(left)}` : "Time's up. Send it when you are ready."; node.classList.toggle('bad', left <= 0); };
  const start = () => { if (id) return; paint(); id = setInterval(() => { left = Math.max(0, left - 1); paint(); if (left <= 0) clearInterval(id); }, 1000); };
  return { node, start, destroy: () => clearInterval(id) };
}

export const writeTimerSec = (taskType) => WRITE_TIMER_SEC[taskType] || 0;

/**
 * Live counter for a textarea. Returns {node, warn, update(text)}; the counter is green/amber/red by the PTE word bands.
 */
export function wordCounter(taskType) {
  const node = h('span', { class: 'count' }, '0 words');
  const warn = h('span', { class: 'warn', role: 'status' });
  const update = (text) => {
    const n = countWords(text), t = wordTarget(taskType);
    node.textContent = `${n} words${t ? ` · ${t}` : ''}`;
    const band = n === 0 ? 'none' : wordBand(taskType, n);
    node.className = `count ${band === 'good' ? 'good' : band === 'mid' ? 'mid' : band === 'low' ? 'bad' : ''}`.trim();
    warn.textContent = taskType === 'summarize_written_text' ? oneSentenceWarning(text) : '';
    return n;
  };
  return { node, warn, update, sentences: countSentences };
}

/**
 * Guided speaking composer: [listen once] -> prep countdown (tap "Start now" to skip) -> auto-record -> Stop.
 * onRecorded(blob, secs) fires with the audio. restart() resets everything for "Try again".
 */
export function guidedSpeaking({ taskType, item, onRecorded }) {
  const prep = prepSec(taskType), maxSec = maxRecordSec(taskType);
  const hasAudio = LISTEN_ONCE_TASKS.includes(taskType);
  const root = h('div', { class: 'guided' });
  const status = h('span', { class: 'hint', role: 'status' });
  const big = h('span', { class: 'big-timer', 'aria-hidden': 'true' });
  const actions = h('div', { class: 'guided-actions' });
  const notes = HAS_NOTES.includes(taskType) ? notesBox() : null;
  let player = null, prepId = null, recorder = null, gen = 0;

  const clear = () => { clearInterval(prepId); prepId = null; player?.destroy(); recorder?.destroy(); player = recorder = null; };

  function startRecording(my) {
    if (my !== gen) return;
    clearInterval(prepId);
    status.textContent = 'Recording… speak now';
    actions.replaceChildren(h('button', { class: 'btn cta', style: 'width:100%', onclick: () => recorder?.stop() }, 'Stop and send'));
    recorder.start().then((ok) => { if (!ok && my === gen) status.textContent = 'Microphone is blocked. Allow it in your browser settings, then tap Try again.'; });
  }

  function toPrep(my) {
    if (my !== gen) return;
    recorder.arm();
    if (!prep) { startRecording(my); return; }
    let left = prep;
    const paint = () => { big.textContent = String(left); status.textContent = `Get ready. Recording starts in ${left} s`; };
    paint();
    actions.replaceChildren(h('button', { class: 'btn ghost', style: 'width:100%', onclick: () => startRecording(my) }, 'Start now'));
    prepId = setInterval(() => { left--; if (left <= 0) { startRecording(my); return; } paint(); }, 1000);
  }

  function begin() {
    clear();
    const my = ++gen;
    big.textContent = '';
    recorder = tapRecorder({
      maxSec,
      onTick: (s) => { big.textContent = fmtSec(Math.max(0, maxSec - s)); },
      onState: (s) => { if (s === 'denied') status.textContent = 'Microphone is blocked. Allow it in your browser settings, then tap Try again.'; if (s === 'short') status.textContent = 'Too short. Tap Try again.'; },
      onDone: (blob, secs) => { big.textContent = ''; status.textContent = ''; actions.replaceChildren(); onRecorded(blob, secs); },
    });
    if (hasAudio) {
      status.textContent = 'Press play. The audio plays only once.';
      actions.replaceChildren();
      player = listenOnce(audioSource(taskType, item), { onStart: () => recorder?.arm(), onDone: () => toPrep(my) });
      actions.replaceChildren(player.node);
    } else toPrep(my);
  }

  root.append(h('div', { class: 'timer-row' }, big, status), actions);
  if (notes) root.append(notes);
  begin();
  return { node: root, restart: begin, destroy: () => { gen++; clear(); } };
}
