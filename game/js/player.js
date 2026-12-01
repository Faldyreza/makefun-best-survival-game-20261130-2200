// EMBERFALL v3 — the player: move, gather, fight, throw, eat, survive.
// One job: everything Ember does, and what the world does back to her.
import { G, WORLD_W, WORLD_H, isNight, nearestFire, addFloater, logEvent } from './state.js';
import { sfx } from './audio.js';

const MOVE_SPEED = 178;
const ROLL_SPEED = 420;
const FIRE_NEAR = 200;

export function updatePlayer(dt) {
  const p = G.player;
  if (G.phase !== 'playing') return;

  // --- movement (WASD / arrows) ---
  let mx = 0, my = 0;
  const k = G.keys;
  if (k['w'] || k['arrowup']) my -= 1;
  if (k['s'] || k['arrowdown']) my += 1;
  if (k['a'] || k['arrowleft']) mx -= 1;
  if (k['d'] || k['arrowright']) mx += 1;
  if (mx || my) {
    const len = Math.hypot(mx, my);
    mx /= len; my /= len;
    const rolling = p.rollT > 0;
    const sp = rolling ? ROLL_SPEED : MOVE_SPEED;
    p.x += mx * sp * dt;
    p.y += my * sp * dt;
    if (!rolling) p.facing = Math.atan2(my, mx);
  }
  p.x = Math.max(30, Math.min(WORLD_W - 30, p.x));
  p.y = Math.max(30, Math.min(WORLD_H - 30, p.y));

  // --- dodge roll (Space): brief speed + invulnerability ---
  if (p.rollT > 0) p.rollT -= dt;
  if (p.rollCd > 0) p.rollCd -= dt;
  if (p.iframes > 0) p.iframes -= dt;
  if (p.swingT > 0) p.swingT -= dt;
  if (p.restT > 0) {
    p.restT -= dt;
    if (p.restT <= 0) { p.hp = Math.min(100, p.hp + 20); addFloater(p.x, p.y - 30, '+20 HP (istirahat)', '#7ddb6a'); }
  }

  // --- wall collision (soft push-out) ---
  for (const w of G.walls) {
    const dx = p.x - w.x, dy = p.y - w.y;
    const d = Math.hypot(dx, dy);
    if (d < 34 && d > 0.01) { p.x = w.x + (dx / d) * 34; p.y = w.y + (dy / d) * 34; }
  }

  // --- auto-pickup of the thrown spear: walk over it ---
  const ts = G.thrownSpear;
  if (ts && ts.stuck && Math.hypot(ts.x - p.x, ts.y - p.y) < 30) {
    G.thrownSpear = null;
    p.spearThrown = false;
    addFloater(p.x, p.y - 30, 'TOMBAK DIAMBIL KEMBALI', '#9be7ff');
    sfx.pickup();
    logEvent('spear retrieved');
  }

  // --- survival meters ---
  const night = isNight();
  const { dist } = nearestFire(p.x, p.y);
  const nearFire = dist < FIRE_NEAR;
  if (night) {
    if (nearFire) p.warmth = Math.min(100, p.warmth + 2.2 * dt);
    else p.warmth = Math.max(0, p.warmth - 1.1 * dt);
  } else {
    p.warmth = Math.min(100, p.warmth + 1.5 * dt);
  }
  p.hunger = Math.max(0, p.hunger - 0.22 * dt);
  if (p.warmth <= 0) p.hp -= 1.6 * dt;
  if (p.hunger <= 0) p.hp -= 1.0 * dt;
  if (nearFire && p.hunger > 50 && p.hp > 0) p.hp = Math.min(100, p.hp + 0.9 * dt);
  if (p.hp <= 0) { p.hp = 0; die('Kedinginan & kelaparan di malam gelap'); }
}

// --- melee spear thrust: arc 150 deg, reach 175px + 36px lunge ---
export function spearThrust(tx, ty) {
  const p = G.player;
  if (G.phase !== 'playing') return;
  if (p.spearThrown) { G.lastError = 'Tombak sedang terlempar — ambil dulu!'; return; }
  if (G.inv.spear < 1) { G.lastError = 'Tidak punya tombak — craft dulu'; return; }
  if (p.swingT > 0.05) return; // one swing at a time
  const aim = Math.atan2(ty - p.y, tx - p.x);
  p.facing = aim;
  p.swingT = 0.28;
  p.swingAngle = aim;
  // lunge 36px toward the aim
  p.x += Math.cos(aim) * 36;
  p.y += Math.sin(aim) * 36;
  sfx.swing();
  const reach = G.inv.spear >= 2 ? 175 : 125;
  const hits = [];
  for (const w of G.wolves) {
    const d = Math.hypot(w.x - p.x, w.y - p.y);
    if (d > reach + 14) continue;
    let da = Math.atan2(w.y - p.y, w.x - p.x) - aim;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    if (Math.abs(da) > (150 * Math.PI / 180) / 2) continue;
    w.hp -= 1;
    w.flashT = 0.25;
    const killed = w.hp <= 0;
    hits.push({ mode: w.mode, alpha: w.alpha, distFire: Math.round(nearestFire(w.x, w.y).dist), distPlayer: Math.round(d), killed });
    if (killed) killWolf(w, 'tombak');
    else sfx.spearHit();
  }
  G.lastThrust = { angle: aim, wolves: hits, at: G.timeMs };
  if (hits.length) logEvent(`spear thrust hit ${hits.length} wolf(ves)`);
}

// --- NEW v3 (a): THROW the spear — T or right-click ---
// Flies ~300px as a projectile, damage 2, sticks in ground or wolf,
// then must be walked over (or E) to retrieve. No melee while thrown.
export function throwSpear(tx, ty) {
  const p = G.player;
  if (G.phase !== 'playing') return;
  if (p.spearThrown) { G.lastError = 'Tombak sudah terlempar — ambil dulu!'; return; }
  if (G.inv.spear < 1) { G.lastError = 'Tidak punya tombak — craft dulu'; return; }
  const aim = Math.atan2(ty - p.y, tx - p.x);
  p.facing = aim;
  const speed = 560;
  G.thrownSpear = {
    x: p.x + Math.cos(aim) * 24, y: p.y + Math.sin(aim) * 24,
    vx: Math.cos(aim) * speed, vy: Math.sin(aim) * speed,
    stuck: false, flown: 0, angle: aim,
  };
  p.spearThrown = true;
  G.throws++;
  sfx.throwSpear();
  addFloater(p.x, p.y - 30, 'TOMBAK DILEMPAR!', '#9be7ff');
  logEvent('spear thrown');
}

export function updateThrownSpear(dt) {
  const ts = G.thrownSpear;
  if (!ts || ts.stuck) return;
  ts.x += ts.vx * dt;
  ts.y += ts.vy * dt;
  ts.flown += Math.hypot(ts.vx, ts.vy) * dt;
  // hit a wolf?
  for (const w of G.wolves) {
    if (Math.hypot(w.x - ts.x, w.y - ts.y) < 24) {
      w.hp -= 2;
      w.flashT = 0.3;
      ts.stuck = true; ts.vx = 0; ts.vy = 0;
      G.throwHits++;
      const killed = w.hp <= 0;
      G.lastThrow = { hit: true, killed, alpha: w.alpha, dist: Math.round(ts.flown), at: G.timeMs };
      addFloater(w.x, w.y - 30, 'KENA! -2', '#ffd23f');
      sfx.spearHit();
      if (killed) killWolf(w, 'lemparan tombak');
      logEvent(`spear throw HIT wolf (killed=${killed}, alpha=${w.alpha})`);
      return;
    }
  }
  // max range ~300px or world edge: stick in the ground
  if (ts.flown >= 300 || ts.x < 20 || ts.x > WORLD_W - 20 || ts.y < 20 || ts.y > WORLD_H - 20) {
    ts.stuck = true; ts.vx = 0; ts.vy = 0;
    G.lastThrow = { hit: false, killed: false, alpha: false, dist: Math.round(ts.flown), at: G.timeMs };
    addFloater(ts.x, ts.y - 18, 'Tombak menancap', '#cfe8ff');
    logEvent('spear throw missed, stuck in ground');
  }
}

export function killWolf(w, how) {
  w.hp = 0;
  G.kills++;
  G.score += 25;
  addFloater(w.x, w.y - 26, w.alpha ? 'ALPHA TUMBANG! +25' : 'Serigala mati +25', '#ffd23f');
  if (w.alpha) addFloater(w.x, w.y - 48, 'ALPHA MALAM 3 KALAH!', '#ff9d5c');
  sfx.wolfDie();
  logEvent(`wolf killed by ${how} (total ${G.kills})`);
  // drop meat
  G.inv.meat += 1;
  addFloater(w.x, w.y - 8, '+1 Daging', '#ff8a7a');
}

export function die(cause) {
  if (G.phase !== 'playing') return;
  G.phase = 'lost';
  G.loseCause = cause;
  sfx.lose();
  logEvent('died: ' + cause);
}

// --- gather / interact ---
export function clickWorld(tx, ty) {
  const p = G.player;
  if (G.phase !== 'playing') return;
  // clicking ON a wolf always means attack it (never chop a nearby tree)
  for (const w of G.wolves) {
    if (Math.hypot(w.x - tx, w.y - ty) < 50) { spearThrust(tx, ty); return; }
  }
  // nearest resource within reach?
  const reach = 130;
  let best = null; let bd = Infinity; let kind = null;
  for (const t of G.trees) {
    if (!t.alive) continue;
    const d = Math.hypot(t.x - tx, t.y - ty);
    if (d < 40 && Math.hypot(t.x - p.x, t.y - p.y) < reach + 30 && d < bd) { best = t; bd = d; kind = 'tree'; }
  }
  for (const r of G.rocks) {
    if (!r.alive) continue;
    const d = Math.hypot(r.x - tx, r.y - ty);
    if (d < 40 && Math.hypot(r.x - p.x, r.y - p.y) < reach + 30 && d < bd) { best = r; bd = d; kind = 'rock'; }
  }
  if (kind) {
    G.lastError = null;
    p.facing = Math.atan2(best.y - p.y, best.x - p.x);
    if (kind === 'tree') {
      best.hp -= 1; sfx.chop();
      addFloater(best.x, best.y - 30, 'TOK!', '#d9a066');
      if (best.hp <= 0) {
        best.alive = false;
        G.inv.wood += 3; G.gathered += 3; G.score += 6;
        addFloater(best.x, best.y - 44, '+3 Kayu', '#d9a066');
        sfx.pickup();
        logEvent('tree felled +3 wood');
      }
    } else {
      best.hp -= 1; sfx.mine();
      addFloater(best.x, best.y - 26, 'TAK!', '#b9c4cc');
      if (best.hp <= 0) {
        best.alive = false;
        G.inv.stone += 3; G.gathered += 3; G.score += 6;
        addFloater(best.x, best.y - 40, '+3 Batu', '#b9c4cc');
        sfx.pickup();
        logEvent('rock mined +3 stone');
      }
    }
    return;
  }
  // otherwise: spear thrust toward the click (combat)
  spearThrust(tx, ty);
}

export function interact() {
  const p = G.player;
  if (G.phase !== 'playing') return;
  // retrieve stuck spear nearby
  const ts = G.thrownSpear;
  if (ts && ts.stuck && Math.hypot(ts.x - p.x, ts.y - p.y) < 60) {
    G.thrownSpear = null; p.spearThrown = false;
    addFloater(p.x, p.y - 30, 'TOMBAK DIAMBIL', '#9be7ff');
    sfx.pickup();
    return;
  }
  // cook meat at the fire
  const { fire, dist } = nearestFire(p.x, p.y);
  if (fire && dist < 115 && G.inv.meat > 0) {
    G.inv.meat--; G.inv.cooked++;
    addFloater(p.x, p.y - 30, '+1 Daging Masak', '#ffb347');
    sfx.pickup();
    logEvent('cooked meat');
    return;
  }
  // pick berries
  for (const b of G.bushes) {
    if (b.berries > 0 && Math.hypot(b.x - p.x, b.y - p.y) < 60) {
      const n = Math.min(2, b.berries);
      b.berries -= n; G.inv.berry += n; G.gathered += n; G.score += 2 * n;
      addFloater(b.x, b.y - 30, `+${n} Berry`, '#ff6b81');
      sfx.pickup();
      logEvent(`picked ${n} berries`);
      return;
    }
  }
  // cut grass for fiber
  for (const g of G.grass) {
    if (!g.cut && Math.hypot(g.x - p.x, g.y - p.y) < 55) {
      g.cut = true; G.inv.fiber += 1; G.gathered += 1; G.score += 2;
      addFloater(g.x, g.y - 24, '+1 Serat', '#7ddb6a');
      sfx.pickup();
      logEvent('cut grass +1 fiber');
      return;
    }
  }
  // rest at a shelter (daytime only)
  for (const s of G.shelters) {
    if (Math.hypot(s.x - p.x, s.y - p.y) < 70 && !isNight() && p.restT <= 0) {
      p.restT = 2.5;
      addFloater(p.x, p.y - 30, 'Istirahat...', '#7ddb6a');
      return;
    }
  }
}

export function eat() {
  const p = G.player;
  if (G.phase !== 'playing') return;
  if (G.inv.cooked > 0) {
    G.inv.cooked--; p.hunger = Math.min(100, p.hunger + 35); p.hp = Math.min(100, p.hp + 6);
    addFloater(p.x, p.y - 30, 'Makan daging masak +35', '#ffb347');
    sfx.eat();
  } else if (G.inv.berry > 0) {
    G.inv.berry--; p.hunger = Math.min(100, p.hunger + 12);
    addFloater(p.x, p.y - 30, 'Makan berry +12', '#ff6b81');
    sfx.eat();
  } else {
    G.lastError = 'Tidak ada makanan (Q)';
  }
}

export function dodgeRoll() {
  const p = G.player;
  if (G.phase !== 'playing' || p.rollCd > 0) return;
  p.rollT = 0.22; p.rollCd = 0.9; p.iframes = 0.3;
}
