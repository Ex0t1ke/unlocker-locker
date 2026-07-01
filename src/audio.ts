/** Procedural sound effects using Web Audio API — no external assets needed. */

let ctx: AudioContext | null = null;

function getCtx(): AudioContext {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function oscillator(type: OscillatorType, freq: number, dur: number, vol: number, rampFreq?: number) {
  const c = getCtx();
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.connect(g);
  g.connect(c.destination);
  o.frequency.setValueAtTime(freq, c.currentTime);
  if (rampFreq) o.frequency.exponentialRampToValueAtTime(rampFreq, c.currentTime + dur);
  g.gain.setValueAtTime(vol, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
  o.start(c.currentTime);
  o.stop(c.currentTime + dur);
}

/** Bright metallic click — successful zone hit. */
export function playHitSound() {
  try {
    const c = getCtx();
    // Short percussive click + tone
    oscillator('sine', 1200, 0.12, 0.15);
    oscillator('sine', 1800, 0.08, 0.08);
    // Noise burst
    const b = c.createBufferSource();
    const buf = c.createBuffer(1, c.sampleRate * 0.04, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (c.sampleRate * 0.01));
    b.buffer = buf;
    const bg = c.createGain();
    bg.gain.setValueAtTime(0.12, c.currentTime);
    bg.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.04);
    b.connect(bg);
    bg.connect(c.destination);
    b.start();
  } catch { /* audio not available */ }
}

/** Ethereal ascending chime — blue zone hit. */
export function playBonusSound() {
  try {
    const c = getCtx();
    oscillator('sine', 1400, 0.25, 0.15, 2800);
    oscillator('sine', 2100, 0.2, 0.06);
    // Extra shimmer
    oscillator('sine', 3600, 0.15, 0.04);
  } catch { /* audio not available */ }
}

/** Low buzz — miss / lock block. */
export function playMissSound() {
  try {
    oscillator('sawtooth', 120, 0.2, 0.2);
    oscillator('square', 80, 0.15, 0.1);
  } catch { /* audio not available */ }
}

/** High-pitched alert — time low. */
export function playWarningSound() {
  try {
    oscillator('square', 880, 0.08, 0.08);
    setTimeout(() => oscillator('square', 880, 0.08, 0.08), 200);
  } catch { /* audio not available */ }
}

/** Deep thud — game over. */
export function playGameOverSound() {
  try {
    const c = getCtx();
    oscillator('sine', 400, 0.3, 0.2, 80);
    oscillator('sawtooth', 200, 0.5, 0.08, 60);
    // Rumble
    const b = c.createBufferSource();
    const buf = c.createBuffer(1, c.sampleRate * 0.5, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (c.sampleRate * 0.15));
    b.buffer = buf;
    const bg = c.createGain();
    bg.gain.setValueAtTime(0.15, c.currentTime);
    bg.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.5);
    b.connect(bg);
    bg.connect(c.destination);
    b.start();
  } catch { /* audio not available */ }
}
