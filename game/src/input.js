// Keyboard + mouse input. WASD or arrows fly the skiff, Space (or holding the mouse
// button) fires, P pauses, M mutes, Enter/Space/click confirms on the title and game-over
// screens. The mouse also steers the aim: the skiff fires toward the cursor once it moves.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

/** Read the keys the game cares about, and the mouse over the canvas. */
export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let mouse = null;
  let mouseDown = false;
  let mouseSeen = false;

  function onKeyDown(event) {
    if (event.repeat) return;
    if (MOVE_KEYS[event.code] || event.code === 'Space') keys.add(event.code);
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
    if (event.code === 'Space' || event.code === 'Enter') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyM') actions |= ACTION_MUTE;
  }
  function onKeyUp(event) {
    keys.delete(event.code);
  }
  function onMouseMove(event) {
    mouse = { x: event.clientX, y: event.clientY };
    mouseSeen = true;
  }
  function onMouseDown(event) {
    mouse = { x: event.clientX, y: event.clientY };
    mouseDown = true;
    mouseSeen = true;
    actions |= ACTION_CONFIRM;
  }
  function onMouseUp() {
    mouseDown = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    /** The held movement keys, as a unit-ish vector (0, 0) when none are held. */
    moveVector() {
      let x = 0;
      let y = 0;
      for (const code of keys) {
        const dir = MOVE_KEYS[code];
        if (dir) {
          x += dir[0];
          y += dir[1];
        }
      }
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const length = Math.hypot(x, y);
      return { x: x / length, y: y / length };
    },
    /** True while Space or the mouse button is held. */
    firing() {
      return keys.has('Space') || mouseDown;
    },
    /** The mouse position in client pixels, or null before the mouse ever moves. */
    mouseClient() {
      return mouseSeen ? mouse : null;
    },
    /** One-shot actions since the last call (confirm, pause, mute). */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
