// Dynamic pitch VFX: expanding kick/save shockwave rings, flying turf blades,
// high-velocity spark bursts, stadium confetti rain, and damped camera punch.

import { TEAMS } from './config.js';

export class Particles {
  constructor() {
    this.list = [];
    this.rings = [];
    this.confetti = [];
    this.shake = 0;
    this.shakeDecay = 4.2;
    this.trailTimer = 0;
  }

  /** Spray lush turf blades and chalk/dew flecks off boots and slide tackles. */
  grass(x, y, count = 6) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 135;
      this.list.push({
        x, y, z: 2 + Math.random() * 4,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        vz: 70 + Math.random() * 130,
        life: 0.38 + Math.random() * 0.28,
        age: 0,
        color: i % 4 === 0 ? '#a9f5bc' : (Math.random() < 0.5 ? '#288a42' : '#1d6630'),
        size: 2.2 + Math.random() * 2.2,
        rot: Math.random() * Math.PI,
      });
    }
  }

  /** Crisp expanding ground/air ring on passes, power shots, saves and post clangs. */
  shockwave(x, y, color = '#ffffff') {
    this.rings.push({
      x, y,
      r0: 7,
      r1: 38,
      color,
      age: 0,
      life: 0.32,
    });
  }

  trailBurst() {
    this.trailTimer = 0.95;
  }

  /** Multi-colored club confetti & streamers pouring over the scoring end. */
  goalConfetti(team, fieldLength, fieldWidth) {
    const cx = team === 0 ? fieldLength - 40 : 40;
    const palette = [TEAMS[team].kit, TEAMS[team].trim, '#ffd452', '#ffffff', '#7cff9b'];
    for (let i = 0; i < 150; i++) {
      this.confetti.push({
        x: cx + (Math.random() - 0.5) * fieldLength * 0.78,
        y: (Math.random() - 0.15) * (fieldWidth + 220),
        z: 150 + Math.random() * 160,
        vz: -42 - Math.random() * 48,
        sway: Math.random() * Math.PI * 2,
        swayRate: 2.4 + Math.random() * 3.4,
        rot: Math.random() * Math.PI,
        color: palette[i % palette.length],
        size: 4.5 + Math.random() * 4.5,
        age: 0,
        life: 2.7 + Math.random() * 0.9,
      });
    }
    this.shake = 1;
  }

  jolt(amount = 0.45) {
    this.shake = Math.max(this.shake, amount);
  }

  update(dt, ball) {
    for (const p of this.list) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vz -= 920 * dt;
      if (p.z < 0) {
        p.z = 0;
        p.vz *= -0.28;
        p.vx *= 0.7;
        p.vy *= 0.7;
      }
    }
    this.list = this.list.filter((p) => p.age < p.life);

    for (const r of this.rings) r.age += dt;
    this.rings = this.rings.filter((r) => r.age < r.life);

    for (const c of this.confetti) {
      c.age += dt;
      c.z += c.vz * dt;
      c.sway += c.swayRate * dt;
      c.x += Math.sin(c.sway) * 26 * dt;
      c.rot += 4.5 * dt;
    }
    this.confetti = this.confetti.filter((c) => c.age < c.life && c.z > -12);

    this.shake = Math.max(0, this.shake - this.shakeDecay * dt);

    // Subtle sparkle embers off thunderbolt shots.
    if (this.trailTimer > 0) {
      this.trailTimer = Math.max(0, this.trailTimer - dt);
      const speed = Math.hypot(ball.vx, ball.vy);
      if (!ball.owner && speed > 520 && Math.random() < 0.65) {
        this.list.push({
          x: ball.x + (Math.random() - 0.5) * 6,
          y: ball.y + (Math.random() - 0.5) * 6,
          z: ball.z,
          vx: (Math.random() - 0.5) * 40,
          vy: (Math.random() - 0.5) * 40,
          vz: 15 + Math.random() * 35,
          life: 0.24,
          age: 0,
          color: ball.shotFlame ? '#ffd452' : '#9cf5ff',
          size: 2.6,
        });
      }
    }
  }
}
