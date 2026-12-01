// The living things: the hunter, the wolves (and the night-3 Alpha)
// and the rabbits. Movement, fear of fire, bites and hops.

import { PLAYER, WOLF, RABBIT, WORLD } from './config.js';
import { dist, angleTo, clamp } from './random.js';
import { blockedByBuild, insidePond } from './world.js';

export function makePlayer(x, y) {
  return {
    x, y,
    vx: 0, vy: 0,
    face: 0,
    moving: false,
    rollTimer: 0,
    rollCooldown: 0,
    rollDirX: 1,
    rollDirY: 0,
    swingTimer: 0,
    swingDidHit: false,
    health: PLAYER.maxHealth,
    hunger: PLAYER.maxHunger,
    warmth: PLAYER.maxWarmth,
    walkPhase: 0,
    hurtFlash: 0,
    hasTorch: false,
    hasSpear: false,
  };
}

export function makeWolf(x, y, alpha) {
  return {
    x, y,
    vx: 0, vy: 0,
    alpha: !!alpha,
    hp: alpha ? WOLF.alphaHp : WOLF.hp,
    maxHp: alpha ? WOLF.alphaHp : WOLF.hp,
    speed: alpha ? WOLF.alphaSpeed : WOLF.speed,
    biteTimer: 0,
    state: 'stalk',
    stateTimer: 0,
    growlTimer: Math.random() * 4,
    walkPhase: Math.random() * 6,
    trapped: 0,
    flash: 0,
  };
}

export function makeRabbit(x, y) {
  return { x, y, vx: 0, vy: 0, hp: RABBIT.hp, hopTimer: Math.random() * 2, state: 'idle', stateTimer: Math.random() * 3, fleeX: x, fleeY: y };
}

// Distance from a point to the nearest lit campfire (0 when standing in it).
export function nearestFireDistance(world, x, y) {
  let best = Infinity;
  for (const fire of world.campfires) {
    if (!fire.lit) continue;
    best = Math.min(best, dist(x, y, fire.x, fire.y));
  }
  return best;
}

export function fireLightRadius(fire) {
  return fire.lit ? 190 + Math.sin(fire.flicker * 9) * 12 : 0;
}

// Move the player one step. Returns nothing; mutates player.
export function stepPlayer(player, input, dt, world, attackRange) {
  let mx = 0;
  let my = 0;
  if (input.down('w', 'ArrowUp')) my -= 1;
  if (input.down('s', 'ArrowDown')) my += 1;
  if (input.down('a', 'ArrowLeft')) mx -= 1;
  if (input.down('d', 'ArrowRight')) mx += 1;
  const len = Math.hypot(mx, my);
  if (len > 0) {
    mx /= len;
    my /= len;
  }
  player.moving = len > 0;

  // Dodge roll.
  if (player.rollCooldown > 0) player.rollCooldown -= dt;
  if (input.wasPressed(' ') && player.rollCooldown <= 0 && player.rollTimer <= 0) {
    player.rollTimer = PLAYER.rollSeconds;
    player.rollCooldown = PLAYER.rollCooldown;
    if (len > 0) {
      player.rollDirX = mx;
      player.rollDirY = my;
    } else {
      player.rollDirX = Math.cos(player.face);
      player.rollDirY = Math.sin(player.face);
    }
  }

  // Facing is set by the game loop (mouse position minus the player's
  // on-screen position, which depends on the camera), not here.

  let speed = PLAYER.walkSpeed;
  let dx = mx * speed;
  let dy = my * speed;
  if (player.rollTimer > 0) {
    player.rollTimer -= dt;
    dx = player.rollDirX * PLAYER.rollSpeed;
    dy = player.rollDirY * PLAYER.rollSpeed;
  }
  player.vx = dx;
  player.vy = dy;

  const nx = player.x + dx * dt;
  const ny = player.y + dy * dt;
  const r = PLAYER.radius;
  if (!blockedByBuild(world, nx, player.y, r) && !insidePond(nx, player.y)) {
    player.x = clamp(nx, 30, WORLD.width - 30);
  }
  if (!blockedByBuild(world, player.x, ny, r) && !insidePond(player.x, ny)) {
    player.y = clamp(ny, 30, WORLD.height - 30);
  }
  if (player.moving) player.walkPhase += dt * 10;
  if (player.hurtFlash > 0) player.hurtFlash -= dt;
  if (player.swingTimer > 0) player.swingTimer -= dt;
}

// One wolf's brain: stalk the hunter, keep out of firelight,
// lunge in to bite, flee when badly hurt.
export function stepWolf(wolf, player, world, dt, onBite) {
  wolf.biteTimer -= dt;
  wolf.growlTimer -= dt;
  if (wolf.flash > 0) wolf.flash -= dt;
  if (wolf.trapped > 0) {
    wolf.trapped -= dt;
    return;
  }

  const d = dist(wolf.x, wolf.y, player.x, player.y);
  const fireD = nearestFireDistance(world, wolf.x, wolf.y);
  const fear = wolf.alpha ? WOLF.fireFearRadius * 0.45 : WOLF.fireFearRadius;
  const torchD = player.hasTorch ? dist(wolf.x, wolf.y, player.x, player.y) : Infinity;
  const torchFear = WOLF.torchFearRadius;

  wolf.walkPhase += dt * 9;

  // Badly hurt wolves break off and run.
  if (wolf.hp < wolf.maxHp * 0.3 && wolf.state !== 'flee') {
    wolf.state = 'flee';
    wolf.stateTimer = 2.2;
  }

  if (wolf.state === 'flee') {
    wolf.stateTimer -= dt;
    const a = angleTo(player.x, player.y, wolf.x, wolf.y);
    moveWolf(wolf, a, wolf.speed * 1.25, dt, world);
    if (wolf.stateTimer <= 0) wolf.state = 'stalk';
    return;
  }

  // Fire fear: circle just outside the light instead of charging in.
  // Too close to the fire -> drift away from it (and the hunter beside it);
  // too far out -> drift back toward the edge of the light, still circling.
  // The orbit radius is a deliberate safety margin: a hunter standing up
  // to 70px from the fire keeps circling wolves beyond the 90px attack
  // line (194 - 70 = 124). A tighter orbit (run 14-17: fear - 20) put the
  // near-side wolf at ~80px, inside the attack line, and the night-3 pack
  // mauled the player at the fire three runs straight. The spear still
  // answers wolves that lunge in to bite — it is a defence, not a farm.
  const afraid = (fireD < fear && d > 90) || (torchD < torchFear && d > 70);
  if (afraid) {
    wolf.state = 'circle';
    const toPlayer = angleTo(wolf.x, wolf.y, player.x, player.y);
    const tangent = toPlayer + Math.PI / 2;
    const orbit = fireD < fear ? fireD : torchD;
    const want = fear + 24;
    const radial = orbit < want ? -1 : 0.4;
    const ax = Math.cos(tangent) * 0.8 + Math.cos(toPlayer) * radial;
    const ay = Math.sin(tangent) * 0.8 + Math.sin(toPlayer) * radial;
    moveWolf(wolf, Math.atan2(ay, ax), wolf.speed * 0.7, dt, world);
    return;
  }

  wolf.state = 'stalk';
  if (d > 46) {
    const a = angleTo(wolf.x, wolf.y, player.x, player.y);
    moveWolf(wolf, a, wolf.speed, dt, world);
  } else if (wolf.biteTimer <= 0) {
    wolf.biteTimer = WOLF.biteCooldown;
    onBite(wolf.alpha ? WOLF.alphaBiteDamage : WOLF.biteDamage);
  }
}

function moveWolf(wolf, angle, speed, dt, world) {
  wolf.vx = Math.cos(angle) * speed;
  wolf.vy = Math.sin(angle) * speed;
  const nx = wolf.x + wolf.vx * dt;
  const ny = wolf.y + wolf.vy * dt;
  const r = WOLF.radius;
  if (!blockedByBuild(world, nx, wolf.y, r)) wolf.x = clamp(nx, 24, WORLD.width - 24);
  if (!blockedByBuild(world, wolf.x, ny, r)) wolf.y = clamp(ny, 24, WORLD.height - 24);
}

// Rabbits hop, graze, and bolt from anything close.
export function stepRabbit(rabbit, player, wolves, dt, rng) {
  rabbit.stateTimer -= dt;
  rabbit.hopTimer -= dt;
  const pd = dist(rabbit.x, rabbit.y, player.x, player.y);
  let threat = null;
  let threatD = pd;
  if (pd < RABBIT.fleeRadius) threat = player;
  for (const w of wolves) {
    const wd = dist(rabbit.x, rabbit.y, w.x, w.y);
    if (wd < threatD) {
      threatD = wd;
      threat = w;
    }
  }
  if (threat && threatD < RABBIT.fleeRadius) {
    rabbit.state = 'flee';
    rabbit.stateTimer = 0.8;
    // Remember where the threat was: the rabbit keeps running from that
    // spot even after the threat itself has moved out of range (threat
    // becomes null then, and reading its position would crash the loop).
    rabbit.fleeX = threat.x;
    rabbit.fleeY = threat.y;
  }
  if (rabbit.state === 'flee') {
    const a = angleTo(rabbit.fleeX, rabbit.fleeY, rabbit.x, rabbit.y);
    rabbit.vx = Math.cos(a) * RABBIT.hopSpeed;
    rabbit.vy = Math.sin(a) * RABBIT.hopSpeed;
    if (rabbit.stateTimer <= 0) rabbit.state = 'idle';
  } else if (rabbit.hopTimer <= 0) {
    rabbit.hopTimer = rng.range(1.2, 3.2);
    const a = rng.range(0, Math.PI * 2);
    const hop = rng.chance(0.6) ? 60 : 12;
    rabbit.vx = Math.cos(a) * hop;
    rabbit.vy = Math.sin(a) * hop;
  } else {
    rabbit.vx *= 0.9;
    rabbit.vy *= 0.9;
  }
  rabbit.x = clamp(rabbit.x + rabbit.vx * dt, 30, WORLD.width - 30);
  rabbit.y = clamp(rabbit.y + rabbit.vy * dt, 30, WORLD.height - 30);
  if (insidePond(rabbit.x, rabbit.y)) {
    rabbit.x = clamp(rabbit.x - rabbit.vx * dt * 2, 30, WORLD.width - 30);
    rabbit.y = clamp(rabbit.y - rabbit.vy * dt * 2, 30, WORLD.height - 30);
  }
}
