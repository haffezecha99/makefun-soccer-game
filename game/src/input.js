// Keyboard + mouse control: movement, sprint, aim, ground pass, lofted pass,
// a charged shot with a power bar, tackles and switching the controlled player.

import { PLAYER } from './config.js';

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouse = { x: 0, y: 0 };           // screen pixels
    this.world = { x: 0, y: 0 };            // filled in by the renderer each frame
    this.shootHeld = 0;                       // seconds the shot button has been held
    this.shooting = false;

    // One-frame action edges, consumed by the game logic each tick.
    this.actions = { pass: false, loft: false, tackle: false, switch: false, start: false };

    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    canvas.addEventListener('mousemove', (e) => this.onMouseMove(e));
    canvas.addEventListener('mousedown', (e) => this.onMouseDown(e));
    window.addEventListener('mouseup', (e) => this.onMouseUp(e));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  onKey(e, down) {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (down) {
      if (k === 'j') this.actions.pass = true;
      if (k === 'k') this.actions.loft = true;
      if (k === 'q') this.actions.switch = true;
      if (k === ' ') this.actions.tackle = true;
      if (k === 'enter') this.actions.start = true;
      this.keys.add(k);
    } else {
      this.keys.delete(k);
    }
  }

  onMouseMove(e) {
    const r = this.canvas.getBoundingClientRect();
    this.mouse.x = e.clientX - r.left;
    this.mouse.y = e.clientY - r.top;
  }

  onMouseDown(e) {
    if (e.button === 0) this.actions.pass = true;
    if (e.button === 2) { this.shooting = true; }
    if (e.button === 1) this.actions.tackle = true;
  }

  onMouseUp(e) {
    if (e.button === 2 && this.shooting) { this.shooting = false; this.actions.shootRelease = true; }
  }

  /** Movement vector from WASD or arrows, normalized. */
  moveAxis() {
    let x = 0, y = 0;
    if (this.keys.has('a') || this.keys.has('arrowleft')) x -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) x += 1;
    if (this.keys.has('w') || this.keys.has('arrowup')) y -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) y += 1;
    const d = Math.hypot(x, y);
    return d ? { x: x / d, y: y / d } : { x: 0, y: 0 };
  }

  sprinting() {
    return this.keys.has('shift');
  }

  /** Called every tick: grows the shot charge while held, on keyboard L or right mouse. */
  update(dt) {
    const charging = this.keys.has('l') || this.shooting;
    if (charging) this.shootHeld = Math.min(this.shootHeld + dt, 1);
    else if (this.shootHeld > 0 && !this.actions.shootRelease) {
      // Released on the keyboard without a mouse-up edge.
      this.actions.shootRelease = true;
    }
  }

  /** Read and clear one action edge. */
  take(action) {
    const v = this.actions[action];
    this.actions[action] = false;
    return v;
  }

  /** Consume the finished shot charge, returning its 0..1 power. */
  takeShot() {
    if (!this.actions.shootRelease) return null;
    this.actions.shootRelease = false;
    const p = this.shootHeld;
    this.shootHeld = 0;
    return p;
  }
}