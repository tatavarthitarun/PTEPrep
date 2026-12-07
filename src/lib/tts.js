// Browser SpeechSynthesis for repeat_sentence / listening items. Prefers an en-GB voice.
let cached;
function pickVoice() {
  const voices = speechSynthesis.getVoices();
  return voices.find((v) => v.lang === 'en-GB') || voices.find((v) => v.lang?.startsWith('en-GB')) || voices.find((v) => v.lang?.startsWith('en')) || null;
}

export const ttsSupported = () => typeof speechSynthesis !== 'undefined';

export function speak(text, { rate = 0.95, onEnd } = {}) {
  if (!ttsSupported()) { onEnd?.(); return; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  cached = pickVoice() || cached;
  if (cached) { u.voice = cached; u.lang = cached.lang; } else u.lang = 'en-GB';
  u.rate = rate;
  u.onend = () => onEnd?.();
  u.onerror = () => onEnd?.();
  speechSynthesis.speak(u);
}

export const stopSpeaking = () => ttsSupported() && speechSynthesis.cancel();
if (ttsSupported()) speechSynthesis.onvoiceschanged = () => { cached = pickVoice() || cached; };
