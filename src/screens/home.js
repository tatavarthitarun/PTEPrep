import { h, icons } from '../lib/dom.js';
import { getState } from '../lib/store.js';
import { getWeeks } from '../lib/content.js';
import { currentLesson, SKILLS4 } from '../lib/progress.js';
import { taskLabel } from '../lib/plan.js';
import { screen, avatarLink, SKILL_LABEL, SKILL_TAG, scoreTone, name } from './ui.js';
import { homeLine } from './lines.js';
import { pushCard } from './pushcard.js';

const STORY_ORDER = ['speaking', 'writing', 'grammar', 'reading', 'listening'];

export default function home() {
  const { derived: d } = getState();
  const weeks = getWeeks();
  const cur = currentLesson(weeks, d.best);
  const step = d.plan.next;
  const [te, en] = homeLine(d);

  const stories = h('div', { class: 'stories', role: 'list', 'aria-label': 'Skills with work today' },
    STORY_ORDER.map((s) => {
      const on = d.skillsToday.has(s);
      return h('div', { class: 'story', role: 'listitem', 'aria-label': `${SKILL_LABEL[s]}${on ? ', done today' : ''}` },
        h('div', { class: `ring${on ? ' on' : ''}` }, h('div', {}, SKILL_TAG[s])), h('span', {}, SKILL_LABEL[s]));
    }));

  let card;
  if (cur) {
    const explain = cur.lesson.cards.find((c) => c.kind === 'explain');
    card = h('div', { class: 'card' },
      h('div', { class: 'meta' }, h('span', {}, `Today · ${SKILL_LABEL[cur.lesson.skill] || ''} · ${d.plan.index} of 4`), h('span', {}, step ? `${step.min} min` : 'done')),
      h('h2', {}, cur.lesson.title.en || taskLabel(cur.lesson.taskType)),
      h('p', { class: 'te' }, explain?.te || cur.lesson.title.te),
      h('div', { class: 'segs' }, d.plan.steps.map((s) => h('i', { class: s.done ? 'on' : '' }))),
      step?.key === 'warmup'
        ? h('a', { class: 'go', href: '#/warmup' }, 'Start the 5-min grammar warm-up')
        : h('a', { class: 'go', href: `#/lesson/${cur.lesson.id}` }, d.plan.minLeft ? "Continue today's 30 min" : "Review today's lesson"));
  } else {
    card = h('div', { class: 'card' },
      h('div', { class: 'meta' }, h('span', {}, 'Today')),
      h('h2', {}, weeks.length ? 'All lessons cleared' : 'Lessons on the way'),
      h('p', { class: 'te' }, weeks.length ? 'అన్నీ పూర్తి. Mock test కోసం ఆదివారం చూద్దాం.' : 'కొత్త lessons త్వరలో వస్తాయి.'),
      h('a', { class: 'go', href: '#/learn' }, 'See your 10 weeks'));
  }

  const week = cur ? cur.week.week : (weeks.at(-1)?.week ?? 1);
  const tiles = h('div', { class: 'tiles' }, SKILLS4.map((s) => {
    const v = d.scores[s]; const color = scoreTone(v);
    return h('div', { class: 'tile' }, h('b', { style: `color:${color}` }, v ?? '–'), h('span', {}, SKILL_LABEL[s]),
      h('span', { class: 'mini' }, h('i', { style: `width:${v ? Math.round((v / 90) * 100) : 0}%;background:${color}` })));
  }));

  const body = h('div', { style: 'display:flex;flex-direction:column' },
    h('div', { class: 'top' }, h('span', { class: 'hi' }, `Hi ${name()}`),
      h('a', { class: 'initial', href: '#/me', 'aria-label': 'Open your profile and settings' }, (name()[0] || 'P').toUpperCase())),
    h('div', { class: 'streak' }, icons.flame(36), h('span', { class: 'n' }, d.streak.count),
      h('span', { class: 'sub' }, 'day streak', h('br'), `Week ${week} of 10`)),
    stories,
    h('div', { class: 'stack' }, h('div', { class: 'b2' }), h('div', { class: 'b1' }), card),
    h('a', { class: 'mock-entry', href: '#/mock' },
      h('b', {}, 'పూర్తి mock test / Full mock test'),
      h('span', {}, 'నిజమైన timing, మూడు భాగాలు. చివర్లో అంచనా marks. / Real timing, three parts, an estimated score at the end.')),
    tiles,
    pushCard(),
    h('span', { class: 'goal-note' }, 'Goal: 59 in every skill'),
    h('div', { class: 'arjun-row arjun-line' }, avatarLink(34),
      h('div', { class: 'bubble' },
        h('div', {}, h('span', { class: 'te-line' }, te), h('span', { class: 'en-line' }, en)),
        h('a', { class: 'mic-link', href: '#/chat', 'aria-label': 'Reply to Rahul with a voice note' }, icons.mic(20)))));
  return screen(body, { nav: 'home' });
}
