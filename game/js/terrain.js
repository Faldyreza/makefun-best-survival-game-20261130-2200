// EMBERFALL — terrain: the Ashen Valley itself.
// Builds the world once per run: resource nodes, decor, the creek, the
// pre-rendered ground. Nothing here moves; hunters and wolves live in
// their own modules. All positions are world coordinates.
export const WORLD_W = 2400;
export const WORLD_H = 1800;
export const SPAWN = { x: 1200, y: 1250 };

// Small seeded generator so a run's world is stable for its screenshots.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function scatter(rng, n, keepOut) {
  const pts = [];
  let guard = 0;
  while (pts.length < n && guard++ < n * 40) {
    const x = 120 + rng() * (WORLD_W - 240);
    const y = 220 + rng() * (WORLD_H - 340);
    if (keepOut && Math.hypot(x - keepOut.x, y - keepOut.y) < 150) continue;
    if (pts.some((p) => Math.hypot(p.x - x, p.y - y) < 64)) continue;
    pts.push({ x, y });
  }
  return pts;
}

export function buildWorld(G) {
  const rng = mulberry32(G.seed);
  G.nodes = {
    trees: scatter(rng, 92, SPAWN).map((p) => ({ ...p, hp: 3, max: 3, sway: rng() * 6.28 })),
    rocks: scatter(rng, 48, SPAWN).map((p) => ({ ...p, hp: 3, max: 3, shade: rng() })),
    bushes: scatter(rng, 42, SPAWN).map((p) => ({ ...p, berries: 3, regrow: 0 })),
    grass: scatter(rng, 130, SPAWN).map((p) => ({ ...p, cut: false, regrow: 0 })),
    shrooms: scatter(rng, 26, SPAWN).map((p) => ({ ...p, cap: rng() > 0.5 ? '#c94f43' : '#d8b25a' })),
    flowers: scatter(rng, 70, SPAWN).map((p) => ({ ...p, hue: ['#e58bb1', '#f2d06b', '#9db8e8'][Math.floor(rng() * 3)] })),
  };
  G.stars = [];
  for (let i = 0; i < 150; i++) {
    G.stars.push({ x: rng() * 1280, y: rng() * 420, r: 0.5 + rng() * 1.4, tw: rng() * 6.28 });
  }
  G.fireflies = [];
  for (let i = 0; i < 40; i++) {
    G.fireflies.push({ x: 200 + rng() * (WORLD_W - 400), y: 300 + rng() * (WORLD_H - 500), ph: rng() * 6.28 });
  }
  paintGround(G, rng);
}

// The ground is painted once to an offscreen canvas: grass, dirt, patches,
// the creek along the north edge (looks only — it never blocks walking).
function paintGround(G, rng) {
  const c = document.createElement('canvas');
  c.width = WORLD_W; c.height = WORLD_H;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, WORLD_H);
  g.addColorStop(0, '#3d5a2e'); g.addColorStop(0.5, '#46682f'); g.addColorStop(1, '#37512a');
  x.fillStyle = g; x.fillRect(0, 0, WORLD_W, WORLD_H);
  for (let i = 0; i < 900; i++) {
    x.fillStyle = rng() > 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,200,0.045)';
    const r = 12 + rng() * 46;
    x.beginPath(); x.ellipse(rng() * WORLD_W, rng() * WORLD_H, r, r * 0.6, rng() * 3, 0, 6.29); x.fill();
  }
  // Dirt clearing around the spawn camp.
  x.fillStyle = 'rgba(120,90,50,0.35)';
  x.beginPath(); x.ellipse(SPAWN.x, SPAWN.y, 190, 130, 0, 0, 6.29); x.fill();
  for (let i = 0; i < 60; i++) {
    x.fillStyle = 'rgba(90,66,36,0.25)';
    x.beginPath(); x.ellipse(SPAWN.x + (rng() - 0.5) * 320, SPAWN.y + (rng() - 0.5) * 200, 4 + rng() * 10, 3 + rng() * 6, 0, 0, 6.29); x.fill();
  }
  // Creek along the north edge.
  x.strokeStyle = '#4d7d8c'; x.lineWidth = 46; x.lineCap = 'round';
  x.beginPath(); x.moveTo(-20, 120);
  for (let px = 0; px <= WORLD_W; px += 120) x.lineTo(px, 110 + Math.sin(px * 0.004) * 26);
  x.stroke();
  x.strokeStyle = '#6fa8b8'; x.lineWidth = 30;
  x.beginPath(); x.moveTo(-20, 120);
  for (let px = 0; px <= WORLD_W; px += 120) x.lineTo(px, 110 + Math.sin(px * 0.004) * 26);
  x.stroke();
  x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = 3;
  for (let i = 0; i < 26; i++) {
    const px = rng() * WORLD_W, py = 96 + rng() * 52;
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + 26 + rng() * 30, py + (rng() - 0.5) * 8); x.stroke();
  }
  // Scattered pebbles.
  for (let i = 0; i < 160; i++) {
    x.fillStyle = 'rgba(0,0,0,0.18)';
    x.beginPath(); x.ellipse(rng() * WORLD_W, 240 + rng() * (WORLD_H - 300), 2 + rng() * 4, 2 + rng() * 3, 0, 0, 6.29); x.fill();
  }
  G.ground = c;
}

export function nearestNode(list, x, y, maxD) {
  let best = null; let bd = maxD;
  for (const n of list) {
    const d = Math.hypot(n.x - x, n.y - y);
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}
