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
        { "kind": "template", "te": "...", "en": "...", "example": ["chunk 1", "chunk 2"] },  // a STRUCTURE card: 3–5 step plan + one example from the lesson's own item; no reusable filler sentences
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

## Task-specific practice fields (weeks 3–8)

- `describe_image`: `"chart": { "type": "bar"|"line"|"pie"|"table"|"process", "title": "...", "labels": ["..."], "values": [n], "unit": "%", "steps": ["..."] }` — the app draws it as SVG. `timeLimitSec` 40 (25 s prep shown separately).
- `respond_to_situation`: `prompt` = the situation (≈60 words, shown and read aloud), `timeLimitSec` 40.
- `retell_lecture`: `audioText` = 60–90 s lecture script (≈150–200 words), `timeLimitSec` 40.
- `summarize_group_discussion`: `"speakers": [{ "name": "A", "voice": "f"|"m", "text": "..." }]` (3 speakers, ≈2–3 min total), `timeLimitSec` 120.
- `answer_short_question`: `audioText` = question, `answer` = one word/short phrase (string or array of accepted answers), `timeLimitSec` 10.
- `write_from_dictation`: `audioText` = 8–14 word sentence, `answer` = same sentence.
- `summarize_written_text`: `prompt` = 200–300 word passage; `answer` = model one-sentence summary (≤ 75 words).
- `write_essay`: `prompt` = essay question; `answer` = 200–300 word model essay; `timeLimitSec` 1200.
- `summarize_spoken_text`: `audioText` = 60–90 s lecture script; `answer` = 50–70 word model summary; `timeLimitSec` 600.
