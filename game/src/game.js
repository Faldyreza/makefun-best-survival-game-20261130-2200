// EMBERFALL — the game loop: clock, survival meters, combat,
// gathering, crafting, wolves, traps, sleep, win and loss.

import { CLOCK, PLAYER, WOLF, RABBIT, WORLD, SCORE, RECIPES, ITEM_INFO } from './config.js';
import { makeWorld, nearestNode, insidePond } from './world.js';
import { makePlayer, makeWolf, makeRabbit, stepPlayer, stepWolf, stepRabbit, nearestFireDistance } from './entities.js';
import { makeInventory, addItem, tryCraft, placeBuild, tryEat, tryCook, recipeById, canAfford } from './crafting.js';
import { makeRenderer } from './render.js';
import { makeInput } from './input.js';
import { makeAudio } from './audio.js';
import { makeRng, dist, clamp } from './random.js';

const VIEW_W = 1280;
const VIEW_H = 720;

export function createGame(canvas) {
  const input = makeInput(canvas);
  const renderer = makeRenderer(canvas);
  const audio = makeAudio();
  const rng = makeRng((Date.now() % 2147483647) || 7);

  const game = {
    phase: 'title',
    time: 0,
    timeScale: 1,
    clockSeconds: CLOCK.cycleSeconds * 0.12,
    clockFrac: 0.12,
    night: 1,
    prevFrac: 0.12,
    spawnedNight: 0,
    score: 0,
    wolves: [],
    wolvesAlive: 0,
    world: null,
    player: null,
    inventory: null,
    selectedSlot: 0,
    camera: { x: 0, y: 0 },
    floaters: [],
    toasts: [],
    recipes: [],
    craftHint: '',
    objective: 'Gather by day. Survive the night.',
    endStats: null,
    stats: { wood: 0, stone: 0, berries: 0, fiber: 0, crafted: 0, wolves: 0, rabbits: 0 },
    pausedFrom: null,
  };

  function resetRun() {
    game.world = makeWorld((Date.now() % 2147483647) || 7);
    game.player = makePlayer(WORLD.homeClearing.x, WORLD.homeClearing.y);
    game.inventory = makeInventory();
    game.clockSeconds = CLOCK.cycleSeconds * 0.12;
    game.clockFrac = 0.12;
    game.prevFrac = 0.12;
    game.night = 1;
    game.spawnedNight = 0;
    game.score = 0;
    game.wolves = [];
    game.wolvesAlive = 0;
    game.floaters = [];
    game.toasts = [];
    game.selectedSlot = 0;
    game.endStats = null;
    game.stats = { wood: 0, stone: 0, berries: 0, fiber: 0, crafted: 0, wolves: 0, rabbits: 0 };
    game.objective = 'Day 1 — gather wood, stone, berries and fiber.';
    // A few starter fireflies so the night is never empty.
    for (let i = 0; i < 26; i++) {
      game.world.fireflies.push({
        x: rng.range(100, WORLD.width - 100),
        y: rng.range(100, WORLD.height - 100),
        seed: rng.range(0, 10),
      });
    }
    refreshRecipes();
    updateCamera(true);
  }

  function refreshRecipes() {
    game.recipes = RECIPES.map((r) => {
      const costText = Object.entries(r.cost)
        .map(([item, n]) => `${n} ${ITEM_INFO[item].name}`)
        .join(' + ');
      return { ...r, costText, affordable: canAfford(game.inventory, r.cost) };
    });
  }

  function toast(text, color) {
    game.toasts.push({ text, color: color || '#ffe66d', life: 3.2 });
    if (game.toasts.length > 4) game.toasts.shift();
  }

  function floater(x, y, text, color) {
    game.floaters.push({ x, y, text, color: color || '#ffe66d', life: 1.1 });
  }

  function addScore(n) {
    game.score += n;
  }

  function updateCamera(snap) {
    const p = game.player;
    const tx = clamp(p.x - VIEW_W / 2, 0, WORLD.width - VIEW_W);
    const ty = clamp(p.y - VIEW_H / 2, 0, WORLD.height - VIEW_H);
    if (snap) {
      game.camera.x = tx;
      game.camera.y = ty;
    } else {
      game.camera.x += (tx - game.camera.x) * 0.12;
      game.camera.y += (ty - game.camera.y) * 0.12;
    }
  }

  function phaseLabel() {
    const f = game.clockFrac;
    if (f < CLOCK.dawnEnd) return 'dawn';
    if (f < CLOCK.dayEnd) return 'day';
    if (f < CLOCK.duskEnd) return 'dusk';
    if (f < CLOCK.nightEnd) return 'night';
    return 'dawn';
  }

  function isNight() {
    return game.clockFrac >= CLOCK.duskEnd && game.clockFrac < CLOCK.nightEnd;
  }

  function spawnNightPack(night) {
    const size = WOLF.packSizes[Math.min(night - 1, 2)];
    const p = game.player;
    for (let i = 0; i < size; i++) {
      const a = rng.range(0, Math.PI * 2);
      const d = WOLF.spawnDistance + rng.range(0, 120);
      const x = clamp(p.x + Math.cos(a) * d, 40, WORLD.width - 40);
      const y = clamp(p.y + Math.sin(a) * d, 40, WORLD.height - 40);
      game.wolves.push(makeWolf(x, y, false));
    }
    if (night >= CLOCK.nightsToWin) {
      const a = rng.range(0, Math.PI * 2);
      const x = clamp(p.x + Math.cos(a) * WOLF.spawnDistance, 40, WORLD.width - 40);
      const y = clamp(p.y + Math.sin(a) * WOLF.spawnDistance, 40, WORLD.height - 40);
      game.wolves.push(makeWolf(x, y, true));
      toast('Something bigger moves in the dark — the ALPHA.', '#ff6a6a');
    }
    game.wolvesAlive = game.wolves.length;
    toast(`Night ${night}: ${size} wolves close in. Stay near the fire!`, '#ff9d9d');
    audio.wolfGrowl();
  }

  function advanceClock(dt) {
    game.prevFrac = game.clockFrac;
    game.clockSeconds += dt;
    const cycle = CLOCK.cycleSeconds;
    game.clockFrac = (game.clockSeconds % cycle) / cycle;
    const f = game.clockFrac;
    const prev = game.prevFrac;

    // Night falls: spawn the pack once.
    if (prev < CLOCK.duskEnd && f >= CLOCK.duskEnd && game.spawnedNight !== game.night) {
      game.spawnedNight = game.night;
      spawnNightPack(game.night);
      audio.setNightPad(true);
    }
    if (f < prev) {
      // Wrapped past midnight into a new day.
      game.night += 1;
      audio.setNightPad(false);
      if (game.night > CLOCK.nightsToWin) {
        winRun();
        return;
      }
      addScore(SCORE.perNight);
      toast(`Dawn of night ${game.night} — you survived the dark. (+${SCORE.perNight})`, '#8ae08a');
      audio.dawn();
      // The wolves melt away at dawn.
      if (game.wolves.length > 0) {
        game.wolves = [];
        game.wolvesAlive = 0;
        toast('The wolves melt away at dawn.', '#ddd');
      }
      game.objective = `Day ${game.night} — gather, craft, prepare for night ${game.night}.`;
    }
    // Dusk warning.
    if (prev < CLOCK.dayEnd && f >= CLOCK.dayEnd) {
      toast('Dusk — get back to your fire before dark.', '#ffb347');
    }
  }

  function winRun() {
    game.phase = 'won';
    addScore(SCORE.winBonus);
    game.endStats = {
      nights: CLOCK.nightsToWin,
      wood: game.stats.wood,
      stone: game.stats.stone,
      berries: game.stats.berries,
      fiber: game.stats.fiber,
      crafted: game.stats.crafted,
      wolves: game.stats.wolves,
      rabbits: game.stats.rabbits,
    };
    audio.win();
  }

  function loseRun() {
    game.phase = 'lost';
    game.endStats = {
      nights: Math.max(0, game.night - 1),
      wood: game.stats.wood,
      stone: game.stats.stone,
      berries: game.stats.berries,
      fiber: game.stats.fiber,
      crafted: game.stats.crafted,
      wolves: game.stats.wolves,
      rabbits: game.stats.rabbits,
    };
    audio.lose();
  }

  function updateMeters(dt) {
    const p = game.player;
    p.hunger = Math.max(0, p.hunger - PLAYER.hungerDrainPerSecond * dt);
    const fireD = nearestFireDistance(game.world, p.x, p.y);
    const nearFire = fireD < 200;
    const night = isNight();
    if (night && !nearFire) {
      const drain = p.hasTorch ? PLAYER.warmthDrainPerSecond * 0.35 : PLAYER.warmthDrainPerSecond;
      p.warmth = Math.max(0, p.warmth - drain * dt);
    } else if (nearFire) {
      p.warmth = Math.min(PLAYER.maxWarmth, p.warmth + PLAYER.warmthRegenNearFire * dt);
    } else {
      p.warmth = Math.min(PLAYER.maxWarmth, p.warmth + 1.2 * dt);
    }
    // Health: regen when fed (and warmer near fire), drain when starving or freezing.
    if (p.hunger <= 0) p.health -= PLAYER.starveDamagePerSecond * dt;
    else if (p.warmth <= 0) p.health -= PLAYER.freezeDamagePerSecond * dt;
    else if (p.hunger > 60) {
      p.health = Math.min(PLAYER.maxHealth, p.health + PLAYER.healthRegenFed * dt);
      if (nearFire) p.health = Math.min(PLAYER.maxHealth, p.health + PLAYER.healthRegenNearFire * dt);
    }
    if (p.health <= 0) {
      p.health = 0;
      loseRun();
    }
  }

  function hurtPlayer(dmg) {
    const p = game.player;
    if (game.phase !== 'playing' || p.rollTimer > 0) return;
    p.health -= dmg;
    p.hurtFlash = 0.35;
    audio.hurt();
    floater(p.x, p.y - 24, `-${dmg}`, '#ff6a6a');
    if (p.health <= 0) {
      p.health = 0;
      loseRun();
    }
  }

  function swingAttack() {
    const p = game.player;
    p.swingTimer = 0.28;
    p.swingDidHit = false;
    audio.swing();
    const cam = game.camera;
    const wx = cam.x + input.mouseX;
    const wy = cam.y + input.mouseY;
    const range = p.hasSpear ? PLAYER.spearRange : PLAYER.attackRange;
    const dmg = p.hasSpear ? 22 : 12;

    // Direct click on a node or a wolf wins over the facing cone.
    let target = null;
    let targetKind = null;
    const tree = nearestNode(game.world.trees, wx, wy, 52);
    const rock = nearestNode(game.world.rocks, wx, wy, 52);
    const node = tree && rock
      ? (dist(p.x, p.y, tree.x, tree.y) < dist(p.x, p.y, rock.x, rock.y) ? tree : rock)
      : (tree || rock);
    if (node && dist(p.x, p.y, node.x, node.y) <= PLAYER.chopRange + 46) {
      target = node;
      targetKind = node === tree ? 'tree' : 'rock';
    }
    if (!target) {
      let bestWolf = null;
      let bestD = 60;
      for (const w of game.wolves) {
        const d = dist(wx, wy, w.x, w.y);
        if (d < bestD && dist(p.x, p.y, w.x, w.y) <= range + 46) {
          bestD = d;
          bestWolf = w;
        }
      }
      if (bestWolf) {
        target = bestWolf;
        targetKind = 'wolf';
      }
    }
    if (!target) {
      // Fall back to the facing cone.
      let bestD = range;
      for (const w of game.wolves) {
        const d = dist(p.x, p.y, w.x, w.y);
        if (d > range) continue;
        const a = Math.atan2(w.y - p.y, w.x - p.x);
        let diff = Math.abs(a - p.face);
        if (diff > Math.PI) diff = Math.PI * 2 - diff;
        if (diff < 1.0 && d < bestD) {
          bestD = d;
          target = w;
          targetKind = 'wolf';
        }
      }
      if (!target) {
        for (const list of [game.world.trees, game.world.rocks]) {
          for (const n of list) {
            if (n.hp <= 0) continue;
            const d = dist(p.x, p.y, n.x, n.y);
            if (d > PLAYER.chopRange) continue;
            const a = Math.atan2(n.y - p.y, n.x - p.x);
            let diff = Math.abs(a - p.face);
            if (diff > Math.PI) diff = Math.PI * 2 - diff;
            if (diff < 1.0 && d < bestD) {
              bestD = d;
              target = n;
              targetKind = list === game.world.trees ? 'tree' : 'rock';
            }
          }
        }
      }
    }
    if (!target) return;

    if (targetKind === 'tree' || targetKind === 'rock') {
      target.hp -= 1;
      if (targetKind === 'tree') {
        audio.chop();
        addItem(game.inventory, 'wood', 1);
        game.stats.wood += 1;
        addScore(SCORE.perGather);
        floater(target.x, target.y - 20, '+1 Wood', '#d9a441');
        if (target.hp <= 0) toast('The tree comes down. +3 wood in all.', '#ddd');
      } else {
        audio.mine();
        addItem(game.inventory, 'stone', 1);
        game.stats.stone += 1;
        addScore(SCORE.perGather);
        floater(target.x, target.y - 20, '+1 Stone', '#c8c8c8');
      }
      refreshRecipes();
      return;
    }
    // Wolf hit.
    target.hp -= dmg;
    target.flash = 0.25;
    audio.hit();
    floater(target.x, target.y - 20, `-${dmg}`, '#ff9d9d');
    if (target.hp <= 0) {
      game.wolves = game.wolves.filter((w) => w !== target);
      game.wolvesAlive = game.wolves.length;
      addItem(game.inventory, 'meat', target.alpha ? 3 : 1);
      game.stats.wolves += 1;
      addScore(SCORE.perWolf);
      audio.wolfDie();
      floater(target.x, target.y - 30, target.alpha ? 'ALPHA DOWN! +3 Meat' : `Wolf down! +1 Meat (+${SCORE.perWolf})`, '#ffe66d');
      toast(target.alpha ? 'The Alpha falls! The pack will remember this.' : 'Wolf defeated. Its meat is yours — cook it at a fire.', '#ffe66d');
      refreshRecipes();
    } else if (target.hp < target.maxHp * 0.3) {
      target.state = 'flee';
      target.stateTimer = 2.2;
    }
  }

  // Context action (E): do the NEAREST thing in reach — pick a bush or a
  // grass tuft, collect a caught trap, sleep in a shelter, cook at a fire —
  // and eat only when nothing is in reach.
  function interact() {
    const p = game.player;
    const world = game.world;
    const options = [];
    const bush = nearestNode(world.bushes.filter((b) => b.berries > 0), p.x, p.y, 70);
    if (bush) {
      options.push({
        d: dist(p.x, p.y, bush.x, bush.y),
        run() {
          const n = bush.berries;
          bush.berries = 0;
          bush.regrow = 60;
          addItem(game.inventory, 'berry', n);
          game.stats.berries += n;
          addScore(SCORE.perGather * n);
          audio.pickup();
          floater(bush.x, bush.y - 18, `+${n} Berry`, '#e87a95');
          refreshRecipes();
        },
      });
    }
    const tuft = nearestNode(world.grass.filter((g) => g.fiber > 0), p.x, p.y, 60);
    if (tuft) {
      options.push({
        d: dist(p.x, p.y, tuft.x, tuft.y),
        run() {
          tuft.fiber = 0;
          addItem(game.inventory, 'fiber', 1);
          game.stats.fiber += 1;
          addScore(SCORE.perGather);
          audio.pickup();
          floater(tuft.x, tuft.y - 14, '+1 Fiber', '#d9c25e');
          refreshRecipes();
        },
      });
    }
    for (const trap of world.traps) {
      if (trap.caught && dist(p.x, p.y, trap.x, trap.y) < 80) {
        options.push({
          d: dist(p.x, p.y, trap.x, trap.y),
          run() {
            addItem(game.inventory, 'meat', 1);
            game.stats.rabbits += 1;
            addScore(SCORE.perRabbit);
            audio.pickup();
            floater(trap.x, trap.y - 18, '+1 Meat (rabbit)', '#e8a04c');
            trap.caught = null;
            trap.armed = true;
            refreshRecipes();
          },
        });
      }
    }
    for (const shelter of world.shelters) {
      if (dist(p.x, p.y, shelter.x, shelter.y) < 80) {
        options.push({
          d: dist(p.x, p.y, shelter.x, shelter.y),
          run() {
            if (!isNight()) {
              toast('The shelter is for sleeping through the night.', '#ddd');
              return;
            }
            sleepInShelter();
          },
        });
      }
    }
    if (game.inventory.meat > 0) {
      for (const fire of world.campfires) {
        if (fire.lit && dist(p.x, p.y, fire.x, fire.y) < 110) {
          options.push({
            d: dist(p.x, p.y, fire.x, fire.y),
            run() {
              const cooked = tryCook(game);
              if (cooked.ok) {
                audio.craft();
                toast(cooked.what, '#ffe66d');
                refreshRecipes();
              } else {
                toast(cooked.reason, '#ddd');
              }
            },
          });
          break;
        }
      }
    }
    if (options.length > 0) {
      options.sort((a, b) => a.d - b.d);
      options[0].run();
      return;
    }
    // Nothing to interact with: eat.
    const eaten = tryEat(game);
    if (eaten.ok) {
      audio.eat();
      toast(`Ate ${eaten.what}.`, '#8ae08a');
      refreshRecipes();
    } else {
      toast(eaten.reason, '#ddd');
    }
  }

  function sleepInShelter() {
    const p = game.player;
    p.health = Math.min(PLAYER.maxHealth, p.health + 30);
    p.hunger = Math.max(0, p.hunger - 25);
    // Jump the clock to the next dawn.
    const cycle = CLOCK.cycleSeconds;
    const dawnStart = CLOCK.nightEnd * cycle;
    game.clockSeconds = Math.floor(game.clockSeconds / cycle) * cycle + dawnStart + 1;
    game.clockFrac = (game.clockSeconds % cycle) / cycle;
    game.prevFrac = game.clockFrac;
    toast('You sleep by the leaves. Dawn finds you healed — and hungry.', '#8ae08a');
    audio.dawn();
  }

  function quickCampfire() {
    const recipe = recipeById('campfire');
    if (!canAfford(game.inventory, recipe.cost)) {
      toast('Campfire needs 5 Wood + 3 Stone.', '#ff9d9d');
      return;
    }
    const result = tryCraft(game, 'campfire');
    if (!result.ok) {
      toast(result.reason, '#ff9d9d');
      return;
    }
    const fire = placeBuild(game, 'campfire');
    game.stats.crafted += 1;
    addScore(SCORE.perCraft);
    audio.fireStart();
    floater(fire.x, fire.y - 24, 'Campfire lit!', '#ffb347');
    toast('Campfire lit — warmth, light, and a place to cook.', '#ffb347');
    refreshRecipes();
  }

  function craftFromMenu(recipeId) {
    const result = tryCraft(game, recipeId);
    if (!result.ok) {
      toast(result.reason, '#ff9d9d');
      return;
    }
    game.stats.crafted += 1;
    addScore(SCORE.perCraft);
    if (result.placed) {
      const built = placeBuild(game, result.placed);
      if (result.placed === 'campfire') {
        audio.fireStart();
        toast('Campfire lit — warmth, light, and a place to cook.', '#ffb347');
      } else {
        audio.place();
        toast(`${recipeById(result.placed).name} built.`, '#8ae08a');
      }
      if (built) floater(built.x, built.y - 24, `${recipeById(result.placed).name}!`, '#8ae08a');
    } else {
      audio.craft();
      toast(`${ITEM_INFO[result.item].name} crafted.`, '#8ae08a');
    }
    refreshRecipes();
  }

  function updateTraps(dt) {
    for (const trap of game.world.traps) {
      if (!trap.armed || trap.caught) continue;
      // Rabbits blunder in.
      for (const rabbit of game.world.rabbits) {
        if (dist(trap.x, trap.y, rabbit.x, rabbit.y) < 22) {
          trap.caught = 'rabbit';
          trap.armed = false;
          game.world.rabbits = game.world.rabbits.filter((r) => r !== rabbit);
          audio.trapSnap();
          toast('Your snare caught a rabbit! Press E near the trap.', '#ffe66d');
          break;
        }
      }
      if (trap.caught) continue;
      // Wolves get snared and held.
      for (const wolf of game.wolves) {
        if (dist(trap.x, trap.y, wolf.x, wolf.y) < 24) {
          wolf.trapped = 5;
          trap.armed = false;
          audio.trapSnap();
          floater(wolf.x, wolf.y - 26, 'TRAPPED!', '#ffe66d');
          toast('A wolf is caught in your snare — finish it!', '#ffe66d');
          break;
        }
      }
    }
  }

  function updateBushes(dt) {
    for (const bush of game.world.bushes) {
      if (bush.berries === 0 && bush.regrow > 0) {
        bush.regrow -= dt;
        if (bush.regrow <= 0) bush.berries = 2;
      }
    }
  }

  function updateFloatersToasts(dt) {
    for (const f of game.floaters) f.life -= dt;
    game.floaters = game.floaters.filter((f) => f.life > 0);
    for (const t of game.toasts) t.life -= dt;
    game.toasts = game.toasts.filter((t) => t.life > 0);
    for (const fire of game.world.campfires) fire.flicker += dt;
  }

  function update(dt) {
    const p = game.player;
    // Face the mouse (player's on-screen position).
    const psx = p.x - game.camera.x;
    const psy = p.y - game.camera.y;
    p.face = Math.atan2(input.mouseY - psy, input.mouseX - psx);

    if (input.wasPressed('Escape', 'p')) {
      game.phase = 'paused';
      game.pausedFrom = 'playing';
      return;
    }
    if (input.wasPressed('c')) {
      game.phase = 'craft';
      refreshRecipes();
      return;
    }
    if (input.wasPressed('f')) quickCampfire();
    if (input.wasPressed('e')) interact();
    if (input.wasPressed('q')) {
      const eaten = tryEat(game);
      if (eaten.ok) {
        audio.eat();
        toast(`Ate ${eaten.what}.`, '#8ae08a');
        refreshRecipes();
      } else {
        toast(eaten.reason, '#ddd');
      }
    }
    if (input.wasPressed('m')) {
      const muted = audio.toggleMute();
      toast(muted ? 'Sound muted.' : 'Sound on.', '#ddd');
    }
    if (input.wasPressed('r')) {
      resetRun();
      game.phase = 'playing';
      return;
    }
    for (let i = 1; i <= 8; i++) {
      if (input.wasPressed(String(i))) game.selectedSlot = i - 1;
    }
    const wheel = input.consumeWheel();
    if (wheel !== 0) {
      game.selectedSlot = (game.selectedSlot + (wheel > 0 ? 1 : 7)) % 8;
    }
    if (input.wasClicked()) swingAttack();

    stepPlayer(p, input, dt, game.world, PLAYER.chopRange);
    advanceClock(dt);
    if (game.phase !== 'playing') return;
    updateMeters(dt);
    if (game.phase !== 'playing') return;

    for (const wolf of [...game.wolves]) {
      stepWolf(wolf, p, game.world, dt, hurtPlayer);
    }
    for (const rabbit of game.world.rabbits) {
      stepRabbit(rabbit, p, game.wolves, dt, rng);
    }
    updateTraps(dt);
    updateBushes(dt);
    updateFloatersToasts(dt);
    updateCamera(false);

    // Ambient audio: crackle near fire, growls in the dark.
    const fireD = nearestFireDistance(game.world, p.x, p.y);
    if (fireD < 260) audio.crackleTick(true);
    for (const wolf of game.wolves) {
      if (wolf.growlTimer <= 0) {
        wolf.growlTimer = 6 + Math.random() * 8;
        if (dist(wolf.x, wolf.y, p.x, p.y) < 420) audio.wolfGrowl();
      }
    }
  }

  function updateCraft(dt) {
    updateFloatersToasts(dt);
    if (input.wasPressed('Escape', 'c')) {
      game.phase = 'playing';
      return;
    }
    for (const recipe of RECIPES) {
      if (input.wasPressed(recipe.key)) {
        craftFromMenu(recipe.id);
        refreshRecipes();
      }
    }
    if (input.wasClicked()) {
      const mx = input.mouseX;
      const my = input.mouseY;
      const x0 = 340;
      let y = 160;
      for (const recipe of RECIPES) {
        if (mx >= x0 && mx <= x0 + 600 && my >= y && my <= y + 62) {
          craftFromMenu(recipe.id);
          refreshRecipes();
          break;
        }
        y += 72;
      }
    }
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - game.time) / 1000 || 0.016) * game.timeScale;
    game.time = now;
    game.frames = (game.frames || 0) + 1;
    try {
      tick(dt, now);
    } catch (err) {
      // One bad frame must never freeze the game: record it and keep going.
      game.lastError = String(err && err.message ? err.message : err);
      if (typeof console !== 'undefined' && console.error) console.error('EMBERFALL frame error:', err);
    }
    input.endFrame();
    requestAnimationFrame(frame);
  }

  function tick(dt, now) {
    if (game.phase === 'playing') update(dt);
    else if (game.phase === 'craft') updateCraft(dt);
    else if (game.phase === 'paused') {
      if (input.wasPressed('Escape', 'p')) game.phase = 'playing';
      if (input.wasPressed('r')) {
        resetRun();
        game.phase = 'playing';
      }
    } else if (game.phase === 'title') {
      if (input.wasClicked() || input.wasPressed('Enter', ' ')) {
        audio.unlock();
        audio.startPad();
        game.phase = 'playing';
      }
      updateCamera(false);
    } else if (game.phase === 'won' || game.phase === 'lost') {
      if (input.wasClicked() || input.wasPressed('r', 'Enter')) {
        resetRun();
        game.phase = 'playing';
      }
    }
    game.phaseLabel = phaseLabel();
    game.wolvesAlive = game.wolves.length;
    renderer.render(game, now / 1000);
  }

  resetRun();
  requestAnimationFrame(frame);

  // Test hook: the automated playtest drives the game through this.
  // It reads state and nudges the clock; it never draws or fakes a hit.
  window.__emberfall = {
    game,
    state() {
      return {
        phase: game.phase,
        frames: game.frames || 0,
        timeMs: game.time,
        lastError: game.lastError || null,
        night: game.night,
        clockFrac: game.clockFrac,
        phaseLabel: game.phaseLabel,
        health: game.player.health,
        hunger: game.player.hunger,
        warmth: game.player.warmth,
        score: game.score,
        inventory: { ...game.inventory },
        wolves: game.wolves.length,
        player: { x: game.player.x, y: game.player.y },
        camera: { ...game.camera },
        trees: game.world.trees.filter((t) => t.hp > 0).map((t) => ({ x: t.x, y: t.y })),
        rocks: game.world.rocks.filter((r) => r.hp > 0).map((r) => ({ x: r.x, y: r.y })),
        bushes: game.world.bushes.filter((b) => b.berries > 0).map((b) => ({ x: b.x, y: b.y })),
        grass: game.world.grass.filter((g) => g.fiber > 0).map((g) => ({ x: g.x, y: g.y })),
        campfires: game.world.campfires.map((f) => ({ x: f.x, y: f.y, lit: f.lit })),
        wolvesPos: game.wolves.map((w) => ({ x: w.x, y: w.y, alpha: w.alpha, hp: w.hp })),
        rabbits: game.world.rabbits.map((r) => ({ x: r.x, y: r.y })),
        traps: game.world.traps.map((t) => ({ x: t.x, y: t.y, armed: t.armed, caught: t.caught })),
        shelters: game.world.shelters.map((s) => ({ x: s.x, y: s.y })),
        walls: game.world.walls.map((w) => ({ x: w.x, y: w.y })),
      };
    },
    setClockFrac(f) {
      const cycle = CLOCK.cycleSeconds;
      game.clockSeconds = Math.floor(game.clockSeconds / cycle) * cycle + f * cycle;
      game.clockFrac = f;
      game.prevFrac = f;
    },
    setTimeScale(s) {
      game.timeScale = s;
    },
    setStat(name, value) {
      if (name in game.player) game.player[name] = value;
    },
    clearWolves() {
      game.wolves.length = 0;
    },
    give(item, n) {
      addItem(game.inventory, item, n);
      refreshRecipes();
    },
    start() {
      if (game.phase === 'title') {
        audio.unlock();
        audio.startPad();
        game.phase = 'playing';
      }
    },
    input,
  };

  return game;
}
