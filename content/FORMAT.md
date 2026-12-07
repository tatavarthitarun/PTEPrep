# Content format (contract between app and content)

One file per week: `content/weeks/week-NN.json`. Plus `content/diagnostic.json`.

```jsonc
{
  "week": 2,
  "title": { "te": "...", "en": "Speaking I" },
  "unlockAt": 0.7,                       // quiz score needed to unlock next week
  "lessons": [
    {
      "id": "w02-repeat-sentence",       // unique, kebab
      "taskType": "repeat_sentence",     // one of TASK_TYPES in schema.js
      "skill": "speaking",               // speaking | writing | reading | listening | grammar
      "title": { "te": "...", "en": "..." },
      "cards": [                          // story cards, 3–6, each ≤ 3 short lines per language
        { "kind": "explain",  "te": "...", "en": "..." },
        { "kind": "video",    "youtubeId": "xxxxxxxxxxx", "start": 130, "end": 500,
          "title": "...", "channel": "...", "verified": "2026-12-07" },
        { "kind": "template", "te": "...", "en": "...", "example": ["chunk 1", "chunk 2"] },
        { "kind": "tip",      "te": "...", "en": "..." }     // Arjun's one-liner
      ],
      "practice": [                       // 3–5 original items, AI-marked
        { "id": "w02-rs-01", "prompt": "text the learner sees or hears",
          "audioText": "sentence to be spoken by TTS (listening/speaking tasks)",
          "answer": "reference answer / model text", "timeLimitSec": 15 }
      ],
      "quiz": [                           // 5–10 auto-marked items
        { "id": "w02-rs-q1", "type": "mcq", "q": { "te": "...", "en": "..." },
          "options": ["a", "b", "c", "d"], "answer": 1, "why": { "te": "...", "en": "..." } }
      ]
    }
  ]
}
```

Rules
- All practice/quiz text is ORIGINAL. Never copy Pearson items or "leaked/real exam" questions.
- Telugu is natural spoken Telugu (Telugu script, English exam words kept in English), not literal translation.
- Video: only ids confirmed live via `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=<id>&format=json`; record `verified` date. Prefer clear beginner-friendly English with an Indian/neutral accent.
- Quiz types: `mcq`, `order` (answer = correct index order), `fill` (answer = string, case-insensitive).
