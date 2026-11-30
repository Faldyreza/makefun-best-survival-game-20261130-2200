// All sound is synthesised with WebAudio — no audio files, no network.
// A tiny synth: thumps, blips, growls, crackle and a slow ambient pad.

export function makeAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let padNodes = null;
  let crackleTimer = null;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch {
      return false;
    }
    return true;
  }

  function unlock() {
    if (ensure() && ctx.state === 'suspended') ctx.resume();
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ensure() || muted) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    gain.gain.setValueAtTime(vol || 0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noiseBurst(dur, vol, filterFreq, type) {
    if (!ensure() || muted) return;
    const t = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = type || 'lowpass';
    filter.frequency.value = filterFreq || 1200;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol || 0.3, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t);
  }

  const api = {
    unlock,
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() {
      return muted;
    },
    chop() {
      noiseBurst(0.09, 0.35, 900);
      tone(140, 0.1, 'triangle', 0.25, 70);
    },
    mine() {
      noiseBurst(0.06, 0.3, 2400, 'highpass');
      tone(320, 0.07, 'square', 0.08, 180);
    },
    pickup() {
      tone(660, 0.09, 'sine', 0.18, 990);
    },
    eat() {
      tone(420, 0.08, 'sine', 0.16, 300);
      setTimeout(() => tone(520, 0.08, 'sine', 0.14, 340), 90);
    },
    craft() {
      tone(520, 0.1, 'triangle', 0.2);
      setTimeout(() => tone(780, 0.14, 'triangle', 0.2), 110);
    },
    place() {
      noiseBurst(0.12, 0.25, 700);
      tone(180, 0.12, 'triangle', 0.2, 120);
    },
    fireStart() {
      noiseBurst(0.4, 0.3, 1600, 'bandpass');
      tone(220, 0.3, 'sawtooth', 0.06, 90);
    },
    swing() {
      noiseBurst(0.12, 0.18, 2000, 'bandpass');
    },
    hit() {
      noiseBurst(0.1, 0.3, 600);
      tone(110, 0.12, 'square', 0.16, 60);
    },
    hurt() {
      tone(200, 0.2, 'sawtooth', 0.22, 90);
    },
    wolfGrowl() {
      if (!ensure() || muted) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(70, t);
      osc.frequency.linearRampToValueAtTime(95, t + 0.5);
      osc.frequency.linearRampToValueAtTime(60, t + 0.9);
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 11;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 18;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.16, t + 0.15);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 1.0);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t);
      lfo.start(t);
      osc.stop(t + 1.05);
      lfo.stop(t + 1.05);
    },
    wolfDie() {
      tone(300, 0.35, 'sawtooth', 0.16, 70);
    },
    trapSnap() {
      noiseBurst(0.08, 0.4, 3000, 'highpass');
      tone(900, 0.08, 'square', 0.12, 300);
    },
    win() {
      [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.22), i * 160));
    },
    lose() {
      [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'triangle', 0.18), i * 200));
    },
    dawn() {
      tone(440, 0.5, 'sine', 0.1, 660);
      setTimeout(() => tone(660, 0.6, 'sine', 0.08, 880), 200);
    },
    startPad() {
      if (!ensure() || padNodes) return;
      // Two slow detuned sines, quiet, under everything.
      const g = ctx.createGain();
      g.gain.value = 0.045;
      g.connect(master);
      const o1 = ctx.createOscillator();
      o1.type = 'sine';
      o1.frequency.value = 110;
      const o2 = ctx.createOscillator();
      o2.type = 'sine';
      o2.frequency.value = 110.7;
      const o3 = ctx.createOscillator();
      o3.type = 'triangle';
      o3.frequency.value = 164.8;
      o1.connect(g);
      o2.connect(g);
      o3.connect(g);
      o1.start();
      o2.start();
      o3.start();
      padNodes = { g, o1, o2, o3 };
    },
    setNightPad(isNight) {
      if (!padNodes || !ctx) return;
      const target = isNight ? 0.028 : 0.05;
      padNodes.g.gain.linearRampToValueAtTime(target, ctx.currentTime + 2);
      padNodes.o3.frequency.linearRampToValueAtTime(isNight ? 98 : 164.8, ctx.currentTime + 2);
    },
    // Occasional fire crackle while a campfire is on screen.
    crackleTick(nearFire) {
      if (!ensure() || muted || !nearFire) return;
      if (Math.random() < 0.5) noiseBurst(0.05, 0.1 + Math.random() * 0.12, 1800 + Math.random() * 2000, 'bandpass');
    },
    get ready() {
      return !!ctx;
    },
  };
  return api;
}
