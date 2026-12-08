// The night-broadcast camera: pitch and markings, floodlight cones, goals
// with rippling nets, players with shadows, and the floating ball.

import { FIELD, TEAMS, COLORS, BALL } from './config.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.t = 0;
    this.netRipple = { left: 0, right: 0 };
    // Off-screen turf stripes: mowed bands rendered once.
    this.turf = null;
  }

  /** Fit the whole ground into the window each frame. */
  beginFrame(game, W, H) {
    this.t += 1 / 60;
    const ctx = this.ctx;
    // Keep the backing store matched to the element size (CSS only stretches it).
    if (this.canvas.width !== W || this.canvas.height !== H) {
      this.canvas.width = W;
      this.canvas.height = H;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = COLORS.sky;
    ctx.fillRect(0, 0, W, H);

    // Camera: fit the ground (pitch + stands) with room to spare.
    const viewW = FIELD.length + 2 * FIELD.margin + 2 * 240;
    const viewH = FIELD.width + 2 * FIELD.margin + 2 * 240;
    const scale = Math.min(W / viewW, H / viewH);
    this.scale = scale;
    const cx = FIELD.length / 2, cy = FIELD.width / 2;
    let ox = W / 2 - cx * scale;
    let oy = H / 2 - cy * scale;

    // Screen shake.
    if (game.particles.shake > 0) {
      ox += (Math.random() - 0.5) * 14 * game.particles.shake;
      oy += (Math.random() - 0.5) * 14 * game.particles.shake;
    }
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    this.ox = ox; this.oy = oy;
  }

  /** Screen pixels -> world units, for mouse aim. */
  toWorld(sx, sy) {
    return { x: (sx - this.ox) / this.scale, y: (sy - this.oy) / this.scale };
  }

  /** Full static scene behind the actors: stands, turf, markings, goals. */
  drawStadium(game) {
    const ctx = this.ctx;
    this.drawStands(game);
    this.drawTurf();
    this.drawMarkings();
    this.drawGoals(game);
    this.drawFloodlights();
  }

  drawStands(game) {
    // Dark bank slabs, then the animated crowd, then the roofline.
    const ctx = this.ctx;
    ctx.fillStyle = COLORS.stand;
    const slabW = FIELD.length + 2 * (FIELD.margin + 240);
    ctx.fillRect(-FIELD.margin - 240, -FIELD.margin - 60, slabW, FIELD.width + 2 * (FIELD.margin + 60));
    game.crowd.draw(ctx);
    // Roof edge with floodlight pylons.
    ctx.fillStyle = '#0b0e16';
    ctx.fillRect(-FIELD.margin - 240, -FIELD.margin - 78, slabW, 20);
    ctx.fillRect(-FIELD.margin - 240, FIELD.width + FIELD.margin + 58, slabW, 20);
  }

  drawTurf() {
    const ctx = this.ctx;
    if (!this.turf) {
      // Mowed stripes across the apron, plus a subtle vignette.
      const c = document.createElement('canvas');
      c.width = FIELD.length + 2 * FIELD.margin;
      c.height = FIELD.width + 2 * FIELD.margin;
      const g = c.getContext('2d');
      for (let x = 0; x < c.width; x += 105) {
        g.fillStyle = (x / 105) % 2 === 0 ? COLORS.turfA : COLORS.turfB;
        g.fillRect(x, 0, 105, c.height);
      }
      // Mow texture: faint horizontal sweeps.
      g.globalAlpha = 0.05;
      g.strokeStyle = '#ffffff';
      for (let y = 0; y < c.height; y += 7) {
        g.beginPath(); g.moveTo(0, y); g.lineTo(c.width, y); g.stroke();
      }
      g.globalAlpha = 1;
      this.turf = c;
    }
    ctx.drawImage(this.turf, -FIELD.margin, -FIELD.margin);
  }

  drawMarkings() {
    const ctx = this.ctx;
    ctx.strokeStyle = COLORS.line;
    ctx.lineWidth = 2.2;
    const L = FIELD.length, W = FIELD.width, cy = W / 2;

    // Touchlines and goal lines.
    ctx.strokeRect(0, 0, L, W);

    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(L / 2, 0); ctx.lineTo(L / 2, W);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(L / 2, cy, FIELD.circleRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(L / 2, cy, 4, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.line;
    ctx.fill();

    // Boxes both ends.
    for (const [gx, dir] of [[0, 1], [L, -1]]) {
      ctx.strokeRect(gx, cy - FIELD.boxWidth / 2, FIELD.boxDepth * dir, FIELD.boxWidth);
      ctx.strokeRect(gx, cy - FIELD.sixWidth / 2, FIELD.sixDepth * dir, FIELD.sixWidth);
      // Penalty spots and arcs.
      ctx.fillStyle = COLORS.line;
      ctx.beginPath();
      ctx.arc(gx + dir * 110, cy, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(gx + dir * 110, cy, 92, dir > 0 ? -0.92 : Math.PI - 0.92, dir > 0 ? 0.92 : Math.PI + 0.92);
      ctx.stroke();
      // Corner arcs.
      for (const cy2 of [0, W]) {
        ctx.beginPath();
        ctx.arc(gx, cy2, 12, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  drawGoals(game) {
    const ctx = this.ctx;
    for (const [gx, dir] of [[0, -1], [FIELD.length, 1]]) {
      const top = FIELD.width / 2 - FIELD.goalWidth / 2;
      const bot = FIELD.width / 2 + FIELD.goalWidth / 2;
      const back = gx + dir * FIELD.goalDepth;

      // Net: a grid that ripples when struck (netHit from physics).
      const ripple = this.netRipple[dir < 0 ? 'left' : 'right'];
      ctx.strokeStyle = 'rgba(240,248,255,0.75)';
      ctx.lineWidth = 1;
      const step = 10;
      const wob = (base) => Math.sin(base * 0.8 + ripple * 24) * ripple * 7 * Math.exp(-ripple);
      ctx.beginPath();
      for (let y = top; y <= bot; y += step) {
        ctx.moveTo(gx, y);
        ctx.lineTo(back + wob(y), y + Math.sin(y * 0.1) * ripple * 4);
      }
      for (let d = 0; d <= FIELD.goalDepth; d += step) {
        ctx.moveTo(gx + d + wob(d), top + Math.sin(d * 0.3) * ripple * 3);
        ctx.lineTo(gx + d + wob(d), bot - Math.sin(d * 0.3) * ripple * 3);
      }
      ctx.stroke();

      // Frame: uprights and crossbar with depth shading.
      ctx.strokeStyle = '#f4f8ff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(gx, top - 2); ctx.lineTo(gx, bot + 2);
      ctx.moveTo(gx, top); ctx.lineTo(back, top + 4);
      ctx.moveTo(gx, bot); ctx.lineTo(back, bot - 4);
      ctx.stroke();
      // Crossbar hint (drawn tall in this top-down view as the mouth line).
      ctx.strokeStyle = 'rgba(244,248,255,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(back, top + 4); ctx.lineTo(back, bot - 4);
      ctx.stroke();
    }
  }

  drawFloodlights() {
    const ctx = this.ctx;
    const L = FIELD.length, W = FIELD.width;
    // Four pylons at the corners of the apron.
    const pylons = [
      [-FIELD.margin * 0.7, -FIELD.margin * 0.7],
      [L + FIELD.margin * 0.7, -FIELD.margin * 0.7],
      [-FIELD.margin * 0.7, W + FIELD.margin * 0.7],
      [L + FIELD.margin * 0.7, W + FIELD.margin * 0.7],
    ];
    // Light cones over the pitch.
    ctx.save();
    for (const [px, py] of pylons) {
      const cx = L / 2, cy = W / 2;
      const dx = cx - px, dy = cy - py;
      const len = Math.hypot(dx, dy);
      const spread = 0.42;
      const ang = Math.atan2(dy, dx);
      const flicker = 0.9 + Math.sin(this.t * 37 + px) * 0.05;
      const grad = ctx.createRadialGradient(px, py, 10, px, py, len * 1.15);
      grad.addColorStop(0, `rgba(205,235,255,${0.16 * flicker})`);
      grad.addColorStop(1, 'rgba(205,235,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.arc(px, py, len * 1.15, ang - spread, ang + spread);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Pylons and lamp rigs.
    for (const [px, py] of pylons) {
      ctx.fillStyle = '#0d1019';
      ctx.fillRect(px - 3, py - 3, 6, 6);
      ctx.fillStyle = '#ffe9b0';
      ctx.fillRect(px - 5, py - 5, 10, 3);
      ctx.fillRect(px - 5, py + 2, 10, 3);
      ctx.shadowColor = '#ffe9b0';
      ctx.shadowBlur = 16;
      ctx.fillRect(px - 1, py - 1, 2, 2);
      ctx.shadowBlur = 0;
    }
  }

  /** One player, with shadow, kit, facing wedge and dive pose. */
  drawPlayer(p, game) {
    const ctx = this.ctx;
    const team = TEAMS[p.team];
    const kit = p.isKeeper ? team.gkKit : p.kit;

    // Shadow (pulled slightly toward the nearest floodlight for depth).
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(p.x + 4, p.y + 5, PLAYER_R * 1.05, PLAYER_R * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();

    // Body: a kit-colored disc with trim ring and number.
    ctx.fillStyle = kit;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Facing wedge (a little nose showing run direction).
    const fx = Math.cos(p.facing), fy = Math.sin(p.facing);
    ctx.fillStyle = team.trim;
    ctx.beginPath();
    ctx.moveTo(p.x + fx * (PLAYER_R + 5), p.y + fy * (PLAYER_R + 5));
    ctx.lineTo(p.x + fx * (PLAYER_R - 4) - fy * 5, p.y + fy * (PLAYER_R - 4) + fx * 5);
    ctx.lineTo(p.x + fx * (PLAYER_R - 4) + fy * 5, p.y + fy * (PLAYER_R - 4) - fx * 5);
    ctx.closePath();
    ctx.fill();

    // Number.
    ctx.fillStyle = '#0a1016';
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 1);

    // Dive pose: a stretched halo while the keeper is airborne.
    if (p.diving) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, PLAYER_R + 6, PLAYER_R * 0.5, p.facing, 0, Math.PI * 2);
      ctx.stroke();
    }

    // User's controlled player: a bold ring.
    if (p === game.userPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER_R + 5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  /** The ball: shadow on the turf scaled by height, body raised by z. */
  drawBall(ball) {
    const ctx = this.ctx;
    // Shadow: shrinks and fades as the ball rises.
    const k = 1 / (1 + ball.z / 120);
    ctx.fillStyle = `rgba(0,0,0,${0.38 * k})`;
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y, BALL.radius * k, BALL.radius * 0.55 * k, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ball body, offset up the screen by its height.
    const bx = ball.x, by = ball.y - ball.z * 0.82;
    ctx.save();
    ctx.shadowColor = 'rgba(200,230,255,0.8)';
    ctx.shadowBlur = 6 + Math.min(10, ball.z * 0.05);
    const grad = ctx.createRadialGradient(bx - 3, by - 4, 2, bx, by, BALL.radius);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(1, '#c8d2dd');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(bx, by, BALL.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Panel hint spinning with travel.
    ctx.strokeStyle = 'rgba(30,40,50,0.7)';
    ctx.lineWidth = 1.2;
    const spin = (ball.x + ball.y) * 0.05;
    ctx.beginPath();
    ctx.arc(bx, by, BALL.radius * 0.55, spin, spin + 2.2);
    ctx.stroke();
  }

  /** Aim indicator: a dotted arc from the ball toward the mouse. */
  drawAim(game) {
    const { ball, input } = game;
    if (game.match.state !== 'play') return;
    // Show it whenever the player's team has the ball and the shot is charging,
    // or the user's player is in possession.
    const charging = game.input.shootHeld > 0.02;
    if (ball.owner !== game.userPlayer && !charging) return;
    const ctx = this.ctx;
    const tx = input.world.x, ty = input.world.y;
    const dx = tx - ball.x, dy = ty - ball.y;
    const d = Math.hypot(dx, dy);
    if (d < 20) return;
    ctx.strokeStyle = 'rgba(255,226,102,0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.moveTo(ball.x, ball.y);
    ctx.lineTo(ball.x + dx * 0.5, ball.y + dy * 0.5 - (input.shootHeld * 40));
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);
    // Arrowhead.
    const ang = Math.atan2(dy, dx);
    ctx.fillStyle = 'rgba(255,226,102,0.9)';
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx - Math.cos(ang - 0.4) * 12, ty - Math.sin(ang - 0.4) * 12);
    ctx.lineTo(tx - Math.cos(ang + 0.4) * 12, ty - Math.sin(ang + 0.4) * 12);
    ctx.closePath();
    ctx.fill();
  }

  /** Particles in world space. */
  drawParticles(particles) {
    const ctx = this.ctx;
    for (const p of particles.list) {
      const a = 1 - p.age / p.life;
      ctx.globalAlpha = a * (p.trail ? 0.6 : 1);
      ctx.fillStyle = p.color;
      const py = p.y - (p.z || 0) * 0.82;
      ctx.fillRect(p.x - p.size / 2, py - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    for (const c of particles.confetti) {
      const a = Math.min(1, (c.life - c.age) * 2);
      ctx.globalAlpha = a;
      ctx.fillStyle = c.color;
      const py = c.y - c.z * 0.82;
      ctx.save();
      ctx.translate(c.x, py);
      ctx.rotate(c.rot);
      ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
}

const PLAYER_R = 13;