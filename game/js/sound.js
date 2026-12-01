// EMBERFALL — sound: every noise the valley makes, synthesized live.
// WebAudio only: no audio files, no network. A tiny synth per effect plus
// a slow ambient pad that turns tense after dark.
export function makeSound(G) {
  let ctx = null;
  let master = null;
  let padNodes = null;

  function ac() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.4;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(freq, dur, type, vol, slideTo) {
    if (G.muted) return;
    try {
      const c = ac(); const t = c.currentTime;
      const o = c.createOscillator(); const g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(master);
      o.start(t); o.stop(t + dur + 0.02);
    } catch (e) { /* audio is garnish, never fatal */ }
  }
  function noise(dur, vol, filterFreq, type = 'lowpass') {
    if (G.muted) return;
    try {
      const c = ac(); const t = c.currentTime;
      const len = Math.max(1, Math.floor(c.sampleRate * dur));
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = c.createBufferSource(); src.buffer = buf;
      const f = c.createBiquadFilter(); f.type = type; f.frequency.value = filterFreq;
      const g = c.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t); src.stop(t + dur);
    } catch (e) { /* garnish */ }
  }

  function startPad() {
    if (padNodes || G.muted) return;
    try {
      const c = ac();
      const g = c.createGain(); g.gain.value = 0.05; g.connect(master);
      const o1 = c.createOscillator(); o1.type = 'sine'; o1.frequency.value = 110;
      const o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = 164.8;
      const o3 = c.createOscillator(); o3.type = 'triangle'; o3.frequency.value = 55;
      const lfo = c.createOscillator(); lfo.frequency.value = 0.07;
      const lg = c.createGain(); lg.gain.value = 0.02;
      lfo.connect(lg); lg.connect(g.gain);
      o1.connect(g); o2.connect(g); o3.connect(g);
      o1.start(); o2.start(); o3.start(); lfo.start();
      padNodes = { g, o1, o2, o3, lfo };
    } catch (e) { /* garnish */ }
  }

  return {
    unlock() { ac(); startPad(); },
    setMuted(m) {
      G.muted = m;
      if (master) master.gain.value = m ? 0 : 0.4;
    },
    setTense(night) {
      if (padNodes) {
        try { padNodes.o2.frequency.value = night ? 155.6 : 164.8; } catch (e) { /* */ }
      }
    },
    chop() { noise(0.09, 0.5, 900); tone(180, 0.08, 'square', 0.16, 90); },
    swing() { noise(0.14, 0.28, 2400, 'bandpass'); },
    hit() { tone(220, 0.12, 'square', 0.25, 110); noise(0.08, 0.3, 1200); },
    pickup() { tone(660, 0.09, 'sine', 0.22, 880); },
    eat() { tone(320, 0.1, 'sine', 0.2, 420); tone(420, 0.12, 'sine', 0.16, 520); },
    craft() { tone(440, 0.1, 'triangle', 0.22); setTimeout(() => tone(660, 0.14, 'triangle', 0.22), 90); },
    deny() { tone(140, 0.16, 'square', 0.18, 110); },
    cook() { noise(0.35, 0.22, 3000, 'highpass'); tone(520, 0.2, 'sine', 0.12, 780); },
    sleep() { tone(392, 0.5, 'sine', 0.14, 330); tone(330, 0.6, 'sine', 0.12, 262); },
    roll() { noise(0.16, 0.2, 700); },
    hurt() { tone(160, 0.22, 'sawtooth', 0.3, 70); },
    growl() { noise(0.7, 0.22, 220); tone(70, 0.7, 'sawtooth', 0.1, 55); },
    die() { tone(300, 0.3, 'square', 0.2, 60); },
    trap() { noise(0.12, 0.5, 1800, 'bandpass'); tone(1200, 0.08, 'square', 0.2, 900); },
    win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'triangle', 0.22), i * 140)); },
    lose() { [330, 262, 196, 131].forEach((f, i) => setTimeout(() => tone(f, 0.5, 'sine', 0.2), i * 180)); },
  };
}
