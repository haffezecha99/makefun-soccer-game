// Ergonomic hybrid keyboard + mouse controls with input buffering:
// - Move: WASD or Arrow keys
// - Sprint: Shift
// - Ground Pass (or Switch off-ball): Left Click, E, J, or X
// - Through / Lofted Pass: Middle Click, R, K, or C
// - Shoot (hold & release on-ball) / Slide Tackle (off-ball): Right Click, Space, F, L, or Z
// - Switch controlled player anytime: Q or Tab

import { PLAYER } from './config.js';

const PASS_KEYS = new Set(['j', 'e', 'x']);
const LOFT_KEYS = new Set(['k', 'r', 'c']);
const SHOOT_KEYS = new Set(['l', 'f', 'z', ' ']);
const SWITCH_KEYS = new Set(['q', 'tab']);

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouse = { x: 0, y: 0 };
    this.world = { x: 540, y: 340 };
    this.mouseActive = false;         // true once user actually aims/clicks with mouse
    this.mouseAimTimer = 0;           // decays when steering pure keyboard
    this.lastkickUsedMouse = false;

    // Shot charging state (0..1) + clean release buffering.
    this.shootHeld = 0;
    this.mouseShooting = false;
    this.keyShooting = false;
    this.chargeAllowed = false;       // prevents charging a shot while tackling on defense

    // Buffered action timestamps (remaining seconds in buffer window).
    this.buffers = {
      pass: 0,
      loft: 0,
      tackle: 0,
      switch: 0,
      start: 0,
      shotPower: null,
      shotTimer: 0,
    };
    this.uiClick = null;              // { x, y } screen pixel click for menu/HUD buttons
    this.menuKey = null;              // 'left' | 'right' | '1' | '2' | '3' | '4'
    this.tacticKey = null;            // 0 | 1 | 2 when pressing 1, 2, 3 during live match

    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => this.resetHeld());
    canvas.addEventListener('mousemove', (e) => this.onMouseMove(e));
    canvas.addEventListener('mousedown', (e) => this.onMouseDown(e));
    window.addEventListener('mouseup', (e) => this.onMouseUp(e));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  resetHeld() {
    this.keys.clear();
    this.mouseShooting = false;
    this.keyShooting = false;
    this.shootHeld = 0;
  }

  onKey(e, down) {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab'].includes(k)) {
      e.preventDefault();
    }
    if (down) {
      const repeat = e.repeat;
      this.keys.add(k);
      if (repeat) return;

      if (k === 'enter' || k === ' ') {
        this.buffers.start = 0.2;
      }
      if (k === '1' || k === '2' || k === '3' || k === '4') {
        this.menuKey = k;
        if (k !== '4') this.tacticKey = Number(k) - 1;
      }
      if (k === 'arrowleft' || k === 'a') this.menuKey = 'left';
      if (k === 'arrowright' || k === 'd') this.menuKey = 'right';
      if (SWITCH_KEYS.has(k)) {
        this.buffers.switch = PLAYER.inputBufferSeconds;
      }
      if (PASS_KEYS.has(k)) {
        this.lastkickUsedMouse = false;
        this.buffers.pass = PLAYER.inputBufferSeconds;
      }
      if (LOFT_KEYS.has(k)) {
        this.lastkickUsedMouse = false;
        this.buffers.loft = PLAYER.inputBufferSeconds;
      }
      if (SHOOT_KEYS.has(k)) {
        this.lastkickUsedMouse = false;
        this.keyShooting = true;
        this.buffers.tackle = PLAYER.inputBufferSeconds;
      }
    } else {
      this.keys.delete(k);
      if (SHOOT_KEYS.has(k) && this.keyShooting) {
        this.keyShooting = false;
        this.finishCharge();
      }
    }
  }

  onMouseMove(e) {
    const r = this.canvas.getBoundingClientRect();
    const nx = e.clientX - r.left;
    const ny = e.clientY - r.top;
    if (Math.hypot(nx - this.mouse.x, ny - this.mouse.y) > 3) {
      this.mouseActive = true;
      this.mouseAimTimer = 3.5;
    }
    this.mouse.x = nx;
    this.mouse.y = ny;
  }

  onMouseDown(e) {
    this.onMouseMove(e);
    this.mouseActive = true;
    this.mouseAimTimer = 5.0;

    if (e.button === 0) {
      this.lastkickUsedMouse = true;
      this.uiClick = { x: this.mouse.x, y: this.mouse.y };
      this.buffers.pass = PLAYER.inputBufferSeconds;
    } else if (e.button === 2) {
      this.lastkickUsedMouse = true;
      this.mouseShooting = true;
      this.buffers.tackle = PLAYER.inputBufferSeconds;
    } else if (e.button === 1) {
      e.preventDefault();
      this.lastkickUsedMouse = true;
      this.buffers.loft = PLAYER.inputBufferSeconds;
    }
  }

  takeUiClick() {
    const c = this.uiClick;
    this.uiClick = null;
    return c;
  }

  takeMenuKey() {
    const k = this.menuKey;
    this.menuKey = null;
    return k;
  }

  takeTacticKey() {
    const t = this.tacticKey;
    this.tacticKey = null;
    return t;
  }

  onMouseUp(e) {
    if (e.button === 2 && this.mouseShooting) {
      this.mouseShooting = false;
      this.finishCharge();
    }
  }

  finishCharge() {
    if (this.chargeAllowed && this.shootHeld > 0.015) {
      this.buffers.shotPower = Math.max(0.16, Math.min(1, this.shootHeld));
      this.buffers.shotTimer = PLAYER.inputBufferSeconds;
    }
    this.shootHeld = 0;
  }

  cancelCharge() {
    this.shootHeld = 0;
    this.keyShooting = false;
    this.mouseShooting = false;
    this.buffers.shotPower = null;
    this.buffers.shotTimer = 0;
  }

  /** Normalized movement vector from WASD or Arrow keys. */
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

  /** Tick buffers and grow shot power only when attacking / waiting for incoming ball. */
  update(dt, canChargeShot = true) {
    this.chargeAllowed = canChargeShot;
    if (this.mouseAimTimer > 0) {
      this.mouseAimTimer = Math.max(0, this.mouseAimTimer - dt);
    }

    for (const k of ['pass', 'loft', 'tackle', 'switch', 'start']) {
      if (this.buffers[k] > 0) this.buffers[k] = Math.max(0, this.buffers[k] - dt);
    }
    if (this.buffers.shotTimer > 0) {
      this.buffers.shotTimer = Math.max(0, this.buffers.shotTimer - dt);
      if (this.buffers.shotTimer <= 0) this.buffers.shotPower = null;
    }

    const holdingShoot = this.mouseShooting || this.keyShooting;
    if (holdingShoot && canChargeShot) {
      // Smooth ramp: reaches full charge in ~0.78s for snappy arcade responsiveness.
      this.shootHeld = Math.min(1, this.shootHeld + dt * 1.28);
    } else if (!canChargeShot) {
      this.shootHeld = 0;
    }
  }

  /** Peek whether an action is currently buffered without consuming it. */
  has(action) {
    return (this.buffers[action] ?? 0) > 0;
  }

  /** Consume a buffered action edge. */
  take(action) {
    if ((this.buffers[action] ?? 0) > 0) {
      this.buffers[action] = 0;
      return true;
    }
    return false;
  }

  /** Consume a buffered released shot, returning power in 0.16..1 or null. */
  takeShot() {
    if (this.buffers.shotPower !== null && this.buffers.shotTimer > 0) {
      const p = this.buffers.shotPower;
      this.buffers.shotPower = null;
      this.buffers.shotTimer = 0;
      return p;
    }
    return null;
  }
}
