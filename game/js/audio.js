// EMBERFALL v3 — procedural WebAudio sounds.
// One job: every sound effect and the ambient drone, synthesized, no files.
let ctx = null;
let master = null;
let musicNodes = null;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);
  } catch (e) { ctx = null; }
}

function tone(freq, dur, type, vol, slideTo) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(freq, ctx.currentTime);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
  g.gain.setValueAtTime(vol || 0.2, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  o.connect(g); g.connect(master);
  o.start(); o.stop(ctx.currentTime + dur);
}

function noiseBurst(dur, vol, filterFreq) {
  if (!ctx) return;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = filterFreq || 1200;
  const g = ctx.createGain();
  g.gain.value = vol || 0.25;
  src.connect(f); f.connect(g); g.connect(master);
  src.start();
}

export const sfx = {
  chop() { noiseBurst(0.09, 0.3, 900); tone(140, 0.08, 'square', 0.12, 70); },
  mine() { tone(320, 0.07, 'square', 0.14, 180); noiseBurst(0.06, 0.2, 2400); },
  pickup() { tone(660, 0.09, 'sine', 0.18, 990); },
  eat() { tone(420, 0.12, 'sine', 0.16, 300); },
  craft() { tone(520, 0.1, 'triangle', 0.2, 780); tone(780, 0.14, 'triangle', 0.14, 1040); },
  fire() { noiseBurst(0.5, 0.22, 500); tone(90, 0.4, 'sine', 0.12, 60); },
  swing() { noiseBurst(0.14, 0.22, 3000); },
  throwSpear() { noiseBurst(0.2, 0.28, 1800); tone(300, 0.18, 'sine', 0.1, 520); },
  spearHit() { tone(180, 0.12, 'square', 0.2, 90); noiseBurst(0.1, 0.25, 1500); },
  trapSnap() { tone(1100, 0.08, 'square', 0.25, 300); noiseBurst(0.12, 0.3, 900); tone(220, 0.25, 'sawtooth', 0.18, 110); },
  wolfGrowl() { tone(85, 0.5, 'sawtooth', 0.14, 55); tone(62, 0.5, 'sawtooth', 0.1, 48); },
  wolfDie() { tone(320, 0.35, 'sawtooth', 0.16, 60); },
  hurt() { tone(200, 0.18, 'sawtooth', 0.2, 90); },
  win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.2), i * 140)); },
  lose() { [400, 340, 280, 180].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'sawtooth', 0.14), i * 160)); },
  place() { noiseBurst(0.1, 0.25, 700); tone(180, 0.12, 'triangle', 0.16, 120); },
};

export function startAmbient(night) {
  if (!ctx || musicNodes) return;
  const o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = night ? 55 : 110;
  const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = night ? 82.5 : 165;
  const g = ctx.createGain(); g.gain.value = 0.045;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.08;
  const lg = ctx.createGain(); lg.gain.value = 0.02;
  lfo.connect(lg); lg.connect(g.gain);
  o1.connect(g); o2.connect(g); g.connect(master);
  o1.start(); o2.start(); lfo.start();
  musicNodes = { o1, o2, lfo, g };
}

export function setAmbientNight(night) {
  if (!musicNodes) return;
  musicNodes.o1.frequency.setTargetAtTime(night ? 55 : 110, ctx.currentTime, 1.5);
  musicNodes.o2.frequency.setTargetAtTime(night ? 82.5 : 165, ctx.currentTime, 1.5);
}
