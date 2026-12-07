// Pure reminder planner. No Firebase, no clock reads: everything comes in as arguments. Tested in tests/planner.test.js.
export const DEFAULT_TZ = 'Europe/London';
export const MAX_PER_DAY = 4;
export const QUIET_FROM = 23 * 60 + 30; // no sends from 23:30 ...
export const QUIET_TO = 7 * 60 + 30;    // ... until 07:30
export const WINDOW_MIN = 60;           // a slot stays sendable for 60 min after its time (ticks are every 30)
export const DEFAULT_USUAL_MIN = 20 * 60 + 30;
const FIXED = [
  { key: 'morning', min: 8 * 60 },
  { key: 'midday', min: 13 * 60 + 15 },
  { key: 'late', min: 23 * 60 },
];

/** Learner-local {date: 'YYYY-MM-DD', min: minutes since midnight} for a UTC ms timestamp. */
export function localParts(ms, tz = DEFAULT_TZ) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, min: Number(parts.hour) * 60 + Number(parts.minute) };
}

/** Median start hour of recent sessions -> minutes since midnight. No data -> 20:30. */
export function usualMinutes(studyHours) {
  const hs = (Array.isArray(studyHours) ? studyHours : []).filter((h) => Number.isFinite(h) && h >= 0 && h < 24).sort((a, b) => a - b);
  if (!hs.length) return DEFAULT_USUAL_MIN;
  const mid = hs.length >> 1;
  const med = hs.length % 2 ? hs[mid] : (hs[mid - 1] + hs[mid]) / 2;
  return Math.round(med * 60);
}

/** The day's slots in time order. The usual-time slot is dropped when it would land within 90 min of another. */
export function slotsFor(studyHours) {
  const usual = usualMinutes(studyHours);
  const slots = [...FIXED];
  if (!FIXED.some((s) => Math.abs(s.min - usual) < 90)) slots.push({ key: 'usual', min: usual });
  return slots.sort((a, b) => a.min - b.min);
}

export const inQuietHours = (min) => min >= QUIET_FROM || min < QUIET_TO;

/**
 * @param {{nowMs:number, tz?:string, studyHours?:number[], todayDoneDate?:string, sent?:string[]}} a
 * `sent` = slot keys already sent for the learner's local date. Returns {send:false, reason} or {send:true, slot, date}.
 */
export function planReminder({ nowMs, tz = DEFAULT_TZ, studyHours, todayDoneDate, sent = [] }) {
  const { date, min } = localParts(nowMs, tz);
  if (todayDoneDate === date) return { send: false, reason: 'done', date };
  if (inQuietHours(min)) return { send: false, reason: 'quiet', date };
  if (sent.length >= MAX_PER_DAY) return { send: false, reason: 'max', date };
  const due = slotsFor(studyHours).filter((s) => min >= s.min && min < s.min + WINDOW_MIN && !sent.includes(s.key));
  if (!due.length) return { send: false, reason: 'no-slot', date };
  return { send: true, slot: due[due.length - 1].key, date };
}

/** Whole days with no activity before today. lastActiveDate/today are YYYY-MM-DD. Yesterday active -> 0. */
export function daysMissed(lastActiveDate, today) {
  if (!lastActiveDate) return 0;
  const diff = Math.round((Date.parse(today) - Date.parse(lastActiveDate)) / 86400000);
  return Math.max(0, diff - 1);
}

/** Alert the coach once per streak break: 2+ missed days and not yet alerted for this last-active date. */
export const shouldAlertCoach = ({ missed, lastActiveDate, alertedFor }) => missed >= 2 && !!lastActiveDate && alertedFor !== lastActiveDate;

/**
 * Read the compact summary the app writes to users/{uid}.activity (so the tick never scans attempts).
 * Missing summary -> nothing known (lastActiveDate null). A stored streak only counts while today or yesterday was active.
 */
export function readActivity(userDoc, today) {
  const a = userDoc?.activity && typeof userDoc.activity === 'object' ? userDoc.activity : {};
  const last = typeof a.lastActiveDate === 'string' ? a.lastActiveDate : null;
  const alive = last != null && daysMissed(last, today) === 0;
  return {
    lastActiveDate: last,
    streak: alive ? Math.max(0, Number(a.streak) || 0) : 0,
    nextLessonTitle: typeof a.nextLessonTitle === 'string' ? a.nextLessonTitle : '',
    studyHours: Array.isArray(a.studyHours) ? a.studyHours : userDoc?.studyHours,
    todayDoneDate: a.todayDoneDate ?? userDoc?.todayDoneDate ?? null,
  };
}
