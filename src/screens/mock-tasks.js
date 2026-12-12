// Task UIs for the full mock test. Every task is created with createMockTask(item, opts) and returns
// {node, destroy(), forceSubmit()}. The runner (mock.js) owns the clocks; tasks only show what the runner tells them.
// opts: {onSubmit(response), onDraft?(value), draft?, noAudio?, deadlineMs?, onAudioStart?()}
// Exam rules are forced on: audio plays once, no replay, mic closes after 3 s of silence, hard writing stops.
import { h, fmtSec } from '../lib/dom.js';
import { speak, stopSpeaking } from '../lib/tts.js';
import { tapRecorder } from '../lib/recorder.js';
import { seededShuffle, splitBlanks } from '../lib/mock-run.js';
import { audioFallbackCard, HIDE_AFTER_MS } from './quizcard.js';
import { chartNode, guidedSpeaking, notesBox, wordCounter } from './practice-tasks.js';

/** [Telugu, English] one-line instruction per task type. */
export const INSTR = {
  personal_introduction: ['నీ గురించి చెప్పు. ఇది marks లో లెక్క కాదు.', 'Introduce yourself. This is not scored.'],
  read_aloud: ['కింద text ని గట్టిగా చదువు.', 'Read the text aloud.'],
  repeat_sentence: ['వాక్యం విని, అదే చెప్పు.', 'Listen, then repeat the sentence.'],
  describe_image: ['Image ని చూసి వివరించు.', 'Describe the image.'],
  retell_lecture: ['Lecture విని, నీ మాటల్లో చెప్పు.', 'Listen, then retell it in your own words.'],
  answer_short_question: ['ప్రశ్న విని, ఒక్క మాటలో చెప్పు.', 'Answer in one or a few words.'],
  summarize_group_discussion: ['Discussion విని, summary చెప్పు.', 'Listen, then summarize the discussion.'],
  respond_to_situation: ['Situation విని, ఏం చేస్తావో చెప్పు.', 'Listen, then respond to the situation.'],
  summarize_written_text: ['Passage చదివి, ఒక్క వాక్యంలో summary రాయి.', 'Summarize the passage in ONE sentence.'],
  write_essay: ['Topic మీద 200–300 words essay రాయి.', 'Write a 200–300 word essay.'],
  reading_writing_fib: ['ప్రతి blank కి సరైన word ఎంచుకో.', 'Choose the correct word for each blank.'],
  reading_mcq_multiple: ['సరైన answers అన్నీ ఎంచుకో. తప్పుకి marks పోతాయి.', 'Choose all correct answers. Wrong picks lose marks.'],
  reorder_paragraphs: ['Paragraphs ని సరైన order లో పెట్టు.', 'Put the paragraphs in the right order.'],
  reading_fib: ['Word bank నుండి word ని tap చేసి, తర్వాత blank ని tap చెయ్యి.', 'Tap a word in the bank, then tap a blank to place it.'],
  reading_mcq_single: ['ఒక్క సరైన answer ఎంచుకో.', 'Choose the one correct answer.'],
  summarize_spoken_text: ['Lecture విని, 50–70 words లో summary రాయి.', 'Listen, then write a 50–70 word summary.'],
  listening_mcq_multiple: ['విని, సరైన answers అన్నీ ఎంచుకో. తప్పుకి marks పోతాయి.', 'Listen, then choose all correct answers.'],
  listening_fib: ['విని, లేని words ని టైప్ చెయ్యి.', 'Listen and type the missing words.'],
  highlight_correct_summary: ['విని, సరైన summary ఎంచుకో.', 'Listen, then choose the correct summary.'],
  listening_mcq_single: ['విని, ఒక్క సరైన answer ఎంచుకో.', 'Listen, then choose the one correct answer.'],
  select_missing_word: ['Recording చివర word లేదు. బీప్ దగ్గర ఏ word వస్తుందో ఎంచుకో.', 'The last word is replaced by a beep. Choose the missing word.'],
  highlight_incorrect_words: ['వింటూ, audio తో సరిపోని words ని tap చెయ్యి.', 'While listening, tap the words that differ from the audio.'],
  write_from_dictation: ['విని, విన్నది exact గా టైప్ చెయ్యి.', 'Listen, then type exactly what you hear.'],
};
const NEXT = 'తర్వాత / Next';
const ONCE = 'ఆడియో ఒక్కసారే వినిపిస్తుంది / The audio plays once.';

const SPEAKING_TASKS = ['read_aloud', 'repeat_sentence', 'describe_image', 'retell_lecture', 'answer_short_question', 'summarize_group_discussion', 'respond_to_situation'];

/** Short beep at the end of a Select Missing Word clip. */
export function beep() {
  try {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    const ctx = new AC();
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.frequency.value = 880; gain.gain.value = 0.15;
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start();
    setTimeout(() => { try { osc.stop(); ctx.close(); } catch { /* ignore */ } }, 450);
  } catch { /* no Web Audio: skip the beep */ }
}

/** Countdown to a saved deadline (resume-safe). Calls onExpire() once at zero. */
function deadlineTimer(deadlineMs, onExpire) {
  const node = h('span', { class: 'soft-timer exam-timer', role: 'timer' });
  let id = null, fired = false;
  const paint = () => {
    const left = Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
    node.textContent = left > 0 ? `సమయం ${fmtSec(left)} / Time left ${fmtSec(left)}` : "సమయం అయిపోయింది / Time's up";
    node.classList.toggle('bad', left <= 60);
    if (left <= 0 && !fired) { fired = true; clearInterval(id); onExpire(); }
  };
  node.textContent = '';
  id = setInterval(paint, 500);
  const first = Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
  node.textContent = `సమయం ${fmtSec(first)} / Time left ${fmtSec(first)}`;
  return { node, destroy: () => clearInterval(id) };
}

/** Wait, then play the clip once with the browser voice. No replay. Calls onEnd() when it finishes (or once the text was read on fallback). */
function clipBlock(text, { wait = 3, noAudio = false, hideAfterMs = 0, onStart, onEnd } = {}) {
  const lab = h('span', { class: 'lab', role: 'status' });
  const node = h('div', { class: 'listen-wrap', style: 'display:flex;flex-direction:column;gap:6px' }, h('div', { class: 'listen' }, h('span', { class: 'track' }), lab));
  let id = null, dead = false;
  const end = () => { if (!dead) onEnd?.(); };
  if (noAudio) {
    lab.textContent = 'ఆడియో ఇప్పటికే వినిపించింది / The audio already played';
    setTimeout(end, 0);
    return { node, destroy: () => { dead = true; } };
  }
  const play = () => {
    if (dead) return;
    lab.textContent = 'వినిపిస్తోంది… / Playing once…';
    onStart?.();
    speak(text, {
      onEnd: () => { lab.textContent = 'అయిపోయింది / Played'; end(); },
      onFallback: () => { lab.textContent = 'Audio not available'; node.append(audioFallbackCard(text, { hideAfterMs, onDone: end })); },
    });
  };
  let left = wait;
  const paint = () => { lab.textContent = `క్లిప్ ${left} సెకన్లలో మొదలవుతుంది / Clip starts in ${left} s`; };
  if (left <= 0) play();
  else { paint(); id = setInterval(() => { left--; if (left <= 0) { clearInterval(id); id = null; play(); } else paint(); }, 1000); }
  return { node, destroy: () => { dead = true; clearInterval(id); stopSpeaking(); } };
}

/** Shared frame: instruction line, body nodes, Next button. */
function frame(item, opts, body, { get = () => null, next = true, cleanup = () => {} } = {}) {
  let done = false, cleaned = false;
  const clean = () => { if (!cleaned) { cleaned = true; cleanup(); } };
  const submit = (resp) => { if (done) return; done = true; clean(); opts.onSubmit(resp); };
  const [te, en] = INSTR[item.taskType];
  const node = h('div', { class: 'mock-task' },
    h('div', { class: 'instr' }, h('span', { class: 'te' }, te), h('span', { class: 'en' }, en)),
    ...body,
    next ? h('button', { class: 'btn cta', style: 'width:100%', onclick: () => submit(get()) }, NEXT) : null);
  return { node, submit, destroy: () => { done = true; clean(); }, forceSubmit: () => submit(get()) };
}

/* ---------- speaking ---------- */

function speakingTask(item, opts) {
  const t = item.taskType;
  let fr = null;
  const guide = guidedSpeaking({
    taskType: t, item, exam: true,
    onRecorded: (blob, secs, info = {}) => fr.submit(info.micClosed === 'no_voice' ? { zero: true } : { blob }),
  });
  const body = [];
  if (t === 'read_aloud') body.push(h('div', { class: 'mock-passage prompt-text' }, item.prompt));
  if (t === 'describe_image') body.push(chartNode(item.chart));
  body.push(guide.node);
  fr = frame(item, opts, body, { next: false, cleanup: () => { guide.destroy(); stopSpeaking(); } });
  return fr;
}

/** 25 s prep, 30 s recording, never marked and never sent anywhere. */
function introTask(item, opts) {
  const big = h('span', { class: 'big-timer', 'aria-hidden': 'true' });
  const status = h('span', { class: 'hint', role: 'status' });
  const actions = h('div', { class: 'guided-actions' });
  let prepId = null, left = 25, fr = null;
  const rec = tapRecorder({
    maxSec: 30,
    onTick: (s) => { big.textContent = fmtSec(Math.max(0, 30 - s)); },
    onState: (s) => {
      if (s === 'denied') { status.textContent = 'మైక్ blocked. Browser settings లో allow చెయ్యి / Microphone is blocked.'; actions.replaceChildren(h('button', { class: 'btn cta', style: 'width:100%', onclick: () => fr.submit(null) }, NEXT)); }
      if (s === 'short') fr.submit(null);
    },
    onDone: () => fr.submit(null),
  });
  rec.arm();
  const startRec = () => {
    clearInterval(prepId);
    status.textContent = 'రికార్డింగ్… ఇప్పుడు చెప్పు / Recording… speak now';
    actions.replaceChildren(h('button', { class: 'btn ghost', style: 'width:100%', onclick: () => rec.stop() }, 'ఆపు / Stop'));
    rec.start();
  };
  const paint = () => { big.textContent = String(left); status.textContent = `సిద్ధంగా ఉండు. ${left} సెకన్లలో రికార్డింగ్ / Get ready. Recording starts in ${left} s`; };
  paint();
  prepId = setInterval(() => { left--; if (left <= 0) startRec(); else paint(); }, 1000);
  fr = frame(item, opts, [h('div', { class: 'mock-passage prompt-text' }, item.prompt), h('div', { class: 'timer-row' }, big, status), actions],
    { next: false, cleanup: () => { clearInterval(prepId); rec.destroy(); } });
  return fr;
}

/* ---------- writing ---------- */

function writingTask(item, opts) {
  const t = item.taskType;
  const dictation = t === 'write_from_dictation';
  const listens = ['summarize_spoken_text', 'write_from_dictation'].includes(t);
  let fr = null, clip = null, timer = null;
  const counter = dictation ? null : wordCounter(t);
  const ta = h('textarea', { 'aria-label': 'Your answer', placeholder: 'ఇక్కడ టైప్ చెయ్యి / Type your answer here…', class: 'mock-ta' });
  ta.value = typeof opts.draft === 'string' ? opts.draft : '';
  if (counter) counter.update(ta.value);
  let draftId = null;
  ta.oninput = () => { counter?.update(ta.value); clearTimeout(draftId); draftId = setTimeout(() => opts.onDraft?.(ta.value), 400); };
  const body = [];
  if (t === 'summarize_written_text' || t === 'write_essay') body.push(h('div', { class: 'mock-passage prompt-text' }, item.prompt));
  if (listens) {
    clip = clipBlock(item.audioText, { wait: 3, noAudio: opts.noAudio, hideAfterMs: dictation ? HIDE_AFTER_MS : 0, onStart: opts.onAudioStart });
    body.push(h('span', { class: 'hint' }, ONCE), clip.node);
  }
  if (t === 'summarize_spoken_text') body.push(notesBox());
  if (opts.deadlineMs) { timer = deadlineTimer(opts.deadlineMs, () => { ta.disabled = true; fr.forceSubmit(); }); body.push(timer.node); }
  body.push(ta);
  if (counter) body.push(h('div', { class: 'write-row' }, counter.node, counter.warn));
  const get = () => (dictation ? ta.value.trim() : (ta.value.trim() ? { text: ta.value.trim() } : { zero: true }));
  fr = frame(item, opts, body, { get, cleanup: () => { clearTimeout(draftId); clip?.destroy(); timer?.destroy(); } });
  return fr;
}

/* ---------- choice helpers ---------- */

function choiceList(options, { multi, draft, onChange }) {
  const sel = new Set(Array.isArray(draft) ? draft : Number.isInteger(draft) ? [draft] : []);
  const btns = options.map((o, i) => {
    const b = h('button', { class: 'opt', type: 'button', role: multi ? 'checkbox' : 'radio' }, o);
    b.onclick = () => {
      if (multi) { if (sel.has(i)) sel.delete(i); else sel.add(i); } else { sel.clear(); sel.add(i); }
      paint(); onChange?.(get());
    };
    return b;
  });
  const paint = () => btns.forEach((b, i) => { b.classList.toggle('sel', sel.has(i)); b.setAttribute('aria-checked', String(sel.has(i))); });
  const get = () => (multi ? [...sel].sort((a, b) => a - b) : (sel.size ? [...sel][0] : null));
  paint();
  return { node: h('div', { class: 'mock-options', role: multi ? 'group' : 'radiogroup' }, btns), get };
}

function mcqTask(item, opts) {
  const multi = item.taskType.endsWith('_multiple');
  const listening = item.taskType.startsWith('listening');
  const list = choiceList(item.options, { multi, draft: opts.draft, onChange: opts.onDraft });
  let clip = null;
  const body = [];
  if (listening) {
    clip = clipBlock(item.audioText, { wait: 5, noAudio: opts.noAudio, onStart: opts.onAudioStart });
    body.push(h('span', { class: 'hint' }, ONCE), clip.node);
  } else body.push(h('div', { class: 'mock-passage prompt-text' }, item.passage));
  body.push(h('b', { class: 'mock-q' }, item.question), list.node);
  return frame(item, opts, body, { get: list.get, cleanup: () => clip?.destroy() });
}

function summaryOrMissingTask(item, opts) {
  const missing = item.taskType === 'select_missing_word';
  const list = choiceList(item.options, { multi: false, draft: opts.draft, onChange: opts.onDraft });
  const clip = clipBlock(item.audioText, { wait: 3, noAudio: opts.noAudio, onStart: opts.onAudioStart, onEnd: () => { if (missing && !opts.noAudio) beep(); } });
  return frame(item, opts, [h('span', { class: 'hint' }, ONCE), clip.node, list.node], { get: list.get, cleanup: () => clip.destroy() });
}

/* ---------- reading ---------- */

function dropdownFibTask(item, opts) {
  const parts = splitBlanks(item.text);
  const selects = item.blanks.map((b, i) => {
    const s = h('select', { class: 'fib-select', 'aria-label': `Blank ${i + 1}` }, h('option', { value: '' }, '—'), ...b.options.map((o, k) => h('option', { value: String(k) }, o)));
    const d = Array.isArray(opts.draft) ? opts.draft[i] : null;
    s.value = Number.isInteger(d) ? String(d) : '';
    s.onchange = () => opts.onDraft?.(get());
    return s;
  });
  const get = () => selects.map((s) => (s.value === '' ? null : Number(s.value)));
  const para = h('div', { class: 'mock-passage fib-text' }, parts.map((p) => (p.t === 'text' ? p.v : selects[p.i])));
  return frame(item, opts, [para], { get });
}

function dragFibTask(item, opts) {
  const parts = splitBlanks(item.text);
  const place = item.answers.map(() => null); // bank index per blank; the saved draft is the word per blank
  if (Array.isArray(opts.draft)) opts.draft.slice(0, place.length).forEach((w, i) => { const k = item.bank.findIndex((x, j) => x === w && !place.includes(j)); if (w && k >= 0) place[i] = k; });
  let picked = null;
  const para = h('div', { class: 'mock-passage fib-text' });
  const bank = h('div', { class: 'word-bank', role: 'group', 'aria-label': 'Word bank' });
  const render = () => {
    para.replaceChildren(...parts.map((p) => {
      if (p.t === 'text') return document.createTextNode(p.v);
      const b = h('button', { class: `blank${place[p.i] != null ? ' filled' : ''}`, type: 'button', 'aria-label': `Blank ${p.i + 1}` }, place[p.i] != null ? item.bank[place[p.i]] : '      ');
      b.onclick = () => {
        if (place[p.i] != null) place[p.i] = null;
        else if (picked != null) { place[p.i] = picked; picked = null; }
        render(); opts.onDraft?.(get());
      };
      return b;
    }));
    bank.replaceChildren(...item.bank.map((w, k) => {
      const used = place.includes(k);
      const c = h('button', { class: `chip${picked === k ? ' sel' : ''}`, type: 'button', disabled: used }, w);
      c.onclick = () => { picked = picked === k ? null : k; render(); };
      return c;
    }));
  };
  const get = () => place.map((k) => (k == null ? null : item.bank[k]));
  render();
  return frame(item, opts, [para, bank], { get });
}

function reorderTask(item, opts) {
  const n = item.paragraphs.length;
  const valid = (o) => Array.isArray(o) && o.length === n && new Set(o).size === n && o.every((x) => Number.isInteger(x) && x >= 0 && x < n);
  const order = valid(opts.draft) ? [...opts.draft] : seededShuffle(item.paragraphs, item.id);
  const list = h('ol', { class: 'reorder' });
  const move = (pos, d) => { const j = pos + d; if (j < 0 || j >= n) return; [order[pos], order[j]] = [order[j], order[pos]]; render(); opts.onDraft?.([...order]); };
  const render = () => list.replaceChildren(...order.map((orig, pos) => h('li', { class: 'reorder-row' },
    h('span', { class: 'reorder-text' }, item.paragraphs[orig]),
    h('span', { class: 'reorder-btns' },
      h('button', { class: 'mv', type: 'button', 'aria-label': 'Move up', disabled: pos === 0, onclick: () => move(pos, -1) }, '▲'),
      h('button', { class: 'mv', type: 'button', 'aria-label': 'Move down', disabled: pos === n - 1, onclick: () => move(pos, 1) }, '▼')))));
  render();
  return frame(item, opts, [list], { get: () => [...order] });
}

/* ---------- listening ---------- */

function listeningFibTask(item, opts) {
  const parts = splitBlanks(item.transcript);
  const inputs = item.answers.map((_, i) => {
    const inp = h('input', { class: 'fill-input fib-input', 'aria-label': `Blank ${i + 1}`, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' });
    inp.value = Array.isArray(opts.draft) ? (opts.draft[i] ?? '') : '';
    inp.oninput = () => opts.onDraft?.(get());
    return inp;
  });
  const get = () => inputs.map((x) => x.value.trim());
  const clip = clipBlock(item.audioText, { wait: 7, noAudio: opts.noAudio, onStart: opts.onAudioStart });
  const para = h('div', { class: 'mock-passage fib-text' }, parts.map((p) => (p.t === 'text' ? p.v : inputs[p.i])));
  return frame(item, opts, [h('span', { class: 'hint' }, ONCE), clip.node, para], { get, cleanup: () => clip.destroy() });
}

function highlightWordsTask(item, opts) {
  const words = item.transcript.split(' ');
  const sel = new Set(Array.isArray(opts.draft) ? opts.draft : []);
  const btns = words.map((w, i) => {
    const b = h('button', { class: 'word', type: 'button', 'aria-pressed': 'false' }, w);
    b.onclick = () => { if (sel.has(i)) sel.delete(i); else sel.add(i); paint(); opts.onDraft?.(get()); };
    return b;
  });
  const paint = () => btns.forEach((b, i) => { b.classList.toggle('sel', sel.has(i)); b.setAttribute('aria-pressed', String(sel.has(i))); });
  const get = () => [...sel].sort((a, b) => a - b);
  paint();
  const clip = clipBlock(item.audioText, { wait: 3, noAudio: opts.noAudio, onStart: opts.onAudioStart });
  const text = h('div', { class: 'mock-passage hiw-text' });
  btns.forEach((b, i) => { text.append(b); if (i < btns.length - 1) text.append(' '); });
  return frame(item, opts, [h('span', { class: 'hint' }, ONCE), clip.node, text], { get, cleanup: () => clip.destroy() });
}

/* ---------- factory ---------- */

const BUILDERS = {
  personal_introduction: introTask,
  summarize_written_text: writingTask, write_essay: writingTask, summarize_spoken_text: writingTask, write_from_dictation: writingTask,
  reading_writing_fib: dropdownFibTask, reading_fib: dragFibTask, reorder_paragraphs: reorderTask,
  reading_mcq_multiple: mcqTask, reading_mcq_single: mcqTask, listening_mcq_multiple: mcqTask, listening_mcq_single: mcqTask,
  listening_fib: listeningFibTask, highlight_correct_summary: summaryOrMissingTask, select_missing_word: summaryOrMissingTask,
  highlight_incorrect_words: highlightWordsTask,
};
for (const t of SPEAKING_TASKS) BUILDERS[t] = speakingTask;

export function createMockTask(item, opts) {
  const build = BUILDERS[item.taskType];
  if (!build) throw new Error(`mock: no UI for ${item.taskType}`);
  return build(item, opts);
}
