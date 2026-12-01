// EMBERFALL — boot: where the valley wakes up.
// Builds the game state, wires keyboard + mouse, runs the loop, stages
// the ?shot= scenes for screenshots, and exposes the debug hook the
// playtest drives (window.__emberfall). A full day lasts 150 seconds.
import { buildWorld, WORLD_W, WORLD_H, SPAWN } from './terrain.js';
import { makePlayer, stepPlayer, thrust, dodgeRoll, eatBest, interact, nearestFire, WOLF_ORBIT } from './hunter.js';
import { spawnPack, stepWolves } from './pack.js';
import { craft, placeCampfire } from './forge.js';
import { makeSound } from './sound.js';
import { render } from './draw.js';
import { makeHud } from './hud.js';

const DAY_SECONDS = 150;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function freshState(seed) {
  return {
    ctx, canvas, seed,
    cam: { x: SPAWN.x - 640, y: SPAWN.y - 360 },
    keys: new Set(),
    mouse: { x: 640, y: 360, wx: SPAWN.x, wy: SPAWN.y },
    phase: 'title',
    cycle: 0.08,            // morning of day 1
    timeScale: 1,
    dayNum: 1, nightsSurvived: 0,
    player: makePlayer(),
    stats: { hp: 100, hunger: 100, warmth: 100 },
    inv: { wood: 0, stone: 0, berry: 0, fiber: 0, meat: 0, cooked: 0, torch: 0, spear: 1 },
    torchFuel: 0,
    structures: { fires: [], walls: [], shelters: [], traps: [] },
    wolves: [], drops: [], floats: [], parts: [], swings: [],
    score: 0, kills: 0, craftedN: 0,
    gathered: { wood: 0, stone: 0, berry: 0, fiber: 0, meat: 0 },
    frames: 0, timeMs: 0, lastError: null, lastThrust: null,
    weather: { rain: false },
    muted: false,
    staged: null,
  };
}

const G = freshState((Date.now() % 100000) | 0);
G.sfx = makeSound(G);
G.hud = makeHud(G);
Object.defineProperty(G, 'frac', { configurable: true, get() { return G.cycle % 1; } });
buildWorld(G);

window.addEventListener('error', (e) => { G.lastError = String(e.message || e.error); });

// --- input ---
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
  if (e.repeat) return;
  G.keys.add(k);
  if (G.phase !== 'playing') {
    if (k === 'r') newRun();
    if (k === 'enter' && G.phase === 'title') startGame();
    return;
  }
  if (k === 'e') interact(G);
  else if (k === 'q') eatBest(G);
  else if (k === 'c') G.hud.setCraftOpen(!G.hud.craftOpen);
  else if (k === 'f') placeCampfire(G);
  else if (k === ' ') dodgeRoll(G);
  else if (k === 'r') newRun();
  else if (k === 'm') { G.sfx.setMuted(!G.muted); G.hud.toast(G.muted ? 'Muted.' : 'Sound on.'); }
  else if (k === 'escape') {
    G.paused = !G.paused;
    G.hud.showPause(G.paused);
  } else if (G.hud.craftOpen && ['1', '2', '3', '4', '5', '6'].includes(k)) {
    craft(G, Number(k) - 1); G.hud.refreshCraft();
  }
});
window.addEventListener('keyup', (e) => G.keys.delete(e.key.toLowerCase()));
canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  G.mouse.x = (e.clientX - r.left) * (1280 / r.width);
  G.mouse.y = (e.clientY - r.top) * (720 / r.height);
  G.mouse.wx = G.mouse.x + G.cam.x;
  G.mouse.wy = G.mouse.y + G.cam.y;
});
canvas.addEventListener('mousedown', (e) => {
  if (e.button !== 0) return;
  const r = canvas.getBoundingClientRect();
  G.mouse.x = (e.clientX - r.left) * (1280 / r.width);
  G.mouse.y = (e.clientY - r.top) * (720 / r.height);
  G.mouse.wx = G.mouse.x + G.cam.x;
  G.mouse.wy = G.mouse.y + G.cam.y;
  if (G.phase === 'playing' && !G.hud.craftOpen) thrust(G);
});
document.getElementById('start-btn').addEventListener('click', startGame);
document.getElementById('title').addEventListener('click', startGame);
document.getElementById('again-btn').addEventListener('click', newRun);
document.getElementById('resume-btn').addEventListener('click', () => {
  G.paused = false; G.hud.showPause(false);
});

function startGame() {
  if (G.phase !== 'title') return;
  G.sfx.unlock();
  G.phase = 'playing';
  G.hud.showPlaying();
  G.hud.toast('Day 1 — gather wood, stone, berries and fiber before dark.');
}

function newRun() {
  const seed = (Date.now() % 100000) | 0;
  const keep = { ctx, canvas, sfx: G.sfx, hud: G.hud };
  const fresh = freshState(seed);
  for (const k of Object.keys(G)) delete G[k];
  Object.assign(G, fresh, keep);
  Object.defineProperty(G, 'frac', { configurable: true, get() { return G.cycle % 1; } });
  buildWorld(G);
  G.phase = 'playing';
  G.hud.showPlaying();
  G.hud.toast('A new dawn in the valley. Gather before dark.');
}

// --- ?shot= staging: fixed scenes, rendered by the real game ---
function stageShot(name) {
  const p = G.player;
  const stock = () => {
    G.inv = { wood: 14, stone: 8, berry: 6, fiber: 7, meat: 1, cooked: 2, torch: 1, spear: 2 };
    G.stats = { hp: 100, hunger: 92, warmth: 96 };
  };
  const campAt = (fx, fy) => {
    G.structures.fires.push({ x: fx, y: fy, fuel: 999 });
    G.structures.shelters.push({ x: fx - 78, y: fy + 42, usedTonight: false });
    G.structures.walls.push({ x: fx + 66, y: fy - 30, hp: 3 });
    G.structures.traps.push({ x: fx + 170, y: fy + 150, caught: false });
    p.x = fx; p.y = fy + 52; p.face = -Math.PI / 2;
  };
  const circleWolves = (n, fx, fy) => {
    for (let i = 0; i < n; i++) {
      const a = -0.6 + i * 1.1;
      G.wolves.push({
        x: fx + Math.cos(a) * WOLF_ORBIT, y: fy + Math.sin(a) * WOLF_ORBIT,
        hp: 2, max: 2, mode: 'circle', orbit: a, orbitR: WOLF_ORBIT,
        orbitDir: 1, speed: 96, lungeT: 0, attackCd: 0, stun: 0, fleeT: 0,
        alpha: false, wallT: 0, biteCd: 0,
      });
    }
  };
  const aimAt = (wx, wy) => { G.mouse.wx = wx; G.mouse.wy = wy; };
  if (name === 'cover') {
    G.cycle = 0.68; G.dayNum = 1; stock(); campAt(1200, 1180);
    circleWolves(2, 1200, 1180); p.torchLit = true; G.torchFuel = 70;
    G.score = 320; G.kills = 1; G.gathered = { wood: 22, stone: 9, berry: 8, fiber: 9, meat: 1 };
    aimAt(1200 + Math.cos(-0.6) * WOLF_ORBIT, 1180 + Math.sin(-0.6) * WOLF_ORBIT);
  } else if (name === 'day') {
    G.cycle = 0.3; G.dayNum = 1; stock();
    G.inv = { wood: 8, stone: 4, berry: 3, fiber: 3, meat: 0, cooked: 0, torch: 0, spear: 1 };
    G.structures.shelters.push({ x: 1140, y: 1300, usedTonight: false });
    const tree = G.nodes.trees[0];
    p.x = tree.x; p.y = tree.y + 46; p.face = -Math.PI / 2;
    tree.hp = 2;
    G.stagedSwing = { angle: -Math.PI / 2, arc: 1.5, reach: 112 };
    G.swings.push({ ...G.stagedSwing, t: 0.18, staged: true });
    G.score = 120;
    aimAt(tree.x, tree.y);
  } else if (name === 'night') {
    G.cycle = 0.8; G.dayNum = 2; stock(); campAt(1200, 1180);
    circleWolves(3, 1200, 1180);
    G.wolves.push({
      x: 1200 + Math.cos(0.5) * 190, y: 1180 + Math.sin(0.5) * 190,
      hp: 2, max: 2, mode: 'stalk', orbit: 0.5, orbitR: WOLF_ORBIT,
      orbitDir: 1, speed: 110, lungeT: 0, attackCd: 0, stun: 0, fleeT: 0,
      alpha: false, wallT: 0, biteCd: 0,
    });
    p.torchLit = true; G.torchFuel = 70;
    p.face = -0.5;
    G.stagedSwing = { angle: -0.5, arc: 2.62, reach: 175 };
    G.swings.push({ ...G.stagedSwing, t: 0.18, staged: true });
    G.score = 640; G.kills = 3;
    aimAt(1200 + Math.cos(0.5) * 190, 1180 + Math.sin(0.5) * 190);
  } else if (name === 'win') {
    G.cycle = 0.02; G.dayNum = 4; G.nightsSurvived = 3;
    G.score = 3840; G.kills = 7; G.craftedN = 6;
    G.gathered = { wood: 41, stone: 18, berry: 14, fiber: 15, meat: 6 };
    G.phase = 'won';
    G.hud.showEnd(true);
    G.staged = name;
    return;
  } else {
    return;
  }
  G.phase = 'playing';
  G.hud.showPlaying();
  G.staged = name;
  prevFrac = G.frac; // staged time must not trip the dusk/dawn crossings
}

// --- the loop ---
let last = performance.now();
let prevFrac = G.frac;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  G.timeMs = now;
  G.frames += 1;
  try {
    if (G.phase === 'playing' && !G.paused) step(dt * G.timeScale);
    if (G.phase === 'lost' && !G.endShown) { G.endShown = true; G.hud.showEnd(false); }
    render(G);
    if (G.phase !== 'title') G.hud.update();
  } catch (e) {
    G.lastError = String(e && e.message ? e.message : e);
  }
}

function step(dt) {
  const before = G.cycle;
  G.cycle += dt / DAY_SECONDS;
  G.dayNum = Math.floor(G.cycle) + 1;
  const frac = G.cycle % 1;

  // Waking from shelter sleep settles the slept night at once.
  if (G.sleptThrough) {
    const n = G.sleptThrough;
    G.sleptThrough = 0;
    prevFrac = frac;
    if (n >= 3) {
      G.nightsSurvived = 3;
      G.score += 1000;
      G.phase = 'won';
      G.sfx.win();
      G.hud.showEnd(true);
    } else {
      G.nightsSurvived = n;
      G.weather.rain = false;
      G.sfx.setTense(false);
      G.hud.toast(`Dawn of day ${G.dayNum} — you slept through night ${n}.`);
      for (const s of G.structures.shelters) s.usedTonight = false;
    }
  }

  // Dusk crossing: the pack arrives. Rain on night two.
  if (prevFrac < 0.65 && frac >= 0.65) {
    spawnPack(G);
    G.weather.rain = G.dayNum === 2;
    G.sfx.setTense(true);
  }
  // Dawn crossing: the pack melts away; a night survived.
  if (prevFrac < 0.95 && frac >= 0.95) {
    if (G.dayNum >= 3) {
      G.nightsSurvived = 3;
      G.score += 1000;
      G.phase = 'won';
      G.sfx.win();
      G.hud.showEnd(true);
    } else {
      G.wolves.length = 0;
      G.nightsSurvived = G.dayNum;
      G.weather.rain = false;
      G.sfx.setTense(false);
      G.hud.toast(`Dawn of day ${G.dayNum + 1} — you survived night ${G.dayNum}.`);
      for (const s of G.structures.shelters) s.usedTonight = false;
    }
  }
  prevFrac = frac;

  // Regrowth.
  for (const b of G.nodes.bushes) {
    if (b.berries < 3) { b.regrow -= dt; if (b.regrow <= 0) b.berries = 3; }
  }
  for (const g of G.nodes.grass) {
    if (g.cut) { g.regrow -= dt; if (g.regrow <= 0) { g.cut = false; g.regrow = 0; } }
  }

  stepPlayer(G, dt);
  stepWolves(G, dt);

  // Particles and floating texts age out.
  for (let i = G.parts.length - 1; i >= 0; i--) {
    const p = G.parts[i];
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.grav || 0) * dt;
    if (p.life <= 0) G.parts.splice(i, 1);
  }
  for (let i = G.floats.length - 1; i >= 0; i--) {
    G.floats[i].t += dt;
    if (G.floats[i].t > 1.1) G.floats.splice(i, 1);
  }
  for (let i = G.swings.length - 1; i >= 0; i--) {
    if (G.swings[i].staged) { G.swings[i].t = 0.18; continue; }
    G.swings[i].t -= dt;
    if (G.swings[i].t <= 0) G.swings.splice(i, 1);
  }
  if (G.stagedSwing && !G.swings.some((s) => s.staged)) {
    G.swings.push({ ...G.stagedSwing, t: 0.18, staged: true });
  }

  // Camera follows the hunter.
  const tx = Math.max(0, Math.min(WORLD_W - 1280, G.player.x - 640));
  const ty = Math.max(0, Math.min(WORLD_H - 720, G.player.y - 360));
  G.cam.x += (tx - G.cam.x) * Math.min(1, 6 * dt);
  G.cam.y += (ty - G.cam.y) * Math.min(1, 6 * dt);
}

// --- debug hook for the automated playtest ---
window.__emberfall = {
  state() {
    const fire = nearestFire(G);
    return {
      phase: G.phase, day: G.dayNum, night: G.dayNum, frac: G.frac,
      clockFrac: G.frac, timeScale: G.timeScale,
      player: { x: Math.round(G.player.x), y: Math.round(G.player.y) },
      health: Math.round(G.stats.hp), hunger: Math.round(G.stats.hunger),
      warmth: Math.round(G.stats.warmth),
      score: G.score, kills: G.kills,
      wolves: G.wolves.length,
      wolvesPos: G.wolves.map((w) => ({
        x: Math.round(w.x), y: Math.round(w.y), mode: w.mode, alpha: w.alpha,
        distFire: fire ? Math.round(Math.hypot(w.x - fire.x, w.y - fire.y)) : -1,
      })),
      trees: G.nodes.trees.map((t) => ({ x: Math.round(t.x), y: Math.round(t.y), hp: t.hp })),
      rocks: G.nodes.rocks.map((r) => ({ x: Math.round(r.x), y: Math.round(r.y), hp: r.hp })),
      bushes: G.nodes.bushes.map((b) => ({ x: Math.round(b.x), y: Math.round(b.y), berries: b.berries })),
      grass: G.nodes.grass.filter((g) => !g.cut).map((g) => ({ x: Math.round(g.x), y: Math.round(g.y) })),
      campfires: G.structures.fires.map((f) => ({ x: Math.round(f.x), y: Math.round(f.y) })),
      walls: G.structures.walls.map((w) => ({ x: Math.round(w.x), y: Math.round(w.y), hp: w.hp })),
      shelters: G.structures.shelters.map((s) => ({ x: Math.round(s.x), y: Math.round(s.y) })),
      traps: G.structures.traps.map((t) => ({ x: Math.round(t.x), y: Math.round(t.y), caught: t.caught })),
      inventory: { ...G.inv }, inv: { ...G.inv },
      camera: { x: Math.round(G.cam.x), y: Math.round(G.cam.y) },
      frames: G.frames, timeMs: Math.round(G.timeMs),
      lastError: G.lastError, lastThrust: G.lastThrust,
      gathered: { ...G.gathered }, craftedN: G.craftedN,
      nightsSurvived: G.nightsSurvived, staged: G.staged,
    };
  },
  setClockFrac(f) { G.cycle = Math.floor(G.cycle) + f; prevFrac = G.frac; },
  setTimeScale(s) { G.timeScale = s; },
  clearWolves() { G.wolves.length = 0; },
  setStat(name, v) { if (name in G.stats) G.stats[name] = v; },
  spawnPackNow() { spawnPack(G); },
  shot(name) { stageShot(name); },
};

// Stage a screenshot scene straight from the URL, e.g. ?shot=cover.
const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  stageShot(shot);
} else {
  G.hud.showTitle();
}
requestAnimationFrame(frame);
