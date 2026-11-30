// Everything the player sees: the valley, the creatures, the firelight
// and the HUD — all drawn procedurally on one canvas, no image assets.

import { WORLD, ITEM_INFO } from './config.js';
import { SLOTS } from './crafting.js';
import { makeNoise, clamp } from './random.js';

const VIEW_W = 1280;
const VIEW_H = 720;

export function makeRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const lightCanvas = document.createElement('canvas');
  lightCanvas.width = VIEW_W;
  lightCanvas.height = VIEW_H;
  const lightCtx = lightCanvas.getContext('2d');
  const noise = makeNoise(1337);

  function groundPattern(cam, timeOfDay) {
    // Grass base with slow noise patches; tinted by the time of day.
    const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    if (timeOfDay < 0.55) {
      g.addColorStop(0, '#5d7a3a');
      g.addColorStop(1, '#4c6b31');
    } else if (timeOfDay < 0.65) {
      g.addColorStop(0, '#6d5a34');
      g.addColorStop(1, '#54452a');
    } else if (timeOfDay < 0.95) {
      g.addColorStop(0, '#2c3a2a');
      g.addColorStop(1, '#22301f');
    } else {
      g.addColorStop(0, '#4a5a44');
      g.addColorStop(1, '#3d4c38');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // Noise patches.
    for (let gy = 0; gy < 12; gy++) {
      for (let gx = 0; gx < 20; gx++) {
        const wx = cam.x + gx * 72;
        const wy = cam.y + gy * 72;
        const n = noise(wx * 0.004, wy * 0.004);
        if (n > 0.62) {
          ctx.fillStyle = timeOfDay >= 0.65 && timeOfDay < 0.95
            ? 'rgba(20,30,18,0.25)'
            : 'rgba(30,50,20,0.20)';
          ctx.beginPath();
          ctx.ellipse(wx - cam.x + 36, wy - cam.y + 36, 46, 30, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  function drawPond(cam) {
    const pond = WORLD.pond;
    const sx = pond.x - cam.x;
    const sy = pond.y - cam.y;
    ctx.fillStyle = '#3f6d8e';
    ctx.beginPath();
    ctx.ellipse(sx, sy, pond.rx, pond.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(140,190,220,0.35)';
    ctx.beginPath();
    ctx.ellipse(sx - 30, sy - 18, pond.rx * 0.7, pond.ry * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(220,235,240,0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const rx = pond.rx * (0.3 + i * 0.2);
      ctx.beginPath();
      ctx.ellipse(sx, sy, rx, rx * 0.55, 0, 0.3, 1.2);
      ctx.stroke();
    }
  }

  function drawTree(cam, tree, t) {
    const sx = tree.x - cam.x;
    const sy = tree.y - cam.y;
    if (sx < -80 || sx > VIEW_W + 80 || sy < -120 || sy > VIEW_H + 80) return;
    const sway = Math.sin(t * 0.8 + tree.sway) * 2 * tree.size;
    const s = tree.size;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 6, 26 * s, 9 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    // Trunk.
    ctx.fillStyle = '#6b4a2b';
    ctx.fillRect(sx - 4 * s, sy - 26 * s, 8 * s, 30 * s);
    if (tree.kind === 'pine') {
      const layers = ['#2e5d33', '#356b3a', '#3f7a42'];
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = layers[i];
        const w = (52 - i * 13) * s;
        const y0 = sy - 24 * s - i * 24 * s;
        ctx.beginPath();
        ctx.moveTo(sx + sway * (i + 1) * 0.3 - w / 2, y0);
        ctx.lineTo(sx + sway * (i + 1) * 0.3, y0 - 34 * s);
        ctx.lineTo(sx + sway * (i + 1) * 0.3 + w / 2, y0);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      const leaf = tree.kind === 'birch' ? '#7fae56' : '#4a7a34';
      ctx.fillStyle = leaf;
      for (const [ox, oy, r] of [[-14, -46, 20], [14, -48, 22], [0, -66, 24], [-6, -34, 16], [10, -32, 15]]) {
        ctx.beginPath();
        ctx.arc(sx + ox * s + sway * 0.4, sy + oy * s, r * s, 0, Math.PI * 2);
        ctx.fill();
      }
      if (tree.kind === 'birch') {
        ctx.fillStyle = '#e8e2d0';
        ctx.fillRect(sx - 4 * s, sy - 26 * s, 8 * s, 30 * s);
        ctx.fillStyle = '#3a3a3a';
        ctx.fillRect(sx - 4 * s, sy - 18 * s, 8 * s, 2);
        ctx.fillRect(sx - 4 * s, sy - 8 * s, 8 * s, 2);
      }
    }
    // Chop marks / health pips.
    if (tree.hp < tree.maxHp) {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('✕'.repeat(tree.maxHp - tree.hp), sx, sy - 84 * s);
    }
  }

  function drawRock(cam, rock) {
    const sx = rock.x - cam.x;
    const sy = rock.y - cam.y;
    if (sx < -60 || sx > VIEW_W + 60 || sy < -60 || sy > VIEW_H + 60) return;
    const s = rock.size;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 8, 24 * s, 8 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = rock.shade > 0.5 ? '#8b9096' : '#7a7f85';
    ctx.beginPath();
    ctx.moveTo(sx - 22 * s, sy + 8);
    ctx.lineTo(sx - 14 * s, sy - 16 * s);
    ctx.lineTo(sx + 8 * s, sy - 20 * s);
    ctx.lineTo(sx + 22 * s, sy + 2);
    ctx.lineTo(sx + 12 * s, sy + 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.moveTo(sx - 12 * s, sy - 14 * s);
    ctx.lineTo(sx + 6 * s, sy - 18 * s);
    ctx.lineTo(sx + 2 * s, sy - 6 * s);
    ctx.closePath();
    ctx.fill();
    if (rock.hp < rock.maxHp) {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('✕'.repeat(rock.maxHp - rock.hp), sx, sy - 26 * s);
    }
  }

  function drawBush(cam, bush, t) {
    const sx = bush.x - cam.x;
    const sy = bush.y - cam.y;
    if (sx < -60 || sx > VIEW_W + 60 || sy < -60 || sy > VIEW_H + 60) return;
    ctx.fillStyle = '#3d6b2f';
    for (const [ox, oy, r] of [[-10, -6, 12], [10, -6, 12], [0, -14, 14]]) {
      ctx.beginPath();
      ctx.arc(sx + ox, sy + oy, r * bush.size, 0, Math.PI * 2);
      ctx.fill();
    }
    if (bush.berries > 0) {
      ctx.fillStyle = '#c94f6d';
      for (let i = 0; i < bush.berries; i++) {
        const a = -0.6 + i * 0.6 + Math.sin(t + bush.x) * 0.05;
        ctx.beginPath();
        ctx.arc(sx + Math.cos(a) * 12, sy - 10 + Math.sin(a) * 8, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawGrassTuft(cam, tuft, t) {
    const sx = tuft.x - cam.x;
    const sy = tuft.y - cam.y;
    if (sx < -20 || sx > VIEW_W + 20 || sy < -20 || sy > VIEW_H + 20) return;
    if (tuft.fiber <= 0) return;
    const sway = Math.sin(t * 1.4 + tuft.sway) * 3;
    ctx.strokeStyle = '#c9b458';
    ctx.lineWidth = 2;
    for (const off of [-6, 0, 6]) {
      ctx.beginPath();
      ctx.moveTo(sx + off, sy);
      ctx.quadraticCurveTo(sx + off + sway, sy - 10, sx + off + sway * 1.6, sy - 16);
      ctx.stroke();
    }
  }

  function drawCampfire(cam, fire, t) {
    const sx = fire.x - cam.x;
    const sy = fire.y - cam.y;
    if (sx < -220 || sx > VIEW_W + 220 || sy < -220 || sy > VIEW_H + 220) return;
    // Stone ring.
    ctx.fillStyle = '#8b9096';
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(sx + Math.cos(a) * 22, sy + Math.sin(a) * 14, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Logs.
    ctx.strokeStyle = '#6b4a2b';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(sx - 14, sy + 4);
    ctx.lineTo(sx + 14, sy - 2);
    ctx.moveTo(sx + 14, sy + 4);
    ctx.lineTo(sx - 14, sy - 2);
    ctx.stroke();
    if (!fire.lit) return;
    // Flames.
    const flick = Math.sin(t * 11 + fire.flicker) * 3;
    const flames = [
      ['#ff9d00', 16 + flick, 26],
      ['#ff6a00', 12 + flick * 0.7, 20],
      ['#ffe66d', 7 + flick * 0.5, 13],
    ];
    for (const [color, w, h] of flames) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(sx - w / 2, sy);
      ctx.quadraticCurveTo(sx - w, sy - h * 0.6, sx + flick * 0.4, sy - h - flick);
      ctx.quadraticCurveTo(sx + w, sy - h * 0.6, sx + w / 2, sy);
      ctx.closePath();
      ctx.fill();
    }
    // Glow.
    const glow = ctx.createRadialGradient(sx, sy - 10, 8, sx, sy - 10, 90);
    glow.addColorStop(0, 'rgba(255,170,60,0.35)');
    glow.addColorStop(1, 'rgba(255,170,60,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 90, sy - 100, 180, 180);
  }

  function drawWall(cam, wall) {
    const sx = wall.x - cam.x;
    const sy = wall.y - cam.y;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(wall.angle);
    ctx.fillStyle = '#8a6238';
    ctx.fillRect(-26, -12, 52, 24);
    ctx.fillStyle = '#6b4a2b';
    for (let i = -2; i <= 2; i++) ctx.fillRect(i * 10 - 1, -12, 2, 24);
    ctx.fillStyle = '#a9713d';
    ctx.fillRect(-26, -12, 52, 5);
    ctx.restore();
  }

  function drawShelter(cam, shelter) {
    const sx = shelter.x - cam.x;
    const sy = shelter.y - cam.y;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 10, 44, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7a5a34';
    ctx.beginPath();
    ctx.moveTo(sx - 34, sy + 8);
    ctx.lineTo(sx, sy - 34);
    ctx.lineTo(sx + 34, sy + 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#4a7a34';
    ctx.beginPath();
    ctx.moveTo(sx - 30, sy + 4);
    ctx.lineTo(sx, sy - 28);
    ctx.lineTo(sx + 30, sy + 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2c1f10';
    ctx.beginPath();
    ctx.moveTo(sx - 12, sy + 8);
    ctx.lineTo(sx, sy - 12);
    ctx.lineTo(sx + 12, sy + 8);
    ctx.closePath();
    ctx.fill();
  }

  function drawTrap(cam, trap) {
    const sx = trap.x - cam.x;
    const sy = trap.y - cam.y;
    ctx.strokeStyle = trap.armed ? '#c9b458' : '#8a8a8a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 18, 9, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sx - 18, sy);
    ctx.lineTo(sx + 18, sy);
    ctx.moveTo(sx, sy - 9);
    ctx.lineTo(sx, sy + 9);
    ctx.stroke();
    if (trap.caught) {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('CAUGHT!', sx, sy - 16);
    }
  }

  function drawRabbit(cam, rabbit, t) {
    const sx = rabbit.x - cam.x;
    const sy = rabbit.y - cam.y;
    if (sx < -40 || sx > VIEW_W + 40 || sy < -40 || sy > VIEW_H + 40) return;
    const hop = Math.sin(t * 6 + rabbit.hopTimer * 8) * 2;
    ctx.fillStyle = '#b9a58c';
    ctx.beginPath();
    ctx.ellipse(sx, sy - 4 + hop, 11, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(sx + 8, sy - 12 + hop, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(sx + 4, sy - 24 + hop, 3, 10);
    ctx.fillRect(sx + 9, sy - 24 + hop, 3, 10);
    ctx.fillStyle = '#2c1f10';
    ctx.beginPath();
    ctx.arc(sx + 10, sy - 13 + hop, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawWolf(cam, wolf, t) {
    const sx = wolf.x - cam.x;
    const sy = wolf.y - cam.y;
    if (sx < -80 || sx > VIEW_W + 80 || sy < -80 || sy > VIEW_H + 80) return;
    const s = wolf.alpha ? 1.5 : 1;
    const run = Math.sin(wolf.walkPhase) * 3;
    const body = wolf.alpha ? '#1c1c22' : '#3a3a44';
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 8 * s, 26 * s, 8 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tail.
    ctx.strokeStyle = body;
    ctx.lineWidth = 6 * s;
    ctx.beginPath();
    ctx.moveTo(sx - 20 * s, sy - 4);
    ctx.quadraticCurveTo(sx - 34 * s, sy - 10 + run, sx - 30 * s, sy + 2);
    ctx.stroke();
    // Body.
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 24 * s, 11 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    // Legs.
    ctx.strokeStyle = body;
    ctx.lineWidth = 4 * s;
    for (const lx of [-14, -6, 8, 15]) {
      ctx.beginPath();
      ctx.moveTo(sx + lx * s, sy + 4);
      ctx.lineTo(sx + lx * s + run * (lx < 0 ? 1 : -1) * 0.4, sy + 14 * s);
      ctx.stroke();
    }
    // Head + ears + snout.
    const dir = wolf.vx >= 0 ? 1 : -1;
    const hx = sx + 24 * s * dir;
    ctx.beginPath();
    ctx.arc(hx, sy - 6, 10 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(hx - 6 * s, sy - 13 * s);
    ctx.lineTo(hx - 2 * s, sy - 22 * s);
    ctx.lineTo(hx + 2 * s, sy - 13 * s);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(hx + 4 * s, sy - 13 * s);
    ctx.lineTo(hx + 8 * s, sy - 22 * s);
    ctx.lineTo(hx + 12 * s, sy - 13 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2a2a30';
    ctx.beginPath();
    ctx.ellipse(hx + 10 * s * dir, sy - 3, 6 * s, 4 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    // Glowing eyes — the thing you see first in the dark.
    ctx.fillStyle = wolf.alpha ? '#ff3b30' : '#ffd94d';
    ctx.beginPath();
    ctx.arc(hx + 2 * s * dir, sy - 8, 2.2 * s, 0, Math.PI * 2);
    ctx.arc(hx + 7 * s * dir, sy - 8, 2.2 * s, 0, Math.PI * 2);
    ctx.fill();
    if (wolf.flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${clamp(wolf.flash * 4, 0, 0.7)})`;
      ctx.beginPath();
      ctx.ellipse(sx, sy, 26 * s, 13 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (wolf.alpha) {
      ctx.fillStyle = '#ff3b30';
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('ALPHA', sx, sy - 34 * s);
    }
    if (wolf.hp < wolf.maxHp) {
      const w = 40 * s;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(sx - w / 2, sy - 30 * s, w, 5);
      ctx.fillStyle = '#e5484d';
      ctx.fillRect(sx - w / 2, sy - 30 * s, w * (wolf.hp / wolf.maxHp), 5);
    }
  }

  function drawPlayer(cam, player, t, hasTorch, hasSpear, swing) {
    const sx = player.x - cam.x;
    const sy = player.y - cam.y;
    const bob = player.moving ? Math.sin(player.walkPhase) * 2 : Math.sin(t * 2) * 0.8;
    const rolling = player.rollTimer > 0;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 14, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(sx, sy + bob * 0.4);
    if (rolling) ctx.rotate(player.rollTimer * 18);
    // Cloak.
    ctx.fillStyle = player.hurtFlash > 0 ? '#ff8a80' : '#7a4a21';
    ctx.beginPath();
    ctx.moveTo(sx * 0 - 11, 12);
    ctx.quadraticCurveTo(-14, -6, -6, -12);
    ctx.lineTo(6, -12);
    ctx.quadraticCurveTo(14, -6, 11, 12);
    ctx.closePath();
    ctx.fill();
    // Hood + face.
    ctx.fillStyle = '#8a5a2b';
    ctx.beginPath();
    ctx.arc(0, -14, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath();
    ctx.arc(Math.cos(player.face) * 3, -14 + Math.sin(player.face) * 2, 5.5, 0, Math.PI * 2);
    ctx.fill();
    // Eyes.
    ctx.fillStyle = '#2c1f10';
    ctx.beginPath();
    ctx.arc(Math.cos(player.face) * 4 - 1.5, -15, 1.2, 0, Math.PI * 2);
    ctx.arc(Math.cos(player.face) * 4 + 1.5, -15, 1.2, 0, Math.PI * 2);
    ctx.fill();
    // Torch in the off hand.
    if (hasTorch) {
      const tx = -14;
      const ty = -4;
      ctx.strokeStyle = '#6b4a2b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(tx, ty + 8);
      ctx.lineTo(tx - 2, ty - 6);
      ctx.stroke();
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.arc(tx - 2, ty - 10, 5 + Math.sin(t * 12) * 1.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe66d';
      ctx.beginPath();
      ctx.arc(tx - 2, ty - 10, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Spear / axe swing.
    if (hasSpear || swing) {
      const ang = player.face + (swing ? Math.sin((1 - player.swingTimer / 0.28) * Math.PI) * -1.2 : 0);
      const gx = Math.cos(ang);
      const gy = Math.sin(ang);
      const bx = gx * 12;
      const by = gy * 12 - 6;
      ctx.strokeStyle = '#8a6238';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(bx - gx * 14, by - gy * 14);
      ctx.lineTo(bx + gx * 20, by + gy * 20);
      ctx.stroke();
      ctx.fillStyle = hasSpear ? '#c8c8c8' : '#9aa0a8';
      ctx.beginPath();
      ctx.moveTo(bx + gx * 20, by + gy * 20);
      ctx.lineTo(bx + gx * 30 - gy * 5, by + gy * 30 + gx * 5);
      ctx.lineTo(bx + gx * 30 + gy * 5, by + gy * 30 - gx * 5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFloaters(cam, floaters) {
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    for (const f of floaters) {
      const sx = f.x - cam.x;
      const sy = f.y - cam.y - f.life * 30;
      ctx.globalAlpha = clamp(f.life, 0, 1);
      ctx.fillStyle = f.color || '#ffe66d';
      ctx.fillText(f.text, sx, sy);
    }
    ctx.globalAlpha = 1;
  }

  function drawNight(cam, timeOfDay, world, player) {
    // Darkness overlay with holes cut where light lives.
    const isNight = timeOfDay >= 0.65 && timeOfDay < 0.95;
    const isDusk = timeOfDay >= 0.55 && timeOfDay < 0.65;
    const isDawn = timeOfDay >= 0.95;
    let alpha = 0;
    if (isNight) alpha = 0.78;
    else if (isDusk) alpha = 0.3 + (timeOfDay - 0.55) * 4.8;
    else if (isDawn) alpha = 0.78 - (timeOfDay - 0.95) * 15.6;
    if (alpha <= 0.01) return;
    lightCtx.clearRect(0, 0, VIEW_W, VIEW_H);
    lightCtx.fillStyle = `rgba(8,10,26,${clamp(alpha, 0, 0.82)})`;
    lightCtx.fillRect(0, 0, VIEW_W, VIEW_H);
    lightCtx.globalCompositeOperation = 'destination-out';
    const px = player.x - cam.x;
    const py = player.y - cam.y;
    // The hunter always carries a little light.
    cutLight(px, py, player.hasTorch ? 190 : 110);
    for (const fire of world.campfires) {
      if (!fire.lit) continue;
      const fx = fire.x - cam.x;
      const fy = fire.y - cam.y;
      cutLight(fx, fy - 8, 200 + Math.sin(fire.flicker * 9) * 14);
    }
    lightCtx.globalCompositeOperation = 'source-over';
    ctx.drawImage(lightCanvas, 0, 0);
  }

  function cutLight(x, y, r) {
    const g = lightCtx.createRadialGradient(x, y, r * 0.15, x, y, r);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.7, 'rgba(0,0,0,0.85)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lightCtx.fillStyle = g;
    lightCtx.beginPath();
    lightCtx.arc(x, y, r, 0, Math.PI * 2);
    lightCtx.fill();
  }

  function drawSkyExtras(cam, timeOfDay, world, t) {
    // Fireflies at night, drifting embers near fires, stars.
    if (timeOfDay >= 0.65 && timeOfDay < 0.95) {
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      for (let i = 0; i < 40; i++) {
        const sx = ((i * 173 + 40) % (VIEW_W + 40)) - 20;
        const sy = ((i * 97 + 30) % 300) + 10;
        ctx.globalAlpha = 0.3 + 0.5 * Math.abs(Math.sin(t * 0.7 + i));
        ctx.fillRect(sx, sy, 2, 2);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#d8f79a';
      for (const f of world.fireflies) {
        const sx = f.x - cam.x + Math.sin(t * 0.9 + f.seed) * 14;
        const sy = f.y - cam.y + Math.cos(t * 0.7 + f.seed) * 10;
        ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 2 + f.seed));
        ctx.beginPath();
        ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // Embers rising from campfires.
    for (const fire of world.campfires) {
      if (!fire.lit) continue;
      for (let i = 0; i < 5; i++) {
        const age = ((t * 0.7 + i * 0.37 + fire.flicker) % 1);
        const ex = fire.x - cam.x + Math.sin(i * 7 + t) * 8 - age * 10;
        const ey = fire.y - cam.y - 14 - age * 46;
        ctx.globalAlpha = 1 - age;
        ctx.fillStyle = age > 0.6 ? '#ff6a00' : '#ffb347';
        ctx.fillRect(ex, ey, 2.5, 2.5);
      }
    }
    ctx.globalAlpha = 1;
  }

  function bar(x, y, w, h, frac, fill, label, text) {
    ctx.fillStyle = 'rgba(10,12,10,0.65)';
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = '#2c2c2c';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 4, y + h - 4);
    if (text) {
      ctx.textAlign = 'right';
      ctx.fillText(text, x + w - 4, y + h - 4);
    }
  }

  function drawHud(game) {
    const player = game.player;
    const inv = game.inventory;
    // Top-left: vitals.
    ctx.fillStyle = 'rgba(10,14,10,0.55)';
    ctx.fillRect(12, 12, 250, 92);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.strokeRect(12.5, 12.5, 250, 92);
    bar(22, 22, 230, 16, player.health / 100, player.health < 30 ? '#e5484d' : '#5cb85c', 'HEALTH', `${Math.ceil(player.health)}`);
    bar(22, 44, 230, 16, player.hunger / 100, player.hunger < 30 ? '#e8a04c' : '#d9a441', 'HUNGER', `${Math.ceil(player.hunger)}`);
    bar(22, 66, 230, 16, player.warmth / 100, player.warmth < 30 ? '#4da3ff' : '#7ec8e3', 'WARMTH', `${Math.ceil(player.warmth)}`);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`NIGHT ${game.night} / 3`, 22, 98);
    ctx.fillText(`SCORE ${game.score}`, 140, 98);

    // Top-right: the day clock — a sun/moon dial.
    const cx = VIEW_W - 66;
    const cy = 56;
    ctx.fillStyle = 'rgba(10,14,10,0.55)';
    ctx.beginPath();
    ctx.arc(cx, cy, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.stroke();
    const frac = game.clockFrac;
    const ang = -Math.PI / 2 + frac * Math.PI * 2;
    const isNight = game.clockFrac >= 0.65 && game.clockFrac < 0.95;
    ctx.fillStyle = isNight ? '#e8e8f0' : '#ffd94d';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(ang) * 32, cy + Math.sin(ang) * 32, isNight ? 9 : 12, 0, Math.PI * 2);
    ctx.fill();
    if (isNight) {
      ctx.fillStyle = 'rgba(10,14,10,0.55)';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(ang) * 32 + 4, cy + Math.sin(ang) * 32 - 2, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(game.phaseLabel.toUpperCase(), cx, cy + 62);
    ctx.fillText(`${game.wolvesAlive} WOLVES`, cx, cy + 78);

    // Bottom: inventory, 8 slots. Kept clear of the hints line below it.
    const slotW = 52;
    const totalW = slotW * 8 + 14;
    const x0 = (VIEW_W - totalW) / 2;
    const y0 = VIEW_H - 84;
    ctx.fillStyle = 'rgba(10,14,10,0.55)';
    ctx.fillRect(x0 - 7, y0 - 7, totalW + 14, slotW + 20);
    for (let i = 0; i < 8; i++) {
      const item = SLOTS[i];
      const sx = x0 + i * slotW;
      ctx.fillStyle = game.selectedSlot === i ? 'rgba(255,214,77,0.35)' : 'rgba(255,255,255,0.08)';
      ctx.fillRect(sx, y0, 48, 48);
      ctx.strokeStyle = game.selectedSlot === i ? '#ffd64d' : 'rgba(255,255,255,0.3)';
      ctx.strokeRect(sx + 0.5, y0 + 0.5, 48, 48);
      const count = inv[item] || 0;
      if (count > 0) {
        ctx.fillStyle = ITEM_INFO[item].color;
        ctx.beginPath();
        ctx.arc(sx + 24, y0 + 20, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 13px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(String(count), sx + 44, y0 + 44);
      }
      ctx.fillStyle = '#ddd';
      ctx.font = '10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(ITEM_INFO[item].name, sx + 24, y0 + 60);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillText(String(i + 1), sx + 8, y0 + 12);
    }

    // Hints line.
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('WASD move · Mouse aim · Click chop / attack · E gather · Q eat · C craft · F campfire · Space dodge · M mute', VIEW_W / 2, VIEW_H - 8);

    // Toast messages. Hidden on the end screens so they never ghost
    // through the results overlay behind the title.
    if (game.phase !== 'won' && game.phase !== 'lost') {
      let ty = 120;
      ctx.textAlign = 'center';
      for (const toast of game.toasts) {
        ctx.globalAlpha = clamp(toast.life, 0, 1);
        ctx.fillStyle = 'rgba(10,14,10,0.7)';
        const w = ctx.measureText(toast.text).width + 24;
        ctx.fillRect(VIEW_W / 2 - w / 2, ty - 16, w, 22);
        ctx.fillStyle = toast.color || '#ffe66d';
        ctx.font = 'bold 13px monospace';
        ctx.fillText(toast.text, VIEW_W / 2, ty);
        ty += 26;
      }
      ctx.globalAlpha = 1;
    }
  }

  function drawTitle(game) {
    ctx.fillStyle = 'rgba(8,10,14,0.82)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#ffb347';
    ctx.font = 'bold 64px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('EMBERFALL', VIEW_W / 2, 180);
    ctx.fillStyle = '#ffe66d';
    ctx.font = '20px monospace';
    ctx.fillText('Survive three nights in the valley. Keep the fire lit.', VIEW_W / 2, 222);
    ctx.fillStyle = '#ddd';
    ctx.font = '15px monospace';
    const lines = [
      'Gather wood, stone, berries and fiber by day.',
      'Craft a campfire, a torch, a spear, walls, a shelter, traps.',
      'Wolves hunt in packs after dark. They fear fire — the Alpha does not.',
      'Eat berries, cook meat at the fire. Stay warm. Stay alive.',
      '',
      'WASD move · Mouse aim · Click chop / attack · E gather',
      'Q eat · C craft · F campfire · Space dodge-roll · Esc pause · M mute',
      '',
      'Click or press Enter to begin',
    ];
    lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 280 + i * 26));
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.font = '12px monospace';
    ctx.fillText('An original game. All art and sound are generated by its own code.', VIEW_W / 2, 620);
  }

  function drawCraftMenu(game) {
    ctx.fillStyle = 'rgba(8,10,14,0.78)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#ffb347';
    ctx.font = 'bold 30px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('CRAFT — what will you make?', VIEW_W / 2, 90);
    ctx.font = '13px monospace';
    ctx.fillStyle = '#ddd';
    ctx.fillText('Click a recipe or press its number key. Esc or C closes.', VIEW_W / 2, 118);
    const x0 = 340;
    let y = 160;
    for (const recipe of game.recipes) {
      const afford = recipe.affordable;
      const h = 62;
      ctx.fillStyle = afford ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.03)';
      ctx.fillRect(x0, y, 600, h);
      ctx.strokeStyle = afford ? '#ffb347' : 'rgba(255,255,255,0.2)';
      ctx.strokeRect(x0 + 0.5, y + 0.5, 600, h);
      ctx.fillStyle = afford ? '#fff' : '#888';
      ctx.font = 'bold 17px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`[${recipe.key}] ${recipe.name}`, x0 + 16, y + 24);
      ctx.font = '13px monospace';
      ctx.fillStyle = afford ? '#ddd' : '#777';
      ctx.fillText(recipe.blurb, x0 + 16, y + 46);
      ctx.textAlign = 'right';
      ctx.fillStyle = afford ? '#ffe66d' : '#888';
      ctx.fillText(recipe.costText, x0 + 584, y + 24);
      ctx.fillStyle = afford ? '#8ae08a' : '#888';
      ctx.fillText(afford ? 'CAN CRAFT' : 'NEED MORE', x0 + 584, y + 46);
      y += h + 10;
    }
    ctx.fillStyle = '#ddd';
    ctx.font = '13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(game.craftHint, VIEW_W / 2, y + 16);
  }

  function drawEnd(game) {
    ctx.fillStyle = 'rgba(8,10,14,0.85)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const won = game.phase === 'won';
    ctx.fillStyle = won ? '#ffd94d' : '#e5484d';
    ctx.font = 'bold 52px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(won ? 'YOU SURVIVED' : 'THE VALLEY CLAIMS YOU', VIEW_W / 2, 170);
    ctx.fillStyle = '#fff';
    ctx.font = '22px monospace';
    ctx.fillText(won ? `Three nights by the fire. Dawn breaks on Emberfall.` : `You fell on night ${game.night}. The wolves eat well tonight.`, VIEW_W / 2, 212);
    ctx.font = 'bold 30px monospace';
    ctx.fillStyle = '#ffe66d';
    ctx.fillText(`SCORE  ${game.score}`, VIEW_W / 2, 280);
    ctx.fillStyle = '#ddd';
    ctx.font = '16px monospace';
    const stats = game.endStats;
    const lines = [
      `Nights survived: ${stats.nights} / 3`,
      `Wood gathered: ${stats.wood}   Stone mined: ${stats.stone}`,
      `Berries picked: ${stats.berries}   Fiber cut: ${stats.fiber}`,
      `Things crafted: ${stats.crafted}   Wolves defeated: ${stats.wolves}`,
      `Rabbits caught: ${stats.rabbits}`,
    ];
    lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 330 + i * 28));
    ctx.fillStyle = '#ffb347';
    ctx.font = '18px monospace';
    ctx.fillText('Press R or click to play again', VIEW_W / 2, 540);
  }

  function drawPause(game) {
    ctx.fillStyle = 'rgba(8,10,14,0.7)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 40px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW_W / 2, 320);
    ctx.font = '16px monospace';
    ctx.fillText('Esc to resume · R to restart the run', VIEW_W / 2, 360);
  }

  return {
    render(game, t) {
      const cam = game.camera;
      const world = game.world;
      groundPattern(cam, game.clockFrac);
      drawPond(cam);
      // Ground-level decor first (flowers), then y-sorted actors.
      for (const f of world.flowers) {
        const sx = f.x - cam.x;
        const sy = f.y - cam.y;
        if (sx < -10 || sx > VIEW_W + 10 || sy < -10 || sy > VIEW_H + 10) continue;
        ctx.fillStyle = f.color;
        ctx.beginPath();
        ctx.arc(sx, sy, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      const drawables = [];
      for (const tree of world.trees) if (tree.hp > 0) drawables.push({ y: tree.y, fn: () => drawTree(cam, tree, t) });
      for (const rock of world.rocks) if (rock.hp > 0) drawables.push({ y: rock.y, fn: () => drawRock(cam, rock) });
      for (const bush of world.bushes) drawables.push({ y: bush.y, fn: () => drawBush(cam, bush, t) });
      for (const tuft of world.grass) drawables.push({ y: tuft.y, fn: () => drawGrassTuft(cam, tuft, t) });
      for (const shelter of world.shelters) drawables.push({ y: shelter.y, fn: () => drawShelter(cam, shelter) });
      for (const wall of world.walls) drawables.push({ y: wall.y, fn: () => drawWall(cam, wall) });
      for (const trap of world.traps) drawables.push({ y: trap.y, fn: () => drawTrap(cam, trap) });
      for (const fire of world.campfires) drawables.push({ y: fire.y, fn: () => drawCampfire(cam, fire, t) });
      for (const rabbit of world.rabbits) drawables.push({ y: rabbit.y, fn: () => drawRabbit(cam, rabbit, t) });
      for (const wolf of game.wolves) drawables.push({ y: wolf.y, fn: () => drawWolf(cam, wolf, t) });
      drawables.push({ y: game.player.y, fn: () => drawPlayer(cam, game.player, t, game.player.hasTorch, game.player.hasSpear, game.player.swingTimer > 0) });
      drawables.sort((a, b) => a.y - b.y);
      for (const d of drawables) d.fn();
      drawFloaters(cam, game.floaters);
      drawSkyExtras(cam, game.clockFrac, world, t);
      drawNight(cam, game.clockFrac, world, game.player);

      // Objective banner at the top centre.
      if (game.phase === 'playing') {
        ctx.fillStyle = 'rgba(10,14,10,0.55)';
        const obj = game.objective;
        ctx.font = 'bold 13px monospace';
        const w = ctx.measureText(obj).width + 24;
        ctx.fillRect(VIEW_W / 2 - w / 2, 14, w, 24);
        ctx.fillStyle = '#ffe66d';
        ctx.textAlign = 'center';
        ctx.fillText(obj, VIEW_W / 2, 31);
      }

      drawHud(game);
      if (game.phase === 'title') drawTitle(game);
      else if (game.phase === 'craft') drawCraftMenu(game);
      else if (game.phase === 'won' || game.phase === 'lost') drawEnd(game);
      else if (game.phase === 'paused') drawPause(game);
    },
  };
}
