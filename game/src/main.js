// EMBERFALL boot: size the canvas, build the game, hand it the frame loop.
import { createGame } from './src/game.js';

const canvas = document.getElementById('game');
canvas.width = 1280;
canvas.height = 720;

const game = createGame(canvas);

// Keep the canvas fitted to the window while the game keeps its own 1280x720.
function fitCanvas() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720, 1);
  canvas.style.width = `${Math.floor(1280 * scale)}px`;
  canvas.style.height = `${Math.floor(720 * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

// Expose the game for the automated playtest and for curious players.
window.EMBERFALL = game;
