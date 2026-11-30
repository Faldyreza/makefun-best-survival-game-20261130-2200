// EMBERFALL — tuning, recipes and world constants.
// One place for every number the rest of the game reads.

export const WORLD = {
  width: 2600,
  height: 1800,
  treeCount: 90,
  rockCount: 42,
  bushCount: 34,
  grassCount: 260,
  flowerCount: 70,
  rabbitCount: 7,
  pond: { x: 1950, y: 1250, rx: 260, ry: 150 },
  homeClearing: { x: 1300, y: 900, r: 170 },
};

export const CLOCK = {
  // One full day in seconds of real play.
  cycleSeconds: 150,
  dawnEnd: 0.1,
  dayEnd: 0.55,
  duskEnd: 0.65,
  nightEnd: 0.95,
  nightsToWin: 3,
};

export const PLAYER = {
  radius: 16,
  walkSpeed: 175,
  rollSpeed: 420,
  rollSeconds: 0.28,
  rollCooldown: 0.9,
  maxHealth: 100,
  maxHunger: 100,
  maxWarmth: 100,
  // Hunger drains from full to empty in about four minutes.
  hungerDrainPerSecond: 0.42,
  // Warmth drains on a cold night away from any fire.
  warmthDrainPerSecond: 1.6,
  warmthRegenNearFire: 6,
  healthRegenFed: 0.9,
  healthRegenNearFire: 1.4,
  starveDamagePerSecond: 2.2,
  freezeDamagePerSecond: 3.0,
  chopRange: 74,
  attackRange: 78,
  spearRange: 104,
  gatherHitsTree: 3,
  gatherHitsRock: 3,
  woodPerTree: 3,
  stonePerRock: 3,
  berryPerBush: 2,
  fiberPerGrass: 1,
};

export const WOLF = {
  radius: 15,
  hp: 30,
  alphaHp: 130,
  speed: 118,
  alphaSpeed: 148,
  biteDamage: 8,
  alphaBiteDamage: 14,
  biteCooldown: 1.1,
  // Wolves keep this far from a lit campfire unless they are the Alpha.
  fireFearRadius: 170,
  torchFearRadius: 110,
  // Packs per night: night 1, night 2, night 3 (plus the Alpha).
  packSizes: [2, 3, 4],
  spawnDistance: 560,
};

export const RABBIT = {
  radius: 9,
  hp: 10,
  hopSpeed: 120,
  fleeRadius: 130,
};

// What each craft costs and what it gives. Costs are paid from the inventory.
export const RECIPES = [
  {
    id: 'campfire',
    name: 'Campfire',
    key: '1',
    cost: { wood: 5, stone: 3 },
    place: true,
    blurb: 'Light, warmth, cooking. Wolves keep their distance.',
  },
  {
    id: 'torch',
    name: 'Torch',
    key: '2',
    cost: { wood: 2, fiber: 1 },
    item: 'torch',
    blurb: 'Carried light. Pushes the dark — and wolves — back.',
  },
  {
    id: 'spear',
    name: 'Stone Spear',
    key: '3',
    cost: { wood: 3, stone: 2 },
    item: 'spear',
    blurb: 'Long reach, heavy hits. The only honest answer to teeth.',
  },
  {
    id: 'wall',
    name: 'Wood Wall',
    key: '4',
    cost: { wood: 4 },
    place: true,
    blurb: 'A stout barrier. Wolves cannot pass through it.',
  },
  {
    id: 'shelter',
    name: 'Leaf Shelter',
    key: '5',
    cost: { wood: 8, fiber: 4 },
    place: true,
    blurb: 'Sleep through the night. Wake healed, and hungry.',
  },
  {
    id: 'trap',
    name: 'Snare Trap',
    key: '6',
    cost: { wood: 3, fiber: 2 },
    place: true,
    blurb: 'Catches rabbits — and anything else that steps in.',
  },
];

export const FOOD = {
  berry: { hunger: 18, health: 0, label: 'Wild Berry' },
  cookedMeat: { hunger: 48, health: 12, label: 'Roast Meat' },
};

export const ITEM_INFO = {
  wood: { name: 'Wood', color: '#a9713d' },
  stone: { name: 'Stone', color: '#9aa0a8' },
  berry: { name: 'Berry', color: '#c94f6d' },
  fiber: { name: 'Fiber', color: '#c9b458' },
  meat: { name: 'Raw Meat', color: '#d97b6c' },
  cookedMeat: { name: 'Roast Meat', color: '#e8a04c' },
  torch: { name: 'Torch', color: '#ffb347' },
  spear: { name: 'Stone Spear', color: '#d8d3c3' },
};

export const SCORE = {
  perNight: 100,
  perGather: 2,
  perCraft: 15,
  perWolf: 25,
  perRabbit: 10,
  winBonus: 150,
};
