# PTEPrep

Mobile-first PWA that coaches one learner to PTE Academic UKVI B2 (59+ in every skill) with an AI coach, "Rahul", who marks speaking audio and writing live.

@AGENTS.md

## Commands
- Install: `npm install` (root) and `npm --prefix functions install`
- Dev: `npm run dev` (Vite on :5173, talks to the real Firebase project)
- Test: `npm test` (Vitest: content schema, unlock/score logic, prompt builders)
- Build: `npm run build` → `dist/`
- Deploy: `firebase deploy --project pteprep-coach`

## Layout
- `src/` — vanilla JS ES modules: `screens/` (one file per screen), `lib/` (firebase, ai, scoring, progress), `styles/tokens.css`
- `content/` — lessons, tasks, quizzes as JSON (`weeks/week-NN.json`), validated by `content/schema.js`
- `functions/` — Cloud Functions: scheduled reminders (FCM), Rahul reminder copy via Gemini
- `public/img/arjun/` — generated photos of the fictional coach
- `docs/` — `design.md` (tokens), `arjun.md` (persona rules), `testing.md`, `adr/`

## Conventions
- Design tokens only from `src/styles/tokens.css`; no raw hex in screens.
- Telugu first, English second, on every learner-facing explanation.
- Never hard-code the learner's name or personal details; they live in Firestore `users/{uid}`.
- All AI prompts are built in `src/lib/prompts.js` and follow `docs/arjun.md`.

## Traps
- Web push on Android Chrome needs the PWA installed for reliable delivery; test on a real phone.

## Decisions
Architecture decisions live in `docs/adr/`. Read the relevant one before changing that area.
