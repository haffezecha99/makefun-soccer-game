// Championship Broadcast TV HUD:
// - Top-left Live Quick-Tactics widget (1: Defensive, 2: Balanced, 3: Attacking)
// - Top-center Scoreboard with club crests, clock/difficulty, possession & penalty shootout bulbs
// - Bottom Live Commentary Ticker + compact keycap bar + bottom-right tactical radar
// - Championship Full-Time Report with Golden Trophy, Man of the Match, 90' Momentum Chart & xG stats.

import { MATCH, TEAMS, FIELD, DIFFICULTIES } from './config.js';
import { TACTICS } from './tactics.js';

export class Hud {
  constructor() {
    this.pulse = 0;
    this.hitboxes = []; // { kind: 'difficulty' | 'start' | 'tactic', index?, x, y, w, h }
  }

  draw(ctx, game, W, H) {
    this.pulse += 0.035;
    this.hitboxes = [];
    const state = game.match.state;

    if (state !== 'title') {
      this.scoreBug(ctx, game, W);
    }
    if (state === 'play' || state === 'kickoff' || state === 'goal' || state === 'shootout') {
      this.tacticWidget(ctx, game);
      this.radar(ctx, game, W, H);
      this.commentaryTicker(ctx, game, W, H);
      this.controlBar(ctx, game, W, H);
      this.powerBar(ctx, game, W);
    }
    if (state === 'shootout') this.shootoutTracker(ctx, game, W);
    if (state === 'title') this.titleScreen(ctx, game, W, H);
    if (state === 'halftime') this.halftimeOverlay(ctx, game, W, H);
    if (state === 'goal') this.goalOverlay(ctx, game, W, H);
    if (state === 'fulltime') this.fullTimeScreen(ctx, game, W, H);
  }

  /** Procedural club shield crests: Azure Volta lightning vs Crimson Spurs golden star. */
  drawCrest(ctx, teamId, cx, cy, r) {
    const team = TEAMS[teamId];
    ctx.save();
    ctx.translate(cx, cy);

    const s = r;
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.lineTo(s * 0.88, -s * 0.68);
    ctx.lineTo(s * 0.82, s * 0.18);
    ctx.quadraticCurveTo(s * 0.55, s * 0.78, 0, s * 1.05);
    ctx.quadraticCurveTo(-s * 0.55, s * 0.78, -s * 0.82, s * 0.18);
    ctx.lineTo(-s * 0.88, -s * 0.68);
    ctx.closePath();

    const grad = ctx.createLinearGradient(-r, -r, r, r);
    grad.addColorStop(0, team.kit);
    grad.addColorStop(1, team.scoreBg);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = Math.max(1.6, r * 0.12);
    ctx.strokeStyle = team.trim;
    ctx.stroke();

    ctx.fillStyle = team.trim;
    if (teamId === 0) {
      const b = r * 0.58;
      ctx.beginPath();
      ctx.moveTo(b * 0.18, -b * 0.95);
      ctx.lineTo(-b * 0.55, b * 0.08);
      ctx.lineTo(-b * 0.04, b * 0.08);
      ctx.lineTo(-b * 0.24, b * 0.98);
      ctx.lineTo(b * 0.58, -b * 0.12);
      ctx.lineTo(b * 0.06, -b * 0.12);
      ctx.closePath();
      ctx.fill();
    } else {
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

  /** Procedural gleaming golden Night Cup trophy icon for Full-Time screen! */
  drawTrophy(ctx, cx, cy, s) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.shadowColor = 'rgba(255, 212, 82, 0.75)';
    ctx.shadowBlur = 16;

    const grad = ctx.createLinearGradient(-s, -s, s, s);
    grad.addColorStop(0, '#fff3b0');
    grad.addColorStop(0.5, '#ffd452');
    grad.addColorStop(1, '#c78816');

    // Cup handles
    ctx.strokeStyle = '#ffd452';
    ctx.lineWidth = Math.max(2, s * 0.13);
    ctx.beginPath();
    ctx.arc(-s * 0.55, -s * 0.22, s * 0.30, Math.PI * 0.5, Math.PI * 1.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(s * 0.55, -s * 0.22, s * 0.30, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.stroke();

    // Cup bowl
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-s * 0.62, -s * 0.72);
    ctx.lineTo(s * 0.62, -s * 0.72);
    ctx.quadraticCurveTo(s * 0.54, s * 0.16, 0, s * 0.24);
    ctx.quadraticCurveTo(-s * 0.54, s * 0.16, -s * 0.62, -s * 0.72);
    ctx.closePath();
    ctx.fill();

    // Stem & pedestal base
    ctx.fillRect(-s * 0.14, s * 0.22, s * 0.28, s * 0.34);
    ctx.beginPath();
    ctx.roundRect(-s * 0.46, s * 0.54, s * 0.92, s * 0.22, 3);
    ctx.fill();
    ctx.restore();
  }

  /** Top-left Live Tactical Mentality Widget (Keys 1-3: Defensive, Balanced, Attacking). */
  tacticWidget(ctx, game) {
    const tac = game.tactic;
    const x = 14, y = 12, w = 244, h = 54;
    ctx.save();
    ctx.fillStyle = 'rgba(7, 11, 22, 0.88)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.13)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Left colored accent bar
    ctx.fillStyle = tac.color;
    ctx.fillRect(x + 4, y + 6, 3.5, h - 12);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 9.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#8fa8cf';
    ctx.fillText(`TACTICS [1-3]  ·  ${tac.subtitle}`, x + 14, y + 14);

    // Three interactive tactic pills
    const pillW = 72, pillH = 22, gap = 5;
    TACTICS.forEach((t, idx) => {
      const px = x + 13 + idx * (pillW + gap);
      const py = y + 25;
      const active = game.tacticIndex === idx;
      this.hitboxes.push({ kind: 'tactic', index: idx, x: px, y: py, w: pillW, h: pillH });

      ctx.fillStyle = active ? t.color : 'rgba(20, 30, 50, 0.9)';
      ctx.strokeStyle = active ? t.color : 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(px, py, pillW, pillH, 5);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = 'bold 10px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = active ? '#06121e' : '#c6d7f2';
      const short = idx === 0 ? '1 DEF' : idx === 1 ? '2 BAL' : '3 ATK';
      ctx.fillText(short, px + pillW / 2, py + pillH / 2 + 0.5);
    });
    ctx.restore();
  }

  /** Top-center Broadcast TV Scoreboard Bug. */
  scoreBug(ctx, game, W) {
    const m = game.match;
    const w = 486, h = 48, x = W / 2 - w / 2, y = 12;
    ctx.save();

    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = 'rgba(8, 12, 22, 0.92)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 11);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();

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

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 25px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`${m.score[0]}  -  ${m.score[1]}`, W / 2, y + h / 2 + 1);

    if (m.state !== 'fulltime') {
      const diff = game.difficulty;
      const stageText = m.state === 'shootout'
        ? 'PENALTY SHOOTOUT'
        : `${m.clockText()}  ·  ${m.half === 1 ? '1ST HALF' : '2ND HALF'}${diff ? `  ·  ${diff.label}` : ''}`;
      const cw = 232, ch = 22, cx = W / 2 - cw / 2, cy = y + h + 5;
      ctx.fillStyle = 'rgba(10, 15, 26, 0.90)';
      ctx.beginPath();
      ctx.roundRect(cx, cy, cw, ch, 6);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.stroke();

      ctx.fillStyle = m.state === 'play' ? '#7cff9b' : '#ffd452';
      ctx.beginPath();
      ctx.arc(cx + 13, cy + ch / 2, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = 'bold 11px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#d4eeff';
      ctx.fillText(stageText, cx + cw / 2 + 5, cy + ch / 2 + 0.5);

      const [pa, pb] = m.possessionPct();
      const pw = 228, px = W / 2 - pw / 2, py = cy + ch + 4;
      ctx.fillStyle = 'rgba(8,12,20,0.78)';
      ctx.fillRect(px - 1, py - 1, pw + 2, 5);
      ctx.fillStyle = TEAMS[0].kit;
      ctx.fillRect(px, py, (pw * pa) / 100, 3);
      ctx.fillStyle = TEAMS[1].kit;
      ctx.fillRect(px + (pw * pa) / 100, py, (pw * pb) / 100, 3);
    }

    if (m.callout && m.state !== 'goal' && m.state !== 'shootout' && game.input.shootHeld <= 0.02) {
      const alpha = Math.min(1, m.callout.timer * 2.4);
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 11.5px "Segoe UI", system-ui, sans-serif';
      const tw = ctx.measureText(m.callout.text).width + 26;
      const py = y + h + 38;
      ctx.fillStyle = 'rgba(8, 13, 24, 0.90)';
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

  /** Penalty Shootout broadcast bulb tracker directly under the scoreboard. */
  shootoutTracker(ctx, game, W) {
    const so = game.shootout;
    if (!so || !so.active) return;
    const w = 320, h = 28, x = W / 2 - w / 2, y = 98;
    ctx.save();
    ctx.fillStyle = 'rgba(8, 13, 24, 0.92)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.strokeStyle = '#ffd452';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    const totalSlots = Math.max(3, so.rounds[0].length, so.rounds[1].length);
    for (let t = 0; t < 2; t++) {
      for (let i = 0; i < totalSlots; i++) {
        const res = so.rounds[t][i];
        const bx = t === 0 ? x + 22 + i * 20 : x + w - 22 - (totalSlots - 1 - i) * 20;
        ctx.fillStyle = res === true ? '#7cff9b' : res === false ? '#ff2e55' : 'rgba(255,255,255,0.18)';
        ctx.beginPath();
        ctx.arc(bx, y + h / 2, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 11.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#ffd452';
    ctx.fillText(`SHOOTOUT  ${so.scoreCount(0)} - ${so.scoreCount(1)}`, W / 2, y + h / 2 + 0.5);
    ctx.restore();
  }

  /** Slim Live TV Broadcast Commentary Ticker above the bottom keycap bar! */
  commentaryTicker(ctx, game, W, H) {
    const comm = game.match.commentary;
    if (!comm) return;
    const maxW = Math.min(820, W - 245);
    const x = 16, y = H - 54, h = 22;

    ctx.save();
    ctx.fillStyle = 'rgba(7, 11, 20, 0.88)';
    ctx.beginPath();
    ctx.roundRect(x, y, maxW, h, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(24, 228, 255, 0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Live broadcast badge on left of ticker
    ctx.fillStyle = '#ff2e55';
    ctx.beginPath();
    ctx.roundRect(x + 4, y + 3.5, 44, h - 7, 4);
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 9.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('LIVE', x + 26, y + h / 2 + 0.5);

    ctx.textAlign = 'left';
    ctx.font = 'bold 11.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = comm.color || '#e6f4ff';
    ctx.fillText(comm.text, x + 58, y + h / 2 + 0.5, maxW - 68);
    ctx.restore();
  }

  /** Compact keycap control bar along bottom-left (clear of the bottom-right radar). */
  controlBar(ctx, game, W, H) {
    const items = [
      ['WASD', 'Move & Aim'],
      ['SHIFT', 'Sprint'],
      ['CLICK / E', 'Pass'],
      ['R / K', 'Loft'],
      ['R-CLICK / SPACE', 'Shoot · Tackle'],
      ['1-3', 'Tactics'],
      ['Q', 'Switch'],
    ];

    ctx.save();
    ctx.textBaseline = 'middle';
    const gap = 11;
    const parts = items.map(([key, label]) => {
      ctx.font = 'bold 10px "Segoe UI", system-ui, sans-serif';
      const kw = ctx.measureText(key).width + 9;
      ctx.font = '10.5px "Segoe UI", system-ui, sans-serif';
      const lw = ctx.measureText(label).width;
      return { key, label, kw, lw };
    });

    const totalW = parts.reduce((acc, p) => acc + p.kw + 5 + p.lw + gap, -gap);
    let lx = 26;
    const cy = H - 17;

    ctx.fillStyle = 'rgba(7, 11, 20, 0.84)';
    ctx.beginPath();
    ctx.roundRect(16, cy - 11, Math.min(totalW + 20, W - 245), 22, 6);
    ctx.fill();

    for (const part of parts) {
      if (lx + part.kw + part.lw > W - 235) break;
      ctx.fillStyle = 'rgba(255, 212, 82, 0.16)';
      ctx.strokeStyle = 'rgba(255, 212, 82, 0.48)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(lx, cy - 7.5, part.kw, 15, 3.5);
      ctx.fill();
      ctx.stroke();

      ctx.font = 'bold 9.5px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#ffe27a';
      ctx.textAlign = 'center';
      ctx.fillText(part.key, lx + part.kw / 2, cy + 0.5);
      lx += part.kw + 5;

      ctx.font = '10.5px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#c8d8f2';
      ctx.textAlign = 'left';
      ctx.fillText(part.label, lx, cy + 0.5);
      lx += part.lw + gap;
    }
    ctx.restore();
  }

  /** Bottom-right tactical pitch radar minimap. */
  radar(ctx, game, W, H) {
    const rw = 184, rh = Math.round(rw * (FIELD.width / FIELD.length));
    const x = W - rw - 16, y = H - rh - 14;
    ctx.save();
    ctx.fillStyle = 'rgba(8, 12, 22, 0.90)';
    ctx.beginPath();
    ctx.roundRect(x - 6, y - 6, rw + 12, rh + 12, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = 'rgba(22, 78, 38, 0.94)';
    ctx.fillRect(x, y, rw, rh);

    ctx.strokeStyle = 'rgba(255,255,255,0.38)';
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
      const rad = p === game.userPlayer ? 3.6 : 2.7;
      ctx.beginPath();
      ctx.arc(sx(p.x), sy(p.y), rad, 0, Math.PI * 2);
      ctx.fill();
      if (p === game.userPlayer) {
        ctx.strokeStyle = '#ffd452';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(sx(p.x), sy(p.y), 5.4, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sx(game.ball.x), sy(game.ball.y), 3.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** HUD Shot Power gauge when charging a strike. */
  powerBar(ctx, game, W) {
    const held = game.input.shootHeld;
    if (held <= 0.02) return;
    const w = 230, h = 10, x = W / 2 - w / 2, y = 102;
    ctx.save();
    ctx.fillStyle = 'rgba(8, 12, 22, 0.92)';
    ctx.beginPath();
    ctx.roundRect(x - 6, y - 5, w + 12, h + 24, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 212, 82, 0.55)';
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

  drawDifficultyRow(ctx, game, W, y) {
    const btnW = 134, btnH = 30, gap = 12;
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
      ctx.roundRect(bx, y, btnW, btnH, 15);
      ctx.fill();
      ctx.stroke();

      ctx.font = 'bold 11px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = selected ? '#06111c' : (hovered ? '#ffffff' : '#b7cbe8');
      ctx.fillText(d.label, bx + btnW / 2, y + btnH / 2 + 0.5);
    });
    ctx.restore();
  }

  /** Match-Day Title Card floating over the live rain-lit floodlight arena. */
  titleScreen(ctx, game, W, H) {
    ctx.save();
    ctx.fillStyle = 'rgba(4, 8, 16, 0.52)';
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
    ctx.strokeStyle = 'rgba(24, 228, 255, 0.34)';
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

    ctx.fillStyle = 'rgba(16, 24, 42, 0.80)';
    ctx.beginPath();
    ctx.roundRect(cx + 32, cy + 184, cw - 64, 108, 10);
    ctx.fill();

    const controls = [
      ['MOVE & AIM', 'WASD or Arrow Keys (Arah gerak, oper & tembak)   ·   SHIFT Sprint'],
      ['PASS & THROUGH', 'Left-Click / E / J  (Ground Pass)   ·   R / K  (Lofted Through-Ball)'],
      ['SHOOT & TACKLE', 'Hold & Release Right-Click / SPACE / L to Shoot   ·   Tap on Defense to Tackle'],
      ['LIVE TACTICS', 'Keys 1-3 in match (Defensive / Balanced / Attacking)   ·   Q Switch Player'],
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

    ctx.textAlign = 'center';
    ctx.fillStyle = '#8fa8cf';
    ctx.font = 'bold 11px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('SELECT DIFFICULTY  (CLICK OR KEYS 1-4)', W / 2, cy + 314);
    this.drawDifficultyRow(ctx, game, W, cy + 328);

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

  halftimeOverlay(ctx, game, W, H) {
    const m = game.match;
    ctx.save();
    ctx.textAlign = 'center';
    const bw = 390, bh = 88, bx = W / 2 - bw / 2, by = H / 2 - bh / 2;
    ctx.fillStyle = 'rgba(8, 12, 22, 0.92)';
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
    ctx.fillText(`${TEAMS[0].name} ${m.score[0]} - ${m.score[1]} ${TEAMS[1].name}  (xG ${m.stats.xg[0].toFixed(2)} - ${m.stats.xg[1].toFixed(2)})`, W / 2, by + 66);
    ctx.restore();
  }

  /** TV Broadcast GOAL! graphic with club crest & scorer attribution. */
  goalOverlay(ctx, game, W, H) {
    const m = game.match;
    const t = m.celebratingTeam ?? 0;
    const team = TEAMS[t];
    const info = m.lastGoalInfo;
    const k = Math.min(1, (MATCH.celebrationSeconds - m.stateTimer) * 3.5);

    ctx.save();
    ctx.translate(W / 2, H * 0.23);
    ctx.scale(0.86 + k * 0.14, 0.86 + k * 0.14);
    ctx.globalAlpha = Math.min(1, k * 1.2);

    const bw = 510, bh = 98;
    ctx.shadowColor = team.kit;
    ctx.shadowBlur = 30;
    ctx.fillStyle = 'rgba(8, 12, 22, 0.92)';
    ctx.beginPath();
    ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 14);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = team.kit;
    ctx.lineWidth = 2.8;
    ctx.stroke();

    this.drawCrest(ctx, t, -bw / 2 + 48, 0, 27);

    ctx.textAlign = 'center';
    ctx.fillStyle = team.kit;
    ctx.font = 'bold 46px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('GOAL!', 18, -4);

    if (info) {
      ctx.fillStyle = '#f0f7ff';
      ctx.font = 'bold 15px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(`${team.name}  ·  #${info.scorerNum} ${info.scorerName} (${info.time})`, 18, 29);
    }
    ctx.restore();
  }

  /** Rich Championship Full-Time Screen: Trophy, Man of the Match, 90' Momentum Wave, xG & Squad Ratings! */
  fullTimeScreen(ctx, game, W, H) {
    const m = game.match;
    ctx.save();
    ctx.fillStyle = 'rgba(4, 8, 16, 0.68)';
    ctx.fillRect(0, 0, W, H);

    const cw = Math.min(860, W - 40), ch = 536;
    const cx = W / 2 - cw / 2, cy = Math.max(58, H / 2 - ch / 2 + 16);

    ctx.shadowColor = 'rgba(0,0,0,0.72)';
    ctx.shadowBlur = 30;
    ctx.fillStyle = 'rgba(9, 14, 26, 0.94)';
    ctx.beginPath();
    ctx.roundRect(cx, cy, cw, ch, 18);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255, 212, 82, 0.34)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Header: Golden Trophy + Match Verdict!
    this.drawTrophy(ctx, W / 2, cy + 36, 22);

    ctx.textAlign = 'center';
    const winnerTeam = m.score[0] >= m.score[1] ? 0 : 1;
    const verdict = m.score[0] > m.score[1]
      ? `${TEAMS[0].name} ADVANCE TO THE SEMI-FINALS!`
      : m.score[1] > m.score[0]
        ? `${TEAMS[1].name} ADVANCE TO THE SEMI-FINALS!`
        : 'FULL-TIME · HONOURS EVEN';
    ctx.fillStyle = '#ffd452';
    ctx.font = 'bold 12px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`FULL TIME  ·  ${verdict}  ·  ${game.difficulty.label}`, W / 2, cy + 72);

    // Scoreline banner with both club crests
    this.drawCrest(ctx, 0, W / 2 - 295, cy + 114, 25);
    this.drawCrest(ctx, 1, W / 2 + 295, cy + 114, 25);

    ctx.font = 'bold 20px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = TEAMS[0].kit;
    ctx.fillText(TEAMS[0].name, W / 2 - 165, cy + 118);
    ctx.fillStyle = TEAMS[1].kit;
    ctx.fillText(TEAMS[1].name, W / 2 + 165, cy + 118);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`${m.score[0]}  -  ${m.score[1]}`, W / 2, cy + 124);

    if (m.goalLog && m.goalLog.length > 0) {
      const summary = m.goalLog.slice(0, 5).map((g) => `⚽ ${g.time} ${g.scorerName}`).join('   ·   ');
      ctx.font = '12px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#a7bee0';
      ctx.fillText(m.shootoutSummary ? `${summary}   (${m.shootoutSummary})` : summary, W / 2, cy + 154);
    }

    // Two-column analytics body!
    const colY = cy + 174;
    const leftX = cx + 28, leftW = 382;
    const rightX = cx + 432, rightW = cw - 460;

    // LEFT COLUMN CARD 1: MAN OF THE MATCH + SQUAD RATINGS
    const { all, motm } = m.computeRatings(game.players);
    ctx.fillStyle = 'rgba(16, 25, 44, 0.85)';
    ctx.beginPath();
    ctx.roundRect(leftX, colY, leftW, 114, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 212, 82, 0.42)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    this.drawCrest(ctx, motm.team, leftX + 34, colY + 42, 20);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd452';
    ctx.font = 'bold 10.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('★ MAN OF THE MATCH', leftX + 66, colY + 24);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`#${motm.num} ${motm.name}`, leftX + 66, colY + 46);

    ctx.fillStyle = '#9bb4d8';
    ctx.font = '11.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(
      `${TEAMS[motm.team].name}  ·  ${motm.goals} Goals  ·  ${motm.shots} Shots  ·  ${motm.passes} Passes`,
      leftX + 66,
      colY + 66
    );

    // Golden Rating Pill
    ctx.fillStyle = '#ffd452';
    ctx.beginPath();
    ctx.roundRect(leftX + leftW - 72, colY + 18, 56, 34, 8);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#07111e';
    ctx.font = 'bold 17px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(motm.rating.toFixed(1), leftX + leftW - 44, colY + 41);

    // Top Squad Ratings strip at bottom of MOTM box
    const homeRatings = all.filter((r) => r.team === winnerTeam).sort((a, b) => b.rating - a.rating).slice(0, 4);
    ctx.font = 'bold 10.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#cfe2ff';
    ctx.fillText(
      homeRatings.map((r) => `${r.name} ${r.rating.toFixed(1)}`).join('   ·   '),
      leftX + leftW / 2,
      colY + 96
    );

    // LEFT COLUMN CARD 2: 90-MINUTE ATTACKING MOMENTUM CHART
    const momY = colY + 126, momH = 114;
    ctx.fillStyle = 'rgba(16, 25, 44, 0.85)';
    ctx.beginPath();
    ctx.roundRect(leftX, momY, leftW, momH, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#8fa8cf';
    ctx.font = 'bold 10.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillText("MATCH MOMENTUM (1' — 90')", leftX + 16, momY + 20);
    ctx.textAlign = 'right';
    ctx.fillStyle = TEAMS[0].kit;
    ctx.fillText('VOL ▲', leftX + leftW - 64, momY + 20);
    ctx.fillStyle = TEAMS[1].kit;
    ctx.fillText('▼ CSP', leftX + leftW - 16, momY + 20);

    const chartX = leftX + 18, chartW = leftW - 36, midY = momY + 68;
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.moveTo(chartX, midY);
    ctx.lineTo(chartX + chartW, midY);
    ctx.stroke();

    const nb = m.momentum.length;
    const bw = chartW / nb;
    for (let i = 0; i < nb; i++) {
      const val = m.momentum[i];
      const bh = Math.max(3, Math.abs(val) * 34);
      ctx.fillStyle = val >= 0 ? TEAMS[0].kit : TEAMS[1].kit;
      ctx.globalAlpha = 0.86;
      if (val >= 0) ctx.fillRect(chartX + i * bw + 1.5, midY - bh, bw - 3, bh);
      else ctx.fillRect(chartX + i * bw + 1.5, midY, bw - 3, bh);
    }
    ctx.globalAlpha = 1;

    // RIGHT COLUMN: COMPLETE MATCH ANALYTICS (with Expected Goals xG!)
    ctx.fillStyle = 'rgba(16, 25, 44, 0.85)';
    ctx.beginPath();
    ctx.roundRect(rightX, colY, rightW, 240, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.stroke();

    const [pa, pb] = m.possessionPct();
    const xga = m.stats.xg[0], xgb = m.stats.xg[1];
    const rows = [
      ['Possession', `${pa}%`, `${pb}%`, pa, pb],
      ['Expected Goals (xG)', xga.toFixed(2), xgb.toFixed(2), xga || 0.5, xgb || 0.5],
      ['Total Shots', `${m.stats.shots[0]}`, `${m.stats.shots[1]}`, m.stats.shots[0], m.stats.shots[1]],
      ['Shots on Target', `${m.stats.onTarget[0]}`, `${m.stats.onTarget[1]}`, m.stats.onTarget[0], m.stats.onTarget[1]],
      ['Passes Completed', `${m.stats.passes[0]}`, `${m.stats.passes[1]}`, m.stats.passes[0], m.stats.passes[1]],
      ['Tackles & Saves', `${m.stats.tackles[0] + m.stats.saves[0]}`, `${m.stats.tackles[1] + m.stats.saves[1]}`, m.stats.tackles[0] + m.stats.saves[0], m.stats.tackles[1] + m.stats.saves[1]],
    ];

    const barW = rightW - 36;
    const barX = rightX + 18;
    rows.forEach(([label, va, vb, na, nb], i) => {
      const ry = colY + 26 + i * 36;
      ctx.font = 'bold 12.5px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = TEAMS[0].kit;
      ctx.fillText(va, barX, ry);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#d0dff7';
      ctx.font = '12px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(label, barX + barW / 2, ry);

      ctx.textAlign = 'right';
      ctx.font = 'bold 12.5px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = TEAMS[1].kit;
      ctx.fillText(vb, barX + barW, ry);

      const tot = (na + nb) || 1;
      const fracA = na / tot;
      const by2 = ry + 7;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(barX, by2, barW, 5);
      ctx.fillStyle = TEAMS[0].kit;
      ctx.fillRect(barX, by2, Math.max(0, barW * fracA - 1), 5);
      ctx.fillStyle = TEAMS[1].kit;
      ctx.fillRect(barX + barW * fracA + 1, by2, Math.max(0, barW * (1 - fracA) - 1), 5);
    });

    // Difficulty selector + Play Again CTA at bottom!
    this.drawDifficultyRow(ctx, game, W, cy + ch - 96);

    const btnW = 344, btnH = 42;
    const bx = W / 2 - btnW / 2, by = cy + ch - 54;
    this.hitboxes.push({ kind: 'start', x: bx, y: by, w: btnW, h: btnH });

    ctx.globalAlpha = 0.88 + Math.sin(this.pulse * 2) * 0.12;
    ctx.fillStyle = '#7cff9b';
    ctx.beginPath();
    ctx.roundRect(bx, by, btnW, btnH, 21);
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
