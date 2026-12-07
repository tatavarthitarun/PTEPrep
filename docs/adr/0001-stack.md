# 0001 — Stack: Firebase + Vite vanilla PWA

Status: accepted (2026-12-07)

## Context
One learner on an Android phone, 30-minute sessions, needs AI marking of audio and text, progress sync, and scheduled push reminders. Built and maintained by one person, shipped in a week.

## Options
1. **Firebase (Hosting, Auth, Firestore, AI Logic, Functions) + Vite vanilla JS PWA** — one console, free/near-free at this scale, client SDK for Gemini with App Check, FCM for web push.
2. Cloudflare Pages + Workers + D1 + Claude API — good, but push, auth and audio AI each need more wiring.

## Decision
Option 1. Vanilla JS + Vite keeps the bundle small on a mid-range phone; no framework to learn for workers.

## Consequences
- Blaze plan needed for Cloud Functions (scheduled reminders). Budget alert set.
- Vendor lock to Firebase is acceptable for a 10-week, single-user product.
