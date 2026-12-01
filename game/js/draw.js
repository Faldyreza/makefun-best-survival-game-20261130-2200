// EMBERFALL — draw: everything the eye sees.
// One canvas, painted by hand: a sky that runs the whole day, a
// pre-painted valley floor, vector trees and wolves, campfire glow cut
// out of the night with light, and the spear's arc flashing white.
// No images, no fonts from the network — the world is code.
import { WORLD_W, WORLD_H } from './terrain.js';
import { FIRE_LIGHT } from './hunter.js';

const SKY_KEYS = [
  { f: 0.00, top: '#e8915a', bot: '#f2c98a', dark: 0.18 },
  { f: 0.12, top: '#7ec8e8', bot: '#cfeef7', dark: 0.0 },
  { f: 0.45, top: '#8fb8d8', bot: '#d8e8ee', dark: 0.0 },
  { f: 0.58, top: '#e8703a', bot: '#f2a35e', dark: 0.22 },
  { f: 0.68, top: '#1a2440', bot: '#3a2a4a', dark: 0.55 },
  { f: 0.90, top: '#070d1d', bot: '#14213c', dark: 0.62 },
  { f: 0.97, top: '#2c2140', bot: '#7a4a52', dark: 0.4 },
  { f: 1.00, top: '#e8915a', bot: '#f2c98a', dark: 0.18 },
];

function skyAt(frac) {
  let a = SKY_KEYS[0], b = SKY_KEYS[SKY_KEYS.length - 1];
  for (let i = 0; i < SKY_KEYS.length - 1; i++) {
    if (frac >= SKY_KEYS[i].f && frac <= SKY_KEYS[i + 1].f) { a = SKY_KEYS[i]; b = SKY_KEYS[i + 1]; break; }
  }
  const t = (frac - a.f) / Math.max(0.0001, b.f - a.f);
  const mix = (c1, c2) => {
    const p = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    const u = p(c1), v = p(c2);
    return `rgb(${u.map((x, i) => Math.round(x + (v[i] - x) * t)).join(',')})`;
  };
  return { top: mix(a.top, b.top), bot: mix(a.bot, b.bot), dark: a.dark + (b.dark - a.dark) * t };
}

function makeLightCanvas() {
  const c = document.createElement('canvas');
  c.width = 1280; c.height = 720;
  return c;
}

export function render(G) {
  const ctx = G.ctx;
  const W = 1280, H = 720;
  const cam = G.cam;
  const sky = skyAt(G.frac);
  const t = G.timeMs / 1000;

  // --- sky ---
  const sg = ctx.createLinearGradient(0, 0, 0, H);
  sg.addColorStop(0, sky.top); sg.addColorStop(1, sky.bot);
  ctx.fillStyle = sg; ctx.fillRect(0, 0, W, H);
  // Sun by day, moon by night, on one arc across the sky.
  if (G.frac < 0.62) {
    const sp = G.frac / 0.62;
    const sx = 120 + sp * 1040, sy = 300 - Math.sin(sp * Math.PI) * 230;
    ctx.fillStyle = '#ffd94a';
    ctx.beginPath(); ctx.arc(sx, sy, 30, 0, 6.29); ctx.fill();
    ctx.fillStyle = 'rgba(255,217,74,0.25)';
    ctx.beginPath(); ctx.arc(sx, sy, 46 + Math.sin(t) * 3, 0, 6.29); ctx.fill();
  } else {
    const mp = (G.frac - 0.62) / 0.38;
    const mx = 1160 - mp * 1040, my = 260 - Math.sin(mp * Math.PI) * 180;
    ctx.fillStyle = '#e8ecdf';
    ctx.beginPath(); ctx.arc(mx, my, 24, 0, 6.29); ctx.fill();
    ctx.fillStyle = 'rgba(200,210,190,0.5)';
    ctx.beginPath(); ctx.arc(mx - 8, my - 5, 5, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(mx + 7, my + 8, 4, 0, 6.29); ctx.fill();
  }
  // Stars fade in with the dark.
  if (sky.dark > 0.2) {
    for (const s of G.stars) {
      ctx.globalAlpha = sky.dark * (0.5 + 0.5 * Math.sin(t * 2 + s.tw));
      ctx.fillStyle = '#fff';
      ctx.fillRect(s.x, s.y, s.r, s.r);
    }
    ctx.globalAlpha = 1;
  }
  // Clouds drift.
  ctx.fillStyle = sky.dark > 0.3 ? 'rgba(10,14,30,0.5)' : 'rgba(255,255,255,0.55)';
  for (let i = 0; i < 5; i++) {
    const cx = ((i * 317 + t * 9) % 1500) - 110;
    const cy = 46 + i * 34;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 74, 16, 0, 0, 6.29);
    ctx.ellipse(cx + 44, cy + 6, 52, 13, 0, 0, 6.29);
    ctx.fill();
  }

  // --- ground ---
  ctx.drawImage(G.ground, -cam.x, -cam.y);

  const sx = (wx) => wx - cam.x, sy = (wy) => wy - cam.y;
  const inView = (x, y, m = 80) => x > -m && x < W + m && y > -m && y < H + m;

  // --- world things, painter-sorted by y ---
  const drawables = [];
  for (const tr of G.nodes.trees) drawables.push({ y: tr.y, f: () => drawTree(ctx, sx(tr.x), sy(tr.y), tr, t) });
  for (const r of G.nodes.rocks) drawables.push({ y: r.y, f: () => drawRock(ctx, sx(r.x), sy(r.y), r) });
  for (const b of G.nodes.bushes) drawables.push({ y: b.y, f: () => drawBush(ctx, sx(b.x), sy(b.y), b) });
  for (const g of G.nodes.grass) drawables.push({ y: g.y, f: () => drawGrass(ctx, sx(g.x), sy(g.y), g) });
  for (const m of G.nodes.shrooms) drawables.push({ y: m.y, f: () => drawShroom(ctx, sx(m.x), sy(m.y), m) });
  for (const fl of G.nodes.flowers) drawables.push({ y: fl.y, f: () => drawFlower(ctx, sx(fl.x), sy(fl.y), fl) });
  for (const wl of G.structures.walls) drawables.push({ y: wl.y, f: () => drawWall(ctx, sx(wl.x), sy(wl.y), wl) });
  for (const s of G.structures.shelters) drawables.push({ y: s.y, f: () => drawShelter(ctx, sx(s.x), sy(s.y)) });
  for (const tp of G.structures.traps) drawables.push({ y: tp.y, f: () => drawTrap(ctx, sx(tp.x), sy(tp.y), tp) });
  for (const f of G.structures.fires) drawables.push({ y: f.y, f: () => drawFire(ctx, sx(f.x), sy(f.y), t, G) });
  for (const d of G.drops) drawables.push({ y: d.y, f: () => drawDrop(ctx, sx(d.x), sy(d.y), t) });
  for (const w of G.wolves) drawables.push({ y: w.y, f: () => drawWolf(ctx, sx(w.x), sy(w.y), w, t, sky.dark) });
  drawables.push({ y: G.player.y, f: () => drawPlayer(ctx, sx(G.player.x), sy(G.player.y), G, t) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.f();

  // --- spear swing arc ---
  for (const sw of G.swings) {
    const a = sw.t / 0.18;
    ctx.strokeStyle = `rgba(255,240,200,${0.75 * a})`;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(sx(G.player.x), sy(G.player.y), sw.reach * 0.8, sw.angle - sw.arc / 2, sw.angle + sw.arc / 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255,179,71,${0.5 * a})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx(G.player.x), sy(G.player.y), sw.reach, sw.angle - sw.arc / 2, sw.angle + sw.arc / 2);
    ctx.stroke();
  }

  // --- particles ---
  for (const p of G.parts) {
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.fillRect(sx(p.x) - p.size / 2, sy(p.y) - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;

  // --- floating texts ---
  ctx.textAlign = 'center'; ctx.font = 'bold 15px Trebuchet MS, sans-serif';
  for (const f of G.floats) {
    ctx.globalAlpha = Math.max(0, 1 - f.t / 1.1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.txt, sx(f.x), sy(f.y - f.t * 34));
  }
  ctx.globalAlpha = 1;

  // --- night darkness, cut open by firelight ---
  if (sky.dark > 0.03) {
    if (!G.lightCanvas) G.lightCanvas = makeLightCanvas();
    const lc = G.lightCanvas.getContext('2d');
    lc.clearRect(0, 0, W, H);
    lc.globalCompositeOperation = 'source-over';
    lc.fillStyle = `rgba(3,5,16,${sky.dark})`;
    lc.fillRect(0, 0, W, H);
    lc.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r) => {
      const g = lc.createRadialGradient(x, y, 8, x, y, r);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lc.fillStyle = g;
      lc.beginPath(); lc.arc(x, y, r, 0, 6.29); lc.fill();
    };
    for (const f of G.structures.fires) hole(sx(f.x), sy(f.y), FIRE_LIGHT + 34);
    if (G.player.torchLit) hole(sx(G.player.x), sy(G.player.y), 112);
    hole(sx(G.player.x), sy(G.player.y), 62);
    ctx.drawImage(G.lightCanvas, 0, 0);
    // Warm glow pooled around each fire.
    ctx.globalCompositeOperation = 'lighter';
    for (const f of G.structures.fires) {
      const g = ctx.createRadialGradient(sx(f.x), sy(f.y), 6, sx(f.x), sy(f.y), FIRE_LIGHT + 60);
      g.addColorStop(0, 'rgba(255,140,30,0.30)');
      g.addColorStop(1, 'rgba(255,140,30,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(sx(f.x), sy(f.y), FIRE_LIGHT + 60, 0, 6.29); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // --- fireflies at night ---
  if (sky.dark > 0.3) {
    for (const ff of G.fireflies) {
      const fx = sx(ff.x + Math.sin(t * 0.7 + ff.ph) * 18);
      const fy = sy(ff.y + Math.cos(t * 0.5 + ff.ph) * 12);
      if (!inView(fx, fy, 10)) continue;
      ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.4 + ff.ph));
      ctx.fillStyle = '#d8f28a';
      ctx.beginPath(); ctx.arc(fx, fy, 2.4, 0, 6.29); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // --- rain on night two: cold, and the fire matters more ---
  if (G.weather.rain) {
    ctx.strokeStyle = 'rgba(180,200,230,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 70; i++) {
      const rx = (i * 173 + t * 60) % 1340 - 30;
      const ry = (i * 97 + t * 820) % 780 - 30;
      ctx.moveTo(rx, ry); ctx.lineTo(rx - 5, ry + 16);
    }
    ctx.stroke();
  }

  // --- vignette ---
  const vg = ctx.createRadialGradient(640, 360, 300, 640, 360, 760);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.34)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
}

function drawTree(ctx, x, y, tr, t) {
  const sway = Math.sin(t * 0.9 + tr.sway) * 3;
  ctx.fillStyle = '#5a3d22';
  ctx.fillRect(x - 4, y - 6, 8, 22);
  const layers = [['#2c4a22', 34, -58], ['#37592a', 28, -40], ['#41682f', 20, -24]];
  for (const [c, w, dy] of layers) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(x - w / 2 + sway * 0.4, y + dy + 14);
    ctx.lineTo(x + sway, y + dy - 16);
    ctx.lineTo(x + w / 2 + sway * 0.4, y + dy + 14);
    ctx.closePath(); ctx.fill();
  }
  if (tr.hp < tr.max) {
    ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 12px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('✕'.repeat(tr.max - tr.hp), x, y - 78);
  }
}

function drawRock(ctx, x, y, r) {
  ctx.fillStyle = r.shade > 0.5 ? '#8d8d94' : '#75757c';
  ctx.beginPath();
  ctx.moveTo(x - 20, y + 8); ctx.lineTo(x - 14, y - 14); ctx.lineTo(x + 4, y - 20);
  ctx.lineTo(x + 20, y - 8); ctx.lineTo(x + 16, y + 10); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath(); ctx.moveTo(x - 14, y - 14); ctx.lineTo(x + 4, y - 20); ctx.lineTo(x + 10, y - 6); ctx.closePath(); ctx.fill();
  if (r.hp < r.max) {
    ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 12px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('✕'.repeat(r.max - r.hp), x, y - 28);
  }
}

function drawBush(ctx, x, y, b) {
  ctx.fillStyle = '#2e5a26';
  ctx.beginPath(); ctx.arc(x - 10, y, 13, 0, 6.29); ctx.arc(x + 10, y, 13, 0, 6.29); ctx.arc(x, y - 9, 14, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#3f7a33';
  ctx.beginPath(); ctx.arc(x - 6, y - 4, 8, 0, 6.29); ctx.arc(x + 8, y - 6, 7, 0, 6.29); ctx.fill();
  if (b.berries > 0) {
    ctx.fillStyle = '#e58bb1';
    for (let i = 0; i < b.berries; i++) {
      ctx.beginPath(); ctx.arc(x - 10 + i * 10, y - 2 - (i % 2) * 7, 3.4, 0, 6.29); ctx.fill();
    }
  }
}

function drawGrass(ctx, x, y, g) {
  if (g.cut) return;
  ctx.strokeStyle = '#7ba24a'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 8, y); ctx.lineTo(x - 10, y - 14);
  ctx.moveTo(x, y); ctx.lineTo(x - 1, y - 18);
  ctx.moveTo(x + 8, y); ctx.lineTo(x + 10, y - 13);
  ctx.stroke();
}

function drawShroom(ctx, x, y, m) {
  ctx.fillStyle = '#e8ddc0'; ctx.fillRect(x - 2, y - 8, 4, 9);
  ctx.fillStyle = m.cap;
  ctx.beginPath(); ctx.arc(x, y - 8, 8, Math.PI, 0); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(x - 4, y - 13, 2, 2); ctx.fillRect(x + 2, y - 11, 2, 2);
}

function drawFlower(ctx, x, y, fl) {
  ctx.strokeStyle = '#4a7a35'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 10); ctx.stroke();
  ctx.fillStyle = fl.hue;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath(); ctx.arc(x + Math.cos(a) * 4, y - 12 + Math.sin(a) * 4, 3, 0, 6.29); ctx.fill();
  }
  ctx.fillStyle = '#ffd94a';
  ctx.beginPath(); ctx.arc(x, y - 12, 2.6, 0, 6.29); ctx.fill();
}

function drawWall(ctx, x, y, wl) {
  ctx.fillStyle = '#6a4a26';
  ctx.fillRect(x - 26, y - 16, 52, 9);
  ctx.fillStyle = '#7d5a30';
  ctx.fillRect(x - 26, y - 26, 52, 9);
  ctx.fillStyle = '#54371c';
  ctx.fillRect(x - 28, y - 28, 5, 40); ctx.fillRect(x + 23, y - 28, 5, 40);
  if (wl.hp < 3) {
    ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 11px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('♥'.repeat(wl.hp), x, y - 34);
  }
}

function drawShelter(ctx, x, y) {
  ctx.fillStyle = '#4a5a28';
  ctx.beginPath();
  ctx.moveTo(x - 34, y + 6); ctx.lineTo(x, y - 34); ctx.lineTo(x + 34, y + 6);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5d7032';
  ctx.beginPath();
  ctx.moveTo(x - 24, y + 6); ctx.lineTo(x, y - 24); ctx.lineTo(x + 24, y + 6);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2c1c0e';
  ctx.beginPath(); ctx.arc(x, y - 2, 9, 0, 6.29); ctx.fill();
}

function drawTrap(ctx, x, y, tp) {
  ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, 13, 0, 6.29); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - 13, y); ctx.lineTo(x + 13, y); ctx.moveTo(x, y - 13); ctx.lineTo(x, y + 13); ctx.stroke();
  if (tp.caught) {
    ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 13px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('CAUGHT!', x, y - 20);
  }
}

function drawFire(ctx, x, y, t, G) {
  ctx.fillStyle = '#7a7a80';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath(); ctx.arc(x + Math.cos(a) * 20, y + Math.sin(a) * 12, 5, 0, 6.29); ctx.fill();
  }
  ctx.strokeStyle = '#5a3d22'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x - 12, y + 4); ctx.lineTo(x + 12, y - 2); ctx.moveTo(x - 12, y - 2); ctx.lineTo(x + 12, y + 4); ctx.stroke();
  const fl = 1 + Math.sin(t * 11 + x) * 0.14 + Math.sin(t * 23) * 0.07;
  const flame = (c, w, h, dy) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y - dy);
    ctx.quadraticCurveTo(x - w / 3, y - dy - h * 0.7, x, y - dy - h * fl);
    ctx.quadraticCurveTo(x + w / 3, y - dy - h * 0.7, x + w / 2, y - dy);
    ctx.closePath(); ctx.fill();
  };
  flame('#e83c12', 26, 30, 2);
  flame('#ff8c1a', 19, 24, 2);
  flame('#ffd94a', 11, 17, 2);
  if (Math.random() < 0.25) {
    G.parts.push({ x: x + (Math.random() - 0.5) * 16, y: y - 8, vx: (Math.random() - 0.5) * 14, vy: -50 - Math.random() * 50, life: 0.9, max: 0.9, size: 2.5, color: '#ffb347', grav: -30 });
  }
}

function drawDrop(ctx, x, y, t) {
  ctx.fillStyle = '#c94f43';
  ctx.beginPath(); ctx.ellipse(x, y + Math.sin(t * 3) * 2, 9, 6, 0.5, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#e8b25a';
  ctx.beginPath(); ctx.arc(x + 7, y - 3, 2.4, 0, 6.29); ctx.fill();
}

function drawWolf(ctx, x, y, w, t, dark) {
  const s = w.alpha ? 1.35 : 1;
  const run = w.mode === 'lunge' || w.mode === 'stalk' ? Math.sin(t * 16) * 3 : 0;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(x, y + 12 * s, 20 * s, 6 * s, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = w.alpha ? '#4a4a52' : '#6a6f78';
  // tail
  ctx.strokeStyle = w.alpha ? '#4a4a52' : '#6a6f78'; ctx.lineWidth = 5 * s;
  ctx.beginPath(); ctx.moveTo(x - 20 * s, y - 2); ctx.lineTo(x - 30 * s, y - 10 + run); ctx.stroke();
  // body
  ctx.beginPath(); ctx.ellipse(x, y, 22 * s, 11 * s, 0, 0, 6.29); ctx.fill();
  // legs
  ctx.strokeStyle = '#54555e'; ctx.lineWidth = 4 * s;
  ctx.beginPath();
  ctx.moveTo(x - 12 * s, y + 6); ctx.lineTo(x - 12 * s, y + 14 + run);
  ctx.moveTo(x + 12 * s, y + 6); ctx.lineTo(x + 12 * s, y + 14 - run);
  ctx.stroke();
  // head + ears
  const hx = x + 24 * s;
  ctx.fillStyle = w.alpha ? '#4a4a52' : '#6a6f78';
  ctx.beginPath(); ctx.arc(hx, y - 6, 9 * s, 0, 6.29); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(hx - 6 * s, y - 12 * s); ctx.lineTo(hx - 3 * s, y - 20 * s); ctx.lineTo(hx + 1 * s, y - 12 * s);
  ctx.moveTo(hx + 2 * s, y - 13 * s); ctx.lineTo(hx + 6 * s, y - 20 * s); ctx.lineTo(hx + 8 * s, y - 11 * s);
  ctx.fill();
  // snout
  ctx.fillStyle = '#54555e';
  ctx.beginPath(); ctx.ellipse(hx + 8 * s, y - 4, 6 * s, 4 * s, 0, 0, 6.29); ctx.fill();
  // eyes: they glow in the dark — the first thing you see at night
  ctx.fillStyle = w.alpha ? '#ff3b2e' : (dark > 0.3 ? '#ffd94a' : '#2c2414');
  ctx.beginPath(); ctx.arc(hx + 3 * s, y - 9, 2.2 * s, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(hx + 8 * s, y - 9, 2.2 * s, 0, 6.29); ctx.fill();
  if (dark > 0.3) {
    ctx.fillStyle = w.alpha ? 'rgba(255,59,46,0.35)' : 'rgba(255,217,74,0.3)';
    ctx.beginPath(); ctx.arc(hx + 3 * s, y - 9, 5 * s, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(hx + 8 * s, y - 9, 5 * s, 0, 6.29); ctx.fill();
  }
  if (w.hp < w.max) {
    ctx.fillStyle = '#ff6a5c'; ctx.font = 'bold 11px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('♥'.repeat(w.hp), x, y - 26 * s);
  }
}

function drawPlayer(ctx, x, y, G, t) {
  const p = G.player;
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(x, y + 14, 16, 5, 0, 0, 6.29); ctx.fill();
  const rolling = p.rollT > 0;
  ctx.save();
  ctx.translate(x, y);
  if (rolling) ctx.rotate(t * 22);
  // cloak
  ctx.fillStyle = '#d86a20';
  ctx.beginPath();
  ctx.moveTo(-13, 12); ctx.lineTo(-9, -8); ctx.lineTo(0, -14); ctx.lineTo(9, -8); ctx.lineTo(13, 12);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#b95418';
  ctx.beginPath(); ctx.moveTo(-13, 12); ctx.lineTo(13, 12); ctx.lineTo(10, 4); ctx.lineTo(-10, 4); ctx.closePath(); ctx.fill();
  // hood + face
  ctx.fillStyle = '#e87f2e';
  ctx.beginPath(); ctx.arc(0, -12, 9, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#2c1c0e';
  ctx.beginPath(); ctx.arc(2, -12, 5.5, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath(); ctx.arc(4, -13, 1.6, 0, 6.29); ctx.fill();
  if (!rolling) {
    // spear along the aim
    const sp = G.inv.spear;
    const len = sp === 2 ? 46 : sp === 1 ? 36 : 0;
    if (len > 0) {
      const a = p.face;
      const hx = Math.cos(a) * 10, hy = Math.sin(a) * 10;
      ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(hx - Math.cos(a) * len * 0.4, hy - Math.sin(a) * len * 0.4);
      ctx.lineTo(hx + Math.cos(a) * len, hy + Math.sin(a) * len); ctx.stroke();
      ctx.fillStyle = '#d8d8d8';
      ctx.beginPath();
      ctx.moveTo(hx + Math.cos(a) * (len + 10), hy + Math.sin(a) * (len + 10));
      ctx.lineTo(hx + Math.cos(a + 0.45) * len, hy + Math.sin(a + 0.45) * len);
      ctx.lineTo(hx + Math.cos(a - 0.45) * len, hy + Math.sin(a - 0.45) * len);
      ctx.closePath(); ctx.fill();
    }
    // torch flame in the off hand
    if (p.torchLit) {
      const tx = -Math.cos(p.face) * 12, ty = -Math.sin(p.face) * 12;
      ctx.fillStyle = '#ffd94a';
      ctx.beginPath(); ctx.arc(tx, ty - 8, 5 + Math.sin(t * 13) * 1.2, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#ff8c1a';
      ctx.beginPath(); ctx.arc(tx, ty - 7, 3, 0, 6.29); ctx.fill();
    }
  }
  ctx.restore();
  if (p.invuln > 0 && Math.floor(t * 12) % 2 === 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, 20, 0, 6.29); ctx.stroke();
  }
}
