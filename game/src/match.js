// Match state machine & broadcast analytics:
// - Title, kick-off, two halves, goal celebrations, penalty shootout tie-breaker & full-time
// - Expected Goals (xG), 90-minute attacking momentum graph, player ratings (MOTM) & live commentary ticker.

import { MATCH, TEAMS, FIELD } from './config.js';
import { goalCrossed } from './physics.js';

export class Match {
  constructor() {
    this.reset();
  }

  reset() {
    this.state = 'title';        // title | kickoff | play | halftime | goal | shootout | fulltime
    this.stateTimer = 0;
    this.clock = 0;
    this.score = [0, 0];
    this.half = 1;
    this.halftimeDone = false;
    this.celebratingTeam = null;
    this.lastGoalInfo = null;
    this.goalLog = [];
    this.callout = null;
    this.commentary = {
      text: 'Welcome to the Night Cup Quarter-Final under the floodlights — Azure Volta vs Crimson Spurs!',
      color: '#d4eeff',
      age: 0,
    };
    this.shootoutSummary = null;
    this.nextKickoffTeam = 0;
    this.stats = {
      possession: [0, 0],
      shots: [0, 0],
      onTarget: [0, 0],
      xg: [0, 0],
      passes: [0, 0],
      tackles: [0, 0],
      saves: [0, 0],
    };
    // 24 momentum buckets (-1..+1: positive = Azure Volta pressure, negative = Crimson Spurs pressure).
    this.momentum = new Array(24).fill(0);
    this.momentumAcc = 0;
    this.momentumSamples = 0;
    this.playerContrib = new Map(); // key `${team}-${num}` -> { goals, shots, passes, tackles, saves }
    this.events = [];
  }

  emit(kind, data) {
    this.events.push({ kind, data });
  }

  announce(text, color = '#eaffff', duration = 1.65) {
    this.callout = { text, color, timer: duration, maxTimer: duration };
  }

  setCommentary(text, color = '#e6f4ff') {
    this.commentary = { text, color, age: 0 };
  }

  recordPlayerStat(player, field, amount = 1) {
    if (!player) return;
    const key = `${player.team}-${player.num}`;
    let rec = this.playerContrib.get(key);
    if (!rec) {
      rec = { team: player.team, num: player.num, name: player.name, isKeeper: player.isKeeper, goals: 0, shots: 0, passes: 0, tackles: 0, saves: 0 };
      this.playerContrib.set(key, rec);
    }
    rec[field] = (rec[field] || 0) + amount;
  }

  /** Compute realistic shot xG based on distance and angle to goal mouth. */
  addShotXg(team, x, y, onTarget = true) {
    const goalX = team === 0 ? FIELD.length : 0;
    const dist = Math.hypot(goalX - x, FIELD.width / 2 - y);
    const angleFactor = Math.max(0.25, 1 - Math.abs(y - FIELD.width / 2) / (FIELD.width * 0.55));
    const base = Math.max(0.04, Math.min(0.68, 0.72 * Math.exp(-dist / 245) * angleFactor * (onTarget ? 1.15 : 0.7)));
    this.stats.xg[team] = Math.round((this.stats.xg[team] + base) * 100) / 100;
    return base;
  }

  startMatch() {
    this.reset();
    this.state = 'kickoff';
    this.stateTimer = MATCH.kickoffFreezeSeconds;
    this.nextKickoffTeam = 0;
    this.announce('1ST HALF · KICK-OFF', '#7cff9b', 1.8);
    this.setCommentary("1' — KICK-OFF! Rain glistens on the turf as Azure Volta get the Night Cup Quarter-Final underway!", '#7cff9b');
    this.emit('whistle');
  }

  update(dt, ball, players) {
    this.stateTimer = Math.max(0, this.stateTimer - dt);
    if (this.commentary) this.commentary.age += dt;
    if (this.callout) {
      this.callout.timer = Math.max(0, this.callout.timer - dt);
      if (this.callout.timer <= 0) this.callout = null;
    }

    if (this.state === 'play') {
      this.clock = Math.min(MATCH.seconds, this.clock + dt);

      // Sample attacking territory & possession into the 24-bar momentum chart!
      const territory = ((ball.x / FIELD.length) - 0.5) * 1.5;
      const ownerBias = ball.owner ? (ball.owner.team === 0 ? 0.45 : -0.45) : 0;
      const sample = Math.max(-1, Math.min(1, territory + ownerBias));
      const bucket = Math.min(23, Math.floor((this.clock / MATCH.seconds) * 24));
      this.momentum[bucket] = this.momentum[bucket] * 0.92 + sample * 0.08;

      const breachedTeam = goalCrossed(ball);
      if (breachedTeam !== null) {
        const scoringTeam = 1 - breachedTeam;
        this.score[scoringTeam] += 1;

        let scorer = ball.lastKicker && ball.lastKicker.team === scoringTeam ? ball.lastKicker : null;
        if (!scorer && players) {
          scorer = players
            .filter((p) => p.team === scoringTeam && !p.isKeeper)
            .sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y))[0];
        }
        this.recordPlayerStat(scorer, 'goals', 1);
        const minuteStr = this.matchMinuteText();
        const info = {
          team: scoringTeam,
          scorerName: scorer ? scorer.name : TEAMS[scoringTeam].short,
          scorerNum: scorer ? scorer.num : 9,
          time: minuteStr,
          bucket,
        };
        this.lastGoalInfo = info;
        this.goalLog.push(info);
        this.momentum[bucket] = scoringTeam === 0 ? 0.96 : -0.96;
        this.celebratingTeam = scoringTeam;
        this.nextKickoffTeam = breachedTeam;
        this.state = 'goal';
        this.stateTimer = MATCH.celebrationSeconds;
        this.setCommentary(
          `${minuteStr} — GOAL! ${TEAMS[scoringTeam].name} ${this.score[0]}-${this.score[1]}! #${info.scorerNum} ${info.scorerName} smashes it into the net!`,
          TEAMS[scoringTeam].kit
        );
        this.emit('goal', { team: scoringTeam, x: ball.x, y: ball.y, info });
        return;
      }

      if (!this.halftimeDone && this.clock >= MATCH.seconds / 2) {
        this.halftimeDone = true;
        this.clock = MATCH.seconds / 2;
        this.half = 2;
        this.state = 'halftime';
        this.stateTimer = MATCH.halftimeSeconds;
        this.nextKickoffTeam = 1;
        this.announce('HALF-TIME · SIDES READY FOR 2ND HALF', '#ffd452', 2.0);
        this.setCommentary(`45' — HALF-TIME! ${TEAMS[0].name} ${this.score[0]} - ${this.score[1]} ${TEAMS[1].name} under the rain-soaked floodlights.`, '#ffd452');
        this.emit('whistle');
        return;
      }

      if (this.clock >= MATCH.seconds) {
        if (this.score[0] === this.score[1]) {
          // Tied at Full-Time -> dramatic Penalty Shootout!
          this.state = 'shootout';
          this.stateTimer = 0;
          this.emit('startShootout');
          this.emit('whistle');
        } else {
          this.state = 'fulltime';
          this.stateTimer = 0;
          this.setCommentary(`90' — FULL-TIME WHISTLE! ${TEAMS[0].name} ${this.score[0]} - ${this.score[1]} ${TEAMS[1].name}!`, '#7cff9b');
          this.emit('fulltime');
        }
      }
    } else if (this.state === 'halftime') {
      if (this.stateTimer <= 0) {
        this.state = 'kickoff';
        this.stateTimer = MATCH.kickoffFreezeSeconds;
        this.announce('2ND HALF · KICK-OFF', '#18e4ff', 1.8);
        this.setCommentary("46' — SECOND HALF UNDERWAY! Everything on the line for a place in the Semi-Finals!", '#18e4ff');
        this.emit('resetPositions');
        this.emit('whistle');
      }
    } else if (this.state === 'goal') {
      if (this.stateTimer <= 0) {
        this.state = 'kickoff';
        this.stateTimer = MATCH.kickoffFreezeSeconds;
        this.emit('resetPositions');
        this.emit('whistle');
      }
    } else if (this.state === 'kickoff') {
      if (this.stateTimer <= 0) {
        this.state = 'play';
        this.emit('kickoffGo');
      }
    }
  }

  /** Compute post-match player ratings (6.2..9.9) and pick Man of the Match! */
  computeRatings(players) {
    const list = players.map((p) => {
      const rec = this.playerContrib.get(`${p.team}-${p.num}`) || { goals: 0, shots: 0, passes: 0, tackles: 0, saves: 0 };
      const wonBonus = this.score[p.team] > this.score[1 - p.team] ? 0.45 : 0;
      const raw = 6.5 + wonBonus + rec.goals * 1.15 + rec.shots * 0.22 + rec.passes * 0.08 + rec.tackles * 0.28 + rec.saves * 0.42;
      const rating = Math.min(9.9, Math.max(6.1, Math.round(raw * 10) / 10));
      return {
        team: p.team,
        num: p.num,
        name: p.name,
        isKeeper: p.isKeeper,
        rating,
        goals: rec.goals,
        shots: rec.shots,
        passes: rec.passes,
        tackles: rec.tackles,
        saves: rec.saves,
      };
    });
    const sorted = [...list].sort((a, b) => b.rating - a.rating || b.goals - a.goals);
    return { all: list, motm: sorted[0] };
  }

  possessionPct() {
    const total = this.stats.possession[0] + this.stats.possession[1];
    if (!total) return [50, 50];
    const a = Math.round((this.stats.possession[0] / total) * 100);
    return [a, 100 - a];
  }

  clockText() {
    const s = Math.floor(this.clock);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  matchMinuteText() {
    const min = Math.max(1, Math.min(90, Math.round((this.clock / MATCH.seconds) * 90)));
    return `${min}'`;
  }

  kickoffTeam() {
    return this.nextKickoffTeam ?? 0;
  }
}
