// Keyboard + mouse state, kept in one place so the game loop
// and the playtest hook read the same inputs.

export function makeInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  let mouseX = 0;
  let mouseY = 0;
  let mouseDown = false;
  let clicked = false;
  let wheelDelta = 0;

  function keyName(e) {
    return e.key.length === 1 ? e.key.toLowerCase() : e.key;
  }

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    const k = keyName(e);
    if (!keys.has(k)) pressed.add(k);
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(keyName(e));
  });
  window.addEventListener('blur', () => {
    keys.clear();
  });

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = (e.clientX - rect.left) * (canvas.width / rect.width);
    mouseY = (e.clientY - rect.top) * (canvas.height / rect.height);
  });
  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) {
      mouseDown = true;
      clicked = true;
    }
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) mouseDown = false;
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    wheelDelta += e.deltaY;
  }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    get mouseX() { return mouseX; },
    get mouseY() { return mouseY; },
    get mouseDown() { return mouseDown; },
    get wheelDelta() { return wheelDelta; },
    consumeWheel() {
      const d = wheelDelta;
      wheelDelta = 0;
      return d;
    },
    down(...names) {
      return names.some((n) => keys.has(n));
    },
    // True once, on the frame the key went down.
    wasPressed(...names) {
      return names.some((n) => pressed.has(n));
    },
    // True once, on the frame the mouse was clicked.
    wasClicked() {
      return clicked;
    },
    endFrame() {
      pressed.clear();
      clicked = false;
    },
    // Test hook: pretend a key is held, used by the automated playtest.
    injectKey(name, isDown) {
      if (isDown) keys.add(name);
      else keys.delete(name);
    },
    injectClick(x, y) {
      mouseX = x;
      mouseY = y;
      clicked = true;
      mouseDown = true;
    },
    releaseMouse() {
      mouseDown = false;
    },
  };
}
