# PTE with Arjun

An AI-coached prep app for **PTE Academic UKVI**, built for one learner who needs **59+ in every skill (CEFR B2)** for a UK visa — and who thinks it's impossible.

Arjun is a fictional AI coach. He marks spoken answers from the learner's own voice notes, marks writing, explains every lesson in **Telugu first, English second**, and keeps the learner coming back with streaks, story-style lessons and reminders. He's warm and a little flirty — but nothing unlocks until today's practice is done. *59 before flirting.*

## What it does

- **10-week plan ordered by score weight** — all 22 PTE task types, highest-leverage first (Read Aloud, Repeat Sentence, Describe Image, Summarize Written Text, Write from Dictation…), plus a 5-minute grammar warm-up every day.
- **Story-card lessons** with a trimmed YouTube clip, a template card and a quiz; 70% unlocks the next lesson.
- **Live AI marking** of voice notes (content, fluency, pronunciation) and writing (official PTE traits), on the 10–90 scale. Write from Dictation is scored exactly in code.
- **Visa readiness**: each skill against 59 (pass) and 65 (the app's safety buffer).
- **"Arjun sent you a message"** push reminders — max 4 a day, they stop the moment the day's practice is done.

## Stack

Vite + vanilla JS PWA · Firebase Hosting, Auth (Google), Firestore · Firebase AI Logic (Gemini via Vertex AI, App Check enforced) · Cloud Functions (scheduled reminders, FCM). Decisions in [`docs/adr/`](docs/adr/), persona rules in [`docs/arjun.md`](docs/arjun.md), design tokens in [`docs/design.md`](docs/design.md).

## Run it

```bash
npm install && npm --prefix functions install
npm run dev        # http://localhost:5173
npm test           # app tests
npm run build
firebase deploy    # needs your own Firebase project (Blaze for Functions)
```

Access is invite-only: add emails to Firestore `config/app.allowedEmails`.

## Honest limits

AI marks approximate Pearson's scoring engine; they are not official scores. Practice questions are original, not real exam items. Book an official Pearson scored mock before the real test.

---

Built with heart. Rise with purpose. ❤️🎈
Built with Claude Code on Mac
