// EMBERFALL v3 — crafting recipes and build actions.
// One job: know what each craft costs and what it places or grants.
// Rows (order matters — the playtest clicks them by index):
//  0 Api Unggun   1 Obor   2 Tombak Panjang   3 Dinding Kayu
//  4 Shelter Daun 5 Jebakan Duri (NEW v3)
import { G, addFloater, logEvent } from './state.js';
import { sfx } from './audio.js';

export const RECIPES = [
  { id: 'campfire', name: 'Api Unggun', desc: 'Cahaya + hangat, usir serigala, masak daging', cost: { wood: 5, stone: 3 }, key: 'F' },
  { id: 'torch', name: 'Obor', desc: 'Cahaya bergerak di tangan', cost: { wood: 2, fiber: 1 }, key: '' },
  { id: 'spear', name: 'Tombak Panjang', desc: 'Serang arc 150°, jangkauan 175px. T / klik kanan: LEMPAR!', cost: { wood: 4, stone: 2 }, key: '' },
  { id: 'wall', name: 'Dinding Kayu', desc: 'Penghalang serigala', cost: { wood: 6 }, key: '' },
  { id: 'shelter', name: 'Shelter Daun', desc: 'Istirahat siang: pulihkan 20 HP (tekan E)', cost: { wood: 8, fiber: 6 }, key: '' },
  { id: 'spikeTrap', name: 'Jebakan Duri', desc: 'BARU! Pasang dengan R. Serigala menginjak: -2 HP + terjerat', cost: { wood: 3, fiber: 2 }, key: 'R' },
];

export function canAfford(cost) {
  for (const k in cost) if ((G.inv[k] || 0) < cost[k]) return false;
  return true;
}
export function pay(cost) {
  for (const k in cost) G.inv[k] -= cost[k];
}

function placeCampfire() {
  const p = G.player;
  const x = p.x + Math.cos(p.facing) * 46;
  const y = p.y + Math.sin(p.facing) * 46;
  G.campfires.push({ x, y });
  addFloater(x, y - 20, 'API UNGGUN MENYALA', '#ffb347');
  sfx.fire();
  logEvent('campfire placed');
}

export function craft(index) {
  const r = RECIPES[index];
  if (!r) return false;
  if (!canAfford(r.cost)) { G.lastError = 'Kurang bahan: ' + r.name; return false; }
  pay(r.cost);
  G.lastError = null;
  G.crafted++;
  G.score += 15;
  const p = G.player;
  if (r.id === 'campfire') placeCampfire();
  else if (r.id === 'torch') { G.inv.torch++; p.hasTorch = true; addFloater(p.x, p.y - 30, '+1 OBOR', '#ffd23f'); }
  else if (r.id === 'spear') { G.inv.spear = 2; addFloater(p.x, p.y - 30, 'TOMBAK PANJANG!', '#9be7ff'); }
  else if (r.id === 'wall') {
    const x = p.x + Math.cos(p.facing) * 52;
    const y = p.y + Math.sin(p.facing) * 52;
    G.walls.push({ x, y, angle: p.facing });
    addFloater(x, y - 20, 'DINDING KAYU', '#d9a066');
  } else if (r.id === 'shelter') {
    const x = p.x + Math.cos(p.facing) * 60;
    const y = p.y + Math.sin(p.facing) * 60;
    G.shelters.push({ x, y });
    addFloater(x, y - 20, 'SHELTER DAUN', '#7ddb6a');
  } else if (r.id === 'spikeTrap') {
    G.inv.spikeTrap++;
    addFloater(p.x, p.y - 30, '+1 JEBAKAN DURI (tekan R)', '#ffd23f');
  }
  sfx.craft();
  logEvent('crafted ' + r.id);
  return true;
}

// F key: place a campfire right now if affordable.
export function quickCampfire() {
  const r = RECIPES[0];
  if (!canAfford(r.cost)) { G.lastError = 'Butuh 5 kayu + 3 batu untuk api'; return false; }
  return craft(0);
}

// R key: plant a spike trap at the player's feet.
export function placeSpikeTrap() {
  if (G.inv.spikeTrap <= 0) { G.lastError = 'Tidak ada Jebakan Duri — craft dulu (C, baris 6)'; return false; }
  G.inv.spikeTrap--;
  const p = G.player;
  G.spikeTraps.push({ x: p.x, y: p.y + 8, armed: true });
  addFloater(p.x, p.y - 24, 'JEBAKAN DURI TERPASANG', '#ffd23f');
  sfx.place();
  logEvent('spike trap planted');
  return true;
}
