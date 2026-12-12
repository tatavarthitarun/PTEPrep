import { h } from '../lib/dom.js';
import { go } from '../lib/router.js';
import { auth } from '../lib/firebase.js';
import { getWeeks } from '../lib/content.js';
import { isCoach, listLearners, loadLearner } from '../lib/coach.js';
import { PASS, SAFE, SKILLS4, localDate, addDays, DEFAULT_TZ } from '../lib/progress.js';
import { screen, SKILL_LABEL, scoreTone } from './ui.js';

const pct = (v) => `${(v / 90) * 100}%`;

function ago(last, today) {
  if (!last) return 'not started yet';
  if (last === today) return 'today';
  const n = Math.round((Date.parse(today) - Date.parse(last)) / 86400000);
  return n === 1 ? 'yesterday' : `${n} days ago`;
}

function bars(scores) {
  return SKILLS4.map((s) => {
    const v = scores[s]; const color = v != null && v >= PASS ? 'var(--ok)' : 'var(--brand-soft)';
    return h('div', {},
      h('div', { class: 'bar-head' }, h('b', {}, SKILL_LABEL[s]), h('b', { style: `color:${scoreTone(v) === 'var(--low)' ? 'var(--brand-soft)' : scoreTone(v)}` }, v ?? '–')),
      h('div', { class: 'bar' }, h('span', { class: 'fill', style: `width:${v ? pct(v) : '0'};background:${color}` }),
        h('span', { class: 'mark pass', style: `left:${pct(PASS)};top:-3px;height:14px` }), h('span', { class: 'mark', style: `left:${pct(SAFE)};top:-3px;height:14px` })));
  });
}

function card(l, nowMs) {
  const s = l.summary;
  const today = localDate(nowMs, l.profile?.tz || DEFAULT_TZ);
  const onDays = s.days.filter((x) => x.on).length;
  const diag = s.diagnostic
    ? SKILLS4.filter((k) => s.diagnostic[k] != null).map((k) => `${SKILL_LABEL[k]} ${s.diagnostic[k]}`).join(' · ')
    : 'Not taken yet';
  const recent = s.recent.length
    ? s.recent.map((a) => h('li', {}, h('span', {}, `${a.date} · ${a.kind}${a.label ? ` · ${a.label}` : ''}`,
      a.exam ? h('span', { class: 'muted' }, ' · exam') : null,
      a.micClosed ? h('span', { class: 'muted' }, a.micClosed === 'no_voice' ? ' · mic closed (no voice)' : ' · mic closed (silence)') : null),
      h('b', {}, a.score != null ? String(a.score) : a.pct != null ? `${a.pct}%` : '')))
    : [h('li', {}, h('span', { class: 'muted' }, 'No attempts yet'))];
  return h('section', { class: 'coach-card' },
    h('div', { class: 'coach-head' }, h('h2', {}, s.name || 'Unnamed learner'), h('span', { class: 'muted' }, `Last active: ${ago(s.lastActive, today)}`)),
    h('p', { class: 'muted' }, `Streak ${s.streak} day${s.streak === 1 ? '' : 's'} · Readiness ${s.readiness.percent}% · ${s.readiness.mocksPassed} of 2 mock passes`),
    h('div', { class: 'skill-bars coach-bars' }, ...bars(s.scores),
      h('div', { class: 'legend' }, h('span', {}, h('i'), '59 pass'), h('span', {}, h('i', { class: 'safe' }), '65 app buffer'))),
    h('div', { class: 'grid-title coach-sub' }, `Last 4 weeks · ${onDays} of 28 days`),
    h('div', { class: 'days coach-days' }, s.days.map((x) => h('span', { class: x.on ? 'on' : '' }))),
    h('div', { class: 'coach-row' }, h('b', {}, 'Diagnostic'), h('span', {}, diag)),
    h('div', { class: 'coach-row' }, h('b', {}, 'Now'), h('span', {}, s.current ? `Week ${s.current.week}: ${s.current.title}` : 'All lessons cleared')),
    h('div', { class: 'coach-row' }, h('b', {}, 'Lessons cleared'), h('span', {}, `${s.cleared} of ${s.totalLessons}`)),
    h('div', { class: 'coach-row' }, h('b', {}, 'AI use, last 7 days'), h('span', {}, `${s.aiUsage.marks} marked, ${s.aiUsage.chats} chat messages`)),
    h('div', { class: 'grid-title coach-sub' }, 'Mock tests (estimates)'),
    h('ul', { class: 'coach-recent' }, ...(s.mocks.length
      ? s.mocks.map((m) => h('li', {}, h('span', {}, `${m.date} · ${m.mockId}`), h('b', {}, SKILLS4.map((k) => `${SKILL_LABEL[k].slice(0, 2)} ${m.scores[k] ?? '–'}`).join(' · '))))
      : [h('li', {}, h('span', { class: 'muted' }, 'No mock tests yet'))])),
    h('div', { class: 'grid-title coach-sub' }, 'Last 10 attempts'),
    h('ul', { class: 'coach-recent' }, ...recent));
}

export default async function coach() {
  const back = h('button', { class: 'btn ghost', onclick: () => go('/me') }, 'Back');
  const list = h('div', { class: 'coach-list' }, h('p', { class: 'muted' }, 'Loading learners...'));
  const body = h('div', {},
    h('div', { class: 'title-block' }, h('h1', {}, 'Coach view'), h('p', {}, 'Read-only. Chats stay private.')),
    list, h('div', { class: 'settings' }, back));
  await auth.authStateReady(); // a reload on #/coach opens before Firebase restores the session
  const uid = auth.currentUser?.uid;
  if (!(await isCoach(uid))) { go('/me'); return document.createDocumentFragment(); }
  (async () => {
    try {
      const nowMs = Date.now();
      const learners = await listLearners(uid);
      if (!learners.length) { list.replaceChildren(h('p', { class: 'muted' }, 'No learners yet.')); return; }
      const loaded = await Promise.all(learners.map((l) => loadLearner(l.uid, l.profile, getWeeks(), nowMs)));
      list.replaceChildren(...loaded.map((l) => card(l, nowMs)));
    } catch (e) {
      console.warn('coach load failed', e);
      list.replaceChildren(h('p', { class: 'muted' }, 'Could not load learners. Check your connection and try again.'));
    }
  })();
  return screen(body, { nav: 'me' });
}
