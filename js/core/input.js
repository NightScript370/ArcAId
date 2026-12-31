// Turns keyboard, mouse, touch and the drawn joystick into one set of actions,
// so games never need to know which device is being used.
const KEYS = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Space: 'a', KeyZ: 'a', Enter: 'a', KeyX: 'b', ShiftLeft: 'b', ShiftRight: 'b',
  Escape: 'back', KeyP: 'pause', KeyM: 'mute', KeyC: 'crt',
};
const isTyping = () => document.activeElement?.tagName === 'INPUT';

export class Input {
  constructor() {
    this.held = {};
    this.pressed = {};
    this.released = {};
    this.ptr = { x: 160, y: 120, down: false, pressed: false, released: false, moved: false, alt: false };
    this.sources = new Map(); // action -> set of devices currently holding it
    this.onGesture = () => {};
  }

  /** Several devices can hold an action; it releases when the last lets go. */
  set(action, source, on) {
    const held = this.sources.get(action) ?? new Set();
    this.sources.set(action, held);
    const was = held.size > 0;
    if (on) held.add(source); else held.delete(source);
    const is = held.size > 0;
    if (is && !was) this.pressed[action] = true;
    if (!is && was) this.released[action] = true;
    this.held[action] = is;
  }

  /** Call after each simulation step, so a press is seen exactly once. */
  endStep() {
    this.pressed = {};
    this.released = {};
    Object.assign(this.ptr, { pressed: false, released: false, moved: false, alt: false });
  }

  releaseAll() {
    this.sources.clear();
    this.held = {};
    this.ptr.down = false;
  }

  attach(screen) {
    addEventListener('keydown', (e) => {
      this.onGesture();
      const action = KEYS[e.code];
      if (!action || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isTyping() && action !== 'back') return;
      e.preventDefault();
      if (!e.repeat) this.set(action, e.code, true);
    });
    addEventListener('keyup', (e) => {
      if (KEYS[e.code]) this.set(KEYS[e.code], e.code, false);
    });
    addEventListener('blur', () => this.releaseAll());

    const locate = (e) => {
      const r = screen.getBoundingClientRect();
      this.ptr.x = (e.clientX - r.left) / r.width * 320;
      this.ptr.y = (e.clientY - r.top) / r.height * 240;
    };
    screen.addEventListener('pointerdown', (e) => {
      this.onGesture();
      locate(e);
      if (e.button === 2) { this.ptr.alt = true; return; }
      screen.setPointerCapture(e.pointerId);
      this.ptr.down = this.ptr.pressed = this.ptr.moved = true;
    });
    screen.addEventListener('pointermove', (e) => { locate(e); this.ptr.moved = true; });
    const up = (e) => {
      if (!this.ptr.down || e.button === 2) return;
      locate(e);
      this.ptr.down = false;
      this.ptr.released = true;
    };
    screen.addEventListener('pointerup', up);
    screen.addEventListener('pointercancel', up);
    screen.addEventListener('contextmenu', (e) => e.preventDefault());
  }
}

/**
 * On-screen crosshair for the "villain" sides. The pointer moves it directly;
 * arrow keys push it. Press-drag-release produces a `shot` for aimed throws.
 */
export class Cursor {
  constructor(x, y) {
    this.x = x; this.y = y;
    this.drag = null; // where the current press began
    this.shot = null; // {x0,y0,x1,y1} on the step a press is released
    this.hold = 0;
  }

  /** `step` is the first-tap jump; holding then glides at `speed` px/s. */
  update(dt, input, { w = 320, h = 224, speed = 170, step = 4 } = {}) {
    const dx = (input.held.right ? 1 : 0) - (input.held.left ? 1 : 0);
    const dy = (input.held.down ? 1 : 0) - (input.held.up ? 1 : 0);
    const tapX = (input.pressed.right ? 1 : 0) - (input.pressed.left ? 1 : 0);
    const tapY = (input.pressed.down ? 1 : 0) - (input.pressed.up ? 1 : 0);
    this.hold = dx || dy ? this.hold + dt : 0;
    const glide = this.hold > 0.18 ? speed * dt : 0;
    this.x += tapX * step + dx * glide;
    this.y += tapY * step + dy * glide;
    if (input.ptr.moved || input.ptr.down) { this.x = input.ptr.x; this.y = input.ptr.y; }
    this.x = Math.max(0, Math.min(w - 1, this.x));
    this.y = Math.max(0, Math.min(h - 1, this.y));

    this.shot = null;
    if (input.pressed.a || input.ptr.pressed) this.drag = { x: this.x, y: this.y };
    if (this.drag && (input.released.a || input.ptr.released)) {
      this.shot = { x0: this.drag.x, y0: this.drag.y, x1: this.x, y1: this.y };
      this.drag = null;
    }
  }
}
