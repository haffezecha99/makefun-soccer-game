// Full-frame 360° multi-tier night-stadium grandstands:
// - Lower bowl + illuminated VIP concourse ribbon + upper deck filling 100% of 16:9 viewport
// - Corner bowl sections, concrete stairways, club fascia banners, scarves & camera strobes.

import { FIELD, TEAMS, COLORS } from './config.js';

export class Crowd {
  constructor() {
    this.fans = [];
    this.flashes = [];
    this.hype = 0.22;
    this.jolt = 0;

    const ROW_H = 15;
    const SEAT_W = 12.5;
    const INNER = 72;

    const paletteHome = [TEAMS[0].kit, TEAMS[0].kitDark, TEAMS[0].trim, '#1e3a5f', '#7fa6d6'];
    const paletteAway = [TEAMS[1].kit, TEAMS[1].kitDark, TEAMS[1].trim, '#3b1c2e', '#c99cb8'];

    this.banks = [];
    const addBank = (aStart, aEnd, ox, oy, ux, uy, dx, dy, rows, side) => {
      this.banks.push({ ox, oy, ux, uy, dx, dy, rows, rowH: ROW_H, aStart, aEnd, side });
      for (let r = 0; r < rows; r++) {
        // Row 7 is the illuminated VIP concourse walkway separating lower & upper bowls!
        if (r === 7) continue;
        for (let a = aStart + 10; a <= aEnd - 10; a += SEAT_W) {
          if (Math.abs(((a + 1200) % 190) - 95) < 8.5) continue;
          if (Math.random() < 0.07) continue;

          const x = ox + ux * a + dx * (r * ROW_H + 6);
          const y = oy + uy * a + dy * (r * ROW_H + 6);
          const homeEnd = x < FIELD.length * 0.52;
          const pal = homeEnd
            ? (Math.random() < 0.82 ? paletteHome : paletteAway)
            : (Math.random() < 0.82 ? paletteAway : paletteHome);

          this.fans.push({
            x,
            y,
            row: r,
            color: pal[(Math.random() * pal.length) | 0],
            head: ['#f0c59f', '#d49a6e', '#8d5838', '#eab88f'][(Math.random() * 4) | 0],
            phase: Math.random() * Math.PI * 2,
            bobRate: 2.3 + Math.random() * 2.4,
            jump: 0,
            jumper: Math.random() < 0.25,
            scarf: Math.random() < 0.14 ? (homeEnd ? TEAMS[0].kit : TEAMS[1].kit) : null,
          });
        }
      }
    };

    // North & South grandstands spanning the entire width of the 16:9 arena.
    addBank(-350, FIELD.length + 350, 0, -INNER, 1, 0, 0, -1, 13, 'top');
    addBank(-350, FIELD.length + 350, 0, FIELD.width + INNER, 1, 0, 0, 1, 13, 'bottom');
    // West (Home Ultras) & East (Away Ultras) deep 2-tier end stands filling 100% of left/right 16:9 frame!
    addBank(-70, FIELD.width + 70, -INNER, 0, 0, 1, -1, 0, 19, 'left');
    addBank(-70, FIELD.width + 70, FIELD.length + INNER, 0, 0, 1, 1, 0, 19, 'right');
  }

  excite(amount) {
    this.jolt = Math.min(1.6, this.jolt + amount);
    const count = Math.max(3, Math.round(amount * 34));
    for (let i = 0; i < count; i++) {
      const f = this.fans[(Math.random() * this.fans.length) | 0];
      if (f) this.flashes.push({ x: f.x, y: f.y, row: f.row, age: 0, life: 0.16 + Math.random() * 0.14 });
    }
  }

  goalCelebration() {
    this.jolt = 1.95;
    this.hype = 1;
    for (let i = 0; i < 110; i++) {
      const f = this.fans[(Math.random() * this.fans.length) | 0];
      if (f) this.flashes.push({ x: f.x, y: f.y, row: f.row, age: 0, life: 0.15 + Math.random() * 0.28 });
    }
  }

  update(dt) {
    this.jolt = Math.max(0, this.jolt - dt * 0.55);
    const energy = Math.min(1, this.hype + this.jolt);
    this.hype = Math.max(0.16, this.hype - dt * 0.05);

    for (const f of this.fans) {
      f.phase += f.bobRate * dt * (0.68 + energy * 1.15);
      if (energy > 0.46 && f.jumper) f.jump = Math.min(1, f.jump + dt * 4.5 * energy);
      else f.jump = Math.max(0, f.jump - dt * 2.5);
    }
    for (const fl of this.flashes) fl.age += dt;
    this.flashes = this.flashes.filter((fl) => fl.age < fl.life);
  }

  draw(ctx) {
    // 1. Stepped concrete tiers + glowing VIP concourse hospitality ribbon at row 7!
    for (const b of this.banks) {
      for (let r = 0; r < b.rows; r++) {
        const cx = b.ox + b.dx * (r * b.rowH);
        const cy = b.oy + b.dy * (r * b.rowH);
        const ex = b.ox + b.dx * ((r + 1) * b.rowH);
        const ey = b.oy + b.dy * ((r + 1) * b.rowH);

        if (r === 7) {
          ctx.fillStyle = '#1b2942';
        } else {
          const shade = 18 + (r % 8) * 3;
          ctx.fillStyle = `rgb(${shade}, ${shade + 7}, ${shade + 18})`;
        }
        ctx.beginPath();
        ctx.moveTo(cx + b.ux * b.aStart, cy + b.uy * b.aStart);
        ctx.lineTo(cx + b.ux * b.aEnd, cy + b.uy * b.aEnd);
        ctx.lineTo(ex + b.ux * b.aEnd, ey + b.uy * b.aEnd);
        ctx.lineTo(ex + b.ux * b.aStart, ey + b.uy * b.aStart);
        ctx.closePath();
        ctx.fill();

        if (r === 7) {
          // Warm stadium concourse accent light strip.
          ctx.strokeStyle = b.side === 'left' ? 'rgba(24,228,255,0.45)' : b.side === 'right' ? 'rgba(255,46,85,0.45)' : 'rgba(255,212,82,0.32)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo((cx + ex) / 2 + b.ux * b.aStart, (cy + ey) / 2 + b.uy * b.aStart);
          ctx.lineTo((cx + ex) / 2 + b.ux * b.aEnd, (cy + ey) / 2 + b.uy * b.aEnd);
          ctx.stroke();
        }
      }

      // Club-colored front terrace balustrade wall.
      ctx.strokeStyle = b.side === 'left' ? TEAMS[0].kit : b.side === 'right' ? TEAMS[1].kit : '#2d4268';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(b.ox + b.ux * b.aStart, b.oy + b.uy * b.aStart);
      ctx.lineTo(b.ox + b.ux * b.aEnd, b.oy + b.uy * b.aEnd);
      ctx.stroke();
    }

    // 2. Animated supporters across all four stands.
    const energy = Math.min(1, this.hype + this.jolt);
    for (const f of this.fans) {
      const bob = Math.sin(f.phase) * (1.2 + f.jump * 5.5) - f.jump * 5;
      const depth = Math.max(0.35, 1 - f.row * 0.032);
      ctx.globalAlpha = 0.55 + depth * 0.4;

      const s = 5.2 + Math.min(8, f.row) * 0.14;
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.roundRect(f.x - s * 0.55, f.y - s * 0.35 + bob, s * 1.1, s * 0.95, 2);
      ctx.fill();

      ctx.fillStyle = f.head;
      ctx.beginPath();
      ctx.arc(f.x, f.y - s * 0.42 + bob, s * 0.33, 0, Math.PI * 2);
      ctx.fill();

      if (f.scarf && energy > 0.34) {
        const wave = Math.sin(f.phase * 1.6) * 3;
        ctx.strokeStyle = f.scarf;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(f.x - 4.5, f.y - s * 0.85 + bob);
        ctx.quadraticCurveTo(f.x, f.y - s * 1.22 + bob + wave, f.x + 4.5, f.y - s * 0.85 + bob);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // 3. Brilliant 4-point star camera strobe flashes across the bowl.
    for (const fl of this.flashes) {
      const k = 1 - fl.age / fl.life;
      const s = 2.8 + k * 7.2;
      ctx.save();
      ctx.globalAlpha = k;
      ctx.fillStyle = COLORS.flash;
      ctx.beginPath();
      ctx.arc(fl.x, fl.y - 3, s * 0.52, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e6f7ff';
      ctx.lineWidth = 1.3;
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
