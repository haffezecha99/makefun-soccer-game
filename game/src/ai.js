// Tactical team AI: smart pass-assist target finder, overlapping attacking
// support runs, disciplined defensive cover, agile keepers and fair AI pressing.

import { FIELD, FORMATION, PLAYER, BALL, KICKS, TEAMS } from './config.js';
import { moveToward, kickBall, ballControllable } from './physics.js';

/** Dynamic formation anchor for a team & slot, shifting with ball position AND active team tactic! */
export function formationSpot(teamId, slot, ballX, timeSec = 0, tactic = null) {
  const t = FORMATION[slot];
  const gx = teamId === 0 ? t.gx : 1 - t.gx;
  let x = gx * FIELD.length;
  if (slot > 0) {
    const lean = ((ballX / FIELD.length) - 0.5) * (teamId === 0 ? 1 : -1);
    x += lean * (0.28 + t.gx * 0.48) * FIELD.length;
    if (teamId === 0 && tactic) {
      x += tactic.lineShift;
    }
  }
  let baseGy = t.gy;
  if (teamId === 0 && tactic && (slot === 2 || slot === 3)) {
    baseGy = 0.5 + (t.gy - 0.5) * tactic.wingSpread;
  }
  const sway = slot === 0 ? 0 : Math.sin(timeSec * 1.2 + slot * 1.9 + teamId) * 14;
  const y = Math.max(44, Math.min(FIELD.width - 44, baseGy * FIELD.width + sway));
  return { x: Math.max(24, Math.min(FIELD.length - 24, x)), y };
}

/** Find the best teammate to lock onto cleanly in the player's WASD / Arrow direction.
 *  Uses a natural ±45° cone tailored for 8-way keyboard directions so every teammate is easy to lock
 *  without ever hijacking a pass sideways, and prefers an unobstructed pass lane! */
export function findPassTarget(players, teamId, from, dirX, dirY, throughBall = false, standing = false) {
  const norm = Math.hypot(dirX, dirY) || 1;
  const ax = dirX / norm, ay = dirY / norm;
  const attackDir = teamId === 0 ? 1 : -1;
  // ±45° cone (cos 45° ≈ 0.70) when steering with WASD; slightly wider ±58° when standing still.
  const minAlign = teamId === 0 ? (standing ? 0.52 : 0.70) : 0.45;

  let best = null;
  let bestScore = -Infinity;

  for (const p of players) {
    if (p.team !== teamId || p === from || p.isKeeper) continue;

    const dxRaw = p.x - from.x;
    const dyRaw = p.y - from.y;
    const distRaw = Math.hypot(dxRaw, dyRaw);
    if (distRaw < 32 || distRaw > 880) continue;

    const align = (dxRaw / distRaw) * ax + (dyRaw / distRaw) * ay;
    if (align < minAlign) continue;

    // Direction match dominates; small bonus for a clean passing lane (no opponent right on the line).
    let lanePenalty = 0;
    if (!throughBall) {
      const ux = dxRaw / distRaw, uy = dyRaw / distRaw;
      for (const opp of players) {
        if (opp.team === teamId || opp.isKeeper) continue;
        const proj = (opp.x - from.x) * ux + (opp.y - from.y) * uy;
        if (proj > 20 && proj < distRaw - 18) {
          const perp = Math.abs((opp.x - from.x) * -uy + (opp.y - from.y) * ux);
          if (perp < 22) lanePenalty += 120;
        }
      }
    }

    const score = align * 1650 - distRaw * 0.22 - lanePenalty;

    if (score > bestScore) {
      bestScore = score;
      let tx = p.x;
      let ty = p.y;
      if (throughBall) {
        tx = Math.max(44, Math.min(FIELD.length - 44, p.x + attackDir * 88 + (p.vx || 0) * 0.12));
        ty = Math.max(44, Math.min(FIELD.width - 44, p.y + (p.vy || 0) * 0.12));
      } else {
        // Gentle velocity lead so moving teammates receive the pass cleanly in stride.
        tx = Math.max(28, Math.min(FIELD.length - 28, p.x + (p.vx || 0) * 0.10));
        ty = Math.max(28, Math.min(FIELD.width - 28, p.y + (p.vy || 0) * 0.10));
      }
      best = { player: p, x: tx, y: ty };
    }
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

/** Goalkeeper brain: angle positioning, shot-stopping dives, sweeping and distribution. */
export function updateKeeper(keeper, game, dt) {
  const { ball, players } = game;
  const diff = game.difficulty;
  const kScale = keeper.team === 1 ? (diff?.keeperScale ?? 1) : 1;
  const goalX = keeper.team === 0 ? 10 : FIELD.length - 10;
  const centerY = FIELD.width / 2;
  keeper.moving = false;
  if (keeper.diveTimer > 0) {
    keeper.diveTimer = Math.max(0, keeper.diveTimer - dt);
    if (keeper.diveTimer <= 0) keeper.diving = false;
  }

  // Keeper holding the ball: user can trigger instant distribution on team 0, else quick clean outlet pass.
  if (ball.owner === keeper) {
    keeper.diving = false;
    keeper.facing = keeper.team === 0 ? 0 : Math.PI;
    keeper.holdTimer = (keeper.holdTimer ?? 0) + dt;
    const userPassNow = keeper.team === 0 && (game.input.has('pass') || game.input.has('loft'));
    if (userPassNow || keeper.holdTimer > 0.68) {
      const isLoft = keeper.team === 0 ? game.input.take('loft') : Math.random() < 0.45;
      if (keeper.team === 0) game.input.take('pass');
      keeper.holdTimer = 0;

      const mates = players.filter((p) => p.team === keeper.team && !p.isKeeper);
      // Prefer an unmarked midfielder or striker.
      mates.sort((a, b) => {
        const oa = nearestOpponent(players, 1 - keeper.team, a.x, a.y, true);
        const ob = nearestOpponent(players, 1 - keeper.team, b.x, b.y, true);
        const da = oa ? Math.hypot(oa.x - a.x, oa.y - a.y) : 200;
        const db = ob ? Math.hypot(ob.x - b.x, ob.y - b.y) : 200;
        return db - da;
      });
      const target = mates[0] ?? null;
      const tx = target ? target.x + (keeper.team === 0 ? 35 : -35) : FIELD.length / 2;
      const ty = target ? target.y : centerY;
      kickBall(
        ball,
        tx - keeper.x,
        ty - keeper.y,
        isLoft ? KICKS.loftSpeed * 1.05 : KICKS.passSpeed * 1.02,
        isLoft ? KICKS.loftVz * 0.92 : KICKS.passLoftVz,
        0,
        keeper
      );
      if (target) {
        ball.intendedReceiver = target;
        if (keeper.team === 0) game.userPlayer = target;
      }
      game.match.stats.passes[keeper.team] += 1;
      game.match.recordPlayerStat(keeper, 'passes', 1);
      game.audio.kick(0.6);
    }
    return;
  }

  // Incoming loose shot detection -> acrobatic dive & parry/catch! (Never fires while someone is dribbling!)
  const towardGoal = !ball.owner && (keeper.team === 0 ? ball.vx < -240 : ball.vx > 240);
  const distX = Math.abs(ball.x - goalX);
  if (towardGoal && distX < PLAYER.keeperRange && ball.z < FIELD.goalHeight + 14) {
    const tArrive = distX / Math.max(1, Math.abs(ball.vx));
    const predY = ball.y + ball.vy * tArrive;
    if (Math.abs(predY - centerY) < FIELD.goalWidth / 2 + 34) {
      keeper.diving = true;
      keeper.diveTimer = 0.36;
      const saveX = goalX + (keeper.team === 0 ? 16 : -16);
      const clampedY = Math.max(centerY - FIELD.goalWidth / 2 + 8, Math.min(centerY + FIELD.goalWidth / 2 - 8, predY));
      moveToward(keeper, saveX, clampedY, PLAYER.keeperDiveSpeed * kScale, dt);

      if (Math.hypot(ball.x - keeper.x, ball.y - keeper.y) < 23 && ball.z < 50) {
        const shotSpd = Math.hypot(ball.vx, ball.vy);
        game.match.stats.saves[keeper.team] += 1;
        game.match.recordPlayerStat(keeper, 'saves', 1);
        if (shotSpd > 740) {
          const away = keeper.team === 0 ? 1 : -1;
          const deflectY = (keeper.y >= centerY ? 1 : -1) * (180 + Math.random() * 120);
          kickBall(ball, away * 280, deflectY, 410, 155, 0, keeper);
          game.audio.kick(0.8);
          game.particles.shockwave(keeper.x, keeper.y, TEAMS[keeper.team].gkKit);
          game.particles.grass(keeper.x, keeper.y, 7);
          game.match.announce(`GREAT SAVE · ${keeper.name}!`, TEAMS[keeper.team].gkKit, 1.5);
          game.match.setCommentary(`${game.match.matchMinuteText()} — FINGERTIP SAVE! ${keeper.name} leaps across goal to parry a fierce strike!`, TEAMS[keeper.team].gkKit);
          game.match.emit('keeperCatch');
        } else {
          ball.owner = keeper;
          ball.vx = ball.vy = ball.vz = 0;
          ball.lastTouchTeam = keeper.team;
          keeper.holdTimer = 0;
          game.match.announce(`CAUGHT BY ${keeper.name}`, '#bfe9ff', 1.2);
          game.match.emit('keeperCatch');
        }
      }
      return;
    }
  }

  // Sweep loose controllable balls inside the penalty box near the six-yard area.
  const inSweepZone = distX < FIELD.sixDepth + 48 && Math.abs(ball.y - centerY) < FIELD.sixWidth / 2 + 44;
  if (inSweepZone && !ball.owner && ballControllable(ball, keeper) && Math.hypot(ball.x - keeper.x, ball.y - keeper.y) < 115) {
    moveToward(keeper, ball.x, ball.y, PLAYER.walkSpeed * 1.15, dt);
    if (Math.hypot(ball.x - keeper.x, ball.y - keeper.y) < BALL.controlRadius) {
      ball.owner = keeper;
      ball.vx = ball.vy = ball.vz = 0;
      ball.lastTouchTeam = keeper.team;
      keeper.holdTimer = 0;
    }
    return;
  }

  // Default: guard the angle on a tight arc in front of the goal mouth.
  const biasY = Math.max(-FIELD.goalWidth * 0.42, Math.min(FIELD.goalWidth * 0.42, (ball.y - centerY) * 0.36));
  const stepOut = (keeper.team === 0 ? 1 : -1) * (12 + Math.max(0, 1 - distX / 520) * 24);
  moveToward(keeper, goalX + stepOut, centerY + biasY, PLAYER.walkSpeed * 0.95 * kScale, dt);
  if (!keeper.moving) keeper.facing = Math.atan2(ball.y - keeper.y, ball.x - keeper.x);
}

/** Outfield AI brain for non-controlled teammates and opponent players. */
export function updateOutfielder(p, game, dt) {
  const { ball } = game;
  const team = p.team;
  const attackDir = team === 0 ? 1 : -1;
  const ownGoalX = team === 0 ? 0 : FIELD.length;
  p.moving = false;

  if (ball.owner === p) {
    aiOnBall(p, game, dt);
    return;
  }

  // If a pass was aimed specifically at this AI player, run directly to meet/trap it!
  if (!ball.owner && ball.intendedReceiver === p) {
    const dest = ball.landing || { x: ball.x + ball.vx * 0.22, y: ball.y + ball.vy * 0.22 };
    moveToward(p, dest.x, dest.y, PLAYER.sprintSpeed * 0.96, dt);
    return;
  }

  // Designated team ball-presser (plus 2nd gegenpresser when Attacking tactic is active!).
  const diff = game.difficulty;
  const spdScale = team === 1 ? (diff?.speedScale ?? 1) : 1;
  if (game.chasers[team] === p || (team === 0 && game.extraChaser === p)) {
    const dest = ball.landing || { x: ball.x + ball.vx * 0.16, y: ball.y + ball.vy * 0.16 };
    const dMe = Math.hypot(dest.x - p.x, dest.y - p.y);
    const sprint = dMe > 95 && p.stamina > 18;
    if (sprint) p.stamina = Math.max(0, p.stamina - 7 * dt);
    moveToward(p, dest.x, dest.y, (sprint ? PLAYER.sprintSpeed * 0.94 : PLAYER.walkSpeed) * spdScale, dt);

    // Only start a physical slide lunge when genuinely close to the ball itself!
    if (
      ball.owner &&
      ball.owner.team !== team &&
      Math.hypot(ball.x - p.x, ball.y - p.y) < PLAYER.tackleRange &&
      p.tackleTimer <= 0
    ) {
      startAiSlideTackle(p, ball, game);
    }
    return;
  }

  // Tactical positioning: dynamic support runs scaled by active team tactic!
  const tac = team === 0 ? game.tactic : null;
  const spot = formationSpot(team, p.slot, ball.x, game.renderer.t, tac);
  let tx = spot.x, ty = spot.y;

  if (ball.owner && ball.owner.team === team) {
    const pushMul = tac ? tac.attackPush : 1.0;
    const push = (p.slot === 4 ? 95 : p.slot >= 2 ? 75 : 30) * pushMul;
    tx = Math.max(45, Math.min(FIELD.length - 45, spot.x + attackDir * push));
    // Keep healthy width so the ball carrier always has a triangle of passing options.
    if (p.slot === 2) ty = Math.min(FIELD.width * 0.30, spot.y);
    else if (p.slot === 3) ty = Math.max(FIELD.width * 0.70, spot.y);
    else if (p.slot === 4) {
      // Striker drifts off the carrier's lane to open a through-ball channel.
      ty = FIELD.width / 2 + (ball.owner.y > FIELD.width / 2 ? -95 : 95);
    }
  } else if (ball.owner && ball.owner.team !== team) {
    // Defensive shape: tuck goal-side and screen central lanes.
    tx = (spot.x * 1.15 + (ownGoalX + ball.x) * 0.5 * 0.85) / 2;
    ty = spot.y + (ball.y - spot.y) * 0.28;
  }

  const d = Math.hypot(tx - p.x, ty - p.y);
  if (d > 7) {
    moveToward(p, tx, ty, (d > 175 ? PLAYER.sprintSpeed * 0.86 : PLAYER.walkSpeed * 0.96) * spdScale, dt);
  } else {
    p.facing = Math.atan2(ball.y - p.y, ball.x - p.x);
  }
}

/** AI decision-making when carrying the ball (scales smoothly with selected difficulty!). */
function aiOnBall(p, game, dt) {
  const { ball, players } = game;
  const diff = game.difficulty;
  const team = p.team;
  const spdScale = team === 1 ? (diff?.speedScale ?? 1) : 1;
  const attackDir = team === 0 ? 1 : -1;
  const goalX = team === 0 ? FIELD.length : 0;
  const goalY = FIELD.width / 2 + (p.y > FIELD.width / 2 ? -44 : 44);
  const distGoal = Math.hypot(goalX - p.x, goalY - p.y);
  const pressure = nearestOpponent(players, 1 - team, p.x, p.y, true);
  const pressDist = pressure ? Math.hypot(pressure.x - p.x, pressure.y - p.y) : 999;

  p.thinkTimer = (p.thinkTimer ?? 0) - dt;
  if (p.thinkTimer > 0) {
    let evadeY = 0;
    if (pressure && pressDist < 120) evadeY = p.y >= pressure.y ? 35 : -35;
    moveToward(p, p.x + attackDir * 85, Math.max(45, Math.min(FIELD.width - 45, p.y + evadeY)), PLAYER.dribbleSpeed * 1.02 * spdScale, dt);
    return;
  }
  const baseThink = team === 1 ? (diff?.thinkInterval ?? PLAYER.aiThinkInterval) : PLAYER.aiThinkInterval;
  p.thinkTimer = baseThink + Math.random() * 0.07;

  // In shooting range -> clean straight strike for a corner (no anomalous spin curve)!
  if (distGoal < 295 || (distGoal < 395 && pressDist < 62)) {
    const spread = team === 1 ? (diff?.shotSpread ?? 48) : 40;
    const pwrScale = team === 1 ? (diff?.shotPowerScale ?? 1) : 1;
    const corner = FIELD.width / 2 + (Math.random() < 0.5 ? -1 : 1) * (46 + Math.random() * 28);
    const aimY = corner + (Math.random() - 0.5) * spread;
    const power = Math.min(0.96, (0.5 + distGoal / 900) * pwrScale);
    kickBall(
      ball,
      goalX - ball.x,
      aimY - ball.y,
      (KICKS.shotMinSpeed + power * 360) * pwrScale,
      85 + power * 150,
      0,
      p
    );
    game.match.stats.shots[team] += 1;
    game.match.stats.onTarget[team] += 1;
    game.match.addShotXg(team, p.x, p.y, true);
    game.match.recordPlayerStat(p, 'shots', 1);
    game.match.setCommentary(`${game.match.matchMinuteText()} — DANGER! #${p.num} ${p.name} fires a low strike toward the corner!`, TEAMS[team].kit);
    game.match.emit('shot', { team });
    game.audio.kick(power);
    game.particles.shockwave(p.x, p.y, TEAMS[team].kit);
    return;
  }

  // Under pressure or good forward runner open -> crisp pass.
  const triggerPress = team === 1 ? (diff?.pressDist ?? 88) : 88;
  if (pressDist < triggerPress || Math.random() < (team === 1 && diff?.id === 'professional' ? 0.24 : 0.14)) {
    const loft = pressDist < 62 && Math.random() < 0.28;
    const found = findPassTarget(players, team, p, attackDir, (FIELD.width / 2 - p.y) * 0.003, loft);
    if (found) {
      kickBall(
        ball,
        found.x - p.x,
        found.y - p.y,
        loft ? KICKS.loftSpeed : KICKS.passSpeed * 0.94,
        loft ? KICKS.loftVz * 0.9 : KICKS.passLoftVz,
        0,
        p
      );
      ball.intendedReceiver = found.player;
      game.match.stats.passes[team] += 1;
      game.match.recordPlayerStat(p, 'passes', 1);
      game.audio.kick(0.4);
      return;
    }
  }

  // Advance with the ball toward attacking space.
  moveToward(p, p.x + attackDir * 95, goalY + (p.y - goalY) * 0.45, PLAYER.dribbleSpeed * 1.03 * spdScale, dt);
}

/** Start a real physical slide lunge toward the ball (dispossession only happens on actual contact!). */
function startAiSlideTackle(tackler, ball, game) {
  const cdScale = tackler.team === 1 ? (game.difficulty?.tackleCooldownScale ?? 1.75) : 1.65;
  tackler.tackleTimer = PLAYER.tackleCooldown * cdScale;
  tackler.slideTimer = PLAYER.tackleLungeDuration * 0.85;
  tackler.slideHit = false;
  const ang = Math.atan2(ball.y - tackler.y, ball.x - tackler.x);
  tackler.facing = ang;
  tackler.lungeVx = Math.cos(ang) * PLAYER.tackleLungeSpeed * 0.72;
  tackler.lungeVy = Math.sin(ang) * PLAYER.tackleLungeSpeed * 0.72;
  game.audio.tackle();
  game.particles.grass(tackler.x, tackler.y, 5);
}

/** Pick active AI ball-presser per team; enables 2nd high-press hunter on Attacking tactic! */
export function assignChasers(game) {
  const bx = game.ball.x, by = game.ball.y;
  game.extraChaser = null;
  for (const team of [0, 1]) {
    if (team === 0) {
      if (game.ball.owner && game.ball.owner.team === 0) {
        game.chasers[0] = null;
        continue;
      }
      const userClose = game.userPlayer && Math.hypot(game.userPlayer.x - bx, game.userPlayer.y - by) < 190;
      if (userClose && !game.tactic?.extraPresser) {
        game.chasers[0] = null;
        continue;
      }
    }
    const candidates = game.players
      .filter((p) => p.team === team && !p.isKeeper && p !== game.userPlayer)
      .sort((a, b) => ((a.x - bx) ** 2 + (a.y - by) ** 2) - ((b.x - bx) ** 2 + (b.y - by) ** 2));

    game.chasers[team] = candidates[0] ?? null;
    if (team === 0 && game.tactic?.extraPresser && candidates[1] && (!game.ball.owner || game.ball.owner.team === 1)) {
      game.extraChaser = candidates[1];
    }
  }
}
