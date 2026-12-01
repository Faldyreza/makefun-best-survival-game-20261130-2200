// EMBERFALL v3 — wolf packs, the Alpha, and spike-trap triggers.
// One job: how wolves hunt, circle the fire, lunge, and die.
import { G, WOLF_CIRCLE_R, isNight, nearestFire, addFloater, logEvent } from './state.js';
import { sfx } from './audio.js';
import { killWolf, die } from './player.js';

function spawnPack() {
  const n = G.night;
  const count = n === 1 ? 3 : n === 2 ? 4 : 4;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.8;
    G.wolves.push({
      x: G.player.x + Math.cos(a) * 520, y: G.player.y + Math.sin(a) * 520,
      hp: 2, alpha: false, mode: 'approach', angle: a,
      speed: 122, biteCd: 0, snareT: 0, flashT: 0, lungeT: 0, orbitDir: Math.random() < 0.5 ? 1 : -1,
    });
  }
  if (n === 3) {
    const a = Math.random() * Math.PI * 2;
    G.wolves.push({
      x: G.player.x + Math.cos(a) * 560, y: G.player.y + Math.sin(a) * 560,
      hp: 5, alpha: true, mode: 'approach', angle: a,
      speed: 152, biteCd: 0, snareT: 0, flashT: 0, lungeT: 0, orbitDir: 1,
    });
    addFloater(G.player.x, G.player.y - 50, 'ALPHA MALAM 3 DATANG!', '#ff5c5c');
    logEvent('ALPHA spawned (HP 5)');
  }
  sfx.wolfGrowl();
  logEvent(`night ${n} pack spawned (${G.wolves.length} wolves)`);
}

export function updateWolves(dt) {
  if (G.phase !== 'playing') return;
  const p = G.player;
  const night = isNight();

  // spawn the pack once when night falls
  if (night && !G.nightSpawned) {
    G.nightSpawned = true;
    spawnPack();
  }
  // dawn: remaining wolves flee
  if (!night && G.nightSpawned && G.clockFrac < 0.5) {
    if (G.wolves.length) logEvent(`dawn: ${G.wolves.length} wolves flee`);
    G.wolves.length = 0;
  }

  const { fire, dist: fireDist } = nearestFire(p.x, p.y);
  const playerNearFire = fire && fireDist < 200;

  for (const w of G.wolves) {
    if (w.flashT > 0) w.flashT -= dt;
    if (w.biteCd > 0) w.biteCd -= dt;
    if (w.lungeT > 0) w.lungeT -= dt;
    const speedMul = w.snareT > 0 ? 0.25 : 1;
    if (w.snareT > 0) w.snareT -= dt;

    const dPlayer = Math.hypot(w.x - p.x, w.y - p.y);
    const dFire = fire ? Math.hypot(w.x - fire.x, w.y - fire.y) : Infinity;

    // --- NEW v3 (b): spike traps ---
    // A wolf stepping on an armed trap takes 2 damage and is snared.
    for (const t of G.spikeTraps) {
      if (!t.armed) continue;
      if (Math.hypot(w.x - t.x, w.y - t.y) < 26) {
        t.armed = false;
        w.hp -= 2;
        w.snareT = 2.5;
        w.flashT = 0.3;
        w.mode = 'snared';
        G.trapTriggers++;
        const killed = w.hp <= 0;
        G.lastTrapTrigger = { alpha: w.alpha, damage: 2, killed, snared: true, at: G.timeMs };
        addFloater(t.x, t.y - 26, 'JEBAKAN MEMICU! -2', '#ffd23f');
        sfx.trapSnap();
        logEvent(`SPIKE TRAP triggered on ${w.alpha ? 'ALPHA' : 'wolf'} (killed=${killed})`);
        if (killed) killWolf(w, 'jebakan duri');
        break;
      }
    }
    if (w.hp <= 0) continue;

    // --- behaviour ---
    if (w.mode === 'snared' && w.snareT <= 0) w.mode = 'approach';

    if (w.mode === 'snared') {
      // struggle in place, barely moving
    } else if (playerNearFire && dFire > WOLF_CIRCLE_R - 25 && dFire < 280) {
      // afraid of the fire: orbit it, watching the player (only once close in)
      w.mode = 'circle';
      const ang = Math.atan2(w.y - fire.y, w.x - fire.x) + w.orbitDir * 0.55 * dt;
      const r = WOLF_CIRCLE_R + Math.sin(G.timeMs / 900 + w.angle) * 14;
      const tx = fire.x + Math.cos(ang) * r;
      const ty = fire.y + Math.sin(ang) * r;
      moveToward(w, tx, ty, w.speed * 0.85 * speedMul, dt);
      // if the player steps away from the fire, break the circle and hunt
      if (dPlayer < 110) { w.mode = 'lunge'; w.lungeT = 0.45; }
    } else if (dPlayer < 46 && w.biteCd <= 0) {
      // bite!
      w.mode = 'lunge';
      w.lungeT = 0.4;
      w.biteCd = 1.2;
      if (p.iframes <= 0 && p.rollT <= 0) {
        const dmg = w.alpha ? 12 : 8;
        p.hp -= dmg;
        p.iframes = 0.5;
        addFloater(p.x, p.y - 30, `-${dmg} HP!`, '#ff5c5c');
        sfx.hurt();
        logEvent(`wolf bite -${dmg} HP (hp ${Math.round(p.hp)})`);
        if (p.hp <= 0) { p.hp = 0; die('Diserang serigala'); return; }
      }
    } else if (dPlayer < 300 || !playerNearFire) {
      w.mode = 'approach';
      moveToward(w, p.x, p.y, w.speed * speedMul, dt);
    } else {
      w.mode = 'approach';
      moveToward(w, p.x, p.y, w.speed * 0.7 * speedMul, dt);
    }

    // walls block wolves
    for (const wall of G.walls) {
      const dx = w.x - wall.x, dy = w.y - wall.y;
      const d = Math.hypot(dx, dy);
      if (d < 30 && d > 0.01) { w.x = wall.x + (dx / d) * 30; w.y = wall.y + (dy / d) * 30; }
    }
  }

  // remove the dead
  G.wolves = G.wolves.filter((w) => w.hp > 0);
}

function moveToward(w, tx, ty, speed, dt) {
  const dx = tx - w.x, dy = ty - w.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) return;
  w.x += (dx / d) * speed * dt;
  w.y += (dy / d) * speed * dt;
  w.angle = Math.atan2(dy, dx);
}

// Rabbits hop around by day; pure flavour + a little life.
export function updateRabbits(dt) {
  for (const r of G.rabbits) {
    r.hopT -= dt;
    if (r.hopT <= 0) {
      r.hopT = 1.5 + Math.random() * 2.5;
      r.tx = r.x + (Math.random() - 0.5) * 220;
      r.ty = r.y + (Math.random() - 0.5) * 220;
    }
    const d = Math.hypot(r.tx - r.x, r.ty - r.y);
    if (d > 8) {
      r.x += ((r.tx - r.x) / d) * 60 * dt;
      r.y += ((r.ty - r.y) / d) * 60 * dt;
    }
  }
}
