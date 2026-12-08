// Little bits of life: grass sparks off tackles, the ball's motion trail,
// confetti when a goal goes in, and the camera's celebratory shake.

import { BALL } from './config.js';

export class Particles {
  constructor() {
    this.list = [];
    this.confetti = [];
    this.shake = 0;
    this.shakeDecay = 3.4;
  }

  /** Kick up a spray of turf. */
  grass(x, y, count = 6) {
    for (let i = 0; i < count; i++) {
      this.list.push({
        x, y, z: 2,
        vx: (Math.random() - 0.5) * 160,
        vy: (Math.random() - 0.5) * 160,
        vz: 60 + Math.random() * 120,
        life: 0.5 + Math.random() * 0.3, age: 0,
        color: Math.random() < 0.5 ? '#1d5c2a' : '#2c7a3f',
        size: 2 + Math.random() * 2,
      });
    }
  }

  /** Mark a big kick so the trail follows the ball. */
  trailBurst(ball) {
    this.trailTimer = 0.9;
  }

  /** Confetti rain over the scoring end. */
  goalConfetti(team, fieldLength, fieldWidth) {
    const cx = team === 0 ? fieldLength : 0;
    for (let i = 0; i < 130; i++) {
      this.confetti.push({
        x: cx + (Math.random() - 0.5) * fieldLength * 0.75,
        y: (Math.random() - 0.5) * (fieldWidth + 300),
        z: 180 + Math.random() * 140,
        vz: -40 - Math.random() * 40,
        sway: Math.random() * Math.PI * 2,
        swayRate: 2 + Math.random() * 3,
        rot: Math.random() * Math.PI,
        color: ['#26e2ff', '#ffd166', '#ff3d5a', '#eaffff', '#7cff9b'][i % 5],
        size: 4 + Math.random() * 4,
        age: 0,
        life: 2.6 + Math.random(),
      });
    }
    this.shake = 1;
  }

  /** A jolt for the camera: post hits, big saves, goals. */
  jolt(amount = 0.5) {
    this.shake = Math.max(this.shake, amount);
  }

  update(dt, ball) {
    for (const p of this.list) {
      p.age += dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.z += p.vz * dt; p.vz -= 900 * dt;
      if (p.z < 0) { p.z = 0; p.vz *= -0.3; }
    }
    this.list = this.list.filter((p) => p.age < p.life);

    for (const c of this.confetti) {
      c.age += dt;
      c.z += c.vz * dt;
      c.sway += c.swayRate * dt;
      c.x += Math.sin(c.sway) * 22 * dt;
      c.rot += 4 * dt;
    }
    this.confetti = this.confetti.filter((c) => c.age < c.life && c.z > -10);

    this.shake = Math.max(0, this.shake - this.shakeDecay * dt * this.shake);

    // Ball trail while it moves fast and a big kick is in flight.
    if ((this.trailTimer ?? 0) > 0) {
      this.trailTimer -= dt;
      const speed = Math.hypot(ball.vx, ball.vy);
      if (speed > 380) {
        this.list.push({
          x: ball.x, y: ball.y, z: ball.z,
          vx: 0, vy: 0, vz: 0,
          life: 0.34, age: 0,
          color: 'rgba(255,255,255,0.55)',
          size: BALL.radius * 0.8,
          trail: true,
        });
      }
    }
  }
}