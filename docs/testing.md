# Testing

Run: `npm test` (Vitest).

## Seams
| Seam | Catches | Misses |
|---|---|---|
| `content/schema.js` over every `content/weeks/*.json` | broken lessons, missing Telugu/English, bad video ids/timestamps, quiz without answers | whether the explanation is good |
| `src/lib/progress.js` (unlock, streak, readiness) | wrong unlocks at 70%, streak off-by-one across midnight/timezone, readiness rule (65+ twice; 65 is our app readiness buffer, not an official requirement, the official B2 bar is 59) | UI rendering |
| `src/lib/prompts.js` + response parser | prompt missing persona limits, unparseable AI JSON, score clamping 10–90 | actual AI marking quality |
| `functions/` reminder planner | >4 reminders/day, sends after day is done, quiet-hours | FCM delivery |

## By hand (real Android phone, each release)
Install PWA, sign in, record a voice note, get marked, receive one reminder, play one YouTube clip at its start time.

## Floor
Tests pass; no skipped tests; YouTube ids checked live by `npm run check:videos` before adding content.

## Added Dec 2026 (syllabus audit + review)
- `tests/scoring.test.js`: Write from Dictation and Answer Short Question are scored in code (word-sequence match, exact spelling).
- `tests/plan.test.js`: all 22 scored task types appear in the 10-week plan.
- `tests/safety.test.js`: chat output check, daily caps (40 marks / 30 chats), recording limits, invite allowlist helper.
- `tests/prompts.test.js`: per-task sub-score keys, `<learner_answer>` injection guard, unsafe feedback rejection, text-only chat history (last 12).
- `functions/tests/planner.test.js`: reminders read the client-written `users/{uid}.activity` summary, never the attempts.
- `tests/exam.test.js`: Exam mode (default off): silence gate (3 s no voice / 3 s quiet), exam config covers every speaking/writing task type in `content/`, set-budget math, off-mode values equal `limits.js`. Misses: real mic levels (threshold 0.02 RMS is untuned; check on a real phone) and the on-screen flow.

## Added Dec 2026 (full mock test)
- `tests/mock-scoring.test.js`: Pearson partial-credit rules (blanks 1 each, multi-answer +1/-1 min 0, reorder adjacent pairs, highlight-incorrect +1/-1 min 0, dictation per word), AI 10-90 mapping, skill estimate normalisation. All scores are ESTIMATES.
- `tests/mock-run.test.js`: shared-clock deadline math, reload resume policy, skipped items after a clock ends, saved-run parsing.
- `tests/mock-schema.test.js`: `validateMock` on `tests/fixtures/mock-mini.json` (one item of every type), every real `content/mocks/*.json`, separate `mockMarks` cap (60/day).
- Misses: the runner screen and task UIs (checked once by hand in headless Chrome: every item type renders and its click handlers return the right response shape), real TTS/mic behaviour, AI marking quality. Check on a real phone: one full mock, reload mid Part 2, airplane-mode during marking.
