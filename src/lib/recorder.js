// Hold-to-record with MediaRecorder + playback of the learner's own note.
const PREFERRED = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
export const pickMime = () => (typeof MediaRecorder !== 'undefined' ? PREFERRED.find((t) => MediaRecorder.isTypeSupported(t)) : undefined);

/**
 * Attach hold-to-record to a button. Pointer events work for mouse, touch and pen.
 * onDone(blob, seconds) fires on release; onState('idle'|'recording'|'denied'|'short').
 */
export function holdToRecord(btn, { maxSec = 40, minSec = 0.6, onDone, onState = () => {} }) {
  let rec = null, stream = null, chunks = [], t0 = 0, timer = null, wantStop = false;

  const cleanup = () => { clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); stream = null; rec = null; };

  async function start(e) {
    e.preventDefault();
    if (rec) return;
    wantStop = false;
    try { btn.setPointerCapture?.(e.pointerId); } catch { /* ignore */ }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch { onState('denied'); return; }
    if (wantStop) { cleanup(); onState('idle'); return; } // released before mic was ready
    const mimeType = pickMime();
    rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    chunks = [];
    rec.ondataavailable = (ev) => ev.data.size && chunks.push(ev.data);
    rec.onstop = () => {
      const secs = (Date.now() - t0) / 1000;
      const blob = new Blob(chunks, { type: rec?.mimeType || mimeType || 'audio/webm' });
      cleanup();
      if (secs < minSec) onState('short'); else { onState('idle'); onDone(blob, secs); }
    };
    t0 = Date.now();
    rec.start();
    onState('recording');
    timer = setTimeout(stop, maxSec * 1000);
  }

  function stop() {
    wantStop = true;
    if (rec && rec.state === 'recording') rec.stop();
  }

  btn.addEventListener('pointerdown', start);
  btn.addEventListener('pointerup', stop);
  btn.addEventListener('pointercancel', stop);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  // keyboard: hold Space/Enter
  btn.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) start(e); });
  btn.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') stop(); });
  return { stop, destroy: () => { stop(); cleanup(); } };
}

/** Play a recorded blob. Returns the Audio element. */
export function playBlob(blob, onEnd) {
  const url = URL.createObjectURL(blob);
  const a = new Audio(url);
  a.onended = () => { URL.revokeObjectURL(url); onEnd?.(); };
  a.play().catch(() => onEnd?.());
  return a;
}

/**
 * Tap-style recorder for the timed speaking tasks (prep countdown, then auto-start). arm() asks for the microphone early
 * so recording starts instantly when the prep ends. onTick(secondsElapsed) every 250 ms; stops by itself at maxSec.
 * onState('denied'|'recording'|'idle'|'short'); onDone(blob, seconds).
 * Optional onLevel(rms, msSinceStart) (every 100 ms while recording, via a Web Audio AnalyserNode on the same stream) is used by
 * exam mode for the 3-second mic rule. Without it nothing changes.
 */
export function tapRecorder({ maxSec = 40, minSec = 0.6, onTick = () => {}, onState = () => {}, onDone, onLevel = null }) {
  let rec = null, stream = null, chunks = [], t0 = 0, cap = null, tick = null, dead = false, lvl = null, ctx = null;
  const release = () => { clearTimeout(cap); clearInterval(tick); clearInterval(lvl); lvl = null; try { ctx?.close(); } catch { /* ignore */ } ctx = null; stream?.getTracks().forEach((t) => t.stop()); stream = null; rec = null; };

  async function arm() {
    if (stream || dead) return !!stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { onState('denied'); return false; }
    if (dead) { release(); return false; }
    return true;
  }
  async function start() {
    if (rec || !(await arm())) return false;
    const mimeType = pickMime();
    rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    chunks = [];
    rec.ondataavailable = (ev) => ev.data.size && chunks.push(ev.data);
    rec.onstop = () => {
      const secs = (Date.now() - t0) / 1000;
      const blob = new Blob(chunks, { type: rec?.mimeType || mimeType || 'audio/webm' });
      release();
      if (dead) return;
      if (secs < minSec) onState('short'); else { onState('idle'); onDone(blob, secs); }
    };
    t0 = Date.now();
    rec.start();
    onState('recording');
    tick = setInterval(() => onTick((Date.now() - t0) / 1000), 250);
    cap = setTimeout(stop, maxSec * 1000);
    if (onLevel) watchLevel();
    return true;
  }
  function watchLevel() {
    try {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      ctx.resume?.();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const buf = new Float32Array(analyser.fftSize);
      lvl = setInterval(() => {
        // A suspended context or a dead pipe reads as exact zeros; a real mic always has some noise. Never treat that as
        // "no voice" (it would score her 10): skip the mic rule and let the max time apply.
        if (ctx.state !== 'running') return;
        analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        if (sum === 0) return;
        onLevel(Math.sqrt(sum / buf.length), Date.now() - t0);
      }, 100);
    } catch { /* no Web Audio: the mic rule is skipped, the max time still applies */ }
  }
  function stop() { if (rec && rec.state === 'recording') rec.stop(); }
  function destroy() { dead = true; if (rec && rec.state === 'recording') { rec.onstop = null; rec.stop(); } release(); }
  return { arm, start, stop, destroy };
}
