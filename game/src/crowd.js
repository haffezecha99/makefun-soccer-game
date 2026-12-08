// Packed tiered night-stadium terraces on all four sides: stepped concrete
// bowls, stair aisles, club fascia banners, waving scarves and camera flashes.

import { FIELD, TEAMS, COLORS } from './config.js';

export class Crowd {
  constructor() {
    this.fans = [];
    this.flashes = [];
    this.hype = 0.18;
    this.jolt = 0;

    const ROWS = 8;
    const ROW_H = 14.5;
    const SEAT_W = 11.5;
    const INNER = 76;

    const paletteHome = [TEAMS[0].kit, TEAMS[0].kitDark, TEAMS[0].trim, '#20324e', '#8fa8cf'];
    const paletteAway = [TEAMS[1].kit, TEAMS[1].kitDark, TEAMS[1].trim, '#2c1f33', '#b89fb5'];

    this.banks = [];
    const addBank = (aStart, aEnd, ox, oy, ux, uy, dx, dy, side) => {
      this.banks.push({ ox, oy, ux, uy, dx, dy, rows: ROWS, rowH: ROW_H, aStart, aEnd, side });
      for (let r = 0; r < ROWS; r++) {
        for (let a = aStart + 8; a <= aEnd - 8; a += SEAT_W) {
          // Leave concrete stair aisles every ~190 world units!
          if (Math.abs(((a + 900) % 195) - 97) < 9) continue;
          if (Math.random() < 0.08) continue;

          const x = ox + ux * a + dx * (r * ROW_H + 6);
          const y = oy + uy * a + dy * (r * ROW_H + 6);
          const homeEnd = x < FIELD.length * 0.55;
          const pal = homeEnd
            ? (Math.random() < 0.8 ? paletteHome : paletteAway)
            : (Math.random() < 0.8 ? paletteAway : paletteHome);

          this.fans.push({
            x,
            y,
            row: r,
            color: pal[(Math.random() * pal.length) | 0],
            head: ['#f0c59f', '#d49a6e', '#8d5838', '#eab88f'][(Math.random() * 4) | 0],
            phase: Math.random() * Math.PI * 2,
            bobRate: 2.4 + Math.random() * 2.4,
            jump: 0,
            jumper: Math.random() < 0.24,
            scarf: Math.random() < 0.12 ? (homeEnd ? TEAMS[0].kit : TEAMS[1].kit) : null,
          });
        }
      }
    };

    addBank(-FIELD.margin, FIELD.length + FIELD.margin, 0, -INNER, 1, 0, 0, -1, 'top');
    addBank(-FIELD.margin, FIELD.length + FIELD.margin, 0, FIELD.width + INNER, 1, 0, 0, 1, 'bottom');
    addBank(-FIELD.margin * 0.45, FIELD.width + FIELD.margin * 0.45, -INNER, 0, 0, 1, -1, 0, 'left');
    addBank(-FIELD.margin * 0.45, FIELD.width + FIELD.margin * 0.45, FIELD.length + INNER, 0, 0, 1, 1, 0, 'right');
  }

  excite(amount) {
    this.jolt = Math.min(1.6, this.jolt + amount);
    const count = Math.max(2, Math.round(amount * 28));
    for (let i = 0; i < count; i++) {
      const f = this.fans[(Math.random() * this.fans.length) | 0];
      if (f) this.flashes.push({ x: f.x, y: f.y, row: f.row, age: 0, life: 0.15 + Math.random() * 0.12 });
    }
  }

  goalCelebration() {
    this.jolt = 1.9;
    this.hype = 1;
    for (let i = 0; i < 80; i++) {
      const f = this.fans[(Math.random() * this.fans.length) | 0];
      if (f) this.flashes.push({ x: f.x, y: f.y, row: f.row, age: 0, life: 0.14 + Math.random() * 0.26 });
    }
  }

  update(dt) {
    this.jolt = Math.max(0, this.jolt - dt * 0.55);
    const energy = Math.min(1, this.hype + this.jolt);
    this.hype = Math.max(0.14, this.hype - dt * 0.05);

    for (const f of this.fans) {
      f.phase += f.bobRate * dt * (0.65 + energy * 1.1);
      if (energy > 0.48 && f.jumper) f.jump = Math.min(1, f.jump + dt * 4.5 * energy);
      else f.jump = Math.max(0, f.jump - dt * 2.5);
    }
    for (const fl of this.flashes) fl.age += dt;
    this.flashes = this.flashes.filter((fl) => fl.age < fl.life);
  }

  draw(ctx) {
    // 1. Stepped concrete terrace tiers & front fascia wall.
    for (const b of this.banks) {
      for (let r = 0; r < b.rows; r++) {
        const cx = b.ox + b.dx * (r * b.rowH);
        const cy = b.oy + b.dy * (r * b.rowH);
        const ex = b.ox + b.dx * ((r + 1) * b.rowH);
        const ey = b.oy + b.dy * ((r + 1) * b.rowH);
        const shade = 17 + r * 3;
        ctx.fillStyle = `rgb(${shade}, ${shade + 6}, ${shade + 16})`;
        ctx.beginPath();
        ctx.moveTo(cx + b.ux * b.aStart, cy + b.uy * b.aStart);
        ctx.lineTo(cx + b.ux * b.aEnd, cy + b.uy * b.aEnd);
        ctx.lineTo(ex + b.ux * b.aEnd, ey + b.uy * b.aEnd);
        ctx.lineTo(ex + b.ux * b.aStart, ey + b.uy * b.aStart);
        ctx.closePath();
        ctx.fill();
      }

      // Front balustrade trim line.
      ctx.strokeStyle = b.side === 'left' ? TEAMS[0].kitDark : b.side === 'right' ? TEAMS[1].kitDark : '#273654';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(b.ox + b.ux * b.aStart, b.oy + b.uy * b.aStart);
      ctx.lineTo(b.ox + b.ux * b.aEnd, b.oy + b.uy * b.aEnd);
      ctx.stroke();
    }

    // 2. Seated supporters (shoulders + head + waving scarves on big moments!).
    const energy = Math.min(1, this.hype + this.jolt);
    for (const f of this.fans) {
      const bob = Math.sin(f.phase) * (1.2 + f.jump * 5.5) - f.jump * 5;
      const depth = 1 - f.row * 0.045;
      ctx.globalAlpha = 0.62 + depth * 0.35;

      const s = 5.2 + f.row * 0.15;
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.roundRect(f.x - s * 0.55, f.y - s * 0.35 + bob, s * 1.1, s * 0.95, 2);
      ctx.fill();

      ctx.fillStyle = f.head;
      ctx.beginPath();
      ctx.arc(f.x, f.y - s * 0.42 + bob, s * 0.33, 0, Math.PI * 2);
      ctx.fill();

      if (f.scarf && energy > 0.38) {
        const wave = Math.sin(f.phase * 1.6) * 3;
        ctx.strokeStyle = f.scarf;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(f.x - 4, f.y - s * 0.85 + bob);
        ctx.quadraticCurveTo(f.x, f.y - s * 1.2 + bob + wave, f.x + 4, f.y - s * 0.85 + bob);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // 3. Camera strobe flashes across the stands.
    for (const fl of this.flashes) {
      const k = 1 - fl.age / fl.life;
      const s = 2.5 + k * 6.5;
      ctx.save();
      ctx.globalAlpha = k;
      ctx.fillStyle = COLORS.flash;
      ctx.beginPath();
      ctx.arc(fl.x, fl.y - 3, s * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e6f7ff';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(fl.x - s, fl.y - 3);
      ctx.lineTo(fl.x + s, fl.y - 3);
      ctx.moveTo(fl.x, fl.y - 3 - s);
      ctx.lineTo(fl.x, fl.y - 3 + s);
      ctx.stroke();
      ctx.restore();
    }
  }
}
