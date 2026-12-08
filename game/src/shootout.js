// Dramatic Penalty Shootout tie-breaker when Full-Time ends level!
// Alternates User Strike (aim corner with W/S, charge Space/Right-Click) and
// User Keeper Save (dive with W/S + Space/Click), best-of-3 + sudden death.

import { FIELD, TEAMS, KICKS } from './config.js';
import { kickBall } from './physics.js';

export class PenaltyShootout {
  constructor() {
    this.reset();
  }

  reset() {
    this.active = false;
    this.turnTeam = 0;           // 0 = User shooting, 1 = CPU shooting (User saving)
    this.phase = 'ready';        // 'ready' | 'flight' | 'result'
    this.timer = 0;
    this.rounds = [[], []];      // arrays of true (scored) / false (missed/saved)
    this.winner = null;
    this.keeperDiveDir = 0;      // -1 top, 0 center, 1 bottom
    this.cpuShotTimer = 0;
  }

  start(game) {
    this.reset();
    this.active = true;
    this.setupKick(game, 0);
    game.match.setCommentary('FULL-TIME LEVEL! Night Cup Quarter-Final goes to a PENALTY SHOOTOUT!', '#ffd452');
  }

  /** Position shooter on the right penalty spot and keeper on the right goal line. */
  setupKick(game, attackingTeam) {
    this.turnTeam = attackingTeam;
    this.phase = 'ready';
    this.timer = 0.7;
    this.cpuShotTimer = 1.15;
    this.keeperDiveDir = 0;

    const spotX = FIELD.length - 114;
    const cy = FIELD.width / 2;

    // Park non-participating players neatly around the center circle watching the drama!
    for (const p of game.players) {
      p.vx = p.vy = 0;
      p.moving = false;
      p.diving = false;
      p.slideTimer = 0;
      p.x = FIELD.length / 2 - 40 + p.team * 55 + (p.slot % 2) * 14;
      p.y = cy - 90 + p.slot * 42;
      p.facing = 0;
    }

    const shooter = game.players.find((p) => p.team === attackingTeam && p.slot === 4);
    const keeper = game.players.find((p) => p.team === 1 - attackingTeam && p.isKeeper);

    shooter.x = spotX - 24;
    shooter.y = cy;
    shooter.facing = 0;

    keeper.x = FIELD.length - 8;
    keeper.y = cy;
    keeper.facing = Math.PI;

    this.shooter = shooter;
    this.keeper = keeper;
    game.userPlayer = attackingTeam === 0 ? shooter : keeper;

    const b = game.ball;
    b.owner = null;
    b.x = spotX;
    b.y = cy;
    b.z = 0;
    b.prevX = b.x;
    b.prevY = b.y;
    b.vx = b.vy = b.vz = 0;
    b.history.length = 0;
    b.shotFlame = false;

    const prompt = attackingTeam === 0
      ? 'YOUR PENALTY: Aim W/S (Up/Down) and Hold & Release SPACE / Right-Click to strike!'
      : 'SAVE THE PENALTY: Hold W or S (Up/Down) to dive as the striker shoots!';
    game.match.announce(attackingTeam === 0 ? 'PENALTY · YOUR STRIKE!' : 'PENALTY · KEEPER SAVE!', TEAMS[attackingTeam].kit, 2.2);
    game.match.setCommentary(prompt, '#eaffff');
  }

  update(game, dt) {
    const { ball, input } = game;
    this.timer = Math.max(0, this.timer - dt);
    const cy = FIELD.width / 2;
    const mouthHalf = FIELD.goalWidth * 0.41;
    const axis = input.moveAxis();

    if (this.phase === 'ready') {
      if (this.turnTeam === 0) {
        // User aiming & charging penalty kick!
        const power = input.takeShot();
        const quickTap = input.take('pass');
        if (power !== null || quickTap) {
          const pwr = power ?? 0.48;
          const aimY = cy + axis.y * mouthHalf * (0.85 + pwr * 0.25);
          const spd = KICKS.shotMinSpeed + pwr * 420;
          const vz = 35 + pwr * 185;
          this.shooter.x = ball.x - 10;
          kickBall(ball, FIELD.length + 24 - ball.x, aimY - ball.y, spd, vz, 0, this.shooter);
          this.keeperDiveDir = [-1, 0, 1][(Math.random() * 3) | 0];
          this.phase = 'flight';
          this.timer = 1.55;
          game.audio.kick(0.8);
          game.particles.shockwave(ball.x, ball.y, '#ffd452');
          game.particles.trailBurst();
        }
      } else {
        // User controlling goalkeeper waiting for CPU run-up!
        if (Math.abs(axis.y) > 0.15) {
          this.keeper.y = Math.max(cy - mouthHalf, Math.min(cy + mouthHalf, this.keeper.y + axis.y * 230 * dt));
        }
        this.cpuShotTimer -= dt;
        if (this.cpuShotTimer <= 0) {
          const dir = [-1, 0, 1][(Math.random() * 3) | 0];
          const aimY = cy + dir * mouthHalf * (0.78 + Math.random() * 0.2);
          this.shooter.x = ball.x - 10;
          kickBall(ball, FIELD.length + 24 - ball.x, aimY - ball.y, 920 + Math.random() * 180, 75 + Math.random() * 90, 0, this.shooter);
          this.keeperDiveDir = Math.abs(axis.y) > 0.15 ? Math.sign(axis.y) : 0;
          this.phase = 'flight';
          this.timer = 1.55;
          game.audio.kick(0.8);
          game.particles.shockwave(ball.x, ball.y, TEAMS[1].kit);
          game.particles.trailBurst();
        }
      }
      return;
    }

    if (this.phase === 'flight') {
      // Keeper dives toward chosen side!
      const diveTargetY = cy + (this.turnTeam === 0 ? this.keeperDiveDir * mouthHalf * 0.82 : axis.y * mouthHalf * 0.92);
      this.keeper.diving = true;
      this.keeper.y += (diveTargetY - this.keeper.y) * Math.min(1, 12 * dt);

      // Keeper save check!
      if (ball.x < FIELD.length && Math.hypot(ball.x - this.keeper.x, ball.y - this.keeper.y) < 27 && ball.z < 52) {
        kickBall(ball, -260, (this.keeper.y - cy) * 2.2, 340, 120, 0, this.keeper);
        game.audio.kick(0.75);
        game.particles.shockwave(this.keeper.x, this.keeper.y, '#7cff9b');
        this.recordOutcome(game, false, 'SAVED BY THE KEEPER!');
        return;
      }

      // Goal line crossed inside frame!
      if (ball.x > FIELD.length && Math.abs(ball.y - cy) < FIELD.goalWidth / 2 && ball.z < FIELD.goalHeight) {
        game.audio.goalRoar();
        game.crowd.goalCelebration();
        game.particles.goalConfetti(this.turnTeam, FIELD.length, FIELD.width);
        game.renderer.ledGoalFlash = { team: this.turnTeam, timer: 1.4 };
        this.recordOutcome(game, true, 'PENALTY SCORED!');
        return;
      }

      // Missed / hit post / expired timer!
      if (this.timer <= 0 || ball.vx < -20 || Math.hypot(ball.vx, ball.vy) < 45) {
        this.recordOutcome(game, false, 'PENALTY MISSED!');
      }
      return;
    }

    if (this.phase === 'result' && this.timer <= 0) {
      if (this.winner !== null) {
        game.match.score[this.winner] += 1; // shootout decider goal
        game.match.shootoutSummary = `Won ${this.scoreCount(this.winner)}-${this.scoreCount(1 - this.winner)} on penalties`;
        this.active = false;
        game.match.state = 'fulltime';
        game.match.emit('fulltime');
      } else {
        this.setupKick(game, 1 - this.turnTeam);
      }
    }
  }

  scoreCount(team) {
    return this.rounds[team].filter(Boolean).length;
  }

  recordOutcome(game, scored, banner) {
    this.rounds[this.turnTeam].push(scored);
    this.phase = 'result';
    this.timer = 1.35;
    game.match.announce(banner, scored ? '#7cff9b' : '#ff2e55', 1.3);
    game.match.setCommentary(
      `${TEAMS[this.turnTeam].name}: ${banner} (Shootout ${this.scoreCount(0)} - ${this.scoreCount(1)})`,
      scored ? TEAMS[this.turnTeam].kit : '#ffd452'
    );
    this.checkWinner();
  }

  checkWinner() {
    const n0 = this.rounds[0].length, n1 = this.rounds[1].length;
    const s0 = this.scoreCount(0), s1 = this.scoreCount(1);
    const BASE = 3;
    if (n0 <= BASE && n1 <= BASE) {
      const rem0 = BASE - n0, rem1 = BASE - n1;
      if (s0 > s1 + rem1) this.winner = 0;
      else if (s1 > s0 + rem0) this.winner = 1;
    } else if (n0 === n1 && s0 !== s1) {
      this.winner = s0 > s1 ? 0 : 1;
    }
  }
}
