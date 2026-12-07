import { h, icons } from '../lib/dom.js';
import { findLesson, getWeeks } from '../lib/content.js';
import { getState } from '../lib/store.js';
import { isCleared, nextLesson, UNLOCK_AT } from '../lib/progress.js';
import { shareCard } from '../lib/share.js';
import { taskLabel } from '../lib/plan.js';
import { avatarLink, bubbleTeEn, screen, SKILL_LABEL } from './ui.js';

export default function result({ lessonId }) {
  const hit = findLesson(lessonId);
  let last = null;
  try { last = JSON.parse(sessionStorage.getItem('pte.lastResult')); } catch { /* none */ }
  if (!hit || !last || last.lessonId !== lessonId) {
    return screen(h('div', { class: 'center' }, h('p', {}, 'No result to show yet.'), h('a', { class: 'btn cta', href: '#/learn' }, 'Back to Learn')));
  }
  const { lesson, week } = hit;
  const { derived: d } = getState();
  const unlockAt = week.unlockAt ?? UNLOCK_AT;
  const cleared = isCleared(last.pct, unlockAt);
  const nxt = cleared ? nextLesson(getWeeks(), lessonId) : null;
  const pct = Math.round(last.pct * 100);
  const after = d.scores[last.skill];
  const toGo = Math.max(1, Math.ceil(unlockAt * last.total) - last.correct);

  const line = cleared
    ? bubbleTeEn('వారం క్రితం ఇది నీకు impossible అనిపించింది. ఇప్పుడు చూడు.', 'A week ago you called this impossible. Look at you now.')
    : bubbleTeEn(`దగ్గరలోనే ఉన్నావ్. ఇంకా ${toGo} సరైన answer చాలు.`, `You're close. ${toGo} more right ${toGo === 1 ? 'answer' : 'answers'} and it's cleared.`);

  const shareBtn = h('button', { class: 'btn ghost', onclick: async () => {
    shareBtn.disabled = true;
    const r = await shareCard({ streak: d.streak.count, pct: last.pct, lessonTitle: lesson.title.en });
    shareBtn.textContent = r === 'downloaded' ? 'Saved to your downloads' : 'Share to Instagram story';
    shareBtn.disabled = false;
  } }, 'Share to Instagram story');

  const body = h('div', { class: 'result', style: 'display:flex;flex-direction:column;flex:1' },
    h('div', { class: `score-ring${cleared ? '' : ' low'}`, role: 'img', 'aria-label': `Quiz score ${last.correct} of ${last.total}` }, h('b', {}, `${last.correct}/${last.total}`), h('span', {}, `${pct}%`)),
    h('h1', {}, cleared ? 'Level cleared' : 'Almost there'),
    h('span', { class: 'muted', style: 'margin-top:6px;font-size:14px' }, `${lesson.title.en || taskLabel(lesson.taskType)} · Week ${week.week}`),
    nxt ? h('div', { class: 'unlocked' }, h('div', { class: 'ico' }, icons.lock(22)), h('div', {}, h('small', {}, 'UNLOCKED'), h('b', {}, nxt.lesson.title.en))) : null,
    h('div', { class: 'arjun-row', style: 'margin-top:16px;width:100%;text-align:left' }, avatarLink(40), line),
    after != null && last.before != null && after !== last.before
      ? h('div', { class: 'delta' }, h('span', { class: 'muted' }, SKILL_LABEL[last.skill]), h('span', {}, h('span', { class: 'muted' }, `${last.before} → `), h('span', { class: 'up' }, after)))
      : null,
    h('div', { class: 'actions' },
      cleared
        ? h('a', { class: 'btn cta', href: nxt ? `#/lesson/${nxt.lesson.id}` : '#/learn' }, nxt ? 'Next level' : 'Back to your 10 weeks')
        : h('a', { class: 'btn cta', href: `#/practice/${lessonId}` }, 'Try again'),
      shareBtn));
  return screen(body);
}
