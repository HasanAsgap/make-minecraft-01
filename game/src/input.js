// Keyboard and pointer lock: WASD walks, Space jumps, Shift sprints, the mouse turns the head, the
// left button mines (held, it keeps mining), the right button builds, and 1 to 5 pick a block. R
// restarts, Escape frees the pointer, and the browser keeps its own keys to itself.
export const ACT_START = 1;
export const ACT_RESTART = 2;
export const ACT_PAUSE = 4;

const SENSITIVITY = 0.0022;

export function createInput(canvas) {
  const held = new Set();
  const look = { yaw: 0, pitch: 0 };
  let mineHeld = false;
  let buildHeld = false;
  let mineClock = 0;
  let buildClock = 0;
  let slot = -1;
  let actions = 0;
  const lockListeners = [];

  function lock() {
    if (document.pointerLockElement === canvas) return;
    const request = canvas.requestPointerLock?.();
    if (request && typeof request.catch === 'function') request.catch(() => {});
  }

  function unlock() {
    if (document.pointerLockElement === canvas) document.exitPointerLock?.();
  }

  function isLocked() {
    return document.pointerLockElement === canvas;
  }

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Space' || event.code === 'Tab') event.preventDefault();
    if (event.repeat) return;
    if (event.code === 'Space' || event.code === 'Enter') actions |= ACT_START;
    if (event.code === 'KeyR') actions |= ACT_RESTART;
    if (event.code === 'Escape' || event.code === 'KeyP') actions |= ACT_PAUSE;
    if (/^Digit[1-5]$/.test(event.code)) slot = Number(event.code.slice(5)) - 1;
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => {
    held.clear();
    mineHeld = false;
    buildHeld = false;
  });

  document.addEventListener('pointerlockchange', () => {
    const locked = isLocked();
    if (!locked) {
      mineHeld = false;
      buildHeld = false;
    }
    lockListeners.forEach((fn) => fn(locked));
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('pointerdown', (event) => {
    if (!isLocked()) {
      lock();
      actions |= ACT_START;
      return;
    }
    if (event.button === 0) {
      mineHeld = true;
      mineClock = 0;
      actions |= ACT_START;
    }
    if (event.button === 2) {
      buildHeld = true;
      buildClock = 0;
    }
  });
  window.addEventListener('pointerup', (event) => {
    if (event.button === 0) mineHeld = false;
    if (event.button === 2) buildHeld = false;
  });
  window.addEventListener('mousemove', (event) => {
    if (!isLocked()) return;
    look.yaw -= event.movementX * SENSITIVITY;
    look.pitch -= event.movementY * SENSITIVITY;
    look.pitch = Math.max(-1.52, Math.min(1.52, look.pitch));
  });

  function move() {
    const forward = (held.has('KeyW') || held.has('ArrowUp') ? 1 : 0) - (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0);
    const strafe = (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0) - (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0);
    return { forward, strafe };
  }

  /** Snapshot for one simulation step. */
  function controls(dt) {
    mineClock -= dt;
    buildClock -= dt;
    let mine = false;
    let build = false;
    if (mineHeld && mineClock <= 0) {
      mine = true;
      mineClock = 0.26;
    }
    if (buildHeld && buildClock <= 0) {
      build = true;
      buildClock = 0.2;
    }
    const taken = slot;
    slot = -1;
    return {
      move: move(),
      jump: held.has('Space'),
      sprint: held.has('ShiftLeft') || held.has('ShiftRight'),
      yaw: look.yaw,
      pitch: look.pitch,
      slot: taken,
      mine,
      build,
    };
  }

  function takeActions() {
    const taken = actions;
    actions = 0;
    return taken;
  }

  return { lock, unlock, isLocked, move, controls, takeActions, look, onLock: (fn) => lockListeners.push(fn), clearSlot: () => { slot = -1; } };
}
