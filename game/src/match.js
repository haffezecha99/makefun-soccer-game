// The match state machine: title, kick-off, open play, goal celebration and
// full time, with the clock, the score and the possession/shots/passes stats.

import { MATCH, FIELD } from './config.js';
import { goalCrossed } from './physics.js';

export class Match {
  constructor() {
    this.reset();
  }

  reset() {
    this.state = 'title';        // title | kickoff | play | goal | fulltime
    this.stateTimer = 0;
    this.clock = 0;              // seconds elapsed of MATCH.seconds
    this.score = [0, 0];
    this.half = 1;
    this.lastScorer = null;      // 'home' | 'away' | null
    this.celebratingTeam = null;
    this.stats = {
      possession: [0, 0],       // ticks with the ball owned
      shots: [0, 0],
      onTarget: [0, 0],
      passes: [0, 0],
      tackles: [0, 0],
    };
    this.events = [];           // transient flags the renderer/audio read each frame
  }

  emit(kind, data) {
    this.events.push({ kind, data, frame: true });
  }

  startMatch() {
    this.reset();
    this.state = 'kickoff';
    this.stateTimer = MATCH.kickoffFreezeSeconds;
    this.emit('whistle');
  }

  /** Team conceding at x=0 is 0 (Azure Volta's own goal), at x=length is 1. */
  update(dt, ball, players) {
    this.stateTimer = Math.max(0, this.stateTimer - dt);

    if (this.state === 'play') {
      this.clock = Math.min(MATCH.seconds, this.clock + dt);

      const cross = goalCrossed(ball);
      if (cross !== null) {
        // cross = index of the team whose goal it went into: the OTHER team scores.
        const scoringTeam = 1 - cross;
        this.score[scoringTeam] += 1;
        this.stats.shots[ball.lastTouchTeam ?? scoringTeam] += 0; // counted at shot time
        this.lastScorer = scoringTeam === 0 ? 'home' : 'away';
        this.celebratingTeam = scoringTeam;
        this.state = 'goal';
        this.stateTimer = MATCH.celebrationSeconds;
        this.emit('goal', { team: scoringTeam, x: ball.x, y: ball.y });
      } else if (this.clock >= MATCH.seconds) {
        this.state = 'fulltime';
        this.stateTimer = 0;
        this.emit('fulltime');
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

  /** Possession percentages for the HUD and full-time sheet. */
  possessionPct() {
    const total = this.stats.possession[0] + this.stats.possession[1];
    if (!total) return [50, 50];
    const a = Math.round((this.stats.possession[0] / total) * 100);
    return [a, 100 - a];
  }

  /** Broadcast clock text, e.g. "0:47" running up to "2:00", plus half. */
  clockText() {
    const s = Math.floor(this.clock);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  /** The side kicking off after a goal: the one that was scored on. */
  kickoffTeam() {
    return this.celebratingTeam === null ? 0 : 1 - this.celebratingTeam;
  }
}