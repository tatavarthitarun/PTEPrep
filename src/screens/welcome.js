import { h } from '../lib/dom.js';
import { getState } from '../lib/store.js';
import { getDiagnostic } from '../lib/content.js';
import { PASS, SKILLS4 } from '../lib/progress.js';
import { screen, avatarLink, SKILL_LABEL, bubbleTeEn } from './ui.js';

export default function welcome() {
  const d = getState().derived;
  const diag = d.diagnostic;
  const hasCheck = !!getDiagnostic();
  const pctOf = (v) => `${Math.round((v / 90) * 100)}%`;
  const markPct = pctOf(PASS);

  const bars = diag
    ? h('div', { class: 'bars' }, [...SKILLS4, 'grammar'].filter((s) => diag[s] != null).map((s) => {
        const v = diag[s]; const gap = Math.max(0, PASS - v);
        return h('div', {},
          h('div', { class: 'bar-head' }, h('b', {}, SKILL_LABEL[s]), h('span', { class: 'muted' }, `${v} now · `, h('span', { class: 'gap-to' }, gap ? `+${gap} to go` : 'there already'))),
          h('div', { class: 'bar' }, h('span', { class: 'fill', style: `width:${pctOf(v)}` }), h('span', { class: 'mark', style: `left:${markPct}` })));
      }))
    : h('div', { style: 'margin-top:22px' },
        h('p', { class: 'te muted', style: 'margin:0 0 14px;font-size:14px' }, 'ముందు 10 నిమిషాల check. ఎక్కడ ఉన్నావో చూద్దాం — marks గురించి భయం వద్దు.'),
        hasCheck
          ? h('a', { class: 'btn cta', href: '#/practice/diagnostic' }, 'Take your 10-minute check')
          : h('p', { class: 'muted', style: 'margin:0;font-size:13px' }, 'Your 10-minute check is being prepared. You can start Week 1 now.'));

  const body = h('div', { class: 'pad', style: 'display:flex;flex-direction:column;flex:1' },
    h('span', { class: 'kicker' }, diag ? 'Your first test is done' : 'Welcome'),
    h('h1', { class: 'hero' }, "You're closer than you think."),
    h('span', { class: 'muted te', style: 'margin-top:8px;font-size:14px' }, 'నువ్వు అనుకున్నదానికంటే దగ్గరలో ఉన్నావ్. Goal: ప్రతి skill లో 59.'),
    bars,
    h('div', { class: 'stats3' },
      h('div', {}, h('b', {}, '10'), h('span', {}, 'weeks')),
      h('div', {}, h('b', {}, '30'), h('span', {}, 'min a day')),
      h('div', {}, h('b', { style: 'color:var(--flame)' }, '1'), h('span', {}, 'small win daily'))),
    h('div', { class: 'arjun-row', style: 'margin-top:18px' }, avatarLink(40),
      bubbleTeEn("Impossible అనుకుంటున్నావా? ఇది test కాదు, ఒక game. Rules నేను నేర్పిస్తా. నువ్వు రోజూ వస్తే చాలు.", "Think it's impossible? It's a game with rules. I'll teach you the rules. You just show up daily.")),
    h('a', { class: 'btn cta', href: '#/home', style: 'margin-top:auto' }, 'Start Week 1 with Rahul'));
  body.querySelector('.arjun-row .avatar-link').style.minWidth = '40px';
  localStorage.setItem('pte.welcomed', '1');
  return screen(body, { cls: 'welcome' });
}
