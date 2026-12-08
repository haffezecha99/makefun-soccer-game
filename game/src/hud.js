// Broadcast TV HUD & procedural vector club crests:
// - Top score bug with crests, live clock & half badge, possession bar & action callout pill
// - Clean bottom keycap hints + glassmorphic tactical radar minimap
// - Title match-day card, Goal scorer lower-third/banner, Half-Time badge & Full-Time report.

import { MATCH, TEAMS, FIELD, DIFFICULTIES } from './config.js';

export class Hud {
  constructor() {
    this.pulse = 0;
    this.hitboxes = []; // { kind: 'difficulty' | 'start', index?, x, y, w, h }
  }

  draw(ctx, game, W, H) {
    this.pulse += 0.035;
    this.hitboxes = [];
    const state = game.match.state;

    if (state !== 'title') {
      this.scoreBug(ctx, game, W);
    }
    if (state === 'play' || state === 'kickoff' || state === 'goal') {
      this.radar(ctx, game, W, H);
      this.controlBar(ctx, game, W, H);
      this.powerBar(ctx, game, W);
    }
    if (state === 'title') this.titleScreen(ctx, game, W, H);
    if (state === 'halftime') this.halftimeOverlay(ctx, game, W, H);
    if (state === 'goal') this.goalOverlay(ctx, game, W, H);
    if (state === 'fulltime') this.fullTimeScreen(ctx, game, W, H);
  }

  /** Draw procedural original club shield crest: Azure Volta lightning vs Crimson Spurs star. */
  drawCrest(ctx, teamId, cx, cy, r) {
    const team = TEAMS[teamId];
    ctx.save();
    ctx.translate(cx, cy);

    // Classic pointed heraldic shield path.
    const shieldPath = (scale = 1) => {
      const s = r * scale;
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.lineTo(s * 0.88, -s * 0.68);
      ctx.lineTo(s * 0.82, s * 0.18);
      ctx.quadraticCurveTo(s * 0.55, s * 0.78, 0, s * 1.05);
      ctx.quadraticCurveTo(-s * 0.55, s * 0.78, -s * 0.82, s * 0.18);
      ctx.lineTo(-s * 0.88, -s * 0.68);
      ctx.closePath();
    };

    const grad = ctx.createLinearGradient(-r, -r, r, r);
    grad.addColorStop(0, team.kit);
    grad.addColorStop(1, team.scoreBg);
    shieldPath(1);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = Math.max(1.6, r * 0.12);
    ctx.strokeStyle = team.trim;
    ctx.stroke();

    // Inner emblem.
    ctx.fillStyle = team.trim;
    if (teamId === 0) {
      // Azure Volta: bold electric lightning bolt!
      const s = r * 0.58;
      ctx.beginPath();
      ctx.moveTo(s * 0.18, -s * 0.95);
      ctx.lineTo(-s * 0.55, s * 0.08);
      ctx.lineTo(-s * 0.04, s * 0.08);
      ctx.lineTo(-s * 0.24, s * 0.98);
      ctx.lineTo(s * 0.58, -s * 0.12);
      ctx.lineTo(s * 0.06, -s * 0.12);
      ctx.closePath();
      ctx.fill();
    } else {
      // Crimson Spurs: sharp 5-point golden spur star!
      const outer = r * 0.56, inner = r * 0.24;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? outer : inner;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad + r * 0.04;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /** Broadcast TV top-center scoreboard bug + live clock + callout pill. */
  scoreBug(ctx, game, W) {
    const m = game.match;
    const w = 486, h = 48, x = W / 2 - w / 2, y = 12;
    ctx.save();

    // Outer glass broadcast shell.
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = 'rgba(8, 12, 22, 0.90)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 11);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Left (Azure Volta) & Right (Crimson Spurs) club wings.
    const wingW = 178;
    ctx.fillStyle = TEAMS[0].scoreBg;
    ctx.beginPath();
    ctx.roundRect(x + 5, y + 5, wingW, h - 10, 7);
    ctx.fill();
    ctx.fillStyle = TEAMS[0].kit;
    ctx.fillRect(x + 5, y + 5, 4, h - 10);

    ctx.fillStyle = TEAMS[1].scoreBg;
    ctx.beginPath();
    ctx.roundRect(x + w - wingW - 5, y + 5, wingW, h - 10, 7);
    ctx.fill();
    ctx.fillStyle = TEAMS[1].kit;
    ctx.fillRect(x + w - 9, y + 5, 4, h - 10);

    // Club crests & names.
    this.drawCrest(ctx, 0, x + 28, y + h / 2, 13);
    this.drawCrest(ctx, 1, x + w - 28, y + h / 2, 13);

    ctx.textBaseline = 'middle';
    ctx.font = 'bold 15px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#eaffff';
    ctx.fillText(TEAMS[0].name, x + 48, y + h / 2 + 0.5);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#fff0f3';
    ctx.fillText(TEAMS[1].name, x + w - 48, y + h / 2 + 0.5);

    // Center score pill.
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 25px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`${m.score[0]}  -  ${m.score[1]}`, W / 2, y + h / 2 + 1);

    // Clock, Half & Difficulty pill attached cleanly underneath.
    if (m.state !== 'fulltime') {
      const diff = game.difficulty;
      const diffTag = diff ? `  ·  ${diff.label}` : '';
      const cw = diff ? 228 : 138, ch = 22, cx = W / 2 - cw / 2, cy = y + h + 5;
      ctx.fillStyle = 'rgba(10, 15, 26, 0.88)';
      ctx.beginPath();
      ctx.roundRect(cx, cy, cw, ch, 6);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.1)';
      ctx.stroke();

      // Pulsing green live dot.
      ctx.fillStyle = m.state === 'play' ? '#7cff9b' : '#ffd452';
      ctx.beginPath();
      ctx.arc(cx + 14, cy + ch / 2, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = 'bold 11.5px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#d4eeff';
      ctx.fillText(`${m.clockText()}  ·  ${m.half === 1 ? '1ST HALF' : '2ND HALF'}${diffTag}`, cx + cw / 2 + 5, cy + ch / 2 + 0.5);

      // Sleek dual possession bar directly under the clock pill.
      const [pa, pb] = m.possessionPct();
      const pw = 220, px = W / 2 - pw / 2, py = cy + ch + 5;
      ctx.fillStyle = 'rgba(8,12,20,0.75)';
      ctx.fillRect(px - 1, py - 1, pw + 2, 5);
      ctx.fillStyle = TEAMS[0].kit;
      ctx.fillRect(px, py, (pw * pa) / 100, 3);
      ctx.fillStyle = TEAMS[1].kit;
      ctx.fillRect(px + (pw * pa) / 100, py, (pw * pb) / 100, 3);
    }

    // Dynamic Broadcast Action Callout Pill (yields cleanly to the Shot Power bar while charging a shot).
    if (m.callout && m.state !== 'goal' && game.input.shootHeld <= 0.02) {
      const alpha = Math.min(1, m.callout.timer * 2.4);
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 12px "Segoe UI", system-ui, sans-serif';
      const tw = ctx.measureText(m.callout.text).width + 26;
      const py = y + h + 40;
      ctx.fillStyle = 'rgba(8, 13, 24, 0.88)';
      ctx.beginPath();
      ctx.roundRect(W / 2 - tw / 2, py, tw, 22, 11);
      ctx.fill();
      ctx.strokeStyle = m.callout.color;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = m.callout.color;
      ctx.fillText(m.callout.text, W / 2, py + 11.5);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  /** Keycap control bar along bottom-left/center (never overlapping the bottom-right radar). */
  controlBar(ctx, game, W, H) {
    const items = [
      ['WASD / ARROWS', 'Move'],
      ['SHIFT', 'Sprint'],
      ['CLICK / E', 'Pass'],
      ['R / K', 'Through'],
      ['R-CLICK / SPACE', 'Shoot · Tackle'],
      ['Q', 'Switch'],
    ];

    ctx.save();
    ctx.font = 'bold 10.5px "Segoe UI", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    const gap = 14;
    const parts = items.map(([key, label]) => {
      ctx.font = 'bold 10.5px "Segoe UI", system-ui, sans-serif';
      const kw = ctx.measureText(key).width + 10;
      ctx.font = '11px "Segoe UI", system-ui, sans-serif';
      const lw = ctx.measureText(label).width;
      return { key, label, kw, lw };
    });

    const totalW = parts.reduce((acc, p) => acc + p.kw + 6 + p.lw + gap, -gap);
    // Keep clear of the 210px radar on the bottom right.
    const maxCenter = Math.min(W / 2, W - 235 - totalW / 2);
    let lx = Math.max(16, maxCenter - totalW / 2);
    const cy = H - 19;

    // Subtle dark pill backdrop behind control hints for guaranteed readability.
    ctx.fillStyle = 'rgba(7, 11, 20, 0.76)';
    ctx.beginPath();
    ctx.roundRect(lx - 10, cy - 12, totalW + 20, 24, 8);
    ctx.fill();

    for (const part of parts) {
      ctx.fillStyle = 'rgba(255, 212, 82, 0.16)';
      ctx.strokeStyle = 'rgba(255, 212, 82, 0.48)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(lx, cy - 8, part.kw, 16, 4);
      ctx.fill();
      ctx.stroke();

      ctx.font = 'bold 10px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#ffe27a';
      ctx.textAlign = 'center';
      ctx.fillText(part.key, lx + part.kw / 2, cy + 0.5);
      lx += part.kw + 6;

      ctx.font = '11px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#c8d8f2';
      ctx.textAlign = 'left';
      ctx.fillText(part.label, lx, cy + 0.5);
      lx += part.lw + gap;
    }
    ctx.restore();
  }

  /** Bottom-right tactical pitch radar minimap. */
  radar(ctx, game, W, H) {
    const rw = 176, rh = Math.round(rw * (FIELD.width / FIELD.length));
    const x = W - rw - 16, y = H - rh - 14;
    ctx.save();
    ctx.fillStyle = 'rgba(8, 12, 22, 0.86)';
    ctx.beginPath();
    ctx.roundRect(x - 6, y - 6, rw + 12, rh + 12, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = 'rgba(22, 74, 36, 0.92)';
    ctx.fillRect(x, y, rw, rh);

    ctx.strokeStyle = 'rgba(255,255,255,0.34)';
    ctx.strokeRect(x + 0.5, y + 0.5, rw - 1, rh - 1);
    ctx.beginPath();
    ctx.moveTo(x + rw / 2, y);
    ctx.lineTo(x + rw / 2, y + rh);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + rw / 2, y + rh / 2, rw * 0.085, 0, Math.PI * 2);
    ctx.stroke();

    const sx = (wx) => x + Math.max(0, Math.min(1, wx / FIELD.length)) * rw;
    const sy = (wy) => y + Math.max(0, Math.min(1, wy / FIELD.width)) * rh;

    for (const p of game.players) {
      ctx.fillStyle = p.isKeeper ? TEAMS[p.team].gkKit : TEAMS[p.team].kit;
      const rad = p === game.userPlayer ? 3.5 : 2.6;
      ctx.beginPath();
      ctx.arc(sx(p.x), sy(p.y), rad, 0, Math.PI * 2);
      ctx.fill();
      if (p === game.userPlayer) {
        ctx.strokeStyle = '#ffd452';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(sx(p.x), sy(p.y), 5.2, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sx(game.ball.x), sy(game.ball.y), 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** HUD Shot Power gauge when charging a strike. */
  powerBar(ctx, game, W) {
    const held = game.input.shootHeld;
    if (held <= 0.02) return;
    const w = 230, h = 10, x = W / 2 - w / 2, y = 102;
    ctx.save();
    ctx.fillStyle = 'rgba(8, 12, 22, 0.90)';
    ctx.beginPath();
    ctx.roundRect(x - 6, y - 5, w + 12, h + 24, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 212, 82, 0.5)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 5);
    ctx.fill();

    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, '#7cff9b');
    grad.addColorStop(0.65, '#ffd452');
    grad.addColorStop(1, '#ff2e55');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(x, y, w * held, h, 5);
    ctx.fill();

    ctx.font = 'bold 10px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe27a';
    ctx.fillText(`SHOT POWER · ${Math.round(held * 100)}%`, W / 2, y + h + 9);
    ctx.restore();
  }

  /** Render the 4 selectable difficulty pills (Easy, Medium, Hard, Professional) and register click hitboxes. */
  drawDifficultyRow(ctx, game, W, y) {
    const btnW = 134, btnH = 32, gap = 12;
    const totalW = DIFFICULTIES.length * btnW + (DIFFICULTIES.length - 1) * gap;
    const startX = W / 2 - totalW / 2;
    const mx = game.input.mouse.x, my = game.input.mouse.y;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    DIFFICULTIES.forEach((d, idx) => {
      const bx = startX + idx * (btnW + gap);
      const selected = idx === game.difficultyIndex;
      const hovered = mx >= bx && mx <= bx + btnW && my >= y && my <= y + btnH;

      this.hitboxes.push({ kind: 'difficulty', index: idx, x: bx, y, w: btnW, h: btnH });

      ctx.fillStyle = selected ? d.color : (hovered ? 'rgba(255,255,255,0.12)' : 'rgba(16, 24, 42, 0.85)');
      ctx.strokeStyle = selected ? d.color : (hovered ? d.color : 'rgba(255,255,255,0.16)');
      ctx.lineWidth = selected ? 2 : 1.2;
      ctx.beginPath();
      ctx.roundRect(bx, y, btnW, btnH, 16);
      ctx.fill();
      ctx.stroke();

      ctx.font = 'bold 11.5px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = selected ? '#06111c' : (hovered ? '#ffffff' : '#b7cbe8');
      ctx.fillText(d.label, bx + btnW / 2, y + btnH / 2 + 0.5);
    });
    ctx.restore();
  }

  /** Sleek Match-Day Title Card floating over the live floodlit stadium! */
  titleScreen(ctx, game, W, H) {
    ctx.save();
    ctx.fillStyle = 'rgba(4, 8, 16, 0.56)';
    ctx.fillRect(0, 0, W, H);

    const cw = Math.min(720, W - 40), ch = 456;
    const cx = W / 2 - cw / 2, cy = H / 2 - ch / 2;

    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 28;
    ctx.fillStyle = 'rgba(9, 14, 26, 0.90)';
    ctx.beginPath();
    ctx.roundRect(cx, cy, cw, ch, 18);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(24, 228, 255, 0.32)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd452';
    ctx.font = 'bold 12px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(MATCH.quarterFinalTag, W / 2, cy + 32);

    ctx.shadowColor = '#18e4ff';
    ctx.shadowBlur = 20;
    ctx.fillStyle = '#f0ffff';
    ctx.font = 'bold 48px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(MATCH.fullTitle, W / 2, cy + 78);
    ctx.shadowBlur = 0;

    // Head-to-head club showcase with generous spacing around crests & VS!
    this.drawCrest(ctx, 0, W / 2 - 238, cy + 140, 26);
    this.drawCrest(ctx, 1, W / 2 + 238, cy + 140, 26);

    ctx.font = 'bold 19px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = TEAMS[0].kit;
    ctx.fillText(TEAMS[0].name, W / 2 - 118, cy + 137);
    ctx.font = '12px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#8fa8cf';
    ctx.fillText('YOU · HOME', W / 2 - 118, cy + 157);

    ctx.font = 'bold 15px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#6f86ad';
    ctx.fillText('VS', W / 2, cy + 143);

    ctx.font = 'bold 19px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = TEAMS[1].kit;
    ctx.fillText(TEAMS[1].name, W / 2 + 118, cy + 137);
    ctx.font = '12px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#8fa8cf';
    ctx.fillText(`CPU · ${game.difficulty.label}`, W / 2 + 118, cy + 157);

    // Intuitive ergonomic controls summary box.
    ctx.fillStyle = 'rgba(16, 24, 42, 0.78)';
    ctx.beginPath();
    ctx.roundRect(cx + 32, cy + 184, cw - 64, 108, 10);
    ctx.fill();

    const controls = [
      ['MOVE & AIM', 'WASD or Arrow Keys (Arah gerak, oper & tembak)   ·   SHIFT Sprint'],
      ['PASS & THROUGH', 'Left-Click / E / J  (Ground Pass)   ·   R / K  (Lofted Through-Ball)'],
      ['SHOOT & TACKLE', 'Hold & Release Right-Click / SPACE / L to Shoot   ·   Tap on Defense to Tackle'],
      ['SWITCH PLAYER', 'Auto-switches to your pass receiver   ·   Press Q or TAB anytime'],
    ];
    controls.forEach(([title, desc], i) => {
      const ry = cy + 206 + i * 23;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffe27a';
      ctx.font = 'bold 11.5px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(title, cx + 50, ry);
      ctx.fillStyle = '#d4e3ff';
      ctx.font = '12px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(desc, cx + 194, ry);
    });

    // Difficulty selector section!
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8fa8cf';
    ctx.font = 'bold 11px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('SELECT DIFFICULTY  (CLICK OR KEYS 1-4)', W / 2, cy + 314);
    this.drawDifficultyRow(ctx, game, W, cy + 328);

    // Pulsing CTA button (works with Click on button, Enter, or Space!).
    const btnW = 348, btnH = 44;
    const bx = W / 2 - btnW / 2, by = cy + ch - 62;
    this.hitboxes.push({ kind: 'start', x: bx, y: by, w: btnW, h: btnH });

    const glow = 0.86 + Math.sin(this.pulse * 2) * 0.14;
    ctx.globalAlpha = glow;
    ctx.fillStyle = '#18e4ff';
    ctx.beginPath();
    ctx.roundRect(bx, by, btnW, btnH, 22);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#06131f';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 15.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('KICK OFF  (CLICK OR PRESS ENTER)', W / 2, by + btnH / 2 + 0.5);

    ctx.restore();
  }

  /** Half-Time broadcast banner. */
  halftimeOverlay(ctx, game, W, H) {
    const m = game.match;
    ctx.save();
    ctx.textAlign = 'center';
    const bw = 380, bh = 86, bx = W / 2 - bw / 2, by = H / 2 - bh / 2;
    ctx.fillStyle = 'rgba(8, 12, 22, 0.90)';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 14);
    ctx.fill();
    ctx.strokeStyle = '#ffd452';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#ffd452';
    ctx.font = 'bold 28px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('HALF-TIME', W / 2, by + 38);
    ctx.fillStyle = '#dceaff';
    ctx.font = '14px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`${TEAMS[0].name} ${m.score[0]} - ${m.score[1]} ${TEAMS[1].name}`, W / 2, by + 66);
    ctx.restore();
  }

  /** Broadcast GOAL! banner with club crest & scorer attribution. */
  goalOverlay(ctx, game, W, H) {
    const m = game.match;
    const t = m.celebratingTeam ?? 0;
    const team = TEAMS[t];
    const info = m.lastGoalInfo;
    const k = Math.min(1, (MATCH.celebrationSeconds - m.stateTimer) * 3.5);

    ctx.save();
    ctx.translate(W / 2, H * 0.24);
    ctx.scale(0.86 + k * 0.14, 0.86 + k * 0.14);
    ctx.globalAlpha = Math.min(1, k * 1.2);

    const bw = 480, bh = 96;
    ctx.shadowColor = team.kit;
    ctx.shadowBlur = 26;
    ctx.fillStyle = 'rgba(8, 12, 22, 0.90)';
    ctx.beginPath();
    ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 14);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = team.kit;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    this.drawCrest(ctx, t, -bw / 2 + 46, 0, 26);

    ctx.textAlign = 'center';
    ctx.fillStyle = team.kit;
    ctx.font = 'bold 44px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('GOAL!', 18, -4);

    if (info) {
      ctx.fillStyle = '#f0f7ff';
      ctx.font = 'bold 15px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(`${team.name}  ·  #${info.scorerNum} ${info.scorerName} (${info.time})`, 18, 28);
    }
    ctx.restore();
  }

  /** Full-Time Match Report card with crests, scorers, visual stat comparison bars & rematch CTA. */
  fullTimeScreen(ctx, game, W, H) {
    const m = game.match;
    ctx.save();
    ctx.fillStyle = 'rgba(4, 8, 16, 0.72)';
    ctx.fillRect(0, 0, W, H);

    const cw = Math.min(690, W - 40), ch = 482;
    const cx = W / 2 - cw / 2, cy = H / 2 - ch / 2;
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 28;
    ctx.fillStyle = 'rgba(9, 14, 26, 0.93)';
    ctx.beginPath();
    ctx.roundRect(cx, cy, cw, ch, 18);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    const winnerText = m.score[0] > m.score[1]
      ? `${TEAMS[0].name} VICTORY!`
      : m.score[1] > m.score[0]
        ? `${TEAMS[1].name} VICTORY!`
        : 'FULL-TIME · HONOURS EVEN';
    ctx.fillStyle = m.score[0] >= m.score[1] ? '#7cff9b' : '#ffd452';
    ctx.font = 'bold 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`FULL TIME  ·  ${winnerText}  ·  ${game.difficulty.label}`, W / 2, cy + 32);

    // Final score header with club crests and balanced spacing.
    this.drawCrest(ctx, 0, W / 2 - 262, cy + 80, 25);
    this.drawCrest(ctx, 1, W / 2 + 262, cy + 80, 25);

    ctx.font = 'bold 18.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = TEAMS[0].kit;
    ctx.fillText(TEAMS[0].name, W / 2 - 145, cy + 84);
    ctx.fillStyle = TEAMS[1].kit;
    ctx.fillText(TEAMS[1].name, W / 2 + 145, cy + 84);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`${m.score[0]} - ${m.score[1]}`, W / 2, cy + 91);

    // Goalscorers summary line if goals were scored.
    if (m.goalLog && m.goalLog.length > 0) {
      const summary = m.goalLog
        .slice(0, 5)
        .map((g) => `${g.time} ${g.scorerName}`)
        .join('   ·   ');
      ctx.font = '12px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#9bb2d6';
      ctx.fillText(summary, W / 2, cy + 124);
    }

    // Visual comparative match stats bars.
    const [pa, pb] = m.possessionPct();
    const rows = [
      ['Possession', `${pa}%`, `${pb}%`, pa, pb],
      ['Shots', `${m.stats.shots[0]}`, `${m.stats.shots[1]}`, m.stats.shots[0], m.stats.shots[1]],
      ['Shots on Target', `${m.stats.onTarget[0]}`, `${m.stats.onTarget[1]}`, m.stats.onTarget[0], m.stats.onTarget[1]],
      ['Passes Completed', `${m.stats.passes[0]}`, `${m.stats.passes[1]}`, m.stats.passes[0], m.stats.passes[1]],
      ['Tackles & Saves', `${m.stats.tackles[0] + m.stats.saves[0]}`, `${m.stats.tackles[1] + m.stats.saves[1]}`, m.stats.tackles[0] + m.stats.saves[0], m.stats.tackles[1] + m.stats.saves[1]],
    ];

    const startY = cy + 158;
    const barW = 410;
    rows.forEach(([label, va, vb, na, nb], i) => {
      const ry = startY + i * 38;
      ctx.font = 'bold 13px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = TEAMS[0].kit;
      ctx.fillText(va, W / 2 - barW / 2, ry);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#c8d8f2';
      ctx.font = '12.5px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(label, W / 2, ry);

      ctx.textAlign = 'right';
      ctx.font = 'bold 13px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = TEAMS[1].kit;
      ctx.fillText(vb, W / 2 + barW / 2, ry);

      const tot = (na + nb) || 1;
      const fracA = na / tot;
      const by2 = ry + 8;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(W / 2 - barW / 2, by2, barW, 5);
      ctx.fillStyle = TEAMS[0].kit;
      ctx.fillRect(W / 2 - barW / 2, by2, Math.max(0, barW * fracA - 1), 5);
      ctx.fillStyle = TEAMS[1].kit;
      ctx.fillRect(W / 2 - barW / 2 + barW * fracA + 1, by2, Math.max(0, barW * (1 - fracA) - 1), 5);
    });

    // Difficulty row so player can step up/down before rematch!
    this.drawDifficultyRow(ctx, game, W, cy + ch - 108);

    // Play Again CTA button.
    const btnW = 344, btnH = 44;
    const bx = W / 2 - btnW / 2, by = cy + ch - 60;
    this.hitboxes.push({ kind: 'start', x: bx, y: by, w: btnW, h: btnH });

    ctx.globalAlpha = 0.86 + Math.sin(this.pulse * 2) * 0.14;
    ctx.fillStyle = '#7cff9b';
    ctx.beginPath();
    ctx.roundRect(bx, by, btnW, btnH, 22);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#061a10';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 15px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('PLAY AGAIN  (CLICK OR PRESS ENTER)', W / 2, by + btnH / 2 + 0.5);
    ctx.restore();
  }
}
