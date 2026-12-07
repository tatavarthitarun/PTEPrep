# Testing

Run: `npm test` (Vitest).

## Seams
| Seam | Catches | Misses |
|---|---|---|
| `content/schema.js` over every `content/weeks/*.json` | broken lessons, missing Telugu/English, bad video ids/timestamps, quiz without answers | whether the explanation is good |
| `src/lib/progress.js` (unlock, streak, readiness) | wrong unlocks at 70%, streak off-by-one across midnight/timezone, readiness rule (65+ twice) | UI rendering |
| `src/lib/prompts.js` + response parser | prompt missing persona limits, unparseable AI JSON, score clamping 10–90 | actual AI marking quality |
| `functions/` reminder planner | >4 reminders/day, sends after day is done, quiet-hours | FCM delivery |

## By hand (real Android phone, each release)
Install PWA, sign in, record a voice note, get marked, receive one reminder, play one YouTube clip at its start time.

## Floor
Tests pass; no skipped tests; YouTube ids checked live by `npm run check:videos` before adding content.
