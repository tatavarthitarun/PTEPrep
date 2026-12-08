import { h, icons } from '../lib/dom.js';
import { getState, addAttempt } from '../lib/store.js';
import { getWeeks } from '../lib/content.js';
import { warmupItems } from '../lib/progress.js';
import { avatarLink, bubbleTeEn } from './ui.js';
import { questionCard } from './quizcard.js';

/** Daily 5-minute grammar warm-up: five spaced questions from the Week 1 rules. */
export default function warmup() {
  const items = warmupItems(getWeeks(), getState().derived.today);
  if (!items.length) return h('main', { class: 'screen center' }, h('p', {}, 'No warm-up today.'), h('a', { class: 'btn cta', href: '#/home' }, 'Back home'));
  let qi = 0, correct = 0;
  const sub = h('span', {});
  const thread = h('div', { class: 'thread', 'aria-live': 'polite' });
  const composer = h('div', { class: 'composer' });
  const scroll = () => requestAnimationFrame(() => { thread.scrollTop = thread.scrollHeight; });
  const add = (n) => { thread.append(n); scroll(); return n; };

  function show() {
    sub.textContent = `Grammar warm-up · ${qi + 1} of ${items.length}`;
    composer.replaceChildren();
    add(questionCard(items[qi], (ok) => {
      correct += ok ? 1 : 0;
      const last = qi === items.length - 1;
      composer.replaceChildren(h('button', { class: 'btn cta', style: 'width:100%', onclick: () => { if (last) finish(); else { qi++; show(); } } }, last ? 'Finish warm-up' : 'Next'));
      scroll();
    }));
  }

  function finish() {
    addAttempt({ kind: 'warmup', skill: 'grammar', pct: correct / items.length });
    location.hash = '#/home';
  }

  add(bubbleTeEn('5 నిమిషాల grammar warm-up. పాత rules మళ్ళీ చూద్దాం.', 'Five-minute grammar warm-up. Old rules come back so they stick.'));
  show();
  return h('main', { class: 'screen', style: 'overflow:hidden;padding:0' },
    h('div', { class: 'chat-head' }, avatarLink(42), h('div', { class: 'who' }, h('b', {}, 'Rahul · warm-up'), sub),
      h('a', { class: 'icon-btn', href: '#/home', 'aria-label': 'Leave warm-up' }, icons.close(20))),
    thread, composer);
}
