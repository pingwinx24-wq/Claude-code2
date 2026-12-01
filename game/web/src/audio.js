// Tiny WebAudio synth: engine drone, wind, coin pings, splashes. No audio files needed.
let ctx = null, master = null, engine = null, wind = null;
export let enabled = true;

export function setEnabled(v) {
  enabled = v;
  if (master) master.gain.value = v ? 0.6 : 0;
}

export function unlock() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = enabled ? 0.6 : 0;
  master.connect(ctx.destination);

  // engine: sawtooth through lowpass
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.value = 60;
  const osc2 = ctx.createOscillator();
  osc2.type = 'square';
  osc2.frequency.value = 30;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 500;
  const eg = ctx.createGain();
  eg.gain.value = 0;
  osc.connect(lp); osc2.connect(lp); lp.connect(eg); eg.connect(master);
  osc.start(); osc2.start();
  engine = { osc, osc2, lp, g: eg };

  // wind: filtered noise
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf; src.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass'; bp.frequency.value = 800; bp.Q.value = 0.7;
  const wg = ctx.createGain();
  wg.gain.value = 0;
  src.connect(bp); bp.connect(wg); wg.connect(master);
  src.start();
  wind = { bp, g: wg };
}

export function setFlight(on, speed = 0, engineOn = false, turbo = false, jet = false) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const eTarget = on && (engineOn || turbo) ? (turbo ? 0.22 : 0.13) : 0;
  engine.g.gain.setTargetAtTime(eTarget, t, 0.08);
  const f = (jet ? 90 : 45) + speed * (jet ? 1.2 : 0.8) + (turbo ? 80 : 0);
  engine.osc.frequency.setTargetAtTime(f, t, 0.1);
  engine.osc2.frequency.setTargetAtTime(f / 2, t, 0.1);
  engine.lp.frequency.setTargetAtTime(jet ? 1400 + (turbo ? 1500 : 0) : 600, t, 0.1);
  wind.g.gain.setTargetAtTime(on ? Math.min(0.25, speed / 600) : 0, t, 0.2);
  wind.bp.frequency.setTargetAtTime(400 + speed * 8, t, 0.2);
}

function blip(freq, dur, type = 'sine', vol = 0.2, slide = 0) {
  if (!ctx || !enabled) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.02);
}

function noise(dur, freq, vol) {
  if (!ctx || !enabled) return;
  const t = ctx.currentTime;
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = ctx.createBufferSource();
  s.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.value = vol;
  s.connect(f); f.connect(g); g.connect(master);
  s.start(t);
}

let lastCoin = 0, coinStep = 0;
export const sfx = {
  coin() {
    const now = performance.now();
    coinStep = now - lastCoin < 400 ? Math.min(coinStep + 1, 8) : 0;
    lastCoin = now;
    blip(880 * Math.pow(1.06, coinStep), 0.12, 'square', 0.07);
    setTimeout(() => blip(1320 * Math.pow(1.06, coinStep), 0.15, 'square', 0.06), 50);
  },
  click() { blip(600, 0.06, 'triangle', 0.15); },
  upgrade() { blip(523, 0.12, 'square', 0.1); setTimeout(() => blip(659, 0.12, 'square', 0.1), 80); setTimeout(() => blip(784, 0.2, 'square', 0.1), 160); },
  deny() { blip(180, 0.15, 'sawtooth', 0.1); },
  launch() { noise(0.5, 1500, 0.35); blip(200, 0.4, 'sawtooth', 0.12, 3); },
  ring() { blip(400, 0.35, 'sine', 0.2, 3); },
  turbo() { noise(0.8, 3000, 0.4); blip(150, 0.6, 'sawtooth', 0.15, 4); },
  skip() { noise(0.25, 2500, 0.3); },
  splash() { noise(0.9, 900, 0.6); },
  record() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(f, 0.25, 'square', 0.1), i * 110)); },
  cash() { blip(1500, 0.08, 'square', 0.05); },
};
