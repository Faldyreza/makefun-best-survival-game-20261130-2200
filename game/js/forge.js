// EMBERFALL — forge: everything Ember builds with gathered hands.
// Six crafts, each answering a danger: fire for light and warmth, torch
// for carried light, the long spear for reach, walls to hold the pack,
// shelter to sleep a night away, snares to turn a hunter into the hunted.
// Gathering is the price; the night is the reason.
export const RECIPES = [
  { key: '1', icon: '🔥', name: 'Campfire', cost: { wood: 5, stone: 3 },
    desc: 'Light, warmth, cooking — wolves keep their distance.', kind: 'fire' },
  { key: '2', icon: '🕯️', name: 'Torch', cost: { wood: 2, fiber: 1 },
    desc: 'Carried light. Burns 75s. Wolves hold back while it burns.', kind: 'torch' },
  { key: '3', icon: '🗡️', name: 'Long Spear', cost: { wood: 3, stone: 2 },
    desc: 'A 175px arc sweep + lunge. Reaches wolves circling the fire.', kind: 'spear' },
  { key: '4', icon: '🪵', name: 'Wood Wall', cost: { wood: 4 },
    desc: 'A log wall. Wolves steer around it — or chew through it.', kind: 'wall' },
  { key: '5', icon: '⛺', name: 'Leaf Shelter', cost: { wood: 8, fiber: 5 },
    desc: 'Sleep at night (E): wake at dawn healed +25.', kind: 'shelter' },
  { key: '6', icon: '🪤', name: 'Snare Trap', cost: { wood: 3, fiber: 2 },
    desc: 'Catches a circling wolf or a hare. Collect with E.', kind: 'trap' },
];

const COST_NAME = { wood: 'Wood', stone: 'Stone', fiber: 'Fiber' };

export function canAfford(G, r) {
  return Object.entries(r.cost).every(([k, v]) => G.inv[k] >= v);
}

export function costText(r) {
  return Object.entries(r.cost).map(([k, v]) => `${v} ${COST_NAME[k]}`).join(' + ');
}

export function craft(G, index) {
  const r = RECIPES[index];
  if (!r) return false;
  if (r.kind === 'spear' && G.inv.spear >= 2) { G.hud.toast('You already carry the long spear.'); return false; }
  if (!canAfford(G, r)) { G.hud.toast(`Not enough: ${costText(r)}`); G.sfx.deny(); return false; }
  for (const [k, v] of Object.entries(r.cost)) G.inv[k] -= v;
  const p = G.player;
  const fx = p.x + Math.cos(p.face) * 52, fy = p.y + Math.sin(p.face) * 52;
  if (r.kind === 'fire') {
    G.structures.fires.push({ x: fx, y: fy, fuel: 999 });
    G.floats.push({ x: fx, y: fy - 30, txt: 'Campfire lit!', color: '#ffb347', t: 0 });
  } else if (r.kind === 'torch') {
    G.inv.torch += 1;
  } else if (r.kind === 'spear') {
    G.inv.spear = 2;
    G.floats.push({ x: p.x, y: p.y - 30, txt: 'Long Spear!', color: '#ffe9a8', t: 0 });
  } else if (r.kind === 'wall') {
    G.structures.walls.push({ x: fx, y: fy, hp: 3 });
  } else if (r.kind === 'shelter') {
    G.structures.shelters.push({ x: fx, y: fy, usedTonight: false });
  } else if (r.kind === 'trap') {
    G.structures.traps.push({ x: fx, y: fy, caught: false });
  }
  G.craftedN += 1; G.score += 25;
  G.hud.toast(`${r.icon} Crafted: ${r.name}`);
  G.sfx.craft();
  return true;
}

// F: the quick campfire, the same price as the menu row.
export function placeCampfire(G) {
  return craft(G, 0);
}
