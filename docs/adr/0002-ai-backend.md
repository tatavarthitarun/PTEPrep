# 0002 — AI: Gemini via Firebase AI Logic, Vertex AI backend

Status: accepted (2026-12-07)

## Context
Speaking practice must be marked from the learner's recorded audio (content, fluency, pronunciation), plus writing and chat. Audio is personal data.

## Options
1. **Firebase AI Logic → Vertex AI Gemini API** — native audio input, called from the browser with App Check, paid per use (cents per day), data not used to train models.
2. Firebase AI Logic → Gemini Developer API free tier — free, but free-tier data may be used to improve Google products.
3. Speech-to-text + Claude for scoring — two hops, loses prosody (fluency/pronunciation).

## Decision
Option 1. Model name pinned in `src/lib/ai.js`; check the Firebase AI Logic docs for the current audio-capable Flash model before changing it.

## Consequences
- AI scores approximate Pearson's engine; in-app pass line is 65 to leave a buffer over 59.
- App Check (reCAPTCHA Enterprise) must be on before sharing the URL.
