import { h, icons } from '../lib/dom.js';
import { findLesson, getWeeks } from '../lib/content.js';
import { getState, addAttempt } from '../lib/store.js';
import { lessonUnlocked } from '../lib/progress.js';
import { screen, avatarImg } from './ui.js';

const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function cardView(c) {
  if (c.kind === 'video') {
    const frame = h('div', { class: 'video-frame' });
    const play = h('button', { class: 'play', 'aria-label': `Play video: ${c.title}`, onclick: () => {
      const q = new URLSearchParams({ start: c.start, end: c.end, autoplay: 1, rel: 0, playsinline: 1, modestbranding: 1 });
      frame.replaceChildren(h('iframe', {
        src: `https://www.youtube-nocookie.com/embed/${c.youtubeId}?${q}`, title: c.title, allow: 'autoplay; encrypted-media; picture-in-picture', allowfullscreen: true,
      }));
    } }, h('span', { class: 'pbox' }, icons.play(20)), h('span', { class: 'range' }, `${fmt(c.start)} – ${fmt(c.end)}`));
    frame.append(play);
    return h('div', { class: 'video-card' }, frame,
      h('div', { class: 'cap' }, h('b', {}, c.title), h('span', {}, `${c.channel || 'YouTube'} · only the ${Math.max(1, Math.round((c.end - c.start) / 60))} minutes you need`)));
  }
  if (c.kind === 'tip') {
    return h('div', { class: 'tip-row' }, avatarImg(28), h('span', { class: 'tip-text te' }, 'Rahul: ', c.te, h('br'), c.en));
  }
  const label = c.kind === 'template' ? 'STRUCTURE CARD' : 'LEARN';
  return h('div', { class: 'story-card' },
    h('span', { class: 'label' }, label),
    h('span', { class: 'te' }, c.te), h('span', { class: 'en' }, c.en),
    c.example?.length ? h('div', { class: 'chunks' }, c.example.map((x) => h('span', {}, x))) : null);
}

export default function lessonScreen({ id }) {
  const hit = findLesson(id);
  if (!hit) return screen(h('div', { class: 'center' }, h('p', {}, 'Lesson not found.'), h('a', { class: 'btn cta', href: '#/learn' }, 'Back to Learn')));
  const { lesson, week } = hit;
  const { derived } = getState();
  if (!lessonUnlocked(getWeeks(), derived.best, id)) {
    return screen(h('div', { class: 'center' }, h('p', { class: 'te' }, 'ఇది ఇంకా locked. ముందు మునుపటి level clear చెయ్.'), h('p', { class: 'muted' }, 'Clear the previous level first.'), h('a', { class: 'btn cta', href: '#/learn' }, 'Back to Learn')));
  }
  if (!derived.plan.steps[0].done) addAttempt({ kind: 'open', lessonId: id, skill: lesson.skill });

  let i = 0;
  const cards = lesson.cards;
  let finished = false;
  const progress = h('div', { class: 'progress', 'aria-hidden': 'true' }, cards.map(() => h('i')));
  const title = h('span', { class: 't' });
  const content = h('div', { class: 'content', 'aria-live': 'polite' });
  const prev = h('button', { class: 'btn ghost', style: 'flex:1', onclick: () => step(-1) }, 'Back');
  const next = h('button', { class: 'btn cta', style: 'flex:2', onclick: () => step(1) });
  const tapL = h('button', { tabindex: '-1', 'aria-hidden': 'true', onclick: () => step(-1) });
  const tapR = h('button', { tabindex: '-1', 'aria-hidden': 'true', onclick: () => step(1) });

  function draw() {
    [...progress.children].forEach((s, k) => s.classList.toggle('on', k <= i));
    title.textContent = `Week ${week.week} · ${lesson.title.en} · ${i + 1} of ${cards.length}`;
    content.replaceChildren(cardView(cards[i]));
    next.textContent = i === cards.length - 1 ? 'Practice with Rahul' : 'Next';
    if (i === cards.length - 1 && !finished) { finished = true; addAttempt({ kind: 'lesson', lessonId: id, skill: lesson.skill }); }
  }
  function step(dir) {
    if (dir > 0 && i === cards.length - 1) { location.hash = `#/practice/${id}`; return; }
    if (dir < 0 && i === 0) { location.hash = '#/home'; return; }
    i += dir; draw();
  }
  const onKey = (e) => { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); };
  addEventListener('keydown', onKey);

  const body = h('div', { class: 'lesson', style: 'display:flex;flex-direction:column;flex:1' },
    progress,
    h('div', { class: 'l-head' }, avatarImg(32), title, h('a', { class: 'icon-btn', href: '#/home', 'aria-label': 'Close lesson' }, icons.close(20))),
    h('div', { class: 'story-body' }, h('div', { class: 'taps' }, tapL, tapR), content),
    h('div', { class: 'l-foot' }, prev, next));
  draw();
  const out = screen(body);
  out.destroy = () => removeEventListener('keydown', onKey);
  return out;
}
