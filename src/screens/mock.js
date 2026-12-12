// Full timed PTE mock test: list (#/mock) and runner (#/mock/:id).
// Every score shown here is an ESTIMATE from partial-credit rules (src/lib/mock-scoring.js), never an official score.
import { h, fmtSec } from '../lib/dom.js';
import { go } from '../lib/router.js';
import { getState, addAttempt } from '../lib/store.js';
import { getMocks, findMock } from '../lib/content.js';
import { markSpeaking, markWriting } from '../lib/ai.js';
import { stopSpeaking, speak } from '../lib/tts.js';
import { tapRecorder } from '../lib/recorder.js';
import { PASS, SAFE, SKILLS4 } from '../lib/progress.js';
import { PLAN, taskLabel } from '../lib/plan.js';
import { AI_TASKS, scoreMock, compactPerTask, weakestTasks } from '../lib/mock-scoring.js';
import {
  flattenMock, runKey, newRun, parseRun, startPartClock, partClockLeftSec, partClockExpired, startItemTimer, skipExpired, nextIndex,
  isPartStart, resumePolicy, usesPartClock, responsesFromRun,
} from '../lib/mock-run.js';
import { screen, SKILL_LABEL, scoreTone } from './ui.js';
import { createMockTask } from './mock-tasks.js';

const STALE_MS = 8 * 3600 * 1000; // a run older than this is not resumed (the clocks would be long gone)
const PART_NAME = { 1: ['మాట్లాడటం & రాయడం', 'Speaking & Writing'], 2: ['చదవడం', 'Reading'], 3: ['వినడం', 'Listening'] };
const ESTIMATE_TE = 'ఇది అంచనా మాత్రమే, అసలు PTE score కాదు.';
const ESTIMATE_EN = 'This is an ESTIMATE, not an official Pearson score.';
const pct = (v) => `${(v / 90) * 100}%`;
const minutes = (sec) => Math.round(sec / 60);

const loadRun = (id) => {
  let run = null;
  try { run = parseRun(localStorage.getItem(runKey(id)), id); } catch { run = null; }
  return run && Date.now() - run.startedAt < STALE_MS ? run : null;
};

function skillBars(scores) {
  return h('div', { class: 'skill-bars' }, ...SKILLS4.map((s) => {
    const v = scores?.[s]; const color = v != null && v >= PASS ? 'var(--ok)' : 'var(--brand-soft)';
    return h('div', {},
      h('div', { class: 'bar-head' }, h('b', {}, SKILL_LABEL[s]), h('b', { style: `color:${scoreTone(v) === 'var(--low)' ? 'var(--brand-soft)' : scoreTone(v)}` }, v ?? '–')),
      h('div', { class: 'bar' }, h('span', { class: 'fill', style: `width:${v ? pct(v) : '0'};background:${color}` }),
        h('span', { class: 'mark pass', style: `left:${pct(PASS)};top:-3px;height:14px` }), h('span', { class: 'mark', style: `left:${pct(SAFE)};top:-3px;height:14px` })));
  }), h('div', { class: 'legend' }, h('span', {}, h('i'), '59 pass'), h('span', {}, h('i', { class: 'safe' }), '65 app buffer')));
}
const estimateNote = () => h('div', { class: 'estimate-note', role: 'note' }, h('b', {}, `ESTIMATE · ${ESTIMATE_TE}`), h('span', {}, ESTIMATE_EN));

/* ---------- list ---------- */

export default function mockList() {
  const mocks = getMocks();
  const attempts = getState().attempts.filter((a) => a.kind === 'mock');
  const cards = mocks.map((m) => {
    const mine = attempts.filter((a) => a.mockId === m.id);
    const mean = (a) => SKILLS4.reduce((t, s) => t + (a.scores?.[s] ?? 0), 0) / 4;
    const best = mine.length ? mine.reduce((b, a) => (mean(a) > mean(b) ? a : b)) : null;
    const saved = loadRun(m.id);
    return h('div', { class: 'mock-card' },
      h('h2', {}, m.title.te), h('p', { class: 'muted' }, m.title.en),
      best
        ? h('div', { class: 'mock-best' }, h('span', { class: 'muted' }, `ఉత్తమ అంచనా / Best estimate (${mine.length} ${mine.length === 1 ? 'try' : 'tries'})`),
          h('div', { class: 'tiles' }, SKILLS4.map((s) => h('div', { class: 'tile' }, h('b', { style: `color:${scoreTone(best.scores?.[s])}` }, best.scores?.[s] ?? '–'), h('span', {}, SKILL_LABEL[s])))))
        : h('p', { class: 'muted' }, 'ఇంకా try చెయ్యలేదు / Not tried yet'),
      h('a', { class: 'btn cta', href: `#/mock/${m.id}` }, saved && !saved.finished ? 'కొనసాగించు / Resume' : saved?.finished ? 'ఫలితం చూడు / See result' : 'మొదలుపెట్టు / Start'));
  });
  const body = h('div', {},
    h('div', { class: 'title-block' }, h('h1', {}, 'Full mock test'), h('p', {}, 'పూర్తి mock test · నిజమైన timing, ఆపడానికి కుదరదు / Real timing, no pausing.')),
    h('div', { class: 'mock-list' },
      estimateNote(),
      ...(cards.length ? cards : [h('div', { class: 'mock-card' }, h('h2', {}, 'త్వరలో వస్తోంది'), h('p', { class: 'muted' }, 'Coming soon. The first full mock test is being written.'))])),
    h('div', { class: 'settings' }, h('a', { class: 'btn ghost', href: '#/me' }, 'Back')));
  return screen(body, { nav: 'mock' });
}

/* ---------- runner ---------- */

export function mockRunner({ id }) {
  const mock = findMock(id);
  const frag = document.createDocumentFragment();
  const main = h('main', { class: 'screen mock-run' });
  frag.append(main);
  if (!mock) {
    main.append(h('div', { class: 'title-block' }, h('h1', {}, 'Mock not found'), h('a', { class: 'btn ghost', href: '#/mock' }, 'Back')));
    return frag;
  }
  const flat = flattenMock(mock);
  let run = loadRun(id);
  let task = null, tickId = null, destroyed = false, clockEl = null;
  const blobs = new Map();
  const pending = new Set();
  const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
  const persist = () => { try { localStorage.setItem(runKey(id), JSON.stringify(run)); } catch { /* storage full or blocked */ } };
  const stopTick = () => { clearInterval(tickId); tickId = null; };
  const show = (...nodes) => { main.replaceChildren(...nodes); main.scrollTo?.(0, 0); };
  // Keep the phone awake during the 2-hour test (re-acquired when she comes back to the tab).
  let wake = null;
  const holdWake = async () => { try { if (!destroyed && document.visibilityState === 'visible' && !wake) { wake = await navigator.wakeLock?.request('screen'); wake?.addEventListener?.('release', () => { wake = null; }); } } catch { /* not supported or denied */ } };
  const onVis = () => { if (document.visibilityState === 'visible') holdWake(); };
  addEventListener('visibilitychange', onVis);
  frag.destroy = () => { destroyed = true; stopTick(); task?.destroy(); task = null; stopSpeaking(); removeEventListener('beforeunload', warn); removeEventListener('visibilitychange', onVis); wake?.release?.(); wake = null; };

  /* ----- start / resume ----- */
  function micCheck() {
    const out = h('span', { class: 'hint', role: 'status' }, 'మైక్ & స్పీకర్ test చెయ్యి / Test your microphone and speaker.');
    let heard = false, rec = null;
    const sound = h('button', { class: 'btn ghost', onclick: () => speak('Sound check. You should hear this sentence.') }, 'స్పీకర్ test / Test sound');
    const mic = h('button', { class: 'btn ghost', onclick: async () => {
      rec?.destroy(); heard = false;
      out.textContent = '4 సెకన్లు ఏదైనా చెప్పు / Say something for 4 seconds…';
      rec = tapRecorder({
        maxSec: 4, minSec: 0.1,
        onLevel: (rms) => { if (rms >= 0.02) heard = true; },
        onState: (s) => { if (s === 'denied') out.textContent = 'మైక్ blocked. Browser settings లో allow చెయ్యి / Microphone is blocked. Allow it in your browser settings.'; },
        onDone: () => { out.textContent = heard ? '✓ మైక్ పనిచేస్తోంది / Microphone works.' : 'మీ గొంతు వినపడలేదు. దగ్గరగా మాట్లాడు / We did not hear you. Speak closer and try again.'; },
      });
      if (!(await rec.start())) return;
    } }, 'మైక్ test / Test microphone');
    return h('div', { class: 'mic-check' }, h('div', { class: 'row2' }, sound, mic), out);
  }

  function showStart() {
    const p2 = mock.parts[1]?.clockSec ?? 0, p3 = mock.parts[2]?.clockSec ?? 0;
    const rule = (te, en) => h('li', {}, h('span', { class: 'te' }, te), h('span', { class: 'en' }, en));
    const saved = run && !run.finished ? run : null;
    const nowLeft = saved ? [2, 3].map((p) => partClockLeftSec(saved, p, Date.now())).find((x) => x != null) : null;
    show(
      h('div', { class: 'title-block' }, h('h1', {}, mock.title.te), h('p', {}, mock.title.en)),
      h('div', { class: 'mock-card' },
        h('h2', {}, 'సమయం / Time'),
        h('ul', { class: 'mock-rules' },
          rule(`భాగం 1 మాట్లాడటం & రాయడం: సుమారు 80 నిమిషాలు`, `Part 1 Speaking & Writing: about 80 minutes`),
          rule(`భాగం 2 చదవడం: ${minutes(p2)} నిమిషాలు, ఒకే clock`, `Part 2 Reading: ${minutes(p2)} minutes, one shared clock`),
          rule(`భాగం 3 వినడం: మొదట 10 నిమిషాలు summary, తర్వాత ${minutes(p3)} నిమిషాలు`, `Part 3 Listening: 10 minutes for the summary, then ${minutes(p3)} minutes`))),
      h('div', { class: 'mock-card' },
        h('h2', {}, 'నియమాలు / Rules'),
        h('ul', { class: 'mock-rules' },
          rule('మధ్యలో ఆపడానికి కుదరదు. Clock ఆగదు.', "You can't pause. The clock keeps running."),
          rule('ప్రతి audio ఒక్కసారే వినిపిస్తుంది.', 'Every audio plays only once.'),
          rule('3 సెకన్లు మాట్లాడకపోతే మైక్ మూసుకుంటుంది.', 'The mic closes after 3 seconds of silence.'),
          rule('Writing time అయిపోతే ఆటోమేటిక్ గా ఆగిపోతుంది.', 'Writing stops by itself when time is up.'),
          rule('ప్రతి question తర్వాత feedback ఉండదు. చివర్లో results.', 'No feedback after each question. Results come at the end.'),
          rule('Clock అయిపోతే మిగిలిన questions కి 0.', 'When a clock ends, the questions left score 0.'),
          rule('Page reload చేస్తే అదే చోట కొనసాగుతుంది, clock ఆగదు.', 'If the page reloads, you resume at the same question and the clock does not stop.'))),
      h('div', { class: 'mock-card' }, h('h2', {}, 'Check'), micCheck()),
      estimateNote(),
      h('div', { class: 'settings' },
        saved
          ? h('button', { class: 'btn cta', onclick: () => { addEventListener('beforeunload', warn); view(); } }, `కొనసాగించు / Resume${nowLeft != null ? ` · ${fmtSec(nowLeft)} left on the clock` : ''}`)
          : h('button', { class: 'btn cta', onclick: () => { run = newRun(id, Date.now()); persist(); addEventListener('beforeunload', warn); view(); } }, 'మొదలుపెట్టు / Start the test'),
        saved ? h('button', { class: 'btn ghost', onclick: () => { localStorage.removeItem(runKey(id)); run = null; showStart(); } }, 'కొత్తగా మొదలుపెట్టు / Start over') : null,
        h('a', { class: 'btn ghost', href: '#/mock' }, 'Back')));
  }

  /* ----- flow ----- */
  function view() {
    if (destroyed) return;
    stopTick();
    if (run.finished) { showResults(); return; }
    const cur = flat[run.idx];
    // Reload after a shared clock ran out: keep the answers she had typed or picked on the item that was open.
    if (cur && usesPartClock(cur) && partClockExpired(run, cur.part, Date.now()) && run.responses[cur.item.id] === undefined
      && run.drafts[cur.item.id] !== undefined && !AI_TASKS.includes(cur.item.taskType)) run.responses[cur.item.id] = run.drafts[cur.item.id];
    run.idx = skipExpired(flat, run, run.idx, Date.now());
    persist();
    if (run.idx >= flat.length) { showMarking(); return; }
    const e = flat[run.idx];
    if (isPartStart(flat, run.idx) && !run.introSeen[e.part]) { showPartIntro(e); return; }
    showItem(e);
  }

  function showPartIntro(e) {
    const [te, en] = PART_NAME[e.part];
    const clock = e.part === 1
      ? ['ప్రతి question కి సొంత timing ఉంటుంది.', 'Every question has its own timing.']
      : [`${minutes(e.clockSec)} నిమిషాల clock మొదటి question తో మొదలవుతుంది.`, `The ${minutes(e.clockSec)}-minute clock starts with the first question.${e.part === 3 ? ' Summarize Spoken Text has its own 10 minutes first.' : ''}`];
    show(h('div', { class: 'title-block' }, h('h1', {}, `భాగం ${e.part} / Part ${e.part}`), h('p', {}, `${te} / ${en}`)),
      h('div', { class: 'mock-card' }, h('p', { class: 'te' }, clock[0]), h('p', { class: 'muted' }, clock[1]),
        h('button', { class: 'btn cta', onclick: () => { run.introSeen[e.part] = true; persist(); view(); } }, 'Part ని మొదలుపెట్టు / Start this part')));
  }

  function showItem(e) {
    holdWake();
    const it = e.item, now = Date.now();
    if (usesPartClock(e)) startPartClock(run, e.part, e.clockSec, now);
    const deadlineMs = startItemTimer(run, it, now);
    const was = !!run.started[it.id];
    run.started[it.id] ||= now;
    const policy = resumePolicy(it.taskType, was);
    persist();
    if (policy === 'lose') { submit(e, AI_TASKS.includes(it.taskType) ? { zero: true } : null); return; }
    clockEl = h('span', { class: 'mock-clock', role: 'timer' });
    const head = h('div', { class: 'mock-head' },
      h('span', {}, `భాగం ${e.part} / Part ${e.part}`), h('span', { class: 'muted' }, `${e.n} / ${flat.length}`), clockEl);
    task = createMockTask(it, {
      draft: run.drafts[it.id], noAudio: policy === 'noaudio', deadlineMs,
      onDraft: (v) => { run.drafts[it.id] = v; persist(); },
      onSubmit: (resp) => submit(e, resp),
    });
    paintClock(e);
    tickId = setInterval(() => tick(e), 500);
    show(head, h('div', { class: 'mock-body' }, task.node));
  }

  function paintClock(e) {
    if (!clockEl) return;
    if (!usesPartClock(e)) { clockEl.textContent = e.part === 1 ? '' : 'ఈ question కి సొంత సమయం / Own timer'; return; }
    const left = partClockLeftSec(run, e.part, Date.now());
    clockEl.textContent = `సమయం ${fmtSec(left ?? e.clockSec)} / Time ${fmtSec(left ?? e.clockSec)}`;
    clockEl.classList.toggle('bad', left != null && left <= 120);
  }
  function tick(e) {
    paintClock(e);
    if (usesPartClock(e) && partClockExpired(run, e.part, Date.now())) task?.forceSubmit();
  }

  function submit(e, resp) {
    if (destroyed) return;
    const it = e.item;
    stopTick(); task?.destroy(); task = null; stopSpeaking();
    record(it, resp);
    delete run.drafts[it.id];
    run.idx = nextIndex(flat, run, Date.now());
    persist();
    view();
  }

  /* ----- marking (per item, silent until the end) ----- */
  const markItem = (it) => (it.taskType === 'answer_short_question' ? { ...it, answer: it.accepted?.length ? it.accepted : it.answer } : it);

  function record(it, resp) {
    const t = it.taskType;
    if (t === 'personal_introduction') { run.responses[it.id] = { done: true }; return; } // unscored, nothing is sent anywhere
    if (!AI_TASKS.includes(t)) { run.responses[it.id] = resp ?? null; return; }
    if (resp?.blob) { blobs.set(it.id, resp.blob); run.responses[it.id] = { audio: true }; }
    else if (resp?.text) run.responses[it.id] = { text: resp.text };
    else run.responses[it.id] = { zero: true };
    fireMark(it);
  }

  function fireMark(it) {
    const r = run.responses[it.id];
    if (!r || r.zero) return;
    const p = (async () => {
      const tries = (run.marks[it.id]?.tries || 0) + 1;
      try {
        let res;
        if (r.audio) {
          const blob = blobs.get(it.id);
          if (!blob) { run.marks[it.id] = { failed: true, tries: 9 }; return; } // the recording did not survive a reload
          res = await markSpeaking({ taskType: it.taskType, item: markItem(it), audioBlob: blob, quota: 'mockMarks' });
        } else res = await markWriting({ taskType: it.taskType, item: markItem(it), text: r.text, quota: 'mockMarks' });
        const ok = !res.failed && !res.capped && Number.isFinite(res.score);
        run.marks[it.id] = ok ? { score: res.score, tries } : { failed: true, capped: !!res.capped, tries };
      } catch (err) { console.warn('mock marking failed', err); run.marks[it.id] = { failed: true, tries }; }
      persist();
    })();
    pending.add(p);
    p.finally(() => pending.delete(p));
  }

  /** Typed answers can be marked again after a reload or a network error (audio cannot). */
  const needsMark = (it) => {
    const r = run.responses[it.id], m = run.marks[it.id];
    return !!r?.text && AI_TASKS.includes(it.taskType) && (!m || (m.failed && !m.capped && (m.tries || 1) < 2));
  };

  async function showMarking() {
    const aiItems = flat.map((x) => x.item).filter((it) => AI_TASKS.includes(it.taskType) && run.responses[it.id] && !run.responses[it.id].zero);
    const line = h('p', { class: 'te', role: 'status' });
    const sub = h('p', { class: 'muted' }, 'Please keep this page open. / ఈ page ని తెరిచే ఉంచు.');
    show(h('div', { class: 'title-block' }, h('h1', {}, 'మార్కులు వేస్తున్నాను… / Marking…')), h('div', { class: 'mock-card' }, line, sub));
    const paint = () => { line.textContent = `${aiItems.filter((it) => run.marks[it.id]).length} / ${aiItems.length} answers marked`; };
    paint();
    const id2 = setInterval(paint, 500);
    for (const it of aiItems) if (needsMark(it)) fireMark(it);
    while (pending.size && !destroyed) await Promise.allSettled([...pending]);
    clearInterval(id2);
    if (destroyed) return;
    finish();
  }

  function finish() {
    if (!run.finished) {
      const res = scoreMock(mock, responsesFromRun(run, flat, AI_TASKS));
      run.finished = true; run.finishedAt = Date.now();
      const durationSec = Math.round((run.finishedAt - run.startedAt) / 1000);
      run.result = { skills: res.skills, perTask: compactPerTask(res.perTask), durationSec, unmarked: res.unmarked };
      addAttempt({ kind: 'mock', mockId: id, scores: res.skills, perTask: run.result.perTask, durationSec, estimate: true });
      persist();
    }
    removeEventListener('beforeunload', warn);
    showResults();
  }

  function weekFor(taskType) { return PLAN.find((p) => p.tasks.includes(taskType))?.week ?? null; }

  function showResults() {
    const r = run.result;
    const rows = Object.entries(r.perTask).filter(([, v]) => v.pct != null).sort((a, b) => a[1].pct - b[1].pct);
    const weak = weakestTasks(r.perTask, 3);
    show(
      h('div', { class: 'title-block' }, h('h1', {}, 'నీ mock ఫలితం / Your mock result'), h('p', {}, `${mock.title.te} · ${minutes(r.durationSec)} min`)),
      h('div', { style: 'margin:0 20px' }, estimateNote()),
      skillBars(r.skills),
      r.unmarked ? h('p', { class: 'muted mock-note' }, `${r.unmarked} answers could not be marked (network or daily limit), so they are left out of the estimate. / ${r.unmarked} answers marks వేయలేకపోయాము.`) : null,
      h('div', { class: 'mock-card' }, h('h2', {}, 'బలహీనమైనవి / Weakest tasks'),
        ...(weak.length ? weak.map((w) => h('p', {}, h('b', {}, taskLabel(w.taskType)), ` · ${w.pct}%`, weekFor(w.taskType) ? h('span', { class: 'muted' }, ` · Week ${weekFor(w.taskType)}`) : null)) : [h('p', { class: 'muted' }, '–')])),
      h('div', { class: 'mock-card' }, h('h2', {}, 'ప్రతి task / Per task'),
        ...rows.map(([t, v]) => h('div', { class: 'task-row' },
          h('div', { class: 'bar-head' }, h('span', {}, taskLabel(t)), h('b', {}, `${v.pct}% · ${v.got}/${v.max}`)),
          h('div', { class: 'bar' }, h('span', { class: 'fill', style: `width:${v.pct}%;background:${v.pct >= 65 ? 'var(--ok)' : 'var(--brand-soft)'}` }))))),
      h('div', { class: 'settings' }, h('button', { class: 'btn cta', onclick: () => { localStorage.removeItem(runKey(id)); go('/mock'); } }, 'అయిపోయింది / Done')));
  }

  if (run?.finished) view(); else showStart();
  return frag;
}
