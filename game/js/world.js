// EMBERFALL v3 — procedural world generation.
// One job: grow the valley (trees, rocks, berry bushes, grass, river)
// deterministically from the fixed seed, so every run looks the same.
import { G, WORLD_W, WORLD_H, mulberry32 } from './state.js';

function scatter(rng, n, margin, minGap, place) {
  const pts = [];
  let guard = 0;
  while (pts.length < n && guard++ < n * 40) {
    const x = margin + rng() * (WORLD_W - margin * 2);
    const y = margin + rng() * (WORLD_H - margin * 2);
    if (Math.abs(x - 1200) < 120 && Math.abs(y - 900) < 120) continue; // spawn clearing
    if (Math.abs(x - 620) < 110) continue; // keep the river clear
    let ok = true;
    for (const q of pts) {
      if (Math.hypot(q.x - x, q.y - y) < minGap) { ok = false; break; }
    }
    if (ok) { pts.push({ x, y }); place(x, y); }
  }
  return pts;
}

export function generateWorld() {
  const rng = mulberry32(G.seed);
  G.trees = []; G.rocks = []; G.bushes = []; G.grass = [];
  G.river = { x: 620, w: 130 };
  scatter(rng, 95, 60, 46, (x, y) => {
    G.trees.push({ x, y, alive: true, hp: 3, size: 0.85 + rng() * 0.4, kind: rng() < 0.7 ? 'pine' : 'oak' });
  });
  scatter(rng, 46, 60, 60, (x, y) => {
    G.rocks.push({ x, y, alive: true, hp: 3, size: 0.8 + rng() * 0.5 });
  });
  scatter(rng, 42, 60, 70, (x, y) => {
    G.bushes.push({ x, y, berries: 3, maxBerries: 3 });
  });
  scatter(rng, 130, 40, 26, (x, y) => {
    G.grass.push({ x, y, cut: false, size: 0.8 + rng() * 0.5 });
  });
  // A few rabbits wander the meadow by day (a little life).
  G.rabbits = [];
  for (let i = 0; i < 6; i++) {
    G.rabbits.push({ x: 900 + rng() * 600, y: 700 + rng() * 400, tx: 0, ty: 0, hopT: rng() * 2 });
  }
}

export function regrowTick(dt) {
  // Berry bushes slowly regrow during the day.
  if (G.clockFrac < 0.5) {
    for (const b of G.bushes) {
      if (b.berries < b.maxBerries) {
        b._regrow = (b._regrow || 0) + dt;
        if (b._regrow > 45) { b.berries++; b._regrow = 0; }
      }
    }
  }
}
