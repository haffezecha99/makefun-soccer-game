// Atmospheric Night-Stadium Weather: fine diagonal floodlit rain streaks,
// wet-turf splash ripples, and glossy pitch floodlight reflections.

import { FIELD } from './config.js';

export class Weather {
  constructor() {
    this.drops = [];
    this.splashes = [];
    const spanX = FIELD.length + 760;
    const spanY = FIELD.width + 540;

    for (let i = 0; i < 165; i++) {
      this.drops.push({
        x: -380 + Math.random() * spanX,
        y: -270 + Math.random() * spanY,
        len: 13 + Math.random() * 14,
        speed: 560 + Math.random() * 240,
        alpha: 0.10 + Math.random() * 0.16,
      });
    }
  }

  update(dt) {
    const minX = -380, maxX = FIELD.length + 380;
    const minY = -270, maxY = FIELD.width + 270;

    for (const d of this.drops) {
      d.x -= d.speed * 0.24 * dt;
      d.y += d.speed * dt;
      if (d.y > maxY || d.x < minX) {
        // Spawn occasional tiny wet-turf splash ripple inside pitch bounds.
        if (this.splashes.length < 28 && Math.random() < 0.28) {
          this.splashes.push({
            x: Math.random() * FIELD.length,
            y: Math.random() * FIELD.width,
            age: 0,
            life: 0.35 + Math.random() * 0.2,
          });
        }
        d.x = minX + Math.random() * (maxX - minX) + 90;
        d.y = minY - Math.random() * 40;
      }
    }

    for (const s of this.splashes) s.age += dt;
    this.splashes = this.splashes.filter((s) => s.age < s.life);
  }

  /** Subtle wet-grass raindrop ripples drawn on the pitch plane before players. */
  drawTurfSplashes(ctx) {
    ctx.save();
    for (const s of this.splashes) {
      const k = s.age / s.life;
      ctx.strokeStyle = `rgba(200, 240, 255, ${(1 - k) * 0.24})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, 2 + k * 7, 1 + k * 3.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Fine silver-blue diagonal rain streaks catching the night floodlights. */
  drawRain(ctx) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.1;
    for (const d of this.drops) {
      ctx.strokeStyle = `rgba(205, 236, 255, ${d.alpha})`;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - d.len * 0.24, d.y + d.len);
      ctx.stroke();
    }
    ctx.restore();
  }
}
