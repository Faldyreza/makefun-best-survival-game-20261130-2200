// EMBERFALL v3 — canvas rendering: world, light, HUD-in-world, screens.
// One job: draw everything the player sees, in one art style.
import { G, VIEW_W, VIEW_H, WORLD_W, WORLD_H, FIRE_LIGHT, isNight, isDusk, nearestFire } from './state.js';

let canvas, ctx, darkCanvas, darkCtx;

export function initRender(c) {
  canvas = c;
  ctx = c.getContext('2d');
  darkCanvas = document.createElement('canvas');
  darkCanvas.width = VIEW_W; darkCanvas.height = VIEW_H;
  darkCtx = darkCanvas.getContext('2d');
}

function daylight() {
  const f = G.clockFrac;
  if (f < 0.45) return 1; // day
  if (f < 0.6) return 1 - ((f - 0.45) / 0.15) * 0.75; // dusk
  if (f < 0.95) return 0.25; // night
  return 0.25 + ((f - 0.95) / 0.05) * 0.75; // dawn
}

export function render() {
  const p = G.player;
  const camX = Math.max(0, Math.min(WORLD_W - VIEW_W, p.x - VIEW_W / 2));
  const camY = Math.max(0, Math.min(WORLD_H - VIEW_H, p.y - VIEW_H / 2));
  G.camera.x = camX; G.camera.y = camY;
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);

  drawGround(camX, camY);
  drawRiver(camX, camY);
  drawGrassTufts(camX, camY);
  for (const s of G.shelters) drawShelter(s, camX, camY);
  for (const t of G.spikeTraps) drawSpikeTrap(t, camX, camY);
  for (const w of G.walls) drawWall(w, camX, camY);
  for (const b of G.bushes) drawBush(b, camX, camY);
  for (const r of G.rocks) if (r.alive) drawRock(r, camX, camY);
  for (const t of G.trees) if (t.alive) drawTree(t, camX, camY);
  for (const f of G.campfires) drawCampfire(f, camX, camY);
  for (const r of G.rabbits) drawRabbit(r, camX, camY);
  drawLighting(camX, camY);
  // characters AFTER the darkness: the threat stays readable at night
  if (G.thrownSpear) drawThrownSpear(G.thrownSpear, camX, camY);
  for (const w of G.wolves) drawWolf(w, camX, camY);
  drawPlayer(camX, camY);
  drawFloaters(camX, camY);
  drawMinimap();
  if (G.phase === 'title') drawTitle();
  if (G.phase === 'won') drawEnd(true);
  if (G.phase === 'lost') drawEnd(false);
  if (G.paused) drawPaused();
}

function drawGround(camX, camY) {
  ctx.fillStyle = '#3d6b35';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // meadow patches (deterministic pseudo-random from coords)
  for (let gx = 0; gx < WORLD_W; gx += 120) {
    for (let gy = 0; gy < WORLD_H; gy += 120) {
      const h = ((gx * 73856093) ^ (gy * 19349663)) >>> 0;
      if (h % 3 === 0) {
        ctx.fillStyle = h % 6 === 0 ? '#467a3c' : '#355e2e';
        ctx.fillRect(gx - camX, gy - camY, 120, 120);
      }
    }
  }
  // spawn clearing
  ctx.fillStyle = '#4a7d40';
  ctx.beginPath(); ctx.ellipse(1200 - camX, 900 - camY, 150, 120, 0, 0, Math.PI * 2); ctx.fill();
}

function drawRiver(camX, camY) {
  const r = G.river;
  ctx.fillStyle = '#3f7fb8';
  ctx.fillRect(r.x - r.w / 2 - camX, -camY, r.w, WORLD_H);
  ctx.fillStyle = '#5aa3d6';
  const off = (G.timeMs / 40) % 60;
  for (let y = -60; y < WORLD_H; y += 60) {
    ctx.fillRect(r.x - 30 - camX, y + off - camY, 60, 8);
  }
}

function drawGrassTufts(camX, camY) {
  ctx.strokeStyle = '#6fae56';
  ctx.lineWidth = 2;
  for (const g of G.grass) {
    if (g.cut) continue;
    const x = g.x - camX, y = g.y - camY;
    if (x < -20 || x > VIEW_W + 20 || y < -20 || y > VIEW_H + 20) continue;
    ctx.beginPath();
    ctx.moveTo(x - 6, y); ctx.lineTo(x - 8, y - 12 * g.size);
    ctx.moveTo(x, y); ctx.lineTo(x, y - 15 * g.size);
    ctx.moveTo(x + 6, y); ctx.lineTo(x + 8, y - 11 * g.size);
    ctx.stroke();
  }
}

function drawTree(t, camX, camY) {
  const x = t.x - camX, y = t.y - camY;
  if (x < -80 || x > VIEW_W + 80 || y < -120 || y > VIEW_H + 80) return;
  const s = t.size;
  ctx.fillStyle = '#6b4a2b';
  ctx.fillRect(x - 5 * s, y - 14 * s, 10 * s, 16 * s);
  if (t.kind === 'pine') {
    ctx.fillStyle = '#2c5a2a';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(x - (30 - i * 7) * s, y - (10 + i * 18) * s);
      ctx.lineTo(x, y - (46 + i * 18) * s);
      ctx.lineTo(x + (30 - i * 7) * s, y - (10 + i * 18) * s);
      ctx.closePath(); ctx.fill();
    }
  } else {
    ctx.fillStyle = '#3f7a33';
    ctx.beginPath(); ctx.arc(x, y - 34 * s, 26 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4c8a3c';
    ctx.beginPath(); ctx.arc(x - 14 * s, y - 26 * s, 16 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 14 * s, y - 26 * s, 16 * s, 0, Math.PI * 2); ctx.fill();
  }
}

function drawRock(r, camX, camY) {
  const x = r.x - camX, y = r.y - camY;
  if (x < -40 || x > VIEW_W + 40 || y < -40 || y > VIEW_H + 40) return;
  ctx.fillStyle = '#8a9299';
  ctx.beginPath();
  ctx.moveTo(x - 18 * r.size, y + 8); ctx.lineTo(x - 10 * r.size, y - 12 * r.size);
  ctx.lineTo(x + 8 * r.size, y - 14 * r.size); ctx.lineTo(x + 18 * r.size, y + 6);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#aab2b8';
  ctx.beginPath(); ctx.moveTo(x - 10 * r.size, y - 12 * r.size); ctx.lineTo(x + 8 * r.size, y - 14 * r.size); ctx.lineTo(x + 2 * r.size, y - 2); ctx.closePath(); ctx.fill();
}

function drawBush(b, camX, camY) {
  const x = b.x - camX, y = b.y - camY;
  if (x < -40 || x > VIEW_W + 40 || y < -40 || y > VIEW_H + 40) return;
  ctx.fillStyle = '#2f6b2a';
  ctx.beginPath(); ctx.arc(x, y, 20, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3f8a35';
  ctx.beginPath(); ctx.arc(x - 10, y - 6, 12, 0, Math.PI * 2); ctx.fill();
  if (b.berries > 0) {
    ctx.fillStyle = '#ff5c73';
    for (let i = 0; i < b.berries; i++) {
      const a = i * 2.1;
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * 11, y + Math.sin(a) * 8 - 4, 4, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawCampfire(f, camX, camY) {
  const x = f.x - camX, y = f.y - camY;
  ctx.strokeStyle = '#6b4a2b'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(x - 14, y + 8); ctx.lineTo(x + 14, y - 8); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 14, y + 8); ctx.lineTo(x - 14, y - 8); ctx.stroke();
  ctx.fillStyle = '#5a5a5a';
  ctx.beginPath(); ctx.arc(x - 16, y + 10, 5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 16, y + 10, 5, 0, Math.PI * 2); ctx.fill();
  const fl = 1 + Math.sin(G.timeMs / 130) * 0.18 + Math.sin(G.timeMs / 47) * 0.08;
  ctx.fillStyle = '#ff7a1a';
  ctx.beginPath(); ctx.moveTo(x - 13, y + 4); ctx.quadraticCurveTo(x, y - 34 * fl, x + 13, y + 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath(); ctx.moveTo(x - 7, y + 4); ctx.quadraticCurveTo(x, y - 20 * fl, x + 7, y + 4); ctx.closePath(); ctx.fill();
}

function drawWall(w, camX, camY) {
  const x = w.x - camX, y = w.y - camY;
  ctx.save();
  ctx.translate(x, y); ctx.rotate(w.angle + Math.PI / 2);
  ctx.fillStyle = '#8a5a2e';
  ctx.fillRect(-26, -8, 52, 16);
  ctx.fillStyle = '#a9743c';
  ctx.fillRect(-26, -8, 52, 5);
  ctx.strokeStyle = '#5e3d1e'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-8, -8); ctx.lineTo(-8, 8); ctx.moveTo(8, -8); ctx.lineTo(8, 8); ctx.stroke();
  ctx.restore();
}

function drawShelter(s, camX, camY) {
  const x = s.x - camX, y = s.y - camY;
  ctx.fillStyle = '#7a5a34';
  ctx.beginPath(); ctx.moveTo(x - 34, y + 16); ctx.lineTo(x, y - 26); ctx.lineTo(x + 34, y + 16); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#4c8a3c';
  ctx.beginPath(); ctx.moveTo(x - 30, y + 12); ctx.lineTo(x, y - 20); ctx.lineTo(x + 30, y + 12); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3d2c1a';
  ctx.fillRect(x - 26, y + 12, 52, 6);
}

function drawSpikeTrap(t, camX, camY) {
  const x = t.x - camX, y = t.y - camY;
  if (x < -50 || x > VIEW_W + 50 || y < -50 || y > VIEW_H + 50) return;
  // dirt mound so the trap reads at a glance, even shrunk
  ctx.fillStyle = '#5e4630';
  ctx.beginPath(); ctx.ellipse(x, y, 30, 16, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = t.armed ? '#c9a06a' : '#7a6a55';
  for (let i = -2; i <= 2; i++) {
    for (let j = 0; j < 2; j++) {
      const sx = x + i * 11 + (j ? 5 : 0);
      const sy = y - 4 + j * 10;
      ctx.beginPath();
      ctx.moveTo(sx - 5, sy + 6); ctx.lineTo(sx, sy - 14); ctx.lineTo(sx + 5, sy + 6);
      ctx.closePath(); ctx.fill();
    }
  }
  if (t.armed) {
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('JEBAKAN DURI', x, y - 26);
  }
}

function drawRabbit(r, camX, camY) {
  const x = r.x - camX, y = r.y - camY;
  ctx.fillStyle = '#cbb59a';
  ctx.beginPath(); ctx.ellipse(x, y, 9, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x + 6, y - 6, 3, 6, 0.4, 0, Math.PI * 2); ctx.fill();
}

function drawThrownSpear(ts, camX, camY) {
  const x = ts.x - camX, y = ts.y - camY;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ts.stuck ? ts.angle + Math.PI / 2 - 0.5 : Math.atan2(ts.vy, ts.vx));
  ctx.strokeStyle = '#8a5a2e'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(14, 0); ctx.stroke();
  ctx.fillStyle = '#d7dee6';
  ctx.beginPath(); ctx.moveTo(14, -5); ctx.lineTo(26, 0); ctx.lineTo(14, 5); ctx.closePath(); ctx.fill();
  ctx.restore();
  if (ts.stuck) {
    ctx.fillStyle = '#9be7ff';
    ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('TOMBAK — AMBIL (E)', x, y - 24);
  }
}

function drawWolf(w, camX, camY) {
  const x = w.x - camX, y = w.y - camY;
  if (x < -80 || x > VIEW_W + 80 || y < -80 || y > VIEW_H + 80) return;
  const s = w.alpha ? 1.5 : 1;
  const flash = w.flashT > 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(w.angle);
  // light body + dark outline: the threat must read at a glance, even shrunk
  ctx.fillStyle = flash ? '#ffffff' : (w.alpha ? '#8a5555' : '#9aa1a8');
  ctx.strokeStyle = '#2c2f33';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(0, 0, 26 * s, 13 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(24 * s, 0, 11 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(28 * s, -8 * s); ctx.lineTo(34 * s, -14 * s); ctx.lineTo(34 * s, -4 * s); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(28 * s, 8 * s); ctx.lineTo(34 * s, 14 * s); ctx.lineTo(34 * s, 4 * s); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-24 * s, -6 * s); ctx.lineTo(-36 * s, -10 * s); ctx.lineTo(-34 * s, 0); ctx.closePath(); ctx.fill();
  ctx.restore();
  // glowing eyes — the night threat (with a halo so they shine through dark)
  const eyeA = w.angle;
  ctx.save();
  ctx.shadowBlur = 10;
  ctx.shadowColor = w.alpha ? '#ff2e2e' : '#ffe14d';
  ctx.fillStyle = w.alpha ? '#ff2e2e' : '#ffe14d';
  const ex = x + Math.cos(eyeA) * 28 * s, ey = y + Math.sin(eyeA) * 28 * s;
  ctx.beginPath(); ctx.arc(ex + Math.cos(eyeA + 1.2) * 4, ey + Math.sin(eyeA + 1.2) * 4, 3.4 * s, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ex + Math.cos(eyeA - 1.2) * 4, ey + Math.sin(eyeA - 1.2) * 4, 3.4 * s, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (w.alpha) {
    ctx.fillStyle = '#ff5c5c'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('ALPHA', x, y - 30 * s);
  }
  if (w.snareT > 0) {
    ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('TERJERAT!', x, y - 22 * s);
  }
  // HP pips above the wolf
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(x - 14, y - 40, 28, 5);
  ctx.fillStyle = w.alpha ? '#ff5c5c' : '#7ddb6a';
  ctx.fillRect(x - 14, y - 40, 28 * (w.hp / (w.alpha ? 5 : 2)), 5);
}

function drawPlayer(camX, camY) {
  const p = G.player;
  const x = p.x - camX, y = p.y - camY;
  if (p.iframes > 0 && Math.floor(G.timeMs / 90) % 2 === 0) return; // blink while invulnerable
  ctx.save();
  ctx.translate(x, y);
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(0, 12, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
  // body — Ember, the fire-keeper, in an orange cloak
  ctx.fillStyle = '#e86a1c';
  ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffb347';
  ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill();
  // hood point toward facing
  ctx.rotate(p.facing);
  ctx.fillStyle = '#e86a1c';
  ctx.beginPath(); ctx.moveTo(10, -7); ctx.lineTo(24, 0); ctx.lineTo(10, 7); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3a2415';
  ctx.beginPath(); ctx.arc(6, -4, 2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(6, 4, 2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // spear in hand
  if (G.inv.spear >= 1 && !p.spearThrown) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(p.facing);
    ctx.strokeStyle = '#8a5a2e'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-14, 8); ctx.lineTo(30, 8); ctx.stroke();
    ctx.fillStyle = '#d7dee6';
    ctx.beginPath(); ctx.moveTo(30, 3); ctx.lineTo(42, 8); ctx.lineTo(30, 13); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // torch flame
  if (p.hasTorch) {
    const fl = 1 + Math.sin(G.timeMs / 120) * 0.2;
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath(); ctx.arc(x - 16, y - 14, 7 * fl, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.arc(x - 16, y - 14, 3.5 * fl, 0, Math.PI * 2); ctx.fill();
  }
  // melee swing arc (visible for a beat after a thrust)
  if (p.swingT > 0) {
    const a = p.swingAngle;
    const reach = G.inv.spear >= 2 ? 175 : 125;
    ctx.strokeStyle = `rgba(255, 210, 63, ${Math.min(1, p.swingT * 4)})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(x, y, reach * 0.75, a - 1.3, a + 1.3);
    ctx.stroke();
  }
  // roll dust
  if (p.rollT > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, 22, 0, Math.PI * 2); ctx.stroke();
  }
}

function drawFloaters(camX, camY) {
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  for (const f of G.floaters) {
    const age = (f.maxLife || 1.4) - f.life; // rise 20px/s from birth, never drop
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x - camX, f.y - camY - age * 20);
  }
  ctx.globalAlpha = 1;
}

function drawLighting(camX, camY) {
  const dl = daylight();
  if (dl >= 0.98 && !isDusk()) return;
  const darkness = isNight() ? 0.82 : isDusk() ? 0.55 : 0.25;
  darkCtx.clearRect(0, 0, VIEW_W, VIEW_H);
  darkCtx.fillStyle = `rgba(8, 10, 38, ${darkness})`;
  darkCtx.fillRect(0, 0, VIEW_W, VIEW_H);
  darkCtx.globalCompositeOperation = 'destination-out';
  const hole = (x, y, r) => {
    const g = darkCtx.createRadialGradient(x, y, r * 0.15, x, y, r);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    darkCtx.fillStyle = g;
    darkCtx.beginPath(); darkCtx.arc(x, y, r, 0, Math.PI * 2); darkCtx.fill();
  };
  for (const f of G.campfires) {
    const fl = 1 + Math.sin(G.timeMs / 200) * 0.08;
    hole(f.x - camX, f.y - camY, FIRE_LIGHT * 1.3 * fl); // wide pool: the 150px wolf orbit stays lit
  }
  const p = G.player;
  hole(p.x - camX, p.y - camY, p.hasTorch ? 190 : 90);
  darkCtx.globalCompositeOperation = 'source-over';
  ctx.drawImage(darkCanvas, 0, 0);
}

function drawMinimap() {
  const mw = 150, mh = 112;
  const x0 = VIEW_W - mw - 14, y0 = VIEW_H - mh - 14; // bottom-right: never covers the clock box
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x0 - 4, y0 - 4, mw + 8, mh + 8);
  ctx.fillStyle = '#2c4a26';
  ctx.fillRect(x0, y0, mw, mh);
  ctx.fillStyle = '#3f7fb8';
  ctx.fillRect(x0 + (G.river.x - G.river.w / 2) / WORLD_W * mw, y0, G.river.w / WORLD_W * mw, mh);
  for (const f of G.campfires) {
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath(); ctx.arc(x0 + f.x / WORLD_W * mw, y0 + f.y / WORLD_H * mh, 4, 0, Math.PI * 2); ctx.fill();
  }
  for (const w of G.wolves) {
    ctx.fillStyle = w.alpha ? '#ff2e2e' : '#ffe14d';
    ctx.beginPath(); ctx.arc(x0 + w.x / WORLD_W * mw, y0 + w.y / WORLD_H * mh, w.alpha ? 4 : 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#ff8c1a';
  ctx.beginPath(); ctx.arc(x0 + G.player.x / WORLD_W * mw, y0 + G.player.y / WORLD_H * mh, 4, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1;
  ctx.strokeRect(x0, y0, mw, mh);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('PETA', x0, y0 - 6);
}

function panel(x, y, w, h) {
  ctx.fillStyle = 'rgba(10, 14, 10, 0.72)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
}

function drawTitle() {
  ctx.fillStyle = 'rgba(5, 8, 20, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(VIEW_W / 2 - 330, 120, 660, 300);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText('EMBERFALL', VIEW_W / 2, 200);
  ctx.fillStyle = '#fff';
  ctx.font = '20px sans-serif';
  ctx.fillText('Bertahanlah 3 malam di lembah berhutan.', VIEW_W / 2, 246);
  ctx.fillText('Kumpulkan, craft, dan lawan serigala — termasuk ALPHA malam ke-3.', VIEW_W / 2, 276);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('BARU v3: LEMPAR tombak (T / klik kanan) • JEBAKAN DURI (craft lalu R)', VIEW_W / 2, 316);
  ctx.fillStyle = '#cfe8ff';
  ctx.font = '15px sans-serif';
  ctx.fillText('WASD gerak • Klik tebang / serang • E kumpul / masak • Q makan • C craft • F api • Spasi dodge', VIEW_W / 2, 352);
  ctx.fillText('Klik untuk mulai', VIEW_W / 2, 392);
}

function drawEnd(won) {
  ctx.fillStyle = 'rgba(5, 8, 20, 0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(VIEW_W / 2 - 300, 200, 600, 320);
  ctx.textAlign = 'center';
  if (won) {
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 52px sans-serif';
    ctx.fillText('MALAM 3 BERTAHAN!', VIEW_W / 2, 280);
    ctx.fillStyle = '#fff';
    ctx.font = '22px sans-serif';
    ctx.fillText('Ember selamat dari lembah. Api tetap menyala.', VIEW_W / 2, 322);
  } else {
    ctx.fillStyle = '#ff5c5c';
    ctx.font = 'bold 52px sans-serif';
    ctx.fillText('EMBER PADAM...', VIEW_W / 2, 280);
    ctx.fillStyle = '#fff';
    ctx.font = '22px sans-serif';
    ctx.fillText(G.loseCause || 'Lembah menelanmu.', VIEW_W / 2, 322);
  }
  ctx.fillStyle = '#9be7ff';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(`SKOR: ${Math.round(G.score)}`, VIEW_W / 2, 372);
  ctx.fillStyle = '#fff';
  ctx.font = '18px sans-serif';
  ctx.fillText(`Malam: ${G.night}  •  Serigala dibunuh: ${G.kills}  •  Terkumpul: ${G.gathered}  •  Craft: ${G.crafted}`, VIEW_W / 2, 408);
  ctx.fillText(`Lemparan tombak kena: ${G.throwHits}/${G.throws}  •  Jebakan memicu: ${G.trapTriggers}x`, VIEW_W / 2, 436);
  ctx.fillStyle = '#cfe8ff';
  ctx.font = '16px sans-serif';
  ctx.fillText('Tekan R untuk main lagi', VIEW_W / 2, 478);
}

function drawPaused() {
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 36px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('JEDA — tekan Esc untuk lanjut', VIEW_W / 2, VIEW_H / 2);
}
