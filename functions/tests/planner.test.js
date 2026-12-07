import { describe, it, expect } from 'vitest';
import { readActivity, planReminder, usualMinutes, slotsFor, localParts, daysMissed, shouldAlertCoach, MAX_PER_DAY } from '../src/planner.js';
import { cleanMessage, fallbackMessage, FALLBACKS } from '../src/messages.js';

const utc = (s) => Date.parse(s);
// 2026-12-07 is winter: London = UTC.
const London = (hhmm, date = '2026-12-07') => utc(`${date}T${hhmm}:00Z`);

describe('planner', () => {
  it('sends the morning slot at 08:00', () => {
    expect(planReminder({ nowMs: London('08:00') })).toMatchObject({ send: true, slot: 'morning', date: '2026-12-07' });
  });
  it('does not send twice for the same slot', () => {
    expect(planReminder({ nowMs: London('08:30'), sent: ['morning'] }).send).toBe(false);
  });
  it('stops once today is done', () => {
    expect(planReminder({ nowMs: London('13:15'), todayDoneDate: '2026-12-07' })).toMatchObject({ send: false, reason: 'done' });
  });
  it('an old done date does not stop today', () => {
    expect(planReminder({ nowMs: London('13:15'), todayDoneDate: '2026-12-06' }).send).toBe(true);
  });
  it('caps at 4 a day', () => {
    const r = planReminder({ nowMs: London('23:00'), sent: ['morning', 'midday', 'usual', 'x'] });
    expect(MAX_PER_DAY).toBe(4);
    expect(r).toMatchObject({ send: false, reason: 'max' });
  });
  it('quiet hours 23:30-07:30', () => {
    for (const t of ['23:30', '23:59', '00:15', '03:00', '07:29']) expect(planReminder({ nowMs: London(t) })).toMatchObject({ send: false, reason: 'quiet' });
    expect(planReminder({ nowMs: London('07:30') }).reason).not.toBe('quiet');
  });
  it('late slot fires at 23:00 but not at 23:30', () => {
    expect(planReminder({ nowMs: London('23:00') })).toMatchObject({ send: true, slot: 'late' });
    expect(planReminder({ nowMs: London('23:30') }).send).toBe(false);
  });
  it('no slot between slots', () => {
    expect(planReminder({ nowMs: London('10:00') })).toMatchObject({ send: false, reason: 'no-slot' });
  });
  it('default usual time is 20:30', () => {
    expect(usualMinutes(undefined)).toBe(20 * 60 + 30);
    expect(usualMinutes([])).toBe(20 * 60 + 30);
    expect(planReminder({ nowMs: London('20:30') })).toMatchObject({ send: true, slot: 'usual' });
  });
  it('usual time is the median of studyHours', () => {
    expect(usualMinutes([18, 19, 21])).toBe(19 * 60);
    expect(usualMinutes([17, 19])).toBe(18 * 60);
    expect(planReminder({ nowMs: London('18:00'), studyHours: [17, 18, 19] })).toMatchObject({ send: true, slot: 'usual' });
  });
  it('drops the usual slot when it sits next to a fixed slot', () => {
    expect(slotsFor([13]).map((s) => s.key)).toEqual(['morning', 'midday', 'late']);
  });
  it('tz: same instant is a different local day across midnight', () => {
    const t = utc('2026-07-01T23:30:00Z'); // BST = 00:30 on 2 July in London, 05:00 in Kolkata
    expect(localParts(t, 'Europe/London')).toEqual({ date: '2026-07-02', min: 30 });
    expect(localParts(t, 'Asia/Kolkata')).toEqual({ date: '2026-07-02', min: 5 * 60 });
    expect(localParts(t, 'America/New_York')).toEqual({ date: '2026-07-01', min: 19 * 60 + 30 });
  });
  it('tz: the done flag and sent list are per local date', () => {
    // 22:30 UTC on 6 Dec is 04:00 on 7 Dec in Kolkata -> quiet; at 02:30 UTC it is 08:00 morning there
    expect(planReminder({ nowMs: utc('2026-12-07T02:30:00Z'), tz: 'Asia/Kolkata', todayDoneDate: '2026-12-06' })).toMatchObject({ send: true, slot: 'morning', date: '2026-12-07' });
    expect(planReminder({ nowMs: utc('2026-12-07T02:30:00Z'), tz: 'Asia/Kolkata', todayDoneDate: '2026-12-07' }).reason).toBe('done');
  });
  it('summer time: 08:00 BST is 07:00 UTC', () => {
    expect(planReminder({ nowMs: utc('2026-07-01T07:00:00Z') })).toMatchObject({ send: true, slot: 'morning' });
  });
});

describe('missed days', () => {
  it('counts whole missed days', () => {
    expect(daysMissed('2026-12-06', '2026-12-07')).toBe(0);
    expect(daysMissed('2026-12-05', '2026-12-07')).toBe(1);
    expect(daysMissed('2026-12-04', '2026-12-07')).toBe(2);
    expect(daysMissed(null, '2026-12-07')).toBe(0);
  });
  it('alerts once per streak break', () => {
    expect(shouldAlertCoach({ missed: 2, lastActiveDate: '2026-12-04' })).toBe(true);
    expect(shouldAlertCoach({ missed: 3, lastActiveDate: '2026-12-04', alertedFor: '2026-12-04' })).toBe(false);
    expect(shouldAlertCoach({ missed: 1, lastActiveDate: '2026-12-05' })).toBe(false);
    expect(shouldAlertCoach({ missed: 2, lastActiveDate: '2026-12-04', alertedFor: '2026-11-20' })).toBe(true);
  });
});

describe('messages', () => {
  it('has 12 fallbacks, all within 140 chars', () => {
    expect(FALLBACKS).toHaveLength(12);
    for (const f of FALLBACKS) expect(f.replace('{streak}', '99').length).toBeLessThanOrEqual(140);
  });
  it('rotates and fills the streak', () => {
    expect(fallbackMessage({ streak: 12, dayNumber: 0, slotIndex: 0 })).toContain('12 days');
    expect(fallbackMessage({ dayNumber: 1, slotIndex: 0 })).not.toBe(fallbackMessage({ dayNumber: 0, slotIndex: 0 }));
  });
  it('cleans AI output and rejects over-long text', () => {
    expect(cleanMessage('  "Hello\n there"  ')).toBe('Hello there');
    expect(cleanMessage('x'.repeat(141))).toBeNull();
    expect(cleanMessage('')).toBeNull();
    expect(cleanMessage(undefined)).toBeNull();
  });
});

describe('activity summary (client-written, no attempts scan)', () => {
  const activity = { lastActiveDate: '2026-12-06', streak: 5, nextLessonTitle: 'Read Aloud', studyHours: [19, 19, 20], todayDoneDate: '2026-12-06' };
  it('reads the compact summary and keeps a live streak', () => {
    expect(readActivity({ activity }, '2026-12-07')).toEqual({ lastActiveDate: '2026-12-06', streak: 5, nextLessonTitle: 'Read Aloud', studyHours: [19, 19, 20], todayDoneDate: '2026-12-06' });
  });
  it('a stored streak is zero once a whole day was missed', () => {
    expect(readActivity({ activity }, '2026-12-08').streak).toBe(0);
  });
  it('feeds the planner and missed-day alert', () => {
    const a = readActivity({ activity }, '2026-12-07');
    expect(planReminder({ nowMs: Date.parse('2026-12-07T19:00:00Z'), studyHours: a.studyHours, todayDoneDate: a.todayDoneDate })).toMatchObject({ send: true, slot: 'usual' });
    const stale = readActivity({ activity }, '2026-12-09');
    expect(shouldAlertCoach({ missed: daysMissed(stale.lastActiveDate, '2026-12-09'), lastActiveDate: stale.lastActiveDate })).toBe(true);
  });
  it('no summary yet means nothing known, never a crash', () => {
    expect(readActivity({}, '2026-12-07')).toMatchObject({ lastActiveDate: null, streak: 0, nextLessonTitle: '' });
    expect(readActivity(undefined, '2026-12-07').lastActiveDate).toBeNull();
  });
});
