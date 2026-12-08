// 2.5-D ball & player physics: height z above turf, spin curl (Magnus effect),
// predicted aerial landing spot, ribbon trail history, and shoulder jostling.

import { BALL, FIELD, PLAYER } from './config.js';

/** Advance the ball one fixed step, updating trail history and aerial landing spot. */
export function stepBall(ball, dt) {
  ball.prevX = ball.x;
  ball.prevY = ball.y;
  if (ball.kickPulse > 0) ball.kickPulse = Math.max(0, ball.kickPulse - dt * 3.8);

  // Airborne flight: pure parabolic gravity & drag (no mysterious mid-air sideways curve).
  if (ball.z > 0.05 || ball.vz > 0) {
    ball.vz -= BALL.gravity * dt;
    const drag = Math.max(0, 1 - BALL.airDrag * dt);
    ball.vx *= drag;
    ball.vy *= drag;
  } else {
    // Rolling on lush wet night grass: pure straight-line physics with smooth friction deceleration.
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 0) {
      const decel = BALL.groundFriction * 60 * (ball.owner ? 2.5 : 1);
      const next = Math.max(0, speed - (decel + speed * 0.36) * dt);
      const scale = next / speed;
      ball.vx *= scale;
      ball.vy *= scale;
    }
    if (speed < 360) ball.shotFlame = false;
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;

  // Turf bounce.
  if (ball.z < 0) {
    ball.z = 0;
    if (ball.vz < -48) {
      ball.vz = -ball.vz * BALL.bounceRestitution;
      ball.vx *= 0.88;
      ball.vy *= 0.88;
      ball.bounced = true;
    } else {
      ball.vz = 0;
    }
  }

  // Predict landing coordinates when ball is lofted in the air.
  if (!ball.owner && (ball.z > 16 || ball.vz > 95)) {
    const disc = ball.vz * ball.vz + 2 * BALL.gravity * Math.max(0, ball.z);
    const tLand = Math.max(0, (ball.vz + Math.sqrt(disc)) / BALL.gravity);
    const dragFactor = 1 - Math.min(0.35, BALL.airDrag * tLand * 0.5);
    ball.landing = {
      x: Math.max(12, Math.min(FIELD.length - 12, ball.x + ball.vx * tLand * dragFactor)),
      y: Math.max(12, Math.min(FIELD.width - 12, ball.y + ball.vy * tLand * dragFactor)),
      t: tLand,
    };
  } else {
    ball.landing = null;
  }

  // Perimeter LED boards keep play fast and continuous along touchlines.
  const minY = 0, maxY = FIELD.width;
  if (ball.y - BALL.radius < minY) {
    ball.y = minY + BALL.radius;
    ball.vy = Math.abs(ball.vy) * BALL.wallRestitution;
    ball.hitWall = true;
    ball.intendedReceiver = null;
  }
  if (ball.y + BALL.radius > maxY) {
    ball.y = maxY - BALL.radius;
    ball.vy = -Math.abs(ball.vy) * BALL.wallRestitution;
    ball.hitWall = true;
    ball.intendedReceiver = null;
  }

  // Goal mouth check vs endline boards.
  const inMouthY = Math.abs(ball.y - FIELD.width / 2) < FIELD.goalWidth / 2;
  const underBar = ball.z < FIELD.goalHeight;
  if (!(inMouthY && underBar)) {
    // Crossbar clang if crossing the goal plane right around bar height.
    if (inMouthY && ball.z >= FIELD.goalHeight && ball.z < FIELD.goalHeight + 18) {
      const hitLeftBar = ball.x - BALL.radius <= 2 && ball.prevX - BALL.radius > 2;
      const hitRightBar = ball.x + BALL.radius >= FIELD.length - 2 && ball.prevX + BALL.radius < FIELD.length - 2;
      if (hitLeftBar || hitRightBar) {
        ball.vx = -ball.vx * 0.55;
        ball.vz = Math.abs(ball.vz) * 0.45 + 90;
        ball.hitPost = true;
      }
    }
    if (ball.x - BALL.radius < 0 && ball.prevX >= 0) {
      ball.x = BALL.radius;
      ball.vx = Math.abs(ball.vx) * BALL.wallRestitution;
      ball.hitWall = true;
      ball.intendedReceiver = null;
    }
    if (ball.x + BALL.radius > FIELD.length && ball.prevX <= FIELD.length) {
      ball.x = FIELD.length - BALL.radius;
      ball.vx = -Math.abs(ball.vx) * BALL.wallRestitution;
      ball.hitWall = true;
      ball.intendedReceiver = null;
    }
  } else {
    // Inside a goal box: side netting and back net absorb the strike.
    const topPost = FIELD.width / 2 - FIELD.goalWidth / 2 + BALL.radius;
    const botPost = FIELD.width / 2 + FIELD.goalWidth / 2 - BALL.radius;
    if (ball.y < topPost) { ball.y = topPost; ball.vy = Math.abs(ball.vy) * 0.25; }
    if (ball.y > botPost) { ball.y = botPost; ball.vy = -Math.abs(ball.vy) * 0.25; }

    if (ball.x < -FIELD.goalDepth + BALL.radius) {
      ball.x = -FIELD.goalDepth + BALL.radius;
      ball.vx = Math.abs(ball.vx) * 0.18;
      ball.vy *= 0.4;
      ball.netHit = -1;
      ball.netHitY = ball.y;
    }
    if (ball.x > FIELD.length + FIELD.goalDepth - BALL.radius) {
      ball.x = FIELD.length + FIELD.goalDepth - BALL.radius;
      ball.vx = -Math.abs(ball.vx) * 0.18;
      ball.vy *= 0.4;
      ball.netHit = 1;
      ball.netHitY = ball.y;
    }
  }

  // Cylindrical goalpost collisions at the four uprights.
  for (const gx of [0, FIELD.length]) {
    for (const py of [FIELD.width / 2 - FIELD.goalWidth / 2, FIELD.width / 2 + FIELD.goalWidth / 2]) {
      const dx = ball.x - gx, dy = ball.y - py;
      const minD = BALL.radius + 4.5;
      if (dx * dx + dy * dy < minD * minD && ball.z < FIELD.goalHeight + 6) {
        const d = Math.hypot(dx, dy) || 1;
        ball.x = gx + (dx / d) * minD;
        ball.y = py + (dy / d) * minD;
        const dot = (ball.vx * dx + ball.vy * dy) / d;
        if (dot < 0) {
          ball.vx -= 1.72 * dot * (dx / d);
          ball.vy -= 1.72 * dot * (dy / d);
          ball.hitPost = true;
          ball.intendedReceiver = null;
        }
      }
    }
  }

  // Record ribbon trail history for smooth comet rendering.
  const spd = Math.hypot(ball.vx, ball.vy);
  if (!ball.history) ball.history = [];
  if (!ball.owner && spd > 180) {
    ball.history.push({ x: ball.x, y: ball.y, z: ball.z, speed: spd, flame: !!ball.shotFlame });
    if (ball.history.length > 14) ball.history.shift();
  } else if (ball.history.length > 0) {
    ball.history.shift();
  }
}

/** Strike the ball toward (dirX, dirY) with horizontal speed, vertical loft vz, and spin. */
export function kickBall(ball, dirX, dirY, speed, vz, spin = 0, kicker = null) {
  const d = Math.hypot(dirX, dirY) || 1;
  ball.vx = (dirX / d) * speed;
  ball.vy = (dirY / d) * speed;
  ball.vz = vz;
  ball.z = vz > 10 ? Math.max(ball.z, 5) : 0;
  ball.spin = 0;
  ball.owner = null;
  ball.lastKicker = kicker;
  ball.intendedReceiver = null;
  ball.controlCooldown = BALL.controlCooldown;
  ball.kickPulse = 1;
  ball.shotFlame = speed >= 720;
  if (kicker) ball.lastTouchTeam = kicker.team;
}

/** Returns 0 if home goal (x=0) was breached, 1 if away goal (x=FIELD.length), else null. */
export function goalCrossed(ball) {
  const mouthTop = FIELD.width / 2 - FIELD.goalWidth / 2;
  const mouthBottom = FIELD.width / 2 + FIELD.goalWidth / 2;
  const inMouth = ball.y > mouthTop && ball.y < mouthBottom && ball.z < FIELD.goalHeight;
  if (!inMouth) return null;
  if (ball.prevX >= 0 && ball.x < 0) return 0;
  if (ball.prevX <= FIELD.length && ball.x > FIELD.length) return 1;
  return null;
}

/** True when a player can physically reach the ball at its current height z.
 *  Outfielders can only control balls low near the turf (never vacuuming lofted balls out of the sky!). */
export function ballControllable(ball, player = null) {
  const maxZ = player?.isKeeper ? 46 : (player?.team === 1 ? 13 : 18);
  if (ball.z >= maxZ) return false;
  if (ball.controlCooldown > 0 && player && ball.lastKicker === player) return false;
  return true;
}

/** Move an AI player smoothly toward (tx, ty) and advance their running stride cycle. */
export function moveToward(player, tx, ty, speed, dt) {
  const dx = tx - player.x, dy = ty - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 2) {
    player.vx = (player.vx || 0) * 0.7;
    player.vy = (player.vy || 0) * 0.7;
    return 0;
  }
  const step = Math.min(d, speed * dt);
  const nx = dx / d, ny = dy / d;
  player.vx = nx * (step / dt);
  player.vy = ny * (step / dt);
  player.x += nx * step;
  player.y += ny * step;

  const targetAng = Math.atan2(dy, dx);
  let diff = targetAng - player.facing;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  player.facing += diff * Math.min(1, 14 * dt);

  player.moving = true;
  player.stride = ((player.stride || 0) + step * 0.13) % (Math.PI * 2);
  return step;
}

/** Keep players from stacking on top of each other with soft shoulder separation. */
export function resolvePlayerCollisions(players) {
  const minDist = PLAYER.radius * 1.85;
  const minSq = minDist * minDist;
  for (let i = 0; i < players.length; i++) {
    const a = players[i];
    for (let j = i + 1; j < players.length; j++) {
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dSq = dx * dx + dy * dy;
      if (dSq > 0.001 && dSq < minSq) {
        const d = Math.sqrt(dSq);
        const push = (minDist - d) * 0.42;
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}
