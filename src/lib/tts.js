// Browser SpeechSynthesis for repeat_sentence / listening items. Prefers an en-GB voice.
let cached;
let runId = 0;
function pickVoice() {
  const voices = speechSynthesis.getVoices();
  return voices.find((v) => v.lang === 'en-GB') || voices.find((v) => v.lang?.startsWith('en-GB')) || voices.find((v) => v.lang?.startsWith('en')) || null;
}

export const ttsSupported = () => typeof speechSynthesis !== 'undefined';

/* ---------- audio fallback: never silently skip a listening item ---------- */

export const VOICE_WAIT_MS = 2000;
export const FALLBACK_REASONS = { unsupported: 'speechSynthesis is not available', error: 'speech failed to start', 'no-voices': 'no voices after 2 s' };

/**
 * Pure decision: 'play' (go ahead), 'wait' (voices may still load) or 'fallback:<reason>' (show the text instead).
 * supported: speechSynthesis exists. voiceCount: getVoices().length. errored: a speak attempt failed before audio started.
 * waitedMs: how long we have waited for voices.
 */
export function ttsDecision({ supported, voiceCount = 0, errored = false, waitedMs = 0 } = {}) {
  if (!supported) return 'fallback:unsupported';
  if (errored) return 'fallback:error';
  if (voiceCount > 0) return 'play';
  return waitedMs >= VOICE_WAIT_MS ? 'fallback:no-voices' : 'wait';
}

/** Log a fallback (console + a small local list the learner never sees). */
export function logTtsFallback(reason) {
  console.warn('tts fallback:', reason);
  try {
    const k = 'pte.ttsFallbacks';
    const list = JSON.parse(localStorage.getItem(k) || '[]');
    list.push({ at: Date.now(), reason });
    localStorage.setItem(k, JSON.stringify(list.slice(-20)));
  } catch { /* storage unavailable */ }
}

/** Resolves 'play' or 'fallback:<reason>'. Waits up to 2 s for the voice list (Android Chrome loads it late). */
export function checkAudio() {
  const supported = ttsSupported();
  const start = Date.now();
  return new Promise((resolve) => {
    const tick = () => {
      const d = ttsDecision({ supported, voiceCount: supported ? speechSynthesis.getVoices().length : 0, waitedMs: Date.now() - start });
      if (d === 'wait') { setTimeout(tick, 150); return; }
      if (d.startsWith('fallback')) logTtsFallback(d.slice(9));
      resolve(d);
    };
    tick();
  });
}

export function speak(text, { rate = 0.95, onEnd, onFallback } = {}) {
  const my = ++runId;
  checkAudio().then((d) => {
    if (my !== runId) return;
    const fail = (why) => { logTtsFallback(why); if (onFallback) onFallback(why); else onEnd?.(); };
    if (d !== 'play') { if (onFallback) onFallback(d.slice(9)); else onEnd?.(); return; }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    cached = pickVoice() || cached;
    if (cached) { u.voice = cached; u.lang = cached.lang; } else u.lang = 'en-GB';
    u.rate = rate;
    let started = false;
    u.onstart = () => { started = true; };
    u.onend = () => onEnd?.();
    u.onerror = (e) => {
      if (e?.error === 'interrupted' || e?.error === 'canceled') return;
      if (!started) fail('error'); else onEnd?.();
    };
    try { speechSynthesis.speak(u); } catch { fail('error'); }
  });
}

export const stopSpeaking = () => { runId++; return ttsSupported() && speechSynthesis.cancel(); };
if (ttsSupported()) speechSynthesis.onvoiceschanged = () => { cached = pickVoice() || cached; };

/* ---------- multi-speaker playback (Summarize Group Discussion) and long single-voice audio ---------- */

const FEMALE_RE = /female|woman|samantha|susan|zira|hazel|kate|serena|karen|moira|tessa|fiona|sonia|libby|maisie|aria|jenny|emma|amy|joanna|salli|google uk english female|en-gb-x-(gba|gbc|gbd)\b|x-(iob|iog|tpf|sfg)/i;
const MALE_RE = /(^|[^a-z])male|man\b|daniel|george|ryan|alex|fred|david|mark|oliver|arthur|rishi|thomas|guy|davis|brian|google uk english male|en-gb-x-(rjs|gbb)\b|x-(iol|iom|tpd)/i;
const isEn = (v) => /^en[-_]/i.test(v.lang || '') || /^en$/i.test(v.lang || '');

/** 'f' | 'm' | null from a voice's name. Android Chrome voice names carry no gender, so null is common. */
export function voiceGender(v) {
  const n = `${v?.name || ''} ${v?.voiceURI || ''}`;
  if (MALE_RE.test(n) && !/female/i.test(n)) return 'm';
  if (FEMALE_RE.test(n)) return 'f';
  return null;
}

/**
 * Pick a voice + pitch per speaker. speakers: [{name, voice:'f'|'m'}]. voices: SpeechSynthesisVoice-like [{name, lang}].
 * Prefers en-GB then en-US voices whose name suggests the gender; distinct speakers get distinct voices when possible.
 * When no matching voice exists it falls back to the default English voice with a pitch change (f high, m low) and a
 * small extra pitch offset so two same-gender speakers still sound different. Returns [{voice|null, pitch, rate}].
 */
export function assignSpeakerVoices(voices, speakers) {
  const en = (voices || []).filter(isEn);
  const rank = (v) => (/^en[-_]gb/i.test(v.lang) ? 0 : /^en[-_]us/i.test(v.lang) ? 1 : 2);
  const sorted = [...en].sort((a, b) => rank(a) - rank(b));
  const used = new Set();
  const perGender = { f: 0, m: 0 };
  return (speakers || []).map((sp) => {
    const g = sp?.voice === 'm' ? 'm' : 'f';
    const match = sorted.filter((v) => voiceGender(v) === g);
    const fresh = match.find((v) => !used.has(v.name)) || null;
    const k = perGender[g]++;
    const offset = [0, 0.12, -0.12][k % 3];
    if (fresh) { used.add(fresh.name); return { voice: fresh, pitch: 1 + offset, rate: 0.95 }; }
    const base = g === 'f' ? 1.3 : 0.75;
    const def = sorted.find((v) => !used.has(v.name) && voiceGender(v) == null) || sorted[0] || null;
    return { voice: def, pitch: Math.max(0.5, Math.min(2, base + offset)), rate: 0.95 };
  });
}

/** Split text into sentence-sized chunks (long utterances get cut off by Chrome, so we queue short ones). */
export const splitSentences = (text) => (String(text ?? '').match(/[^.!?]+[.!?]*\s*/g) || []).map((s) => s.trim()).filter(Boolean);

/** Turn speakers (or one plain text) into an ordered queue of utterance parts. */
export function buildParts({ speakers, text }, voices) {
  const list = speakers?.length ? speakers : [{ name: '', voice: 'f', text }];
  const picks = speakers?.length ? assignSpeakerVoices(voices, list) : [{ voice: null, pitch: 1, rate: 0.95 }];
  return list.flatMap((sp, i) => splitSentences(sp.text).map((t) => ({ text: t, speaker: i, name: sp.name, ...picks[i] })));
}

/**
 * Speak parts in order. onPart(part, index, total) fires at each chunk start (use it to show the speaker chip and
 * progress), onEnd() once at the end. Returns a stop() function. A new run or stopSpeaking() cancels the old one.
 */
export function speakParts(parts, { onPart, onEnd, onFallback } = {}) {
  const my = ++runId;
  if (!parts.length) { onEnd?.(); return () => {}; }
  const keep = [];                       // hold references so Chrome does not garbage-collect running utterances
  let anyStarted = false;
  const fallBack = (why) => { logTtsFallback(why); if (onFallback) onFallback(why); else onEnd?.(); };
  const next = (i) => {
    if (my !== runId) return;
    if (i >= parts.length) { onEnd?.(); return; }
    const p = parts[i];
    const u = new SpeechSynthesisUtterance(p.text);
    if (p.voice) { u.voice = p.voice; u.lang = p.voice.lang; } else u.lang = 'en-GB';
    u.pitch = p.pitch ?? 1; u.rate = p.rate ?? 0.95;
    u.onstart = () => { anyStarted = true; if (my === runId) onPart?.(p, i, parts.length); };
    u.onend = () => next(i + 1);
    u.onerror = (e) => {
      if (e?.error === 'interrupted' || e?.error === 'canceled') return;
      if (!anyStarted && my === runId) { runId++; fallBack('error'); return; }
      next(i + 1);
    };
    keep.push(u);
    try { speechSynthesis.speak(u); } catch { if (my === runId) { runId++; fallBack('error'); } }
  };
  checkAudio().then((d) => {
    if (my !== runId) return;
    if (d !== 'play') { runId++; if (onFallback) onFallback(d.slice(9)); else onEnd?.(); return; }
    speechSynthesis.cancel();
    next(0);
  });
  return () => { if (my === runId) { runId++; speechSynthesis.cancel(); } };
}

export const allVoices = () => (ttsSupported() ? speechSynthesis.getVoices() : []);
