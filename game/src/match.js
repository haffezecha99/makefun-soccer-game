// Match state machine: title, kick-off, first half, half-time break,
// second half, goal celebration with scorer info, live callouts and full-time.

import { MATCH, TEAMS } from './config.js';
import { goalCrossed } from './physics.js';

export class Match {
  constructor() {
    this.reset();
  }

  reset() {
    this.state = 'title';        // title | kickoff | play | halftime | goal | fulltime
    this.stateTimer = 0;
    this.clock = 0;              // 0..MATCH.seconds
    this.score = [0, 0];
    this.half = 1;
    this.halftimeDone = false;
    this.celebratingTeam = null;
    this.lastGoalInfo = null;    // { team, scorerName, scorerNum, time }
    this.goalLog = [];
    this.callout = null;         // { text, color, timer, maxTimer }
    this.nextKickoffTeam = 0;
    this.stats = {
      possession: [0, 0],
      shots: [0, 0],
      onTarget: [0, 0],
      passes: [0, 0],
      tackles: [0, 0],
      saves: [0, 0],
    };
    this.events = [];
  }

  emit(kind, data) {
    this.events.push({ kind, data });
  }

  /** Show a punchy broadcast action pill under the scoreboard. */
  announce(text, color = '#eaffff', duration = 1.65) {
    this.callout = { text, color, timer: duration, maxTimer: duration };
  }

  startMatch() {
    this.reset();
    this.state = 'kickoff';
    this.stateTimer = MATCH.kickoffFreezeSeconds;
    this.nextKickoffTeam = 0;
    this.announce('1ST HALF · KICK-OFF', '#7cff9b', 1.8);
    this.emit('whistle');
  }

  update(dt, ball, players) {
    this.stateTimer = Math.max(0, this.stateTimer - dt);
    if (this.callout) {
      this.callout.timer = Math.max(0, this.callout.timer - dt);
      if (this.callout.timer <= 0) this.callout = null;
    }

    if (this.state === 'play') {
      this.clock = Math.min(MATCH.seconds, this.clock + dt);

      const breachedTeam = goalCrossed(ball);
      if (breachedTeam !== null) {
        const scoringTeam = 1 - breachedTeam;
        this.score[scoringTeam] += 1;

        // Identify the goalscorer from lastKicker or nearest attacker.
        let scorer = ball.lastKicker && ball.lastKicker.team === scoringTeam ? ball.lastKicker : null;
        if (!scorer && players) {
          scorer = players
            .filter((p) => p.team === scoringTeam && !p.isKeeper)
            .sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y))[0];
        }
        const info = {
          team: scoringTeam,
          scorerName: scorer ? scorer.name : TEAMS[scoringTeam].short,
          scorerNum: scorer ? scorer.num : 9,
          time: this.matchMinuteText(),
        };
        this.lastGoalInfo = info;
        this.goalLog.push(info);
        this.celebratingTeam = scoringTeam;
        this.nextKickoffTeam = breachedTeam;
        this.state = 'goal';
        this.stateTimer = MATCH.celebrationSeconds;
        this.emit('goal', { team: scoringTeam, x: ball.x, y: ball.y, info });
        return;
      }

      // Half-time whistle at 1:00 (45').
      if (!this.halftimeDone && this.clock >= MATCH.seconds / 2) {
        this.halftimeDone = true;
        this.clock = MATCH.seconds / 2;
        this.half = 2;
        this.state = 'halftime';
        this.stateTimer = MATCH.halftimeSeconds;
        this.nextKickoffTeam = 1;
        this.announce('HALF-TIME · SIDES READY FOR 2ND HALF', '#ffd452', 2.0);
        this.emit('whistle');
        return;
      }

      if (this.clock >= MATCH.seconds) {
        this.state = 'fulltime';
        this.stateTimer = 0;
        this.emit('fulltime');
      }
    } else if (this.state === 'halftime') {
      if (this.stateTimer <= 0) {
        this.state = 'kickoff';
        this.stateTimer = MATCH.kickoffFreezeSeconds;
        this.announce('2ND HALF · KICK-OFF', '#18e4ff', 1.8);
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

  possessionPct() {
    const total = this.stats.possession[0] + this.stats.possession[1];
    if (!total) return [50, 50];
    const a = Math.round((this.stats.possession[0] / total) * 100);
    return [a, 100 - a];
  }

  /** Real-time 2:00 clock formatted as M:SS (e.g. "0:48", "1:36"). */
  clockText() {
    const s = Math.floor(this.clock);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  /** Stadium minute equivalent (0'..90') for scorer badges. */
  matchMinuteText() {
    const min = Math.max(1, Math.min(90, Math.round((this.clock / MATCH.seconds) * 90)));
    return `${min}'`;
  }

  kickoffTeam() {
    return this.nextKickoffTeam ?? 0;
  }
}
