// Inventory, crafting and building. The player carries up to 8 stacks;
// campfires, walls, shelters and traps are placed in the world.

import { RECIPES, ITEM_INFO } from './config.js';

export const SLOTS = ['wood', 'stone', 'berry', 'fiber', 'meat', 'cookedMeat', 'torch', 'spear'];

export function makeInventory() {
  const inv = {};
  for (const slot of SLOTS) inv[slot] = 0;
  return inv;
}

export function canAfford(inv, cost) {
  for (const [item, n] of Object.entries(cost)) {
    if ((inv[item] || 0) < n) return false;
  }
  return true;
}

export function payCost(inv, cost) {
  for (const [item, n] of Object.entries(cost)) inv[item] -= n;
}

export function addItem(inv, item, n) {
  inv[item] = (inv[item] || 0) + n;
}

export function inventoryCount(inv) {
  let total = 0;
  for (const slot of SLOTS) total += inv[slot] || 0;
  return total;
}

export function recipeById(id) {
  return RECIPES.find((r) => r.id === id);
}

// Try to craft. Returns a result object the game turns into feedback.
export function tryCraft(game, recipeId) {
  const recipe = recipeById(recipeId);
  if (!recipe) return { ok: false, reason: 'No such recipe.' };
  if (!canAfford(game.inventory, recipe.cost)) {
    const missing = Object.entries(recipe.cost)
      .filter(([item, n]) => (game.inventory[item] || 0) < n)
      .map(([item, n]) => `${n - (game.inventory[item] || 0)} more ${ITEM_INFO[item].name}`)
      .join(', ');
    return { ok: false, reason: `Need ${missing}.` };
  }
  payCost(game.inventory, recipe.cost);
  if (recipe.place) {
    return { ok: true, placed: recipe.id };
  }
  addItem(game.inventory, recipe.item, 1);
  if (recipe.item === 'torch') game.player.hasTorch = true;
  if (recipe.item === 'spear') game.player.hasSpear = true;
  return { ok: true, item: recipe.item };
}

// Place a built thing just in front of the player.
export function placeBuild(game, recipeId) {
  const player = game.player;
  const px = player.x + Math.cos(player.face) * 46;
  const py = player.y + Math.sin(player.face) * 46;
  const world = game.world;
  if (recipeId === 'campfire') {
    const fire = { x: px, y: py, lit: true, fuel: 9999, flicker: Math.random() * 10 };
    world.campfires.push(fire);
    return fire;
  }
  if (recipeId === 'wall') {
    const wall = { x: px, y: py, angle: player.face, hp: 60 };
    world.walls.push(wall);
    return wall;
  }
  if (recipeId === 'shelter') {
    const shelter = { x: px, y: py, used: false };
    world.shelters.push(shelter);
    return shelter;
  }
  if (recipeId === 'trap') {
    const trap = { x: px, y: py, armed: true, caught: null };
    world.traps.push(trap);
    return trap;
  }
  return null;
}

// Eat the selected food, or cook raw meat at a lit campfire.
export function tryEat(game) {
  const inv = game.inventory;
  const player = game.player;
  if (inv.cookedMeat > 0) {
    inv.cookedMeat -= 1;
    player.hunger = Math.min(100, player.hunger + 48);
    player.health = Math.min(100, player.health + 12);
    return { ok: true, what: 'Roast Meat (+48 hunger, +12 health)' };
  }
  if (inv.berry > 0) {
    inv.berry -= 1;
    player.hunger = Math.min(100, player.hunger + 18);
    return { ok: true, what: 'Wild Berry (+18 hunger)' };
  }
  return { ok: false, reason: 'Nothing to eat — gather berries first.' };
}

export function tryCook(game) {
  const inv = game.inventory;
  if (inv.meat <= 0) return { ok: false, reason: 'No raw meat to cook.' };
  let nearFire = false;
  for (const fire of game.world.campfires) {
    if (fire.lit && Math.hypot(fire.x - game.player.x, fire.y - game.player.y) < 110) nearFire = true;
  }
  if (!nearFire) return { ok: false, reason: 'Stand by a lit campfire to cook.' };
  inv.meat -= 1;
  addItem(inv, 'cookedMeat', 1);
  return { ok: true, what: 'Roast Meat cooked (+48 hunger when eaten)' };
}
