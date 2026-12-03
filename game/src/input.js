// Keyboard and mouse input. Held keys give throttle, brake and steering; one-shot
// presses (confirm, pause, restart, mute, fullscreen) are queued as bit flags and taken
// once by the loop. Holding the mouse and moving steers toward the pointer side.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;
export const ACTION_FULLSCREEN = 16;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(canvas, toLogical) {
  const held = { up: false, down: false, left: false, right: false, handbrake: false };
  let actions = 0;
  let pointerDown = false;
  let pointerX = 0;
  let clickPoint = null;

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) held.up = true;
    else if (DOWN.has(event.code)) held.down = true;
    else if (LEFT.has(event.code)) held.left = true;
    else if (RIGHT.has(event.code)) held.right = true;
    else if (event.code === 'Space') {
      held.handbrake = true;
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (event.code === 'Enter') {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyR') {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else if (event.code === 'KeyM') {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (event.code === 'KeyF') {
      if (!event.repeat) actions |= ACTION_FULLSCREEN;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) held.up = false;
    else if (DOWN.has(event.code)) held.down = false;
    else if (LEFT.has(event.code)) held.left = false;
    else if (RIGHT.has(event.code)) held.right = false;
    else if (event.code === 'Space') held.handbrake = false;
  });
  window.addEventListener('blur', () => {
    held.up = held.down = held.left = held.right = held.handbrake = false;
    pointerDown = false;
  });

  canvas.addEventListener('pointerdown', (event) => {
    pointerDown = true;
    pointerX = event.clientX;
    const p = toLogical(event.clientX, event.clientY);
    clickPoint = p;
    actions |= ACTION_CONFIRM;
  });
  canvas.addEventListener('pointermove', (event) => {
    pointerX = event.clientX;
  });
  window.addEventListener('pointerup', () => {
    pointerDown = false;
  });

  return {
    /** Current driving controls for one step. Steer is -1..1, fractional from mouse. */
    controls() {
      let steer = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      if (steer === 0 && pointerDown) {
        const mid = window.innerWidth / 2;
        steer = Math.max(-1, Math.min(1, (pointerX - mid) / (window.innerWidth * 0.25)));
      }
      return {
        throttle: held.up || pointerDown,
        brake: held.down,
        steer,
        handbrake: held.handbrake,
      };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The last click in logical coordinates, or null. Consumed on read. */
    takeClick() {
      const p = clickPoint;
      clickPoint = null;
      return p;
    },
  };
}
