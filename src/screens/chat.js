import { h, icons, waveSvg, fmtSec } from '../lib/dom.js';
import { getState, saveChat } from '../lib/store.js';
import { arjunChat } from '../lib/ai.js';
import { holdToRecord, playBlob } from '../lib/recorder.js';
import { currentLesson } from '../lib/progress.js';
import { maxRecordSec } from '../lib/limits.js';
import { getWeeks } from '../lib/content.js';
import { taskLabel } from '../lib/plan.js';
import { avatarImg, arjunBubble } from './ui.js';

export default function chat() {
  const st = getState();
  const messages = st.chat.map((m) => ({ ...m }));
  let rec = null, busy = false;

  const gateBar = h('span', { class: 'fill', style: 'width:0' });
  const gateTitle = h('b', {});
  const gateN = h('em', {});
  const gate = h('div', { class: 'gate', role: 'status' }, h('div', { class: 'row' }, gateTitle, gateN), h('div', { class: 'bar' }, gateBar));
  const thread = h('div', { class: 'thread', 'aria-live': 'polite' });
  const scroll = () => requestAnimationFrame(() => { thread.scrollTop = thread.scrollHeight; });

  const g = () => getState().derived.gate;
  function paintGate() {
    const x = g();
    gateTitle.textContent = x.open ? 'Chat time is open. 5 minutes, then back to the plan.' : "Chat time unlocks after today's practice";
    gateN.textContent = `${x.n} / ${x.need}`;
    gateBar.style.width = `${(x.n / x.need) * 100}%`;
  }

  function addBubble(m) {
    let node;
    if (m.role === 'user') {
      if (m.audioBlob) {
        const b = h('button', { 'aria-label': 'Play your voice note' }, icons.play(14));
        b.onclick = () => playBlob(m.audioBlob);
        node = h('div', { class: 'voice-note' }, b, waveSvg(), h('span', {}, fmtSec(m.secs || 0)));
      } else node = h('div', { class: 'bubble mine' }, m.text);
    } else node = arjunBubble(m.text);
    thread.append(node); scroll();
    return node;
  }

  async function send(m) {
    if (busy) return;
    busy = true;
    messages.push({ ...m, role: 'user', ts: Date.now() });
    addBubble(messages.at(-1));
    const wait = h('div', { class: 'bubble' }, h('span', { class: 'typing' }, 'Arjun is typing…'));
    thread.append(wait); scroll();
    const d = getState().derived;
    const cur = currentLesson(getWeeks(), d.best);
    const reply = await arjunChat({
      history: messages, gateOpen: g().open,
      context: { name: getState().profile.name, streak: d.streak.count, scores: d.scores, nextTask: cur ? taskLabel(cur.lesson.taskType) : null },
    });
    wait.remove();
    messages.push({ role: 'arjun', text: reply, ts: Date.now() });
    addBubble(messages.at(-1));
    saveChat(messages);
    busy = false;
  }

  const input = h('input', { type: 'text', placeholder: 'Message Arjun…', 'aria-label': 'Message Arjun', autocomplete: 'off' });
  const sendBtn = h('button', { class: 'send', 'aria-label': 'Send message' }, icons.send(20));
  const submit = () => { const t = input.value.trim(); if (!t) return; input.value = ''; send({ text: t }); };
  sendBtn.onclick = submit;
  input.onkeydown = (e) => { if (e.key === 'Enter') submit(); };
  const mic = h('button', { class: 'rec-btn', 'aria-label': 'Hold to record a voice note' }, icons.mic(22));
  rec = holdToRecord(mic, { maxSec: maxRecordSec('chat'), onState: (s) => mic.classList.toggle('live', s === 'recording'), onDone: (blob, secs) => send({ audioBlob: blob, secs }) });

  const root = h('main', { class: 'screen', style: 'overflow:hidden;padding:0' },
    h('div', { class: 'chat-head' },
      h('a', { class: 'icon-btn', href: '#/arjun', 'aria-label': "Back to Arjun's profile" }, icons.back(20)),
      avatarImg(40),
      h('div', { class: 'who' }, h('b', {}, 'Arjun'), h('span', { style: 'color:var(--ok)' }, 'online · personal chat'))),
    gate, thread,
    h('div', { class: 'msg-row' }, input, sendBtn, mic));
  if (!messages.length) { messages.push({ role: 'arjun', text: 'హాయ్! ఈరోజు ఎలా ఉంది?\nHi! How is your day going?', ts: Date.now() }); }
  messages.forEach(addBubble);
  paintGate();
  root.destroy = () => { rec?.destroy(); };
  return root;
}
