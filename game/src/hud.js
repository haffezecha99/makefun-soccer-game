// The broadcast layer: the top score bug, the stamina ring, the power bar,
// the tactical radar, and the title / goal / full-time overlays.

import { MATCH, TEAMS, FIELD, PLAYER } from './config.js';

export class Hud {
  constructor() {
    this.titlePulse = 0;
  }

  /** Draw everything, in screen space (call after the world transform is restored). */
  draw(ctx, game, W, H) {
    this.scoreBug(ctx, game, W, H);
    this.radar(ctx, game, W, H);
    if (game.match.state === 'title') this.titleScreen(ctx, game, W, H);
    if (game.match.state === 'goal') this.goalOverlay(ctx, game, W, H);
    if (game.match.state === 'fulltime') this.fullTimeScreen(ctx, game, W, H);
    this.powerBar(ctx, game, W, H);
  }

  /** Top-center score bug: VOL 0 - 0 CSP with the clock. */
  scoreBug(ctx, game, W) {
    const m = game.match;
    const w = 420, h = 44, x = W / 2 - w / 2, y = 14;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = 'rgba(10,14,24,0.88)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.shadowBlur = 0;

    const seg = w / 5;
    ctx.fillStyle = TEAMS[0].scoreBg;
    ctx.beginPath(); ctx.roundRect(x + 4, y + 5, seg * 2 - 8, h - 10, 5); ctx.fill();
    ctx.fillStyle = TEAMS[1].scoreBg;
    ctx.beginPath(); ctx.roundRect(x + w - seg * 2 + 4, y + 5, seg * 2 - 8, h - 10, 5); ctx.fill();

    ctx.font = 'bold 17px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = TEAMS[0].kit;
    ctx.fillText(TEAMS[0].short, x + seg, y + h / 2 + 1);
    ctx.fillStyle = TEAMS[1].kit;
    ctx.fillText(TEAMS[1].short, x + w - seg, y + h / 2 + 1);

    ctx.fillStyle = '#f2f7ff';
    ctx.font = 'bold 22px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`${m.score[0]}  -  ${m.score[1]}`, x + w / 2, y + h / 2 + (m.state === 'play' ? 1 : 14));
    if (m.state !== 'title' && m.state !== 'fulltime') {
      ctx.font = '11px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#9fb4d8';
      ctx.fillText(`${m.clockText()}  ·  ${m.half === 1 ? '1ST' : '2ND'}`, x + w / 2, y + h - 10);
    }

    if (m.state === 'play') {
      const [a, b] = m.possessionPct();
      const pw = 260, px = W / 2 - pw / 2, py = y + h + 6;
      ctx.fillStyle = TEAMS[0].kitDark;
      ctx.fillRect(px, py, (pw * a) / 100, 4);
      ctx.fillStyle = TEAMS[1].kitDark;
      ctx.fillRect(px + (pw * a) / 100, py, (pw * b) / 100, 4);
      ctx.font = '10px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#8ea6cf';
      ctx.fillText(`POSSESSION ${a}% - ${b}%`, W / 2, py + 14);
    }
    ctx.restore();
  }

  /** Bottom-right tactical radar minimap. */
  radar(ctx, game, W, H) {
    const m = game.match;
    if (m.state === 'title' || m.state === 'fulltime') return;
    const rw = 190, rh = rw * (FIELD.width / FIELD.length);
    const x = W - rw - 18, y = H - rh - 18;
    ctx.save();
    ctx.globalAlpha = 0.88;
    ctx.fillStyle = 'rgba(8,12,20,0.85)';
    ctx.beginPath(); ctx.roundRect(x - 8, y - 8, rw + 16, rh + 16, 8); ctx.fill();
    ctx.fillStyle = 'rgba(20,48,26,0.9)';
    ctx.fillRect(x, y, rw, rh);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, rw - 1, rh - 1);
    ctx.beginPath(); ctx.arc(x + rw / 2, y + rh / 2, rw * 0.09, 0, Math.PI * 2); ctx.stroke();

    const sx = (wx) => x + (wx / FIELD.length) * rw;
    const sy = (wy) => y + (wy / FIELD.width) * rh;
    for (const p of game.players) {
      ctx.fillStyle = p.isKeeper ? TEAMS[p.team].gkKit : TEAMS[p.team].kit;
      ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), p === game.userPlayer ? 3.4 : 2.4, 0, Math.PI * 2); ctx.fill();
      if (p === game.userPlayer) {
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), 5, 0, Math.PI * 2); ctx.stroke();
      }
    }
    ctx.fillStyle = '#ffe27a';
    ctx.beginPath(); ctx.arc(sx(game.ball.x), sy(game.ball.y), 2.8, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  /** Shot charge meter under the scoreline. */
  powerBar(ctx, game, W) {
    const held = game.input.shootHeld;
    if (held <= 0.02) return;
    const w = 260, h = 10, x = W / 2 - w / 2, y = 110;
    ctx.save();
    ctx.fillStyle = 'rgba(10,14,24,0.8)';
    ctx.beginPath(); ctx.roundRect(x - 3, y - 3, w + 6, h + 6, 6); ctx.fill();
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, '#7cff9b');
    grad.addColorStop(0.6, '#ffd166');
    grad.addColorStop(1, '#ff3d5a');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w * held, h);
    ctx.fillStyle = '#e6edff';
    ctx.font = '10px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SHOT POWER', W / 2, y + h + 12);
    ctx.restore();
  }

  /** Title screen. */
  titleScreen(ctx, game, W, H) {
    this.titlePulse += 0.03;
    ctx.save();
    ctx.fillStyle = 'rgba(4,6,12,0.72)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';

    ctx.shadowColor = '#26e2ff';
    ctx.shadowBlur = 24 + Math.sin(this.titlePulse) * 8;
    ctx.fillStyle = '#eaffff';
    ctx.font = 'bold 64px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('FLOODLIGHT DERBY', W / 2, H / 2 - 80);
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#8fa3c7';
    ctx.font = '16px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(MATCH.quarterFinalTag + '  ·  AZURE VOLTA vs CRIMSON SPURS', W / 2, H / 2 - 30);

    ctx.fillStyle = '#d7e3ff';
    ctx.font = '15px "Segoe UI", system-ui, sans-serif';
    const lines = [
      'WASD / Arrows — move      SHIFT — sprint',
      'J / Left click — pass      K — lofted pass      L / Right click — hold & release to shoot',
      'SPACE — tackle      Q — switch player      Mouse — aim',
    ];
    lines.forEach((t, i) => ctx.fillText(t, W / 2, H / 2 + 20 + i * 26));

    const pulse = 0.7 + Math.sin(this.titlePulse * 2) * 0.3;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#7cff9b';
    ctx.font = 'bold 22px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('Press ENTER to kick off', W / 2, H / 2 + 130);
    ctx.restore();
  }

  /** GOAL banner with scorer colors. */
  goalOverlay(ctx, game, W, H) {
    const m = game.match;
    const t = m.celebratingTeam;
    ctx.save();
    ctx.textAlign = 'center';
    const k = Math.min(1, (MATCH.celebrationSeconds - m.stateTimer) * 3);
    ctx.globalAlpha = Math.min(1, k);
    ctx.translate(W / 2, H * 0.34);
    ctx.scale(0.8 + k * 0.2, 0.8 + k * 0.2);
    ctx.fillStyle = 'rgba(8,10,18,0.75)';
    ctx.fillRect(-260, -46, 520, 92);
    ctx.strokeStyle = TEAMS[t].kit;
    ctx.lineWidth = 3;
    ctx.strokeRect(-260, -46, 520, 92);
    ctx.shadowColor = TEAMS[t].kit;
    ctx.shadowBlur = 26;
    ctx.fillStyle = TEAMS[t].kit;
    ctx.font = 'bold 58px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('GOAL!', 0, 12);
    ctx.restore();
  }

  /** Full-time whistle: the result and the stat sheet, with Play Again. */
  fullTimeScreen(ctx, game, W, H) {
    const m = game.match;
    ctx.save();
    ctx.fillStyle = 'rgba(4,6,12,0.82)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';

    ctx.fillStyle = '#eaffff';
    ctx.shadowColor = '#26e2ff'; ctx.shadowBlur = 18;
    ctx.font = 'bold 44px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('FULL TIME', W / 2, H / 2 - 170);
    ctx.shadowBlur = 0;

    ctx.font = 'bold 30px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = TEAMS[0].kit;
    ctx.fillText(TEAMS[0].name, W / 2 - 180, H / 2 - 100);
    ctx.fillStyle = TEAMS[1].kit;
    ctx.fillText(TEAMS[1].name, W / 2 + 180, H / 2 - 100);
    ctx.fillStyle = '#f2f7ff';
    ctx.font = 'bold 52px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`${m.score[0]}  -  ${m.score[1]}`, W / 2, H / 2 - 96);

    const [pa, pb] = m.possessionPct();
    const rows = [
      ['Possession', `${pa}%`, `${pb}%`],
      ['Shots', `${m.stats.shots[0]}`, `${m.stats.shots[1]}`],
      ['On target', `${m.stats.onTarget[0]}`, `${m.stats.onTarget[1]}`],
      ['Passes', `${m.stats.passes[0]}`, `${m.stats.passes[1]}`],
      ['Tackles', `${m.stats.tackles[0]}`, `${m.stats.tackles[1]}`],
    ];
    const tableY = H / 2 - 40;
    ctx.font = '16px "Segoe UI", system-ui, sans-serif';
    rows.forEach((r, i) => {
      const y = tableY + i * 30;
      ctx.fillStyle = '#9fb4d8';
      ctx.fillText(r[0], W / 2, y);
      ctx.fillStyle = TEAMS[0].kit;
      ctx.fillText(r[1], W / 2 - 160, y);
      ctx.fillStyle = TEAMS[1].kit;
      ctx.fillText(r[2], W / 2 + 160, y);
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.beginPath(); ctx.moveTo(W / 2 - 220, y + 9); ctx.lineTo(W / 2 + 220, y + 9); ctx.stroke();
    });

    this.titlePulse += 0.03;
    ctx.globalAlpha = 0.7 + Math.sin(this.titlePulse * 2) * 0.3;
    ctx.fillStyle = '#7cff9b';
    ctx.font = 'bold 22px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('Press ENTER to play again', W / 2, tableY + 190);
    ctx.restore();
  }

  /** Stamina ring drawn in world space around the controlled player. */
  staminaRing(ctx, player) {
    const r = PLAYER.radius + 8;
    const frac = player.stamina / 100;
    ctx.save();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.ellipse(player.x, player.y + 4, r, r * 0.45, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = frac > 0.4 ? '#7cff9b' : '#ff9d2e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(player.x, player.y + 4, r, r * 0.45, 0, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}