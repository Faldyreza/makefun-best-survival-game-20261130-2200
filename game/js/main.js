// EMBERFALL v3 — boot, game loop, input wiring.
// One job: start the game, run each frame, and translate keys/mouse into acts.
import { G, DAY_MS, VIEW_W, VIEW_H, createGame, installDebugHook, stageShot, isNight, logEvent } from './state.js';
import { generateWorld, regrowTick } from './world.js';
import { updatePlayer, clickWorld, interact, eat, dodgeRoll, spearThrust, throwSpear, updateThrownSpear } from './player.js';
import { updateWolves, updateRabbits } from './wolves.js';
import { quickCampfire, placeSpikeTrap } from './crafting.js';
import { initRender, render } from './render.js';
import { initInterface, updateHUD, toggleCraft, closeCraft, isCraftOpen } from './interface.js';
import { ensureAudio, startAmbient, setAmbientNight, sfx } from './audio.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

generateWorld();
initRender(canvas);
initInterface();
installDebugHook();

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot === 'cover' || shot === 'night' || shot === 'win') {
  stageShot(shot);
  ensureAudio();
} else {
  // normal play: title screen until the first click
  G.phase = 'title';
}

let lastT = performance.now();
let lastAmbientNight = false;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  if (G.paused) { render(); return; }
  dt *= G.timeScale;
  G.timeMs += dt * 1000;
  G.frames++;

  if (G.phase === 'playing') {
    // clock
    const prevFrac = G.clockFrac;
    G.clockFrac += dt / (DAY_MS / 1000);
    if (G.clockFrac >= 1) {
      G.clockFrac -= 1;
      if (G.night >= 3) {
        G.phase = 'won';
        G.score += 500;
        sfx.win();
        logEvent(`WON night 3, score ${Math.round(G.score)}`);
      } else {
        G.night++;
        G.nightSpawned = false;
        G.score += 100;
        logEvent(`dawn of night ${G.night}`);
      }
    }
    // night falls: ambient shift
    const night = isNight();
    if (night !== lastAmbientNight) { lastAmbientNight = night; setAmbientNight(night); }

    updatePlayer(dt);
    updateThrownSpear(dt);
    updateWolves(dt);
    updateRabbits(dt);
    regrowTick(dt);

    // floaters
    for (const f of G.floaters) f.life -= dt;
    G.floaters = G.floaters.filter((f) => f.life > 0);

    // mouse world position
    G.mouse.wx = G.camera.x + G.mouse.x;
    G.mouse.wy = G.camera.y + G.mouse.y;
  }
  render();
  updateHUD();
}

requestAnimationFrame(frame);

// --- input ---
function startGame() {
  if (G.phase !== 'title') return;
  ensureAudio();
  startAmbient(false);
  G.phase = 'playing';
  logEvent('game started');
}

canvas.addEventListener('mousedown', (e) => {
  ensureAudio();
  startGame();
  if (G.phase !== 'playing') return;
  const rect = canvas.getBoundingClientRect();
  const sx = (e.clientX - rect.left) * (VIEW_W / rect.width);
  const sy = (e.clientY - rect.top) * (VIEW_H / rect.height);
  G.mouse.x = sx; G.mouse.y = sy;
  G.mouse.wx = G.camera.x + sx;
  G.mouse.wy = G.camera.y + sy;
  if (e.button === 2) {
    throwSpear(G.mouse.wx, G.mouse.wy); // right-click = throw spear
  } else if (e.button === 0) {
    clickWorld(G.mouse.wx, G.mouse.wy);
  }
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  G.mouse.x = (e.clientX - rect.left) * (VIEW_W / rect.width);
  G.mouse.y = (e.clientY - rect.top) * (VIEW_H / rect.height);
});

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
  G.keys[k] = true;
  if (G.phase === 'title' && (k === 'enter' || k === ' ')) { startGame(); return; }
  if ((G.phase === 'won' || G.phase === 'lost') && k === 'r') { restart(); return; }
  if (G.phase !== 'playing') return;
  if (k === 'e') interact();
  else if (k === 'q') eat();
  else if (k === 'c') toggleCraft();
  else if (k === 'f') quickCampfire();
  else if (k === 'r') placeSpikeTrap();
  else if (k === 't') throwSpear(G.mouse.wx, G.mouse.wy);
  else if (k === ' ') dodgeRoll();
  else if (k === 'escape') { G.paused = !G.paused; closeCraft(); }
});
window.addEventListener('keyup', (e) => { G.keys[e.key.toLowerCase()] = false; });
window.addEventListener('blur', () => { G.keys = {}; });

function restart() {
  const keepShot = G.shotMode;
  const fresh = createGame();
  for (const key of Object.keys(G)) delete G[key];
  Object.assign(G, fresh);
  generateWorld();
  if (keepShot) stageShot(keepShot);
  else G.phase = 'playing';
  logEvent('restarted');
}

// expose a tiny bit for the HUD hint
window.__emberfallRestart = restart;
