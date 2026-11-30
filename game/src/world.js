// The valley: trees, rocks, berry bushes, grass, a pond and rabbits.
// Everything the player gathers, mines, eats or trips over lives here.

import { WORLD } from './config.js';
import { makeRng, dist } from './random.js';

export function makeWorld(seed) {
  const rng = makeRng(seed);
  const trees = [];
  const rocks = [];
  const bushes = [];
  const grass = [];
  const flowers = [];
  const rabbits = [];

  const pond = WORLD.pond;
  const home = WORLD.homeClearing;

  function farFromPond(x, y, pad) {
    const nx = (x - pond.x) / (pond.rx + pad);
    const ny = (y - pond.y) / (pond.ry + pad);
    return nx * nx + ny * ny > 1;
  }
  function farFromHome(x, y, pad) {
    return dist(x, y, home.x, home.y) > home.r + pad;
  }
  function scatter(count, minEdge, ok) {
    const out = [];
    let guard = 0;
    while (out.length < count && guard < count * 40) {
      guard++;
      const x = rng.range(minEdge, WORLD.width - minEdge);
      const y = rng.range(minEdge, WORLD.height - minEdge);
      if (!farFromPond(x, y, 20) || !farFromHome(x, y, 10)) continue;
      if (ok && !ok(x, y)) continue;
      out.push({ x, y });
    }
    return out;
  }

  for (const p of scatter(WORLD.treeCount, 60)) {
    trees.push({
      ...p,
      kind: rng.pick(['pine', 'pine', 'oak', 'birch']),
      size: rng.range(0.85, 1.35),
      hp: 3,
      maxHp: 3,
      sway: rng.range(0, Math.PI * 2),
    });
  }
  for (const p of scatter(WORLD.rockCount, 50)) {
    rocks.push({ ...p, size: rng.range(0.7, 1.4), hp: 3, maxHp: 3, shade: rng.range(0, 1) });
  }
  for (const p of scatter(WORLD.bushCount, 50)) {
    bushes.push({ ...p, size: rng.range(0.8, 1.2), berries: 2, regrow: 0 });
  }
  for (const p of scatter(WORLD.grassCount, 30)) {
    grass.push({ ...p, size: rng.range(0.7, 1.3), fiber: 1, sway: rng.range(0, Math.PI * 2) });
  }
  for (const p of scatter(WORLD.flowerCount, 30)) {
    flowers.push({ ...p, color: rng.pick(['#e8a0b4', '#f2d06b', '#b48ae0', '#f2f2f2']) });
  }
  for (const p of scatter(WORLD.rabbitCount, 120)) {
    rabbits.push({
      ...p,
      vx: 0,
      vy: 0,
      hp: 10,
      hopTimer: rng.range(0, 2),
      state: 'idle',
      stateTimer: rng.range(1, 4),
    });
  }

  return {
    seed,
    trees,
    rocks,
    bushes,
    grass,
    flowers,
    rabbits,
    // Built things the player places: campfires, walls, shelters, traps.
    campfires: [],
    walls: [],
    shelters: [],
    traps: [],
    embers: [],
    fireflies: [],
  };
}

// Nearest harvestable node of a kind within reach, or null.
export function nearestNode(list, x, y, range) {
  let best = null;
  let bestD = range;
  for (const node of list) {
    if (node.hp !== undefined && node.hp <= 0) continue;
    const d = dist(x, y, node.x, node.y);
    if (d < bestD) {
      bestD = d;
      best = node;
    }
  }
  return best;
}

// Is this point blocked by a wall or a campfire ring (for wolves and the player)?
export function blockedByBuild(world, x, y, radius) {
  for (const wall of world.walls) {
    if (Math.abs(x - wall.x) < 26 + radius && Math.abs(y - wall.y) < 14 + radius) return true;
  }
  return false;
}

export function insidePond(x, y) {
  const pond = WORLD.pond;
  const nx = (x - pond.x) / pond.rx;
  const ny = (y - pond.y) / pond.ry;
  return nx * nx + ny * ny < 1;
}
