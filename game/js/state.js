// EMBERFALL v3 — game state, seeded RNG, debug hook, staged shots.
// One job: own the single source of truth for the whole run.
export const WORLD_W = 2400;
export const WORLD_H = 1800;
export const DAY_MS = 150000; // one full day/night cycle at timeScale 1
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const FIRE_LIGHT = 190; // campfire light / warmth radius
export const WOLF_CIRCLE_R = 150; // wolves orbit the fire at this distance

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createGame() {
  return {
    phase: 'title', // title | playing | won | lost
    paused: false,
    seed: 20261130,
    rng: mulberry32(20261130),
    timeMs: 0,
    frames: 0,
    timeScale: 1,
    clockFrac: 0.12, // 0 dawn, 0.5 dusk, 0.6-0.95 night
    night: 1,
    nightSpawned: false,
    player: {
      x: 1200, y: 900, r: 16, facing: -Math.PI / 2, speed: 178,
      hp: 100, hunger: 100, warmth: 100,
      rollT: 0, rollCd: 0, iframes: 0, swingT: 0, swingAngle: 0,
      hasTorch: false, spearThrown: false, restT: 0,
    },
    inv: { wood: 0, stone: 0, berry: 0, fiber: 0, meat: 0, cooked: 0, torch: 0, spear: 0, spikeTrap: 0, campfireKit: 0 },
    trees: [], rocks: [], bushes: [], grass: [], river: { x: 620, w: 130 },
    campfires: [], walls: [], shelters: [], spikeTraps: [],
    thrownSpear: null, // {x,y,vx,vy,stuck,flown}
    wolves: [], rabbits: [],
    floaters: [], // {x,y,text,life,color}
    kills: 0, gathered: 0, crafted: 0, throws: 0, throwHits: 0, trapTriggers: 0,
    score: 0,
    lastError: null, lastThrust: null, lastThrow: null, lastTrapTrigger: null,
    camera: { x: 0, y: 0 },
    mouse: { x: 640, y: 360, wx: 1200, wy: 900, down: false },
    keys: {},
    shotMode: null,
    events: [],
  };
}

export const G = createGame();

export function logEvent(msg) {
  G.events.push(`[${(G.timeMs / 1000).toFixed(1)}s] ${msg}`);
  if (G.events.length > 200) G.events.shift();
}

export function addFloater(x, y, text, color) {
  G.floaters.push({ x, y, text, life: 1.4, color: color || '#fff' });
}

export function isNight() {
  return G.clockFrac >= 0.6 && G.clockFrac < 0.95;
}
export function isDusk() {
  return G.clockFrac >= 0.5 && G.clockFrac < 0.6;
}
export function nearestFire(x, y) {
  let best = null; let bd = Infinity;
  for (const f of G.campfires) {
    const d = Math.hypot(f.x - x, f.y - y);
    if (d < bd) { bd = d; best = f; }
  }
  return { fire: best, dist: bd };
}

// ---- debug hook used by the automated playtest (window.__emberfall) ----
export function installDebugHook() {
  window.__emberfall = {
    state() {
      const p = G.player;
      return {
        phase: G.phase, clockFrac: G.clockFrac, night: G.night,
        health: p.hp, hunger: p.hunger, warmth: p.warmth,
        player: { x: p.x, y: p.y, facing: p.facing, spearThrown: p.spearThrown, hasTorch: p.hasTorch },
        camera: { x: G.camera.x, y: G.camera.y },
        inventory: { ...G.inv },
        trees: G.trees.filter((t) => t.alive).map((t) => ({ x: t.x, y: t.y })),
        rocks: G.rocks.filter((r) => r.alive).map((r) => ({ x: r.x, y: r.y })),
        bushes: G.bushes.map((b) => ({ x: b.x, y: b.y, berries: b.berries })),
        grass: G.grass.filter((g) => !g.cut).map((g) => ({ x: g.x, y: g.y })),
        campfires: G.campfires.map((f) => ({ x: f.x, y: f.y })),
        walls: G.walls.map((w) => ({ x: w.x, y: w.y })),
        shelters: G.shelters.map((s) => ({ x: s.x, y: s.y })),
        traps: G.spikeTraps.map((t) => ({ x: t.x, y: t.y, armed: t.armed })),
        spikeTraps: G.spikeTraps.map((t) => ({ x: t.x, y: t.y, armed: t.armed })),
        thrownSpear: G.thrownSpear ? { ...G.thrownSpear } : null,
        wolves: G.wolves.length,
        wolvesPos: G.wolves.map((w) => ({
          x: w.x, y: w.y, mode: w.mode, alpha: w.alpha, hp: w.hp,
          distFire: nearestFire(w.x, w.y).dist, snared: w.snareT > 0,
        })),
        kills: G.kills, score: Math.round(G.score), frames: G.frames,
        timeMs: G.timeMs, gathered: G.gathered, crafted: G.crafted,
        throws: G.throws, throwHits: G.throwHits, trapTriggers: G.trapTriggers,
        lastError: G.lastError, lastThrust: G.lastThrust,
        lastThrow: G.lastThrow, lastTrapTrigger: G.lastTrapTrigger,
        events: G.events.slice(-12),
      };
    },
    setClockFrac(f) { G.clockFrac = f; G.nightSpawned = false; },
    setTimeScale(s) { G.timeScale = s; },
    setStat(k, v) {
      if (k === 'health') G.player.hp = v;
      else if (k === 'hunger') G.player.hunger = v;
      else if (k === 'warmth') G.player.warmth = v;
    },
    clearWolves() { G.wolves.length = 0; G.nightSpawned = false; }, // pack respawns next frame while it is night
    spawnWolf(alpha) {
      const a = Math.random() * Math.PI * 2;
      const w = {
        x: G.player.x + Math.cos(a) * 420, y: G.player.y + Math.sin(a) * 420,
        hp: alpha ? 5 : 2, alpha: !!alpha, mode: 'approach', angle: 0,
        speed: alpha ? 152 : 122, biteCd: 0, snareT: 0, flashT: 0, lungeT: 0,
      };
      G.wolves.push(w);
      return w;
    },
  };
}

// ---- staged scenes for screenshots (real renders of the game code) ----
export function stageShot(mode) {
  G.shotMode = mode;
  G.phase = 'playing';
  const p = G.player;
  p.hp = 100; p.hunger = 82; p.warmth = 96;
  G.inv = { wood: 24, stone: 11, berry: 6, fiber: 9, meat: 2, cooked: 1, torch: 1, spear: 2, spikeTrap: 2, campfireKit: 0 };
  p.hasTorch = true;
  const cx = 1200, cy = 900;
  p.x = cx; p.y = cy + 60;
  G.campfires = [{ x: cx, y: cy - 40 }];
  if (mode === 'cover') {
    G.clockFrac = 0.58; G.night = 3;
    G.spikeTraps = [
      { x: cx - 130, y: cy + 130, armed: true },
      { x: cx + 140, y: cy + 120, armed: true },
    ];
    G.wolves = [
      { x: cx - 130, y: cy + 118, hp: 1, alpha: false, mode: 'snared', angle: 0, speed: 122, biteCd: 0, snareT: 2.2, flashT: 0.4, lungeT: 0 },
      { x: cx + 190, y: cy - 150, hp: 2, alpha: false, mode: 'circle', angle: 0.6, speed: 122, biteCd: 0, snareT: 0, flashT: 0, lungeT: 0 },
      { x: cx - 230, y: cy - 120, hp: 2, alpha: false, mode: 'circle', angle: 2.4, speed: 122, biteCd: 0, snareT: 0, flashT: 0, lungeT: 0 },
    ];
    G.thrownSpear = { x: cx - 60, y: cy + 150, vx: 0, vy: 0, stuck: true, flown: 210 };
    p.facing = Math.atan2(cy + 130 - p.y, cx - 130 - p.x);
    p.swingT = 0.25; p.swingAngle = p.facing;
    addFloater(cx - 130, cy + 90, 'JEBAKAN MEMICU! -2', '#ffd23f');
    addFloater(cx - 60, cy + 130, 'TOMBAK TERLEMPAR!', '#9be7ff');
    G.score = 1210; G.kills = 7;
  } else if (mode === 'night') {
    G.clockFrac = 0.72; G.night = 2;
    G.spikeTraps = [{ x: cx + 60, y: cy + 150, armed: true }];
    G.wolves = [
      { x: cx + 60, y: cy + 138, hp: 1, alpha: false, mode: 'snared', angle: 0, speed: 122, biteCd: 0, snareT: 1.8, flashT: 0.3, lungeT: 0 },
      { x: cx + 200, y: cy - 140, hp: 2, alpha: false, mode: 'circle', angle: 0.4, speed: 122, biteCd: 0, snareT: 0, flashT: 0, lungeT: 0 },
      { x: cx - 210, y: cy - 130, hp: 2, alpha: false, mode: 'lunge', angle: 0, speed: 122, biteCd: 0.5, snareT: 0, flashT: 0, lungeT: 0.3 },
      { x: cx - 260, y: cy + 60, hp: 2, alpha: false, mode: 'approach', angle: 0, speed: 122, biteCd: 0, snareT: 0, flashT: 0, lungeT: 0 },
    ];
    G.thrownSpear = { x: cx + 120, y: cy - 60, vx: 300, vy: -180, stuck: false, flown: 120 };
    p.facing = Math.atan2(cy - 140 - p.y, cx + 200 - p.x);
    p.swingT = 0.3; p.swingAngle = p.facing;
    addFloater(cx + 60, cy + 110, 'SERIGALA TERJEBAK!', '#ffd23f');
    G.score = 640; G.kills = 4;
  } else if (mode === 'win') {
    G.phase = 'won'; G.night = 3; G.clockFrac = 0.02;
    G.score = 1839; G.kills = 10; G.gathered = 64; G.crafted = 8;
    G.wolves = [];
    G.thrownSpear = null;
  }
}
