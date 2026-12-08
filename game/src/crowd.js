// The terraces: hundreds of fans as colored dots on the stand banks, bobbing
// on the beat, leaping when a chance comes, flashing cameras on big moments.

import { FIELD, TEAMS, COLORS } from './config.js';

export class Crowd {
  constructor() {
    this.fans = [];
    this.flashes = [];
    this.hype = 0.15;
    this.jolt = 0;

    const stand = 95;
    const rows = 7;
    const spacing = 16;
    const seatColors = [];
    for (const t of TEAMS) seatColors.push(t.kit, t.kitDark, t.trim);
    seatColors.push(COLORS.standSeat, '#eaffff', '#8fa3c7');

    const addFan = (x, y, row) => {
      this.fans.push({
        x, y, row,
        color: seatColors[(Math.random() * seatColors.length) | 0],
        phase: Math.random() * Math.PI * 2,
        bobRate: 2.2 + Math.random() * 2.4,
        jump: 0,
        jumper: Math.random() < 0.18,
      });
    };

    // Long stands (top & bottom edges).
    for (let r = 0; r < rows; r++) {
      for (let x = -FIELD.margin; x <= FIELD.length + FIELD.margin; x += spacing * 1.1) {
        addFan(x, -stand - r * spacing, r);
        addFan(x, FIELD.width + stand + r * spacing, r);
      }
    }
    // Ends (left & right, behind the goals).
    for (let r = 0; r < rows; r++) {
      for (let y = -FIELD.margin * 0.5; y <= FIELD.width + FIELD.margin * 0.5; y += spacing * 1.15) {
        addFan(-stand - r * spacing, y, r);
        addFan(FIELD.length + stand + r * spacing, y, r);
      }
    }
  }

  /** Something happened: spike the excitement. */
  excite(amount) {
    this.jolt = Math.min(1.6, this.jolt + amount);
    const count = Math.max(1, Math.round(amount * 26));
    for (let i = 0; i < count; i++) {
      const f = this.fans[(Math.random() * this.fans.length) | 0];
      this.flashes.push({ x: f.x, y: f.y, row: f.row, age: 0, life: 0.16 + Math.random() * 0.1 });
    }
  }

  /** A goal: everyone leaps and the flashes pour down. */
  goalCelebration() {
    this.jolt = 1.8;
    this.hype = 1;
    for (let i = 0; i < 60; i++) {
      const f = this.fans[(Math.random() * this.fans.length) | 0];
      this.flashes.push({ x: f.x, y: f.y, row: f.row, age: 0, life: 0.14 + Math.random() * 0.24 });
    }
  }

  update(dt) {
    this.jolt = Math.max(0, this.jolt - dt * 0.55);
    const energy = Math.min(1, this.hype + this.jolt);
    this.hype = Math.max(0.12, this.hype - dt * 0.05);

    for (const f of this.fans) {
      f.phase += f.bobRate * dt * (0.6 + energy);
      if (energy > 0.55 && f.jumper) f.jump = Math.min(1, f.jump + dt * 4 * energy);
      else f.jump = Math.max(0, f.jump - dt * 2.4);
    }
    for (const fl of this.flashes) fl.age += dt;
    this.flashes = this.flashes.filter((fl) => fl.age < fl.life);
  }

  /** Draw the fans and flashes in world space (renderer transforms set). */
  draw(ctx) {
    for (const f of this.fans) {
      const bob = Math.sin(f.phase) * (1.5 + f.jump * 7) - f.jump * 6;
      const depth = 1 - f.row * 0.06;
      ctx.fillStyle = f.color;
      ctx.globalAlpha = 0.5 + depth * 0.45;
      const s = 3.4 + f.row * 0.25;
      ctx.fillRect(f.x - s / 2, f.y - s / 2 + bob, s, s * 1.4);
    }
    ctx.globalAlpha = 1;

    // Camera flashes: bright stars with a quick bloom.
    for (const fl of this.flashes) {
      const k = 1 - fl.age / fl.life;
      const s = 2 + k * 5;
      ctx.globalAlpha = k;
      ctx.fillStyle = COLORS.flash;
      ctx.beginPath();
      ctx.arc(fl.x, fl.y - 4 - fl.row, s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}