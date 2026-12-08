// Team brains: keepers who prowl and dive, a defensive line that shifts with
// the ball, pressing chasers, support runners and on-the-ball decisions.

import { FIELD, FORMATION, PLAYER, KICKS } from './config.js';
import { moveToward, kickBall, ballControllable } from './physics.js';

/** Anchor position for a player's formation slot, mirrored for the away side. */
export function formationSpot(teamId, slot, ballX) {
  const t = FORMATION[slot];
  const gx = teamId === 0 ? t.gx : 1 - t.gx;
  let x = gx * FIELD.length;
  // The line slides with play: everyone leans toward the ball's end.
  const lean = ((ballX / FIELD.length) - 0.5) * (teamId === 0 ? 1 : -1);
  x += lean * t.gx * FIELD.length * 0.55;
  const y = t.gy * FIELD.width + (Math.sin(performance.now() / 900 + slot * 2.1) * 18);
  return { x: Math.max(20, Math.min(FIELD.length - 20, x)), y };
}

/** Pick the teammate best placed to receive a pass toward (tx, ty), not `self`. */
export function bestPassTarget(players, teamId, fromX, fromY, tx, ty, self) {
  let best = null, bestScore = -Infinity;
  const aim = Math.atan2(ty - fromY, tx - fromX);
  for (const p of players) {
    if (p.team !== teamId || p.isKeeper || p === self) continue;
    const d = Math.hypot(p.x - fromX, p.y - fromY);
    if (d < 60) continue;
    const dir = Math.atan2(p.y - fromY, p.x - fromX);
    let diff = Math.abs(dir - aim);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    // Reward a good line to the aim, some distance forward, and space.
    const forward = (p.x - fromX) * (teamId === 0 ? 1 : -1);
    let score = 900 * (1 - diff / Math.PI) + forward * 0.6 - d * 0.15;
    const opp = nearestOpponent(players, 1 - teamId, p.x, p.y);
    if (opp && Math.hypot(opp.x - p.x, opp.y - p.y) < 90) score -= 350;
    if (score > bestScore) { bestScore = score; best = p; }
  }
  return best;
}

export function nearestOpponent(players, oppTeam, x, y, excludeKeeper = false) {
  let best = null, bd = Infinity;
  for (const p of players) {
    if (p.team !== oppTeam) continue;
    if (excludeKeeper && p.isKeeper) continue;
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

/** The keeper brain: hold the line, mirror the ball, dive at incoming shots,
 *  catch loose balls in the six-yard box, and boot clearances upfield. */
export function updateKeeper(keeper, game, dt) {
  const { ball, players } = game;
  const goalX = keeper.team === 0 ? 6 : FIELD.length - 6;
  const centerY = FIELD.width / 2;
  keeper.moving = false;

  // Caught it: hold a beat, then clear long.
  if (ball.owner === keeper) {
    keeper.holdTimer = (keeper.holdTimer ?? 0) + dt;
    if (keeper.holdTimer > 0.8) {
      keeper.holdTimer = 0;
      const mates = players.filter((p) => p.team === keeper.team && !p.isKeeper);
      const target = mates[Math.floor(Math.random() * mates.length)] ?? null;
      const tx = target ? target.x : (keeper.team === 0 ? 700 : 350);
      const ty = target ? target.y : centerY;
      kickBall(ball, tx - keeper.x, ty - keeper.y, KICKS.loftSpeed * 1.05, KICKS.loftVz);
      ball.lastTouchTeam = keeper.team;
      game.match.stats.passes[keeper.team] += 1;
      game.audio.kick(0.7);
      keeper.state = 'clearing';
    }
    return;
  }

  // Dive: a shot is coming at the goal and will arrive near the mouth.
  const towardGoal = keeper.team === 0 ? ball.vx < -250 : ball.vx > 250;
  const dist = Math.abs(ball.x - goalX);
  if (towardGoal && dist < PLAYER.keeperRange && ball.z < FIELD.goalHeight + 10) {
    const tArrive = dist / Math.max(1, Math.abs(ball.vx));
    const predY = ball.y + ball.vy * tArrive;
    if (Math.abs(predY - centerY) < FIELD.goalWidth / 2 + 30) {
      keeper.diving = true;
      const dy = predY - keeper.y;
      const speed = PLAYER.keeperDiveSpeed;
      moveToward(keeper, goalX + (keeper.team === 0 ? 14 : -14), predY, speed, dt);
      if (Math.hypot(ball.x - keeper.x, ball.y - keeper.y) < PLAYER.tackleRange && ball.z < 46) {
        if (Math.hypot(ball.vx, ball.vy) > 700) {
          // Parry it away from the mouth.
          const away = keeper.team === 0 ? 1 : -1;
          kickBall(ball, away * 300 + (Math.random() * 100 - 50), (predY - centerY) * 2, 420, 180);
          ball.lastTouchTeam = keeper.team;
          game.audio.postClang();
          game.particles.grass(keeper.x, keeper.y, 6);
        } else if (ballControllable(ball)) {
          ball.owner = keeper;
          ball.vx = ball.vy = ball.vz = 0;
          ball.lastTouchTeam = keeper.team;
          game.match.emit('keeperCatch');
        }
      }
      return;
    }
  }
  keeper.diving = false;

  // Sweep loose balls close to the six-yard box.
  const inBox = Math.abs(ball.x - goalX) < FIELD.sixDepth + 40 &&
                Math.abs(ball.y - centerY) < FIELD.sixWidth / 2 + 40;
  if (inBox && !ball.owner && ballControllable(ball) &&
      Math.hypot(ball.x - keeper.x, ball.y - keeper.y) < 110) {
    moveToward(keeper, ball.x, ball.y, PLAYER.walkSpeed * 1.1, dt);
    if (Math.hypot(ball.x - keeper.x, ball.y - keeper.y) < PLAYER.tackleRange * 0.7) {
      ball.owner = keeper;
      ball.vx = ball.vy = ball.vz = 0;
      ball.lastTouchTeam = keeper.team;
    }
    return;
  }

  // Hold a small arc off the line, mirroring the ball.
  const bias = (ball.y - centerY) * 0.34;
  const out = keeper.team === 0 ? 10 + Math.max(0, (1 - dist / 500)) * 26
                               : -10 - Math.max(0, (1 - dist / 500)) * 26;
  moveToward(keeper, goalX + out, centerY + Math.max(-FIELD.goalWidth / 2 - 10, Math.min(FIELD.goalWidth / 2 + 10, bias)), PLAYER.walkSpeed, dt);
}

/** One AI outfielder's brain, whether on my team (uncontrolled ones) or theirs. */
export function updateOutfielder(p, game, dt) {
  const { ball, match } = game;
  const team = p.team;
  const attackDir = team === 0 ? 1 : -1;
  const ownGoalX = team === 0 ? 0 : FIELD.length;
  const oppGoalX = team === 0 ? FIELD.length : 0;
  p.moving = false;

  // Tackle cooldown recovery.
  if (p.tackleTimer > 0) p.tackleTimer -= dt;

  if (ball.owner === p) {
    aiOnBall(p, game, dt);
    return;
  }

  // Am I the closest of my side to a loose/their ball? Then chase and press.
  const mine = game.players.filter((q) => q.team === team && !q.isKeeper && q !== p);
  const dMe = Math.hypot(ball.x - p.x, ball.y - p.y);
  const chaser = game.chasers[team];
  if (chaser === p) {
    const tx = ball.x + ball.vx * 0.18, ty = ball.y + ball.vy * 0.18;
    const sprint = dMe > 120 && p.stamina > 15;
    if (sprint) p.stamina = Math.max(0, p.stamina - 6 * dt);
    moveToward(p, tx, ty, sprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed, dt);
    // Attempt a tackle on the ball carrier.
    if (ball.owner && ball.owner.team !== team &&
        Math.hypot(ball.owner.x - p.x, ball.owner.y - p.y) < PLAYER.tackleRange &&
        p.tackleTimer <= 0) {
      attemptTackle(p, ball.owner, game);
    }
    return;
  }

  // Otherwise hold the formation shape, leaning at the ball and running support
  // channels when we are in possession.
  const spot = formationSpot(team, p.slot, ball.x);
  let tx = spot.x, ty = spot.y;
  if (ball.owner && ball.owner.team === team && !ball.owner.isKeeper) {
    // Attack: the two nearest outfielders push into support ahead of the ball.
    const ahead = (p.x - ball.x) * attackDir;
    tx = spot.x + attackDir * 60;
    ty = spot.y + (ball.y - spot.y) * 0.25;
    if (Math.abs(ahead) < 250) tx += attackDir * 40;
  } else if (ball.owner && ball.owner.team !== team) {
    // Defend: tuck between ball and own goal.
    tx = (spot.x + (ownGoalX + ball.x) / 2) / 2;
    ty = spot.y + (ball.y - spot.y) * 0.3;
  } else {
    ty = spot.y + (ball.y - FIELD.width / 2) * 0.12;
  }
  const d = Math.hypot(tx - p.x, ty - p.y);
  if (d > 6) moveToward(p, tx, ty, d > 200 ? PLAYER.sprintSpeed * 0.9 : PLAYER.walkSpeed, dt);
}

/** Decisions for an AI player on the ball: dribble, pass or shoot. */
function aiOnBall(p, game, dt) {
  const { ball, players } = game;
  const team = p.team;
  const attackDir = team === 0 ? 1 : -1;
  const goalX = team === 0 ? FIELD.length : 0;
  const goalY = FIELD.width / 2 + (p.y > FIELD.width / 2 ? -40 : 40);
  const distGoal = Math.hypot(goalX - p.x, goalY - p.y);
  const pressure = nearestOpponent(players, 1 - team, p.x, p.y, true);
  const pressDist = pressure ? Math.hypot(pressure.x - p.x, pressure.y - p.y) : 999;

  p.thinkTimer = (p.thinkTimer ?? 0) - dt;
  if (p.thinkTimer > 0) {
    // Keep dribbling toward the goal between decisions.
    moveToward(p, p.x + attackDir * 80, p.y + Math.sin(p.y) * 4, PLAYER.walkSpeed * 1.05, dt);
    return;
  }
  p.thinkTimer = PLAYER.aiThinkInterval;

  // Shoot from range or when the goal is near.
  if (distGoal < 320 || (distGoal < 430 && pressDist < 60)) {
    const aimY = goalY + (Math.random() * 90 - 45);
    const power = Math.min(1, 0.55 + distGoal / 900);
    const spin = (Math.random() - 0.5) * 2;
    kickBall(ball, goalX - p.x, aimY - p.y, KICKS.shotMinSpeed + power * 380, 140 + power * 160, spin * KICKS.curvePerSpin);
    ball.lastTouchTeam = team;
    game.match.stats.shots[team] += 1;
    game.match.stats.onTarget[team] += 1;
    game.match.emit('shot', { team });
    game.audio.kick(power);
    game.particles.trailBurst(ball);
    return;
  }

  // Pressured: pass. Free: carry forward.
  if (pressDist < 85) {
    const ahead = bestPassTarget(players, team, p.x, p.y, p.x + attackDir * 260, p.y + (Math.random() * 200 - 100), p);
    if (ahead) {
      const loft = Math.random() < 0.3;
      // Lead the receiver a little toward the goal they attack.
      const leadX = (p.team === 0 ? 30 : -30);
      kickBall(ball, ahead.x + leadX - p.x, ahead.y - p.y,
               loft ? KICKS.loftSpeed : KICKS.passSpeed, loft ? KICKS.loftVz : 0);
      ball.lastTouchTeam = team;
      game.match.stats.passes[team] += 1;
      game.audio.kick(0.35);
    } else {
      kickBall(ball, attackDir * 200, (Math.random() - 0.5) * 200, KICKS.passSpeed * 0.9, 0); // safety knock-on
      ball.lastTouchTeam = team;
    }
    return;
  }

  // Free and forward: dribble ahead of the foot.
  moveToward(p, p.x + attackDir * 90, goalY + (p.y - goalY) * 0.4, PLAYER.walkSpeed * 1.08, dt);
}

/** A chaser lunges at a carrier: a clean steal or a conceded foul-knock. */
function attemptTackle(tackler, carrier, game) {
  tackler.tackleTimer = PLAYER.tackleCooldown;
  const success = Math.random() < 0.55;
  const { ball } = game;
  if (success) {
    ball.owner = tackler;
    ball.lastTouchTeam = tackler.team;
    game.match.stats.tackles[tackler.team] += 1;
    game.audio.tackle();
    game.particles.grass(carrier.x, carrier.y, 5);
  } else {
    // Knock the ball loose.
    const ang = Math.atan2(ball.y - tackler.y, ball.x - tackler.x);
    kickBall(ball, Math.cos(ang), Math.sin(ang), 260, 40);
    ball.lastTouchTeam = tackler.team;
    game.audio.tackle();
  }
}

/** Recompute who chases the ball per team each think tick. */
export function assignChasers(game) {
  for (const team of [0, 1]) {
    let best = null, bd = Infinity;
    for (const p of game.players) {
      if (p.team !== team || p.isKeeper) continue;
      if (p === game.userPlayer && team === 0) continue;
      const d = (p.x - game.ball.x) ** 2 + (p.y - game.ball.y) ** 2;
      if (d < bd) { bd = d; best = p; }
    }
    game.chasers[team] = best;
  }
}