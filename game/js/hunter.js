// EMBERFALL — hunter: Ember's body, spear and appetite.
// The spear is the heart of v2. A thrust is a wide ARC SWEEP (150 degrees)
// with a LONG reach (175px on the crafted long spear) plus a forward LUNGE
// (36px). Wolves circle the campfire at about 144px from its centre; the
// hunter stands by the fire, so a circling wolf is 90–150px away — inside
// the sweep. The old short poke (104px, single line) could only catch a
// wolf mid-lunge. This one catches them while they circle.
import { WORLD_W, WORLD_H, nearestNode } from './terrain.js';

export const SPEARS = {
  0: { name: 'bare hands', reach: 46, arc: 1.1, lunge: 0, dmg: 1, cd: 0.6 },
  1: { name: 'worn spear', reach: 112, arc: 1.5, lunge: 20, dmg: 1, cd: 0.5 },
  2: { name: 'long spear', reach: 175, arc: 2.62, lunge: 36, dmg: 1, cd: 0.45 },
};
export const FIRE_LIGHT = 120;      // radius of a campfire's light
export const WOLF_ORBIT = FIRE_LIGHT + 24; // where wolves circle: ~144px

export function makePlayer() {
  return {
    x: 1200, y: 1250, r: 16, vx: 0, vy: 0,
    face: -Math.PI / 2, speed: 172,
    rollT: 0, rollCd: 0, invuln: 0, spearCd: 0,
    swingT: 0, swingAngle: 0, lungeT: 0, lungeX: 0, lungeY: 0,
  };
}

export function stepPlayer(G, dt) {
  const p = G.player;
  p.invuln = Math.max(0, p.invuln - dt);
  p.rollCd = Math.max(0, p.rollCd - dt);
  p.spearCd = Math.max(0, p.spearCd - dt);
  p.swingT = Math.max(0, p.swingT - dt);

  // Aim follows the mouse.
  const m = G.mouse;
  p.face = Math.atan2(m.wy - p.y, m.wx - p.x);

  // Lunge carries the hunter forward during a thrust.
  if (p.lungeT > 0) {
    p.lungeT -= dt;
    p.x += p.lungeX * dt; p.y += p.lungeY * dt;
  } else {
    let dx = 0, dy = 0;
    if (G.keys.has('w') || G.keys.has('arrowup')) dy -= 1;
    if (G.keys.has('s') || G.keys.has('arrowdown')) dy += 1;
    if (G.keys.has('a') || G.keys.has('arrowleft')) dx -= 1;
    if (G.keys.has('d') || G.keys.has('arrowright')) dx += 1;
    if (dx || dy) {
      const len = Math.hypot(dx, dy); dx /= len; dy /= len;
      let sp = p.speed;
      if (p.rollT > 0) { sp = 430; p.rollT -= dt; }
      p.x += dx * sp * dt; p.y += dy * sp * dt;
    } else if (p.rollT > 0) {
      p.rollT -= dt;
      p.x += Math.cos(p.face) * 430 * dt; p.y += Math.sin(p.face) * 430 * dt;
    }
  }
  p.x = Math.max(24, Math.min(WORLD_W - 24, p.x));
  p.y = Math.max(200, Math.min(WORLD_H - 24, p.y));

  // Torch burns while lit.
  if (p.torchLit) {
    G.torchFuel -= dt;
    if (G.torchFuel <= 0) { p.torchLit = false; G.torchFuel = 0; G.hud.toast('The torch burns out.'); }
  }

  // Meters: hunger always drains; warmth drains on cold nights away from
  // firelight; health regrows when fed and warm, or bleeds when starving
  // or freezing.
  const night = G.frac >= 0.65 && G.frac < 0.95;
  const fire = nearestFire(G);
  const nearFire = fire && Math.hypot(p.x - fire.x, p.y - fire.y) < FIRE_LIGHT + 20;
  G.stats.hunger = Math.max(0, G.stats.hunger - 0.45 * dt);
  if (night && !nearFire) {
    G.stats.warmth = Math.max(0, G.stats.warmth - (p.torchLit ? 0.5 : 1.4) * dt);
  } else {
    G.stats.warmth = Math.min(100, G.stats.warmth + (nearFire ? 4 : 2) * dt);
  }
  if (G.stats.warmth <= 0) G.stats.hp -= 2.5 * dt;
  if (G.stats.hunger <= 0) G.stats.hp -= 1.5 * dt;
  if (G.stats.hunger > 60 && (nearFire || !night) && G.stats.hp > 0) {
    G.stats.hp = Math.min(100, G.stats.hp + 2 * dt);
  }
  if (G.stats.hp <= 0) { G.stats.hp = 0; G.phase = 'lost'; G.sfx.lose(); }

  // Pick up dropped meat by walking over it.
  for (let i = G.drops.length - 1; i >= 0; i--) {
    const d = G.drops[i];
    if (Math.hypot(d.x - p.x, d.y - p.y) < 46) {
      G.inv.meat += 1; G.gathered.meat += 1; G.drops.splice(i, 1);
      G.floats.push({ x: p.x, y: p.y - 26, txt: '+1 Meat', color: '#ff9a7a', t: 0 });
      G.sfx.pickup();
    }
  }
}

export function nearestFire(G) {
  let best = null; let bd = Infinity;
  for (const f of G.structures.fires) {
    const d = Math.hypot(G.player.x - f.x, G.player.y - f.y);
    if (d < bd) { bd = d; best = f; }
  }
  return best;
}

// A thrust: the arc sweep. Returns a report of what the spear touched, so
// the playtest can prove a circling wolf was hit — not just a lunging one.
export function thrust(G) {
  const p = G.player;
  if (p.spearCd > 0 || G.phase !== 'playing') return null;
  const sp = SPEARS[G.inv.spear];
  p.spearCd = sp.cd;
  p.swingT = 0.18; p.swingAngle = p.face;
  if (sp.lunge > 0) {
    p.lungeT = 0.12;
    p.lungeX = Math.cos(p.face) * (sp.lunge / 0.12);
    p.lungeY = Math.sin(p.face) * (sp.lunge / 0.12);
  }
  G.sfx.swing();
  G.swings.push({ angle: p.face, arc: sp.arc, reach: sp.reach, t: 0.18 });
  const hits = { wolves: [], nodes: [], at: { x: p.x, y: p.y } };

  const inArc = (tx, ty, reach) => {
    const dx = tx - p.x, dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d > reach + 18) return false;
    let da = Math.atan2(dy, dx) - p.face;
    while (da > Math.PI) da -= 2 * Math.PI;
    while (da < -Math.PI) da += 2 * Math.PI;
    return Math.abs(da) < sp.arc / 2 + 0.25;
  };

  // Wolves first: a hit wounds, knocks back and staggers them.
  for (const w of G.wolves) {
    if (inArc(w.x, w.y, sp.reach)) {
      const modeBefore = w.mode;
      w.hp -= sp.dmg;
      w.stun = 0.7; w.mode = 'flee'; w.fleeT = 0.9;
      const ka = Math.atan2(w.y - p.y, w.x - p.x);
      w.x += Math.cos(ka) * 34; w.y += Math.sin(ka) * 34;
      const fire = nearestFire(G);
      hits.wolves.push({
        mode: modeBefore, alpha: w.alpha,
        distFire: fire ? Math.round(Math.hypot(w.x - fire.x, w.y - fire.y)) : -1,
        distPlayer: Math.round(Math.hypot(w.x - p.x, w.y - p.y)),
        killed: w.hp <= 0,
      });
      G.floats.push({ x: w.x, y: w.y - 24, txt: 'HIT!', color: '#ffe9a8', t: 0 });
      G.sfx.hit();
    }
  }
  // Trees and rocks: a hit is a chop / a mining strike.
  for (const t of G.nodes.trees) {
    if (t.hp > 0 && inArc(t.x, t.y, sp.reach)) {
      t.hp -= 1; hits.nodes.push({ kind: 'tree', left: t.hp });
      chopBits(G, t.x, t.y, '#8a6a3a');
      if (t.hp <= 0) { G.inv.wood += 3; G.gathered.wood += 3; G.score += 6; G.floats.push({ x: t.x, y: t.y - 30, txt: '+3 Wood', color: '#ffd97a', t: 0 }); G.sfx.pickup(); }
      else G.sfx.chop();
    }
  }
  for (const r of G.nodes.rocks) {
    if (r.hp > 0 && inArc(r.x, r.y, sp.reach)) {
      r.hp -= 1; hits.nodes.push({ kind: 'rock', left: r.hp });
      chopBits(G, r.x, r.y, '#9a9a9a');
      if (r.hp <= 0) { G.inv.stone += 3; G.gathered.stone += 3; G.score += 6; G.floats.push({ x: r.x, y: r.y - 30, txt: '+3 Stone', color: '#d8d8d8', t: 0 }); G.sfx.pickup(); }
      else G.sfx.chop();
    }
  }
  G.nodes.trees = G.nodes.trees.filter((t) => t.hp > 0);
  G.nodes.rocks = G.nodes.rocks.filter((r) => r.hp > 0);
  G.lastThrust = hits;
  return hits;
}

function chopBits(G, x, y, color) {
  for (let i = 0; i < 8; i++) {
    G.parts.push({ x, y, vx: (Math.random() - 0.5) * 160, vy: -40 - Math.random() * 90, life: 0.5, max: 0.5, size: 3 + Math.random() * 3, color, grav: 320 });
  }
}

export function dodgeRoll(G) {
  const p = G.player;
  if (p.rollCd > 0 || G.phase !== 'playing') return;
  p.rollT = 0.22; p.rollCd = 0.9; p.invuln = Math.max(p.invuln, 0.3);
  G.sfx.roll();
}

export function eatBest(G) {
  if (G.inv.cooked > 0) {
    G.inv.cooked -= 1;
    G.stats.hunger = Math.min(100, G.stats.hunger + 30);
    G.stats.hp = Math.min(100, G.stats.hp + 5);
    G.floats.push({ x: G.player.x, y: G.player.y - 26, txt: '+30 Roast meat', color: '#ff9a7a', t: 0 });
    G.sfx.eat();
  } else if (G.inv.berry > 0) {
    G.inv.berry -= 1;
    G.stats.hunger = Math.min(100, G.stats.hunger + 12);
    G.floats.push({ x: G.player.x, y: G.player.y - 26, txt: '+12 Berries', color: '#e58bb1', t: 0 });
    G.sfx.eat();
  } else {
    G.hud.toast('Nothing to eat — pick berries or cook meat.');
  }
}

// E: the nearest useful thing — berry bush, grass, trap, fire cooking,
// shelter sleep — in that order of nearness.
export function interact(G) {
  const p = G.player;
  const bush = nearestNode(G.nodes.bushes.filter((b) => b.berries > 0), p.x, p.y, 52);
  if (bush) {
    const take = Math.min(2, bush.berries);
    bush.berries -= take; bush.regrow = 45;
    G.inv.berry += take; G.gathered.berry += take; G.score += take * 2;
    G.floats.push({ x: bush.x, y: bush.y - 24, txt: `+${take} Berries`, color: '#e58bb1', t: 0 });
    G.sfx.pickup(); return;
  }
  const tuft = nearestNode(G.nodes.grass.filter((g) => !g.cut), p.x, p.y, 52);
  if (tuft) {
    tuft.cut = true; tuft.regrow = 25;
    G.inv.fiber += 1; G.gathered.fiber += 1; G.score += 2;
    G.floats.push({ x: tuft.x, y: tuft.y - 20, txt: '+1 Fiber', color: '#cfe08a', t: 0 });
    G.sfx.pickup(); return;
  }
  const trap = nearestNode(G.structures.traps.filter((t) => t.caught), p.x, p.y, 60);
  if (trap) {
    trap.caught = false;
    G.inv.meat += 1; G.gathered.meat += 1; G.score += 10;
    G.floats.push({ x: trap.x, y: trap.y - 20, txt: '+1 Hare meat', color: '#ff9a7a', t: 0 });
    G.sfx.pickup(); return;
  }
  const fire = nearestFire(G);
  if (fire && Math.hypot(p.x - fire.x, p.y - fire.y) < 110) {
    if (G.inv.meat > 0) {
      G.inv.meat -= 1; G.inv.cooked += 1; G.score += 8;
      G.floats.push({ x: fire.x, y: fire.y - 30, txt: '+1 Roast meat', color: '#ff9a7a', t: 0 });
      G.sfx.cook(); return;
    }
    if (G.inv.torch > 0 && !p.torchLit) {
      G.inv.torch -= 1; p.torchLit = true; G.torchFuel = 75;
      G.hud.toast('Torch lit — its light pushes the wolves back.');
      G.sfx.cook(); return;
    }
  }
  const shelter = nearestNode(G.structures.shelters, p.x, p.y, 64);
  if (shelter && !shelter.usedTonight && G.frac >= 0.5) {
    shelter.usedTonight = true;
    const sleptNight = G.dayNum;
    G.cycle = Math.floor(G.cycle) + 1; // sleep through to dawn
    G.sleptThrough = sleptNight; // boot's step() settles the night
    G.stats.hp = Math.min(100, G.stats.hp + 25);
    G.stats.hunger = Math.max(0, G.stats.hunger - 15);
    G.score += 100;
    G.wolves.length = 0;
    G.hud.toast('You sleep by the embers and wake at dawn, healed.');
    G.sfx.sleep(); return;
  }
  G.hud.toast('Nothing to use here.');
}

export function hurtPlayer(G, dmg) {
  const p = G.player;
  if (p.invuln > 0 || G.phase !== 'playing') return;
  p.invuln = 0.8;
  G.stats.hp = Math.max(0, G.stats.hp - dmg);
  G.floats.push({ x: p.x, y: p.y - 28, txt: `-${dmg}`, color: '#ff6a5c', t: 0 });
  G.sfx.hurt();
  if (G.stats.hp <= 0) { G.phase = 'lost'; G.sfx.lose(); }
}
