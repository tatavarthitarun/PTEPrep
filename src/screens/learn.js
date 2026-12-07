import { h } from '../lib/dom.js';
import { getState } from '../lib/store.js';
import { getWeeks } from '../lib/content.js';
import { PLAN } from '../lib/plan.js';
import { weekStatus, lessonUnlocked, lessonCleared } from '../lib/progress.js';
import { screen } from './ui.js';

const TAG = { done: 'Done', now: 'Now', locked: 'Locked' };

export default function learn() {
  const { derived: d } = getState();
  const weeks = getWeeks();
  const rows = PLAN.map((p) => {
    const w = weeks.find((x) => x.week === p.week);
    const status = weekStatus(weeks, d.best, p.week);
    const row = h('button', { class: `wk ${status}`, 'aria-expanded': 'false', disabled: !w || status === 'locked' ? true : null },
      h('span', { class: 'dot' }, p.week),
      h('span', { class: 'txt' }, h('b', {}, w?.title.en || p.title), h('span', {}, p.sub)),
      h('span', { class: 'tag' }, !w && status === 'locked' ? 'Soon' : TAG[status]));
    const wrap = h('div', {}, row);
    if (w && status !== 'locked') {
      const list = h('div', { class: 'wk-lessons', hidden: true }, w.lessons.map((l) => {
        const open = lessonUnlocked(weeks, d.best, l.id);
        const done = lessonCleared(weeks, d.best, l.id);
        return open
          ? h('a', { href: `#/lesson/${l.id}` }, h('span', {}, l.title.en), h('span', { class: 'muted', style: 'font-size:12px' }, done ? 'Cleared' : 'Open'))
          : h('span', {}, l.title.en, h('span', { style: 'font-size:12px' }, 'Locked'));
      }));
      row.onclick = () => { const show = list.hidden; list.hidden = !show; row.setAttribute('aria-expanded', String(show)); };
      if (status === 'now') { list.hidden = false; row.setAttribute('aria-expanded', 'true'); }
      wrap.append(list);
    }
    return wrap;
  });
  return screen(h('div', {}, h('div', { class: 'title-block' }, h('h1', {}, 'Your 10 weeks'), h('p', {}, 'One new thing unlocks every week. Boss mock every Sunday.')), h('div', { class: 'weeks' }, rows)), { nav: 'learn' });
}
