// Full-Frame Retina 2.5-D Night-Broadcast Stadium Renderer:
// - 0% empty black margins: multi-tier stands, roof catwalk trusses & corner jumbotrons fill 16:9
// - Wet rain-glistening pitch with floodlight reflections, animated LED ad-boards, dugouts & flags
// - Patterned club jerseys, swinging arms & striding cleats, sharp numbers & short nameplates
// - True 2.5-D aerial ball magnification, parabolic loft curve & billowing goal nets.

import { FIELD, TEAMS, COLORS, BALL, PLAYER } from './config.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.t = 0;
    this.dpr = 1;
    this.scale = 1;
    this.ox = 0;
    this.oy = 0;
    this.netRipple = { left: 0, right: 0 };
    this.netRippleY = { left: FIELD.width / 2, right: FIELD.width / 2 };
    this.ledGoalFlash = null;
    this.turf = null;
  }

  /** Set up HiDPI backing store and full-bleed 16:9 stadium camera (zero dead black margins). */
  beginFrame(game, W, H) {
    this.t += 1 / 60;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.dpr = dpr;
    const bw = Math.max(1, Math.round(W * dpr));
    const bh = Math.max(1, Math.round(H * dpr));
    if (this.canvas.width !== bw || this.canvas.height !== bh) {
      this.canvas.width = bw;
      this.canvas.height = bh;
    }

    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#0c1322';
    ctx.fillRect(0, 0, W, H);

    // Zoom slightly closer so pitch & players are bold and commanding while all 4 grandstands frame every edge!
    const viewW = FIELD.length + 390;
    const viewH = FIELD.width + 225;
    const scale = Math.min(W / viewW, H / viewH);
    this.scale = scale;

    const ballFollowX = (game.ball.x - FIELD.length / 2) * 0.04;
    const ballFollowY = (game.ball.y - FIELD.width / 2) * 0.028;
    const cx = FIELD.length / 2 + ballFollowX;
    const cy = FIELD.width / 2 + ballFollowY + 3;
    let ox = W / 2 - cx * scale;
    let oy = H / 2 - cy * scale;

    if (game.particles.shake > 0) {
      const mag = 11 * game.particles.shake;
      ox += Math.sin(this.t * 58) * mag;
      oy += Math.cos(this.t * 49) * mag * 0.8;
    }

    this.ox = ox;
    this.oy = oy;
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, ox * dpr, oy * dpr);
  }

  toWorld(sx, sy) {
    return {
      x: (sx - this.ox) / (this.scale || 1),
      y: (sy - this.oy) / (this.scale || 1),
    };
  }

  beginScreenSpace() {
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  /** Render full-bleed stadium bowl, wet illuminated turf, LED perimeter, dugouts, flags & lower goals. */
  drawStadium(game) {
    this.drawStands(game);
    this.drawTurf();
    if (game.weather) game.weather.drawTurfSplashes(this.ctx);
    this.drawDugouts();
    this.drawMarkings();
    this.drawLedBoards(game);
    this.drawCornerFlags();
    this.drawGoalsBase();
  }

  drawStands(game) {
    const ctx = this.ctx;
    const padX = 420, padY = 300;
    ctx.fillStyle = '#0e1524';
    ctx.fillRect(-padX, -padY, FIELD.length + padX * 2, FIELD.width + padY * 2);

    // Stadium concrete concourse apron surrounding the pitch before the front terrace wall.
    ctx.fillStyle = '#141e30';
    ctx.fillRect(-74, -74, FIELD.length + 148, FIELD.width + 148);
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 2;
    ctx.strokeRect(-72, -72, FIELD.length + 144, FIELD.width + 144);

    game.crowd.draw(ctx);

    // Four corner stadium towers / jumbotron LED screens bridging the grandstands!
    const corners = [
      [-145, -125, TEAMS[0].kit, 'VOL'],
      [FIELD.length + 65, -125, TEAMS[1].kit, 'CSP'],
      [-145, FIELD.width + 82, TEAMS[0].kit, 'LIVE'],
      [FIELD.length + 65, FIELD.width + 82, TEAMS[1].kit, 'CUP'],
    ];
    for (const [jx, jy, col, tag] of corners) {
      ctx.save();
      ctx.fillStyle = '#0b101c';
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(jx, jy, 80, 42, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(24, 38, 64, 0.9)';
      ctx.fillRect(jx + 5, jy + 5, 70, 32);
      ctx.fillStyle = col;
      ctx.font = 'bold 11px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${tag} ${game.match.score[0]}-${game.match.score[1]}`, jx + 40, jy + 21);
      ctx.restore();
    }

    // Stadium roof catwalk steel trusses along top/bottom & left/right outer edges for true arena depth.
    ctx.save();
    ctx.strokeStyle = 'rgba(140, 175, 225, 0.11)';
    ctx.lineWidth = 2;
    for (let x = -340; x <= FIELD.length + 340; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, -260);
      ctx.lineTo(x + 24, -225);
      ctx.lineTo(x + 48, -260);
      ctx.moveTo(x, FIELD.width + 260);
      ctx.lineTo(x + 24, FIELD.width + 225);
      ctx.lineTo(x + 48, FIELD.width + 260);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawTurf() {
    const ctx = this.ctx;
    const pad = 54;
    if (!this.turf) {
      const cw = FIELD.length + 2 * pad;
      const ch = FIELD.width + 2 * pad;
      const c = document.createElement('canvas');
      c.width = cw;
      c.height = ch;
      const g = c.getContext('2d');

      // Deep emerald wet turf apron.
      g.fillStyle = '#0f3c1c';
      g.fillRect(0, 0, cw, ch);

      // Synthetic running/technical border trim.
      g.strokeStyle = 'rgba(200, 240, 255, 0.12)';
      g.lineWidth = 2;
      g.strokeRect(2, 2, cw - 4, ch - 4);

      // Crisp alternating vertical mowed grass bands.
      const turfPad = 24;
      const stripeW = FIELD.length / 12;
      for (let i = -1; i <= 12; i++) {
        const sx = pad + i * stripeW;
        const x0 = Math.max(pad - turfPad, sx);
        const x1 = Math.min(pad + FIELD.length + turfPad, sx + stripeW);
        if (x1 <= x0) continue;
        g.fillStyle = Math.abs(i) % 2 === 0 ? '#1b612e' : '#154e24';
        g.fillRect(x0, pad - turfPad, x1 - x0, FIELD.width + turfPad * 2);
      }

      // Cross-mowed horizontal checkerboard sheen bands.
      const hBands = 8;
      const bandH = FIELD.width / hBands;
      for (let j = 0; j < hBands; j++) {
        if (j % 2 === 0) {
          g.fillStyle = 'rgba(255, 255, 255, 0.03)';
          g.fillRect(pad - turfPad, pad + j * bandH, FIELD.length + turfPad * 2, bandH);
        }
      }

      // Wet-grass specular floodlight reflections pooling from all 4 corner towers!
      const spots = [
        [pad + FIELD.length * 0.22, pad + FIELD.width * 0.24, 290],
        [pad + FIELD.length * 0.78, pad + FIELD.width * 0.24, 290],
        [pad + FIELD.length * 0.22, pad + FIELD.width * 0.76, 290],
        [pad + FIELD.length * 0.78, pad + FIELD.width * 0.76, 290],
        [pad + FIELD.length * 0.50, pad + FIELD.width * 0.50, 380],
      ];
      for (const [sx, sy, rad] of spots) {
        const sheen = g.createRadialGradient(sx, sy, 8, sx, sy, rad);
        sheen.addColorStop(0, 'rgba(200, 248, 255, 0.11)');
        sheen.addColorStop(0.55, 'rgba(155, 235, 200, 0.04)');
        sheen.addColorStop(1, 'rgba(155, 235, 200, 0)');
        g.fillStyle = sheen;
        g.fillRect(0, 0, cw, ch);
      }

      // Fine rain-soaked grass grain strokes.
      g.strokeStyle = 'rgba(195, 255, 215, 0.036)';
      g.lineWidth = 1;
      for (let y = pad - turfPad; y < pad + FIELD.width + turfPad; y += 6) {
        g.beginPath();
        g.moveTo(pad - turfPad, y);
        g.lineTo(pad + FIELD.length + turfPad, y);
        g.stroke();
      }

      // Center pitch tournament emblem watermark & goalmouth wear.
      g.strokeStyle = 'rgba(255,255,255,0.045)';
      g.lineWidth = 14;
      g.beginPath();
      g.arc(pad + FIELD.length / 2, pad + FIELD.width / 2, FIELD.circleRadius * 0.62, 0, Math.PI * 2);
      g.stroke();

      for (const gx of [pad + 18, pad + FIELD.length - 18]) {
        const wear = g.createRadialGradient(gx, pad + FIELD.width / 2, 4, gx, pad + FIELD.width / 2, 58);
        wear.addColorStop(0, 'rgba(115, 98, 58, 0.18)');
        wear.addColorStop(1, 'rgba(115, 98, 58, 0)');
        g.fillStyle = wear;
        g.fillRect(gx - 60, pad + FIELD.width / 2 - 65, 120, 130);
      }

      // Subtle atmospheric apron vignette.
      const vig = g.createRadialGradient(
        pad + FIELD.length / 2, pad + FIELD.width / 2, FIELD.width * 0.42,
        pad + FIELD.length / 2, pad + FIELD.width / 2, FIELD.length * 0.74
      );
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(4, 10, 20, 0.30)');
      g.fillStyle = vig;
      g.fillRect(0, 0, cw, ch);

      this.turf = c;
    }
    ctx.drawImage(this.turf, -pad, -pad);
  }

  /** Team technical areas, dugout canopies, seated substitutes & touchline managers! */
  drawDugouts() {
    const ctx = this.ctx;
    const yBench = FIELD.width + 30;
    for (const [idx, bx] of [[0, FIELD.length * 0.29], [1, FIELD.length * 0.71]]) {
      const team = TEAMS[idx];
      ctx.save();
      // Technical area chalk dashes.
      ctx.strokeStyle = 'rgba(235,248,255,0.34)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 5]);
      ctx.strokeRect(bx - 68, FIELD.width + 7, 136, 38);
      ctx.setLineDash([]);

      // Glass/steel dugout shelter.
      ctx.fillStyle = '#0e1626';
      ctx.fillRect(bx - 56, yBench, 112, 18);
      ctx.fillStyle = team.kit;
      ctx.fillRect(bx - 56, yBench, 112, 3.5);

      // Seated substitutes in training bibs + standing manager on touchline!
      for (let s = -40; s <= 40; s += 20) {
        ctx.fillStyle = s % 40 === 0 ? team.kitDark : team.trim;
        ctx.beginPath();
        ctx.arc(bx + s, yBench + 10, 3.8, 0, Math.PI * 2);
        ctx.fill();
      }
      // Standing coach in dark suit pacing technical box.
      const coachX = bx + (idx === 0 ? 34 : -34) + Math.sin(this.t * 1.6 + idx) * 4;
      ctx.fillStyle = '#1c2436';
      ctx.beginPath();
      ctx.arc(coachX, FIELD.width + 18, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#eab88f';
      ctx.beginPath();
      ctx.arc(coachX, FIELD.width + 17, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  /** Crisp double-pass chalk pitch markings with wet floodlight bloom. */
  drawMarkings() {
    const ctx = this.ctx;
    const L = FIELD.length, W = FIELD.width, cy = W / 2;

    const strokePitchGeometry = (color, width) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.strokeRect(0, 0, L, W);

      ctx.beginPath();
      ctx.moveTo(L / 2, 0);
      ctx.lineTo(L / 2, W);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(L / 2, cy, FIELD.circleRadius, 0, Math.PI * 2);
      ctx.stroke();

      for (const [gx, dir] of [[0, 1], [L, -1]]) {
        ctx.strokeRect(gx, cy - FIELD.boxWidth / 2, FIELD.boxDepth * dir, FIELD.boxWidth);
        ctx.strokeRect(gx, cy - FIELD.sixWidth / 2, FIELD.sixDepth * dir, FIELD.sixWidth);
        ctx.beginPath();
        ctx.arc(
          gx + dir * 114,
          cy,
          92,
          dir > 0 ? -0.90 : Math.PI - 0.90,
          dir > 0 ? 0.90 : Math.PI + 0.90
        );
        ctx.stroke();
      }

      const cr = 15;
      for (const [cx, cy2, a0, a1] of [
        [0, 0, 0, Math.PI / 2],
        [L, 0, Math.PI / 2, Math.PI],
        [L, W, Math.PI, Math.PI * 1.5],
        [0, W, Math.PI * 1.5, Math.PI * 2],
      ]) {
        ctx.beginPath();
        ctx.arc(cx, cy2, cr, a0, a1);
        ctx.stroke();
      }
    };

    strokePitchGeometry('rgba(185, 245, 255, 0.25)', 7);
    strokePitchGeometry(COLORS.line, 2.6);

    ctx.fillStyle = COLORS.line;
    for (const sx of [L / 2, 114, L - 114]) {
      ctx.beginPath();
      ctx.arc(sx, cy, sx === L / 2 ? 4.6 : 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Animated LED advertising perimeter boards with scrolling stadium slogans & goal strobes! */
  drawLedBoards() {
    const ctx = this.ctx;
    const L = FIELD.length, W = FIELD.width;
    const pad = 35;
    const goalFlash = this.ledGoalFlash;
    const flashTeam = goalFlash ? TEAMS[goalFlash.team] : null;
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 12);
    const slogans = ['FLOODLIGHT DERBY', 'AZURE VOLTA', 'NIGHT CUP QF', 'CRIMSON SPURS', 'LIVE BROADCAST', 'MAKE.FUN ARENA'];

    ctx.save();
    const drawHorizontalBoard = (x, y, w, h, showText) => {
      ctx.fillStyle = '#090e1a';
      ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
      const segs = 6;
      const sw = w / segs;
      const phase = Math.floor(this.t * 3);
      for (let i = 0; i < segs; i++) {
        const bg = flashTeam
          ? ((i + Math.floor(this.t * 14)) % 2 === 0 ? flashTeam.kit : '#10182b')
          : (i % 3 === 0 ? '#0c3547' : i % 3 === 1 ? '#18233c' : '#451120');
        ctx.fillStyle = bg;
        ctx.fillRect(x + i * sw + 1.5, y, sw - 3, h);

        // Glowing LED top accent bar.
        ctx.fillStyle = flashTeam ? flashTeam.trim : (i % 3 === 0 ? TEAMS[0].kit : i % 3 === 1 ? '#ffd452' : TEAMS[1].kit);
        ctx.globalAlpha = flashTeam ? 0.8 + 0.2 * pulse : 0.78;
        ctx.fillRect(x + i * sw + 2, y, sw - 4, 2.2);
        ctx.globalAlpha = 1;

        if (showText) {
          ctx.fillStyle = flashTeam ? '#ffffff' : '#e4f3ff';
          ctx.font = 'bold 7.5px "Segoe UI", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const label = flashTeam ? '⚽ GOAL! GOAL! GOAL!' : slogans[(i + phase) % slogans.length];
          ctx.fillText(label, x + i * sw + sw / 2, y + h / 2 + 0.8);
        }
      }
    };

    drawHorizontalBoard(-18, -pad - 13, L + 36, 12, true);
    drawHorizontalBoard(-18, W + pad + 2, L + 36, 11, false);

    // Endline glowing LED boards flanking both goals.
    const mouthTop = W / 2 - FIELD.goalWidth / 2 - 18;
    const mouthBot = W / 2 + FIELD.goalWidth / 2 + 18;
    for (const [bx, col] of [[-pad - 10, TEAMS[0].kit], [L + pad + 1, TEAMS[1].kit]]) {
      ctx.fillStyle = '#090e1a';
      ctx.fillRect(bx, -12, 9, mouthTop + 12);
      ctx.fillRect(bx, mouthBot, 9, W - mouthBot + 12);
      ctx.fillStyle = flashTeam ? flashTeam.kit : col;
      ctx.globalAlpha = flashTeam ? 0.9 : 0.65;
      ctx.fillRect(bx + 2, -8, 5, mouthTop + 4);
      ctx.fillRect(bx + 2, mouthBot + 4, 5, W - mouthBot + 4);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  /** Four animated corner flags fluttering briskly in the rainy night wind. */
  drawCornerFlags() {
    const ctx = this.ctx;
    const corners = [
      [0, 0, TEAMS[0].kit],
      [FIELD.length, 0, TEAMS[1].kit],
      [0, FIELD.width, TEAMS[0].kit],
      [FIELD.length, FIELD.width, TEAMS[1].kit],
    ];
    for (const [cx, cy, color] of corners) {
      const wave = Math.sin(this.t * 9 + cx * 0.02 + cy * 0.02) * 3.8;
      ctx.strokeStyle = '#f0f7ff';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx, cy - 16);
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 16);
      ctx.quadraticCurveTo(cx + 7, cy - 15 + wave * 0.5, cx + 13, cy - 12 + wave);
      ctx.lineTo(cx, cy - 8);
      ctx.closePath();
      ctx.fill();
    }
  }

  /** Lower & back structure of the 2.5-D goals. */
  drawGoalsBase() {
    const ctx = this.ctx;
    const elev = 24;
    for (const [gx, dir, sideKey] of [[0, -1, 'left'], [FIELD.length, 1, 'right']]) {
      const top = FIELD.width / 2 - FIELD.goalWidth / 2;
      const bot = FIELD.width / 2 + FIELD.goalWidth / 2;
      const back = gx + dir * FIELD.goalDepth;
      const ripple = this.netRipple[sideKey];
      const hitY = this.netRippleY[sideKey];

      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath();
      ctx.moveTo(gx, top);
      ctx.lineTo(back, top + 5);
      ctx.lineTo(back, bot - 5);
      ctx.lineTo(gx, bot);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(185,205,232,0.58)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(gx, top);
      ctx.lineTo(back, top + 5);
      ctx.lineTo(back, bot - 5);
      ctx.lineTo(gx, bot);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(236,247,255,0.54)';
      ctx.lineWidth = 1.1;
      const step = 10.5;
      const bulge = (y) => {
        if (ripple <= 0.01) return 0;
        const distFactor = Math.exp(-((y - hitY) ** 2) / 4400);
        return dir * Math.sin(ripple * Math.PI * 3) * ripple * 18 * (0.35 + 0.65 * distFactor);
      };

      ctx.beginPath();
      for (let y = top; y <= bot; y += step) {
        const b = bulge(y);
        ctx.moveTo(gx, y - elev * 0.2);
        ctx.quadraticCurveTo((gx + back) / 2 + b * 0.65, y - elev * 0.55, back + b, y);
      }
      for (let f = 0.15; f <= 1.01; f += 0.17) {
        const xBase = gx + (back - gx) * f;
        ctx.moveTo(xBase, top + 4 * f - elev * (1 - f * 0.55));
        for (let y = top; y <= bot; y += 15) {
          ctx.lineTo(xBase + bulge(y) * f, y - elev * (1 - f) * 0.5);
        }
      }
      ctx.stroke();
    }
  }

  /** Upper 2.5-D goal roof netting, stanchions, uprights & elevated crossbar. */
  drawGoalTopOverlay() {
    const ctx = this.ctx;
    const elev = 24;
    for (const [gx, dir, sideKey, teamIdx] of [[0, -1, 'left', 0], [FIELD.length, 1, 'right', 1]]) {
      const top = FIELD.width / 2 - FIELD.goalWidth / 2;
      const bot = FIELD.width / 2 + FIELD.goalWidth / 2;
      const back = gx + dir * (FIELD.goalDepth * 0.88);
      const ripple = this.netRipple[sideKey];
      const wob = Math.sin(ripple * 22) * ripple * 5.5 * dir;

      ctx.strokeStyle = 'rgba(242,250,255,0.38)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      for (let y = top; y <= bot; y += 11) {
        ctx.moveTo(gx, y - elev);
        ctx.lineTo(back + wob, y - elev * 0.32);
      }
      ctx.moveTo(back + wob, top + 4 - elev * 0.32);
      ctx.lineTo(back + wob, bot - 4 - elev * 0.32);
      ctx.stroke();

      ctx.strokeStyle = TEAMS[teamIdx].kit;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(gx, top - elev);
      ctx.lineTo(back, top + 4 - elev * 0.32);
      ctx.moveTo(gx, bot - elev);
      ctx.lineTo(back, bot - 4 - elev * 0.32);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(gx, top);
      ctx.lineTo(gx, top - elev);
      ctx.moveTo(gx, bot);
      ctx.lineTo(gx, bot - elev);
      ctx.moveTo(gx, top - elev);
      ctx.lineTo(gx, bot - elev);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(gx, top, 4.2, 0, Math.PI * 2);
      ctx.arc(gx, bot, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Tactical pitch guides: parabolic lofted ball trajectory arc, landing reticle, teammate lock & shot arc. */
  drawTacticalGuides(game) {
    const state = game.match.state;
    if (state !== 'play' && state !== 'shootout') return;
    const ctx = this.ctx;
    const { ball, input, userPlayer } = game;

    // 1. 2.5-D Parabolic Aerial Trajectory Curve + Pulsing Turf Landing Ring when ball is lofted!
    if (ball.landing && ball.z > 12) {
      const { x, y, t } = ball.landing;
      const by = ball.y - ball.z * 0.92;
      const pulse = Math.max(9, Math.min(28, 10 + t * 26));

      ctx.save();
      // Dotted 2.5-D flight arc from elevated ball down to predicted turf landing spot!
      ctx.strokeStyle = 'rgba(24, 228, 255, 0.58)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(ball.x, by);
      ctx.quadraticCurveTo((ball.x + x) * 0.5, Math.min(by, y) - ball.z * 0.35, x, y);
      ctx.stroke();

      // Concentric landing target reticle on the wet grass.
      ctx.strokeStyle = 'rgba(24, 228, 255, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(x, y, pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(24, 228, 255, 0.28)';
      ctx.beginPath();
      ctx.arc(x, y, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. Highlighted Pass-Target Teammate Reticle & straight pass-lane preview!
    const targetPlayer = (!ball.owner && ball.intendedReceiver && ball.intendedReceiver.team === 0)
      ? ball.intendedReceiver
      : (game.passPreview ? game.passPreview.player : null);

    if (state === 'play' && targetPlayer && targetPlayer !== ball.owner) {
      ctx.save();
      const r = 22 + Math.sin(this.t * 9) * 2;
      ctx.fillStyle = 'rgba(24, 228, 255, 0.13)';
      ctx.beginPath();
      ctx.arc(targetPlayer.x, targetPlayer.y + 2, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(24, 228, 255, 0.92)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(targetPlayer.x, targetPlayer.y + 2, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.fillStyle = '#18e4ff';
      ctx.beginPath();
      ctx.moveTo(targetPlayer.x, targetPlayer.y - 27);
      ctx.lineTo(targetPlayer.x - 5, targetPlayer.y - 34);
      ctx.lineTo(targetPlayer.x + 5, targetPlayer.y - 34);
      ctx.closePath();
      ctx.fill();

      if (ball.owner === userPlayer) {
        ctx.strokeStyle = 'rgba(24, 228, 255, 0.42)';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.moveTo(ball.x, ball.y);
        ctx.lineTo(targetPlayer.x, targetPlayer.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    } else if (state === 'play' && ball.owner === userPlayer && input.shootHeld <= 0.02) {
      const axis = input.moveAxis();
      const dx = (axis.x || axis.y) ? axis.x : Math.cos(userPlayer.facing);
      const dy = (axis.x || axis.y) ? axis.y : Math.sin(userPlayer.facing);
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.moveTo(ball.x, ball.y);
      ctx.lineTo(ball.x + dx * 150, ball.y + dy * 150);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 3. Shot Aim Trajectory Arc steered by WASD / Arrow direction when charging a shot!
    const charging = input.shootHeld > 0.02;
    if (charging) {
      const axis = input.moveAxis();
      const mouthHalf = FIELD.goalWidth * 0.43;
      const tx = FIELD.length;
      const ty = FIELD.width / 2 + (Math.abs(axis.y) > 0.12 ? Math.sign(axis.y) * Math.min(1, Math.abs(axis.y) * 1.25) * mouthHalf : 0);
      const dx = tx - ball.x, dy = ty - ball.y;
      const d = Math.hypot(dx, dy);
      if (d > 24) {
        const maxLen = Math.min(d, 330);
        const ex = ball.x + (dx / d) * maxLen;
        const ey = ball.y + (dy / d) * maxLen;
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 212, 82, 0.90)';
        ctx.lineWidth = 2.8;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(ball.x, ball.y);
        ctx.quadraticCurveTo((ball.x + ex) / 2, (ball.y + ey) / 2 - input.shootHeld * 38, ex, ey);
        ctx.stroke();
        ctx.setLineDash([]);

        const ang = Math.atan2(ey - ball.y, ex - ball.x);
        ctx.fillStyle = '#ffd452';
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex - Math.cos(ang - 0.42) * 11, ey - Math.sin(ang - 0.42) * 11);
        ctx.lineTo(ex - Math.cos(ang + 0.42) * 11, ey - Math.sin(ang + 0.42) * 11);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  }

  /** Render detailed 2.5-D footballer: patterned jersey, swinging arms, striding cleats, sharp number & short nameplate. */
  drawPlayer(p, game) {
    const ctx = this.ctx;
    const team = TEAMS[p.team];
    const kit = p.isKeeper ? team.gkKit : team.kit;
    const kitDark = p.isKeeper ? '#1f4d14' : team.kitDark;
    const shorts = p.isKeeper ? team.gkShorts : team.shorts;
    const R = PLAYER.radius * 1.44;
    const isUser = p === game.userPlayer;
    const isCarrier = game.ball.owner === p;
    const fx = Math.cos(p.facing), fy = Math.sin(p.facing);

    // 1. Controlled player turf ring, stamina gauge, and curved shot-power gauge!
    if (isUser && game.match.state !== 'title') {
      const ringR = R + 8.5;
      ctx.save();
      ctx.strokeStyle = 'rgba(6, 10, 18, 0.58)';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(p.x, p.y + 2, ringR, 0, Math.PI * 2);
      ctx.stroke();

      const stamFrac = Math.max(0.05, p.stamina / PLAYER.staminaMax);
      ctx.strokeStyle = stamFrac > 0.35 ? '#7cff9b' : '#ff9f1c';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.arc(p.x, p.y + 2, ringR, -Math.PI / 2, -Math.PI / 2 + stamFrac * Math.PI * 2);
      ctx.stroke();

      if (game.input.shootHeld > 0.02) {
        const pwr = game.input.shootHeld;
        ctx.strokeStyle = pwr < 0.45 ? '#7cff9b' : pwr < 0.82 ? '#ffd452' : '#ff2e55';
        ctx.lineWidth = 4.4;
        ctx.shadowColor = ctx.strokeStyle;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(p.x, p.y + 2, ringR + 5.5, Math.PI * 0.78, Math.PI * 0.78 + pwr * Math.PI * 1.44);
        ctx.stroke();
      }

      const cx = p.x + fx * (ringR + 8.5), cy = p.y + 2 + fy * (ringR + 8.5);
      const px2 = -fy, py2 = fx;
      ctx.fillStyle = '#ffd452';
      ctx.beginPath();
      ctx.moveTo(cx + fx * 6.5, cy + fy * 6.5);
      ctx.lineTo(cx - fx * 3 + px2 * 5.8, cy - fy * 3 + py2 * 5.8);
      ctx.lineTo(cx - fx * 3 - px2 * 5.8, cy - fy * 3 - py2 * 5.8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (isCarrier) {
      ctx.save();
      ctx.strokeStyle = team.kit;
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(p.x, p.y + 2, R + 6.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Wet-turf contact shadow.
    const sliding = p.slideTimer > 0;
    const stretch = sliding || p.diving ? 1.48 : 1.0;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(p.x + 2, p.y + 7.5, R * 1.08 * stretch, R * 0.56, sliding || p.diving ? p.facing : 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. Oriented body: animated legs/cleats, swinging arms, patterned club jersey & head!
    ctx.save();
    ctx.translate(p.x, p.y - (p.diving ? 3.5 : 0));
    ctx.rotate(p.facing + Math.PI / 2);

    const stride = p.moving ? Math.sin(p.stride) : 0;
    if (sliding) {
      ctx.fillStyle = team.trim;
      ctx.fillRect(-3.8, -R * 1.44, 7.6, R * 0.9);
      ctx.fillStyle = '#11151f';
      ctx.beginPath();
      ctx.ellipse(0, -R * 1.52, 4.8, 6.8, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const leftY = stride * R * 0.62;
      const rightY = -stride * R * 0.62;
      for (const [lx, ly] of [[-R * 0.37, leftY], [R * 0.37, rightY]]) {
        ctx.fillStyle = shorts;
        ctx.beginPath();
        ctx.arc(lx, ly * 0.55, R * 0.26, 0, Math.PI * 2);
        ctx.fill();

        // White/trim athletic socks
        ctx.fillStyle = team.trim;
        ctx.beginPath();
        ctx.arc(lx, ly * 0.78, R * 0.19, 0, Math.PI * 2);
        ctx.fill();

        // Studded boot
        ctx.fillStyle = '#121622';
        ctx.beginPath();
        ctx.ellipse(lx, ly * 0.98, R * 0.21, R * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Swinging skin-toned forearms/hands in counter-stride!
      for (const [ax, ay] of [[-R * 0.88, -leftY * 0.55], [R * 0.88, -rightY * 0.55]]) {
        ctx.fillStyle = p.skin || '#eab88f';
        ctx.beginPath();
        ctx.arc(ax, ay, R * 0.17, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (p.isKeeper && p.diving) {
      ctx.strokeStyle = kit;
      ctx.lineWidth = 5.2;
      ctx.beginPath();
      ctx.moveTo(-R * 0.5, 0);
      ctx.lineTo(-R * 0.32, -R * 1.4);
      ctx.moveTo(R * 0.5, 0);
      ctx.lineTo(R * 0.32, -R * 1.4);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-R * 0.32, -R * 1.44, 4.5, 0, Math.PI * 2);
      ctx.arc(R * 0.32, -R * 1.44, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Patterned Club Jersey Capsule (clipped to torso ellipse for razor-sharp stripes/sash!).
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, R * 0.97, R * 0.69, 0, 0, Math.PI * 2);
    ctx.clip();

    const bodyGrad = ctx.createLinearGradient(-R, -R * 0.65, R, R * 0.75);
    bodyGrad.addColorStop(0, kit);
    bodyGrad.addColorStop(1, kitDark);
    ctx.fillStyle = bodyGrad;
    ctx.fillRect(-R, -R, R * 2, R * 2);

    if (!p.isKeeper) {
      if (p.team === 0) {
        // Azure Volta: twin crisp white/navy vertical racing stripes!
        ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
        ctx.fillRect(-R * 0.36, -R, R * 0.20, R * 2);
        ctx.fillRect(R * 0.16, -R, R * 0.20, R * 2);
        ctx.fillStyle = 'rgba(8, 28, 52, 0.35)';
        ctx.fillRect(-R * 0.16, -R, R * 0.32, R * 2);
      } else {
        // Crimson Spurs: bold golden diagonal sash + dark crimson center stripe!
        ctx.fillStyle = 'rgba(255, 212, 82, 0.42)';
        ctx.beginPath();
        ctx.moveTo(-R * 0.85, -R * 0.75);
        ctx.lineTo(-R * 0.35, -R * 0.75);
        ctx.lineTo(R * 0.85, R * 0.75);
        ctx.lineTo(R * 0.35, R * 0.75);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();

    // Crisp jersey trim outline & contrasting sleeve cuffs.
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.ellipse(0, 0, R * 0.97, R * 0.69, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = team.trim;
    ctx.beginPath();
    ctx.ellipse(-R * 0.70, 0, R * 0.24, R * 0.34, 0, 0, Math.PI * 2);
    ctx.ellipse(R * 0.70, 0, R * 0.24, R * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();

    // Head + styled hair shifted slightly forward so back squad number reads ultra-cleanly.
    ctx.fillStyle = p.skin || '#eab88f';
    ctx.beginPath();
    ctx.arc(0, -R * 0.17, R * 0.40, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = p.hair || '#231812';
    ctx.beginPath();
    ctx.arc(0, -R * 0.11, R * 0.38, -0.2, Math.PI + 0.2);
    ctx.fill();

    ctx.restore();

    // 4. Razor-sharp upright squad number + active player short nameplate!
    ctx.save();
    ctx.font = 'bold 11.5px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const numY = p.y + 4.5;
    ctx.lineWidth = 3.4;
    ctx.strokeStyle = 'rgba(5, 9, 18, 0.92)';
    ctx.strokeText(String(p.num), p.x, numY);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(p.num), p.x, numY);

    const isLockedTarget = game.passPreview?.player === p || (!game.ball.owner && game.ball.intendedReceiver === p);
    if ((isUser || isCarrier || isLockedTarget) && (game.match.state === 'play' || game.match.state === 'shootout')) {
      const tag = `${p.num} ${p.name}`;
      ctx.font = 'bold 10px "Segoe UI", system-ui, sans-serif';
      const tw = ctx.measureText(tag).width + 11;
      const ty = p.y - R - 16;
      ctx.fillStyle = 'rgba(7, 11, 20, 0.86)';
      ctx.beginPath();
      ctx.roundRect(p.x - tw / 2, ty - 7, tw, 14, 4);
      ctx.fill();
      ctx.strokeStyle = isUser ? 'rgba(255,212,82,0.55)' : 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = isUser ? '#ffd452' : team.kit;
      ctx.fillText(tag, p.x, ty + 0.5);

      if (isUser) {
        ctx.fillStyle = '#ffd452';
        ctx.beginPath();
        ctx.moveTo(p.x, ty - 9);
        ctx.lineTo(p.x - 4.8, ty - 15.5);
        ctx.lineTo(p.x + 4.8, ty - 15.5);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /** True 2.5-D match ball: scales larger toward the camera as height z rises, with separated shadow & comet ribbon. */
  drawBall(ball) {
    const ctx = this.ctx;
    const heightScale = 1 + Math.min(0.58, ball.z * 0.0085);

    // 1. Smooth tapered 2.5-D comet ribbon trail!
    if (ball.history && ball.history.length > 1) {
      ctx.save();
      for (let i = 1; i < ball.history.length; i++) {
        const a = ball.history[i - 1];
        const b = ball.history[i];
        const frac = i / ball.history.length;
        const bScale = 1 + Math.min(0.5, b.z * 0.008);
        ctx.strokeStyle = b.flame
          ? `rgba(255, ${Math.round(105 + frac * 120)}, 55, ${frac * 0.76})`
          : `rgba(110, 238, 255, ${frac * 0.56})`;
        ctx.lineWidth = BALL.radius * (b.flame ? 1.65 : 1.2) * frac * bScale;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y - a.z * 0.92);
        ctx.lineTo(b.x, b.y - b.z * 0.92);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Ground contact shadow on the wet grass (shrinks, fades & separates below as ball rises!).
    const k = 1 / (1 + ball.z / 88);
    ctx.fillStyle = `rgba(0, 0, 0, ${0.48 * k})`;
    ctx.beginPath();
    ctx.ellipse(
      ball.x + ball.z * 0.20,
      ball.y + 3.5 + ball.z * 0.12,
      BALL.radius * 1.42 * k,
      BALL.radius * 0.80 * k,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // 3. Elevated & magnified 2.5-D ball sphere!
    const bx = ball.x;
    const by = ball.y - ball.z * 0.92;
    const R = BALL.radius * 1.35 * heightScale;

    if (ball.kickPulse > 0.05) {
      ctx.save();
      ctx.strokeStyle = ball.shotFlame ? `rgba(255,212,82,${ball.kickPulse * 0.78})` : `rgba(24,228,255,${ball.kickPulse * 0.65})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(bx, by, R + (1 - ball.kickPulse) * 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.shadowColor = ball.shotFlame ? 'rgba(255, 190, 60, 0.95)' : 'rgba(180, 238, 255, 0.82)';
    ctx.shadowBlur = 8 + Math.min(14, ball.z * 0.16);
    const grad = ctx.createRadialGradient(bx - R * 0.32, by - R * 0.36, R * 0.12, bx, by, R);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.66, '#eef5fc');
    grad.addColorStop(1, '#94a9c2');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(bx, by, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Rotating classic championship star/pentagon panels.
    const spin = (ball.x + ball.y) * 0.065;
    ctx.fillStyle = '#121722';
    ctx.beginPath();
    ctx.arc(bx + Math.cos(spin) * R * 0.18, by + Math.sin(spin) * R * 0.18, R * 0.28, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 5; i++) {
      const a = spin + (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.arc(bx + Math.cos(a) * R * 0.68, by + Math.sin(a) * R * 0.68, R * 0.20, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(10, 18, 32, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(bx, by, R, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawParticles(particles) {
    const ctx = this.ctx;
    for (const r of particles.rings) {
      const t = r.age / r.life;
      const rad = r.r0 + (r.r1 - r.r0) * (1 - (1 - t) * (1 - t));
      ctx.save();
      ctx.globalAlpha = (1 - t) * 0.88;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2.8 * (1 - t * 0.55);
      ctx.beginPath();
      ctx.arc(r.x, r.y, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const p of particles.list) {
      const a = 1 - p.age / p.life;
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      const py = p.y - (p.z || 0) * 0.92;
      ctx.beginPath();
      ctx.arc(p.x, py, p.size * 0.62, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (const c of particles.confetti) {
      const a = Math.min(1, (c.life - c.age) * 1.8);
      ctx.globalAlpha = a;
      ctx.fillStyle = c.color;
      const py = c.y - c.z * 0.92;
      ctx.save();
      ctx.translate(c.x, py);
      ctx.rotate(c.rot);
      ctx.fillRect(-c.size / 2, -c.size / 3, c.size, c.size * 0.68);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /** Four blazing corner floodlight towers & volumetric beams sweeping across the rain-lit arena. */
  drawFloodlightBeams() {
    const ctx = this.ctx;
    const L = FIELD.length, W = FIELD.width;
    const pylons = [
      [-115, -110],
      [L + 115, -110],
      [-115, W + 110],
      [L + 115, W + 110],
    ];

    ctx.save();
    for (const [px, py] of pylons) {
      const dx = L / 2 - px, dy = W / 2 - py;
      const len = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      const flicker = 0.95 + Math.sin(this.t * 22 + px) * 0.03;
      const grad = ctx.createRadialGradient(px, py, 10, px, py, len * 1.15);
      grad.addColorStop(0, `rgba(225, 246, 255, ${0.22 * flicker})`);
      grad.addColorStop(0.45, `rgba(190, 232, 255, ${0.08 * flicker})`);
      grad.addColorStop(1, 'rgba(190, 232, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.arc(px, py, len * 1.15, ang - 0.40, ang + 0.40);
      ctx.closePath();
      ctx.fill();

      // Multi-lamp stadium floodlight head rig.
      ctx.fillStyle = '#0c1220';
      ctx.fillRect(px - 10, py - 10, 20, 20);
      ctx.shadowColor = '#fff2c6';
      ctx.shadowBlur = 22;
      ctx.fillStyle = '#fff8e3';
      for (let lx = -6; lx <= 4; lx += 5) {
        ctx.fillRect(px + lx, py - 6, 3.2, 4.5);
        ctx.fillRect(px + lx, py + 1.5, 3.2, 4.5);
      }
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }
}
