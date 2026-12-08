// Retina 2.5-D night-broadcast stadium renderer:
// - Crisp HiDPI scaling, lush dual-mowed illuminated turf, LED ad-boards, dugouts & corner flags
// - 2.5-D goals with elevated crossbars & billowing net mesh
// - Animated footballers with striding legs/boots, jersey shading, slide tackles & keeper dives
// - Tactical pass-target reticles, aerial landing rings, and comet ball trails.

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

  /** Set up HiDPI backing store and broadcast stadium camera transform. */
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
    ctx.fillStyle = COLORS.sky;
    ctx.fillRect(0, 0, W, H);

    // Frame the full pitch + stadium perimeter cleanly with slight dynamic ball follow.
    const apronX = 112, apronY = 104;
    const fit = 0.90;
    const viewW = (FIELD.length + 2 * apronX) / fit;
    const viewH = (FIELD.width + 2 * apronY) / fit;
    const scale = Math.min(W / viewW, H / viewH);
    this.scale = scale;

    const ballFollowX = (game.ball.x - FIELD.length / 2) * 0.035;
    const ballFollowY = (game.ball.y - FIELD.width / 2) * 0.025;
    const cx = FIELD.length / 2 + ballFollowX;
    const cy = FIELD.width / 2 + ballFollowY + 4;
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

  /** Convert CSS pixel coordinates (mouse) into world pitch coordinates. */
  toWorld(sx, sy) {
    return {
      x: (sx - this.ox) / (this.scale || 1),
      y: (sy - this.oy) / (this.scale || 1),
    };
  }

  /** Reset transform to HiDPI CSS pixel coordinates for crisp HUD drawing. */
  beginScreenSpace() {
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  /** Render stadium stands, lush pitch, markings, LED perimeter boards, flags & lower goals. */
  drawStadium(game) {
    this.drawStands(game);
    this.drawTurf();
    this.drawDugouts();
    this.drawMarkings();
    this.drawLedBoards(game);
    this.drawCornerFlags();
    this.drawGoalsBase();
  }

  drawStands(game) {
    const ctx = this.ctx;
    const slabW = FIELD.length + 2 * (FIELD.margin + 260);
    ctx.fillStyle = COLORS.stand;
    ctx.fillRect(-FIELD.margin - 260, -FIELD.margin - 90, slabW, FIELD.width + 2 * (FIELD.margin + 90));
    game.crowd.draw(ctx);

    // Architectural stadium canopy shadow & roof fascia girders.
    ctx.fillStyle = '#090d16';
    ctx.fillRect(-FIELD.margin - 260, -FIELD.margin - 98, slabW, 22);
    ctx.fillRect(-FIELD.margin - 260, FIELD.width + FIELD.margin + 76, slabW, 22);
  }

  drawTurf() {
    const ctx = this.ctx;
    const pad = 54; // Sits cleanly inside the four surrounding stadium crowd stands!
    if (!this.turf) {
      const cw = FIELD.length + 2 * pad;
      const ch = FIELD.width + 2 * pad;
      const c = document.createElement('canvas');
      c.width = cw;
      c.height = ch;
      const g = c.getContext('2d');

      // Outer darker turf apron framing the pitch inside the stadium bowl.
      g.fillStyle = COLORS.turfApron;
      g.fillRect(0, 0, cw, ch);

      // Subtle track / technical border around the grass apron.
      g.strokeStyle = 'rgba(255,255,255,0.10)';
      g.lineWidth = 2;
      g.strokeRect(2, 2, cw - 4, ch - 4);

      // Lush alternating vertical mowed grass bands inside the pitch + apron border.
      const turfPad = 24;
      const stripeW = FIELD.length / 12;
      for (let i = -1; i <= 12; i++) {
        const sx = pad + i * stripeW;
        const x0 = Math.max(pad - turfPad, sx);
        const x1 = Math.min(pad + FIELD.length + turfPad, sx + stripeW);
        if (x1 <= x0) continue;
        g.fillStyle = Math.abs(i) % 2 === 0 ? COLORS.turfA : COLORS.turfB;
        g.fillRect(x0, pad - turfPad, x1 - x0, FIELD.width + turfPad * 2);
      }

      // Cross-mowed horizontal sheen bands for authentic broadcast stadium texture.
      const hBands = 8;
      const bandH = FIELD.width / hBands;
      for (let j = 0; j < hBands; j++) {
        if (j % 2 === 0) {
          g.fillStyle = 'rgba(255, 255, 255, 0.026)';
          g.fillRect(pad - turfPad, pad + j * bandH, FIELD.length + turfPad * 2, bandH);
        }
      }

      // Fine grass grain strokes.
      g.strokeStyle = 'rgba(180,255,200,0.032)';
      g.lineWidth = 1;
      for (let y = pad - turfPad; y < pad + FIELD.width + turfPad; y += 6) {
        g.beginPath();
        g.moveTo(pad - turfPad, y);
        g.lineTo(pad + FIELD.length + turfPad, y);
        g.stroke();
      }

      // Subtle center-pitch watermark ring & goalmouth wear patches.
      g.strokeStyle = 'rgba(255,255,255,0.035)';
      g.lineWidth = 14;
      g.beginPath();
      g.arc(pad + FIELD.length / 2, pad + FIELD.width / 2, FIELD.circleRadius * 0.62, 0, Math.PI * 2);
      g.stroke();

      for (const gx of [pad + 18, pad + FIELD.length - 18]) {
        const wear = g.createRadialGradient(gx, pad + FIELD.width / 2, 4, gx, pad + FIELD.width / 2, 58);
        wear.addColorStop(0, 'rgba(120, 105, 62, 0.16)');
        wear.addColorStop(1, 'rgba(120, 105, 62, 0)');
        g.fillStyle = wear;
        g.fillRect(gx - 60, pad + FIELD.width / 2 - 65, 120, 130);
      }

      // Warm central floodlight pool + rich dark stadium edge vignette so kits & ball pop!
      const glow = g.createRadialGradient(
        pad + FIELD.length / 2, pad + FIELD.width / 2, 60,
        pad + FIELD.length / 2, pad + FIELD.width / 2, FIELD.length * 0.72
      );
      glow.addColorStop(0, 'rgba(190, 255, 220, 0.10)');
      glow.addColorStop(0.65, 'rgba(120, 220, 175, 0.02)');
      glow.addColorStop(1, 'rgba(4, 8, 16, 0.36)');
      g.fillStyle = glow;
      g.fillRect(0, 0, cw, ch);

      this.turf = c;
    }
    ctx.drawImage(this.turf, -pad, -pad);
  }

  /** Team technical areas & dugouts on the touchline apron. */
  drawDugouts() {
    const ctx = this.ctx;
    const yTop = FIELD.width + 32;
    for (const [idx, bx] of [[0, FIELD.length * 0.30], [1, FIELD.length * 0.70]]) {
      const team = TEAMS[idx];
      // Dashed technical box.
      ctx.save();
      ctx.strokeStyle = 'rgba(235,248,255,0.28)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 5]);
      ctx.strokeRect(bx - 64, FIELD.width + 10, 128, 34);
      ctx.setLineDash([]);

      // Bench canopy & team color trim.
      ctx.fillStyle = '#151d2c';
      ctx.fillRect(bx - 52, yTop, 104, 16);
      ctx.fillStyle = team.kit;
      ctx.fillRect(bx - 52, yTop, 104, 3);
      ctx.restore();
    }
  }

  /** Crisp double-pass chalk pitch markings (bloom + bright chalk). */
  drawMarkings() {
    const ctx = this.ctx;
    const L = FIELD.length, W = FIELD.width, cy = W / 2;

    const strokePitchGeometry = (color, width) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;

      // Outer touchlines & goal lines.
      ctx.strokeRect(0, 0, L, W);

      // Halfway line & center circle.
      ctx.beginPath();
      ctx.moveTo(L / 2, 0);
      ctx.lineTo(L / 2, W);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(L / 2, cy, FIELD.circleRadius, 0, Math.PI * 2);
      ctx.stroke();

      for (const [gx, dir] of [[0, 1], [L, -1]]) {
        // 18-yard penalty area & 6-yard goal area.
        ctx.strokeRect(gx, cy - FIELD.boxWidth / 2, FIELD.boxDepth * dir, FIELD.boxWidth);
        ctx.strokeRect(gx, cy - FIELD.sixWidth / 2, FIELD.sixDepth * dir, FIELD.sixWidth);

        // Penalty arc outside the box.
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

      // Interior quarter-circle corner arcs!
      const cr = 14;
      const corners = [
        [0, 0, 0, Math.PI / 2],
        [L, 0, Math.PI / 2, Math.PI],
        [L, W, Math.PI, Math.PI * 1.5],
        [0, W, Math.PI * 1.5, Math.PI * 2],
      ];
      for (const [cx, cy2, a0, a1] of corners) {
        ctx.beginPath();
        ctx.arc(cx, cy2, cr, a0, a1);
        ctx.stroke();
      }
    };

    strokePitchGeometry(COLORS.lineGlow, 6.5);
    strokePitchGeometry(COLORS.line, 2.5);

    // Center kick-off spot & penalty spots.
    ctx.fillStyle = COLORS.line;
    for (const sx of [L / 2, 114, L - 114]) {
      ctx.beginPath();
      ctx.arc(sx, cy, sx === L / 2 ? 4.4 : 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Glowing LED advertising perimeter boards around the stadium apron; flashes on goals! */
  drawLedBoards() {
    const ctx = this.ctx;
    const L = FIELD.length, W = FIELD.width;
    const pad = 34;
    const goalFlash = this.ledGoalFlash;
    const flashTeam = goalFlash ? TEAMS[goalFlash.team] : null;
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 14);

    ctx.save();
    // Top & bottom long LED ribbons.
    const drawRibbon = (x, y, w, h) => {
      ctx.fillStyle = '#0c1220';
      ctx.fillRect(x, y, w, h);
      const segs = 12;
      const sw = w / segs;
      for (let i = 0; i < segs; i++) {
        let c;
        if (flashTeam) {
          c = (i + Math.floor(this.t * 12)) % 2 === 0 ? flashTeam.kit : flashTeam.trim;
        } else {
          c = i % 3 === 0 ? TEAMS[0].kit : i % 3 === 1 ? '#1e2f4d' : TEAMS[1].kit;
        }
        ctx.globalAlpha = flashTeam ? 0.75 + 0.25 * pulse : 0.55;
        ctx.fillStyle = c;
        ctx.fillRect(x + i * sw + 2, y + 2, sw - 4, h - 4);
      }
      ctx.globalAlpha = 1;
    };

    drawRibbon(-16, -pad - 9, L + 32, 8);
    drawRibbon(-16, W + pad + 1, L + 32, 8);

    // Endline LED boards flanking the goals.
    const mouthTop = W / 2 - FIELD.goalWidth / 2 - 18;
    const mouthBot = W / 2 + FIELD.goalWidth / 2 + 18;
    for (const bx of [-pad - 8, L + pad]) {
      ctx.fillStyle = '#0c1220';
      ctx.fillRect(bx, -10, 8, mouthTop + 10);
      ctx.fillRect(bx, mouthBot, 8, W - mouthBot + 10);
      ctx.fillStyle = flashTeam ? flashTeam.kit : (bx < 0 ? TEAMS[0].kit : TEAMS[1].kit);
      ctx.globalAlpha = flashTeam ? 0.85 : 0.5;
      ctx.fillRect(bx + 2, -6, 4, mouthTop + 2);
      ctx.fillRect(bx + 2, mouthBot + 4, 4, W - mouthBot + 2);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  /** Four animated corner flags fluttering in the night breeze. */
  drawCornerFlags() {
    const ctx = this.ctx;
    const corners = [
      [0, 0, TEAMS[0].kit],
      [FIELD.length, 0, TEAMS[1].kit],
      [0, FIELD.width, TEAMS[0].kit],
      [FIELD.length, FIELD.width, TEAMS[1].kit],
    ];
    for (const [cx, cy, color] of corners) {
      const wave = Math.sin(this.t * 7 + cx * 0.02 + cy * 0.02) * 3;
      ctx.strokeStyle = '#e8f1ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx, cy - 14);
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 14);
      ctx.lineTo(cx + 10, cy - 11 + wave * 0.6);
      ctx.lineTo(cx, cy - 7);
      ctx.closePath();
      ctx.fill();
    }
  }

  /** Lower & back structure of the 2.5-D goals (drawn before players/ball). */
  drawGoalsBase() {
    const ctx = this.ctx;
    const elev = 22; // 2.5-D vertical screen projection of crossbar height
    for (const [gx, dir, sideKey] of [[0, -1, 'left'], [FIELD.length, 1, 'right']]) {
      const top = FIELD.width / 2 - FIELD.goalWidth / 2;
      const bot = FIELD.width / 2 + FIELD.goalWidth / 2;
      const back = gx + dir * FIELD.goalDepth;
      const ripple = this.netRipple[sideKey];
      const hitY = this.netRippleY[sideKey];

      // Goal floor shadow.
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.moveTo(gx, top);
      ctx.lineTo(back, top + 5);
      ctx.lineTo(back, bot - 5);
      ctx.lineTo(gx, bot);
      ctx.closePath();
      ctx.fill();

      // Ground back stanchion frame.
      ctx.strokeStyle = 'rgba(180,198,224,0.55)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(gx, top);
      ctx.lineTo(back, top + 5);
      ctx.lineTo(back, bot - 5);
      ctx.lineTo(gx, bot);
      ctx.stroke();

      // Billowing vertical & back net mesh!
      ctx.strokeStyle = 'rgba(232,245,255,0.48)';
      ctx.lineWidth = 1.05;
      const step = 11;
      const bulge = (y) => {
        if (ripple <= 0.01) return 0;
        const distFactor = Math.exp(-((y - hitY) ** 2) / 4200);
        return dir * Math.sin(ripple * Math.PI * 3) * ripple * 16 * (0.35 + 0.65 * distFactor);
      };

      ctx.beginPath();
      // Horizontal net cords from front post plane back to rear net.
      for (let y = top; y <= bot; y += step) {
        const b = bulge(y);
        ctx.moveTo(gx, y - elev * 0.2);
        ctx.quadraticCurveTo((gx + back) / 2 + b * 0.6, y - elev * 0.55, back + b, y);
      }
      // Rear vertical net cords running top-to-bottom.
      for (let f = 0.15; f <= 1.01; f += 0.17) {
        const xBase = gx + (back - gx) * f;
        ctx.moveTo(xBase, top + 4 * f - elev * (1 - f * 0.55));
        for (let y = top; y <= bot; y += 16) {
          ctx.lineTo(xBase + bulge(y) * f, y - elev * (1 - f) * 0.5);
        }
      }
      ctx.stroke();
    }
  }

  /** Upper 2.5-D goal roof netting, front posts & elevated crossbar (drawn over low balls & keepers!). */
  drawGoalTopOverlay() {
    const ctx = this.ctx;
    const elev = 22;
    for (const [gx, dir, sideKey, teamIdx] of [[0, -1, 'left', 0], [FIELD.length, 1, 'right', 1]]) {
      const top = FIELD.width / 2 - FIELD.goalWidth / 2;
      const bot = FIELD.width / 2 + FIELD.goalWidth / 2;
      const back = gx + dir * (FIELD.goalDepth * 0.88);
      const ripple = this.netRipple[sideKey];
      const wob = Math.sin(ripple * 22) * ripple * 5 * dir;

      // Top roof net mesh connecting elevated crossbar to rear stanchion!
      ctx.strokeStyle = 'rgba(240,248,255,0.34)';
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      for (let y = top; y <= bot; y += 12) {
        ctx.moveTo(gx, y - elev);
        ctx.lineTo(back + wob, y - elev * 0.32);
      }
      ctx.moveTo(back + wob, top + 4 - elev * 0.32);
      ctx.lineTo(back + wob, bot - 4 - elev * 0.32);
      ctx.stroke();

      // Side stanchion support bars in club trim color.
      ctx.strokeStyle = TEAMS[teamIdx].kit;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(gx, top - elev);
      ctx.lineTo(back, top + 4 - elev * 0.32);
      ctx.moveTo(gx, bot - elev);
      ctx.lineTo(back, bot - 4 - elev * 0.32);
      ctx.stroke();

      // Vertical front posts rising from turf (gx, top) -> (gx, top - elev) and (gx, bot) -> (gx, bot - elev).
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(gx, top);
      ctx.lineTo(gx, top - elev);
      ctx.moveTo(gx, bot);
      ctx.lineTo(gx, bot - elev);
      // Elevated horizontal crossbar!
      ctx.moveTo(gx, top - elev);
      ctx.lineTo(gx, bot - elev);
      ctx.stroke();

      // Crisp post base collars on the goal line.
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(gx, top, 4, 0, Math.PI * 2);
      ctx.arc(gx, bot, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Tactical pitch overlays: pass-target reticle, aerial ball landing ring, and shot aim arc. */
  drawTacticalGuides(game) {
    if (game.match.state !== 'play') return;
    const ctx = this.ctx;
    const { ball, input, userPlayer } = game;

    // 1. Aerial ball landing target ring on the grass when a lofted pass/shot is in flight!
    if (ball.landing && ball.z > 14) {
      const { x, y, t } = ball.landing;
      const pulse = Math.max(8, Math.min(28, 10 + t * 26));
      ctx.save();
      ctx.strokeStyle = 'rgba(24, 228, 255, 0.72)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(x, y, pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(24, 228, 255, 0.25)';
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. Highlighted Pass-Target Teammate Reticle & exact straight pass-lane preview!
    const targetPlayer = (!ball.owner && ball.intendedReceiver && ball.intendedReceiver.team === 0)
      ? ball.intendedReceiver
      : (game.passPreview ? game.passPreview.player : null);

    if (targetPlayer && targetPlayer !== ball.owner) {
      ctx.save();
      const r = 22 + Math.sin(this.t * 9) * 2;
      // Crisp glowing teammate lock-on ring + subtle fill!
      ctx.fillStyle = 'rgba(24, 228, 255, 0.12)';
      ctx.beginPath();
      ctx.arc(targetPlayer.x, targetPlayer.y + 2, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(24, 228, 255, 0.92)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(targetPlayer.x, targetPlayer.y + 2, r, 0, Math.PI * 2);
      ctx.stroke();

      // Overhead cyan lock triangle so locked teammate stands out instantly!
      ctx.setLineDash([]);
      ctx.fillStyle = '#18e4ff';
      ctx.beginPath();
      ctx.moveTo(targetPlayer.x, targetPlayer.y - 26);
      ctx.lineTo(targetPlayer.x - 5, targetPlayer.y - 33);
      ctx.lineTo(targetPlayer.x + 5, targetPlayer.y - 33);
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
    } else if (ball.owner === userPlayer && input.shootHeld <= 0.02) {
      // No teammate in the ±32° cone: show exact straight WASD/facing pass line into open space!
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

    // 3. Shot Aim Trajectory Arc steered purely by WASD / Arrow direction when charging a shot!
    const charging = input.shootHeld > 0.02;
    if (charging) {
      const axis = input.moveAxis();
      const mouthHalf = FIELD.goalWidth * 0.43;
      const tx = FIELD.length;
      const ty = FIELD.width / 2 + (Math.abs(axis.y) > 0.12 ? Math.sign(axis.y) * Math.min(1, Math.abs(axis.y) * 1.25) * mouthHalf : 0);
      const dx = tx - ball.x, dy = ty - ball.y;
      const d = Math.hypot(dx, dy);
      if (d > 24) {
        const maxLen = Math.min(d, 320);
        const ex = ball.x + (dx / d) * maxLen;
        const ey = ball.y + (dy / d) * maxLen;
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 212, 82, 0.88)';
        ctx.lineWidth = 2.6;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(ball.x, ball.y);
        ctx.quadraticCurveTo(
          (ball.x + ex) / 2,
          (ball.y + ey) / 2 - input.shootHeld * 34,
          ex,
          ey
        );
        ctx.stroke();
        ctx.setLineDash([]);

        const ang = Math.atan2(ey - ball.y, ex - ball.x);
        ctx.fillStyle = '#ffd452';
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex - Math.cos(ang - 0.42) * 10, ey - Math.sin(ang - 0.42) * 10);
        ctx.lineTo(ex - Math.cos(ang + 0.42) * 10, ey - Math.sin(ang + 0.42) * 10);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  }

  /** Render an animated 2.5-D footballer: turf ring, stamina/shot gauge, legs, kit, head & number. */
  drawPlayer(p, game) {
    const ctx = this.ctx;
    const team = TEAMS[p.team];
    const kit = p.isKeeper ? team.gkKit : team.kit;
    const kitDark = p.isKeeper ? '#1f4d14' : team.kitDark;
    const shorts = p.isKeeper ? team.gkShorts : team.shorts;
    const R = PLAYER.radius * 1.38;
    const isUser = p === game.userPlayer;
    const isCarrier = game.ball.owner === p;
    const fx = Math.cos(p.facing), fy = Math.sin(p.facing);

    // 1. Controlled player turf aura, stamina arc, and live shot-charge arc!
    if (isUser && game.match.state !== 'title') {
      const ringR = R + 8;
      ctx.save();
      // Base dark track ring.
      ctx.strokeStyle = 'rgba(6, 10, 18, 0.55)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(p.x, p.y + 2, ringR, 0, Math.PI * 2);
      ctx.stroke();

      // Stamina arc around the controlled player.
      const stamFrac = Math.max(0.04, p.stamina / PLAYER.staminaMax);
      ctx.strokeStyle = stamFrac > 0.35 ? '#7cff9b' : '#ff9f1c';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(p.x, p.y + 2, ringR, -Math.PI / 2, -Math.PI / 2 + stamFrac * Math.PI * 2);
      ctx.stroke();

      // Shot power charge arc right outside the player ring so eyes stay on the action!
      if (game.input.shootHeld > 0.02) {
        const pwr = game.input.shootHeld;
        ctx.strokeStyle = pwr < 0.45 ? '#7cff9b' : pwr < 0.82 ? '#ffd452' : '#ff2e55';
        ctx.lineWidth = 4.2;
        ctx.shadowColor = ctx.strokeStyle;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(p.x, p.y + 2, ringR + 5.5, Math.PI * 0.8, Math.PI * 0.8 + pwr * Math.PI * 1.4);
        ctx.stroke();
      }

      // Directional facing chevron outside the ring.
      const cx = p.x + fx * (ringR + 8), cy = p.y + 2 + fy * (ringR + 8);
      const px2 = -fy, py2 = fx;
      ctx.fillStyle = '#ffd452';
      ctx.beginPath();
      ctx.moveTo(cx + fx * 6, cy + fy * 6);
      ctx.lineTo(cx - fx * 3 + px2 * 5.5, cy - fy * 3 + py2 * 5.5);
      ctx.lineTo(cx - fx * 3 - px2 * 5.5, cy - fy * 3 - py2 * 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (isCarrier) {
      // Subtle team-colored possession ring under AI ball carrier.
      ctx.save();
      ctx.strokeStyle = team.kit;
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(p.x, p.y + 2, R + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Contact ground shadow (elongated during slide tackles or keeper dives).
    const sliding = p.slideTimer > 0;
    const stretch = sliding || p.diving ? 1.45 : 1.0;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(p.x + 2, p.y + 7, R * 1.08 * stretch, R * 0.56, sliding || p.diving ? p.facing : 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. Oriented footballer body, animated striding legs/boots, kit & head!
    ctx.save();
    ctx.translate(p.x, p.y - (p.diving ? 3 : 0));
    ctx.rotate(p.facing + Math.PI / 2);

    // Animated striding legs & cleats (forward is -Y in this rotated frame).
    const stride = p.moving ? Math.sin(p.stride) : 0;
    if (sliding) {
      // Extended front sliding leg & boot!
      ctx.fillStyle = team.trim;
      ctx.fillRect(-3.5, -R * 1.42, 7, R * 0.85);
      ctx.fillStyle = '#11151f';
      ctx.beginPath();
      ctx.ellipse(0, -R * 1.5, 4.5, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const leftY = stride * R * 0.58;
      const rightY = -stride * R * 0.58;
      for (const [lx, ly] of [[-R * 0.36, leftY], [R * 0.36, rightY]]) {
        // Shorts / sock hint
        ctx.fillStyle = shorts;
        ctx.beginPath();
        ctx.arc(lx, ly * 0.55, R * 0.25, 0, Math.PI * 2);
        ctx.fill();
        // Cleat / boot
        ctx.fillStyle = '#141824';
        ctx.beginPath();
        ctx.ellipse(lx, ly * 0.95, R * 0.2, R * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = team.trim;
        ctx.fillRect(lx - 1.5, ly * 0.95 - 2, 3, 2);
      }
    }

    // Goalkeeper outstretched arms & gloves when diving!
    if (p.isKeeper && p.diving) {
      ctx.strokeStyle = kit;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-R * 0.5, 0);
      ctx.lineTo(-R * 0.3, -R * 1.35);
      ctx.moveTo(R * 0.5, 0);
      ctx.lineTo(R * 0.3, -R * 1.35);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-R * 0.3, -R * 1.4, 4.2, 0, Math.PI * 2);
      ctx.arc(R * 0.3, -R * 1.4, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Torso / Jersey capsule with rich two-tone shading & crisp trim!
    const bodyGrad = ctx.createLinearGradient(-R, -R * 0.6, R, R * 0.7);
    bodyGrad.addColorStop(0, kit);
    bodyGrad.addColorStop(1, kitDark);
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, R * 0.96, R * 0.68, 0, 0, Math.PI * 2);
    ctx.fill();

    // Center jersey stripe / panel detail for distinct club look.
    if (!p.isKeeper) {
      ctx.fillStyle = p.team === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(255,212,82,0.25)';
      ctx.fillRect(-R * 0.22, -R * 0.62, R * 0.44, R * 1.24);
    }

    // Crisp outer jersey trim & shoulder pads.
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(0, 0, R * 0.96, R * 0.68, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = team.trim;
    ctx.beginPath();
    ctx.ellipse(-R * 0.68, 0, R * 0.24, R * 0.34, 0, 0, Math.PI * 2);
    ctx.ellipse(R * 0.68, 0, R * 0.24, R * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();

    // Head + hair shifted slightly forward (-Y) so back jersey number is visible too.
    ctx.fillStyle = p.skin || '#eab88f';
    ctx.beginPath();
    ctx.arc(0, -R * 0.14, R * 0.41, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = p.hair || '#231812';
    ctx.beginPath();
    ctx.arc(0, -R * 0.08, R * 0.39, -0.2, Math.PI + 0.2);
    ctx.fill();

    ctx.restore();

    // 4. Upright squad number badge & active player nameplate!
    ctx.save();
    ctx.font = 'bold 11px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const numY = p.y + 4;
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(6, 10, 18, 0.85)';
    ctx.strokeText(String(p.num), p.x, numY);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(p.num), p.x, numY);

    if ((isUser || isCarrier) && game.match.state === 'play') {
      // Compact broadcast player nameplate above head!
      const tag = `${p.num} ${p.name}`;
      ctx.font = 'bold 10px "Segoe UI", system-ui, sans-serif';
      const tw = ctx.measureText(tag).width + 10;
      const ty = p.y - R - 16;
      ctx.fillStyle = 'rgba(8, 12, 22, 0.82)';
      ctx.beginPath();
      ctx.roundRect(p.x - tw / 2, ty - 7, tw, 14, 4);
      ctx.fill();
      ctx.fillStyle = isUser ? '#ffd452' : team.kit;
      ctx.fillText(tag, p.x, ty + 0.5);

      // Overhead arcade pointer triangle on controlled player.
      if (isUser) {
        ctx.fillStyle = '#ffd452';
        ctx.beginPath();
        ctx.moveTo(p.x, ty - 9);
        ctx.lineTo(p.x - 4.5, ty - 15);
        ctx.lineTo(p.x + 4.5, ty - 15);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /** High-visibility match ball with tapered comet ribbon trail, dynamic shadow & spinning panels. */
  drawBall(ball) {
    const ctx = this.ctx;

    // 1. Smooth tapered comet ribbon trail!
    if (ball.history && ball.history.length > 1) {
      ctx.save();
      for (let i = 1; i < ball.history.length; i++) {
        const a = ball.history[i - 1];
        const b = ball.history[i];
        const frac = i / ball.history.length;
        ctx.strokeStyle = b.flame
          ? `rgba(255, ${Math.round(110 + frac * 115)}, 65, ${frac * 0.68})`
          : `rgba(130, 240, 255, ${frac * 0.48})`;
        ctx.lineWidth = BALL.radius * (b.flame ? 1.55 : 1.15) * frac;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y - a.z * 0.82);
        ctx.lineTo(b.x, b.y - b.z * 0.82);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Ground contact shadow that shrinks & offsets as the ball rises in z.
    const k = 1 / (1 + ball.z / 115);
    ctx.fillStyle = `rgba(0, 0, 0, ${0.44 * k})`;
    ctx.beginPath();
    ctx.ellipse(ball.x + ball.z * 0.14, ball.y + 3 + ball.z * 0.08, BALL.radius * 1.38 * k, BALL.radius * 0.76 * k, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. Kick pulse halo right when struck.
    const bx = ball.x;
    const by = ball.y - ball.z * 0.82;
    const R = BALL.radius * 1.34;
    if (ball.kickPulse > 0.05) {
      ctx.save();
      ctx.strokeStyle = ball.shotFlame ? `rgba(255,212,82,${ball.kickPulse * 0.7})` : `rgba(24,228,255,${ball.kickPulse * 0.6})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(bx, by, R + (1 - ball.kickPulse) * 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Crisp 3D-shaded white/silver match ball with spinning dark star panels.
    ctx.save();
    ctx.shadowColor = ball.shotFlame ? 'rgba(255, 195, 70, 0.9)' : 'rgba(185, 235, 255, 0.75)';
    ctx.shadowBlur = 7 + Math.min(10, ball.z * 0.08);
    const grad = ctx.createRadialGradient(bx - R * 0.32, by - R * 0.36, R * 0.12, bx, by, R);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.68, '#eef5fc');
    grad.addColorStop(1, '#9db0c6');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(bx, by, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Rotating pentagon panels.
    const spin = (ball.x + ball.y) * 0.065;
    ctx.fillStyle = '#141923';
    ctx.beginPath();
    ctx.arc(bx + Math.cos(spin) * R * 0.18, by + Math.sin(spin) * R * 0.18, R * 0.28, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 5; i++) {
      const a = spin + (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.arc(bx + Math.cos(a) * R * 0.68, by + Math.sin(a) * R * 0.68, R * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp rim outline so the ball always reads cleanly at high speed.
    ctx.strokeStyle = 'rgba(15, 23, 38, 0.55)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(bx, by, R, 0, Math.PI * 2);
    ctx.stroke();
  }

  /** Render shockwave rings, flying grass blades & celebratory confetti. */
  drawParticles(particles) {
    const ctx = this.ctx;

    for (const r of particles.rings) {
      const t = r.age / r.life;
      const rad = r.r0 + (r.r1 - r.r0) * (1 - (1 - t) * (1 - t));
      ctx.save();
      ctx.globalAlpha = (1 - t) * 0.85;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2.6 * (1 - t * 0.6);
      ctx.beginPath();
      ctx.arc(r.x, r.y, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const p of particles.list) {
      const a = 1 - p.age / p.life;
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      const py = p.y - (p.z || 0) * 0.82;
      ctx.beginPath();
      ctx.arc(p.x, py, p.size * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (const c of particles.confetti) {
      const a = Math.min(1, (c.life - c.age) * 1.8);
      ctx.globalAlpha = a;
      ctx.fillStyle = c.color;
      const py = c.y - c.z * 0.82;
      ctx.save();
      ctx.translate(c.x, py);
      ctx.rotate(c.rot);
      ctx.fillRect(-c.size / 2, -c.size / 3, c.size, c.size * 0.66);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /** Volumetric corner floodlight towers & atmospheric beams over the night arena. */
  drawFloodlightBeams() {
    const ctx = this.ctx;
    const L = FIELD.length, W = FIELD.width;
    const pylons = [
      [-FIELD.margin * 0.72, -FIELD.margin * 0.72],
      [L + FIELD.margin * 0.72, -FIELD.margin * 0.72],
      [-FIELD.margin * 0.72, W + FIELD.margin * 0.72],
      [L + FIELD.margin * 0.72, W + FIELD.margin * 0.72],
    ];

    ctx.save();
    for (const [px, py] of pylons) {
      const dx = L / 2 - px, dy = W / 2 - py;
      const len = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      const flicker = 0.94 + Math.sin(this.t * 24 + px) * 0.03;
      const grad = ctx.createRadialGradient(px, py, 8, px, py, len * 1.12);
      grad.addColorStop(0, `rgba(215, 240, 255, ${0.18 * flicker})`);
      grad.addColorStop(0.5, `rgba(190, 230, 255, ${0.06 * flicker})`);
      grad.addColorStop(1, 'rgba(190, 230, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.arc(px, py, len * 1.12, ang - 0.38, ang + 0.38);
      ctx.closePath();
      ctx.fill();

      // Floodlight tower rig & warm halogen lamp array.
      ctx.fillStyle = '#0e1422';
      ctx.fillRect(px - 8, py - 8, 16, 16);
      ctx.shadowColor = '#fff0c2';
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#fff5d6';
      for (let lx = -5; lx <= 3; lx += 4) {
        ctx.fillRect(px + lx, py - 5, 3, 4);
        ctx.fillRect(px + lx, py + 1, 3, 4);
      }
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }
}
