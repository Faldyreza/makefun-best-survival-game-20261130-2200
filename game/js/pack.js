// EMBERFALL — pack: the wolves that hunt after dark.
// Behaviour, in order:
//   approach — run in from the treeline toward the firelight;
//   circle   — orbit the campfire at WOLF_ORBIT (~144px), watching;
//   stalk    — the hunter strayed from the light: close in on them;
//   lunge    — a fast dash to bite; bite — the bite itself, then retreat;
//   flee     — reeling from a spear hit.
// Wolves fear firelight: they never close inside a lit fire's glow unless
// they lunge, and a lit torch holds them at arm's length. The Alpha of
// night 3 is bigger, faster, worth more — and fears nothing but the fire.
import { WOLF_ORBIT, FIRE_LIGHT, nearestFire, hurtPlayer } from './hunter.js';

export function spawnPack(G) {
  const night = G.dayNum;
  const count = 2 + night;
  const fire = nearestFire(G);
  const cx = fire ? fire.x : G.player.x;
  const cy = fire ? fire.y : G.player.y;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.8;
    G.wolves.push({
      x: cx + Math.cos(a) * 720, y: cy + Math.sin(a) * 720,
      hp: 2, max: 2, mode: 'approach', orbit: a,
      orbitR: WOLF_ORBIT + Math.random() * 26, orbitDir: Math.random() > 0.5 ? 1 : -1,
      speed: 96 + Math.random() * 14, lungeT: 0, attackCd: 0,
      stun: 0, fleeT: 0, alpha: false, wallT: 0, biteCd: 0,
    });
  }
  if (night >= 3) {
    const a = Math.random() * Math.PI * 2;
    G.wolves.push({
      x: cx + Math.cos(a) * 780, y: cy + Math.sin(a) * 780,
      hp: 5, max: 5, mode: 'approach', orbit: a,
      orbitR: WOLF_ORBIT - 20, orbitDir: 1, speed: 122,
      lungeT: 0, attackCd: 0, stun: 0, fleeT: 0, alpha: true, wallT: 0, biteCd: 0,
    });
    G.hud.toast('⚠ The ALPHA stalks the treeline — bigger, faster, fearless.');
    G.sfx.growl();
  } else {
    G.hud.toast(`Night ${night}: ${count} wolves close in — stay by the fire!`);
    G.sfx.growl();
  }
}

export function stepWolves(G, dt) {
  const p = G.player;
  const fire = nearestFire(G);
  const fx = fire ? fire.x : p.x, fy = fire ? fire.y : p.y;
  const fireLit = !!fire;

  for (const w of G.wolves) {
    w.attackCd = Math.max(0, w.attackCd - dt);
    w.biteCd = Math.max(0, w.biteCd - dt);
    if (w.stun > 0) { w.stun -= dt; continue; }

    const dFire = Math.hypot(w.x - fx, w.y - fy);
    const dPlayer = Math.hypot(w.x - p.x, w.y - p.y);
    const playerLit = p.torchLit || (fireLit && Math.hypot(p.x - fx, p.y - fy) < FIRE_LIGHT + 20);

    if (w.mode === 'flee') {
      w.fleeT -= dt;
      const a = Math.atan2(w.y - fy, w.x - fx);
      w.x += Math.cos(a) * 190 * dt; w.y += Math.sin(a) * 190 * dt;
      if (w.fleeT <= 0) w.mode = 'circle';
      continue;
    }

    if (w.mode === 'lunge') {
      w.lungeT -= dt;
      w.x += w.lx * dt; w.y += w.ly * dt;
      if (dPlayer < 30 && w.biteCd <= 0) {
        w.biteCd = 1.1;
        hurtPlayer(G, w.alpha ? 14 : 8);
        w.mode = 'retreat';
      } else if (w.lungeT <= 0) {
        w.mode = dFire < WOLF_ORBIT + 40 ? 'circle' : 'approach';
      }
      continue;
    }

    if (w.mode === 'retreat') {
      const a = Math.atan2(w.y - fy, w.x - fx);
      w.x += Math.cos(a) * 150 * dt; w.y += Math.sin(a) * 150 * dt;
      if (dFire > WOLF_ORBIT + 30) w.mode = 'circle';
      continue;
    }

    // Walls: steer around them; chew through one if truly cornered.
    const wall = G.structures.walls.find((wl) => Math.hypot(w.x - wl.x, w.y - wl.y) < 46);
    if (wall && w.mode !== 'circle') {
      w.wallT += dt;
      const a = Math.atan2(w.y - wall.y, w.x - wall.x);
      w.x += Math.cos(a) * 60 * dt; w.y += Math.sin(a) * 60 * dt;
      if (w.wallT > 2.5) {
        wall.hp -= 1; w.wallT = 0;
        G.floats.push({ x: wall.x, y: wall.y - 20, txt: 'CRACK!', color: '#e8b25a', t: 0 });
        if (wall.hp <= 0) {
          G.structures.walls = G.structures.walls.filter((wl) => wl !== wall);
          G.hud.toast('A wolf smashed through your wall!');
        }
      }
      continue;
    }
    w.wallT = 0;

    if (w.mode === 'approach') {
      const a = Math.atan2(fy - w.y, fx - w.x);
      w.x += Math.cos(a) * w.speed * dt; w.y += Math.sin(a) * w.speed * dt;
      if (dFire < w.orbitR + 30) w.mode = 'circle';
      continue;
    }

    if (w.mode === 'circle') {
      // Orbit the fire. A snare in the path ends the hunt for this wolf.
      const trap = G.structures.traps.find((t) => !t.caught && Math.hypot(w.x - t.x, w.y - t.y) < 52);
      if (trap) {
        trap.caught = true;
        G.floats.push({ x: trap.x, y: trap.y - 22, txt: 'SNAPPED!', color: '#ffe9a8', t: 0 });
        G.sfx.trap();
        G.wolves = G.wolves.filter((x) => x !== w);
        G.score += 25;
        continue;
      }
      w.orbit += w.orbitDir * 0.55 * dt;
      const tx = fx + Math.cos(w.orbit) * w.orbitR;
      const ty = fy + Math.sin(w.orbit) * w.orbitR;
      w.x += (tx - w.x) * Math.min(1, 3 * dt);
      w.y += (ty - w.y) * Math.min(1, 3 * dt);
      // The hunter strayed from the light: stalk, then lunge.
      const stray = !playerLit && dPlayer < 300;
      const bold = w.alpha && dPlayer < 260;
      if ((stray || bold) && w.attackCd <= 0) {
        w.mode = 'stalk';
      }
      continue;
    }

    if (w.mode === 'stalk') {
      const a = Math.atan2(p.y - w.y, p.x - w.x);
      w.x += Math.cos(a) * (w.speed + 26) * dt;
      w.y += Math.sin(a) * (w.speed + 26) * dt;
      if (dPlayer < 118 && w.attackCd <= 0) {
        w.mode = 'lunge'; w.lungeT = 0.5; w.attackCd = 2.2;
        const la = Math.atan2(p.y - w.y, p.x - w.x);
        w.lx = Math.cos(la) * 380; w.ly = Math.sin(la) * 380;
        G.sfx.growl();
      } else if (playerLit && dPlayer > 190) {
        w.mode = 'circle';
      }
      continue;
    }
  }

  // The dead drop meat and are gone.
  for (let i = G.wolves.length - 1; i >= 0; i--) {
    const w = G.wolves[i];
    if (w.hp <= 0) {
      G.wolves.splice(i, 1);
      G.kills += 1; G.score += w.alpha ? 150 : 50;
      G.drops.push({ x: w.x, y: w.y, kind: 'meat', t: 0 });
      G.floats.push({ x: w.x, y: w.y - 26, txt: w.alpha ? 'ALPHA SLAIN! +150' : 'Wolf slain! +50', color: '#ffe9a8', t: 0 });
      for (let j = 0; j < 12; j++) {
        G.parts.push({ x: w.x, y: w.y, vx: (Math.random() - 0.5) * 220, vy: -60 - Math.random() * 120, life: 0.7, max: 0.7, size: 3 + Math.random() * 3, color: '#8a8f96', grav: 300 });
      }
      G.sfx.die();
    }
  }
}
