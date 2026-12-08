// 2.5-D ball physics: position (x, y) on the pitch plane, height z above it,
// gravity and drag through the air, friction and spin (curve) on the turf.

import { BALL, FIELD } from './config.js';

/** Advance the ball one step. Handles gravity, drag, ground bounce, spin curl and
 *  the arcade boards along every boundary (the whole ground is in play). */
export function stepBall(ball, dt) {
  ball.prevX = ball.x;
  ball.prevY = ball.y;

  // Airborne: gravity and drag; spin curls the flight sideways.
  if (ball.z > 0.01 || ball.vz > 0) {
    ball.vz -= BALL.gravity * dt;
    const drag = Math.max(0, 1 - BALL.airDrag * dt);
    ball.vx *= drag;
    ball.vy *= drag;
    if (ball.spin) {
      const perpX = -ball.vy, perpY = ball.vx;
      const speed = Math.hypot(ball.vx, ball.vy) || 1;
      ball.vx += (perpX / speed) * ball.spin * dt;
      ball.vy += (perpY / speed) * ball.spin * dt;
      ball.spin *= Math.max(0, 1 - BALL.spinDecay * dt);
    }
  } else {
    // Rolling: exponential-ish friction; the curve dies fast on grass.
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 0) {
      // Deceleration in units/s^2, plus a small proportional term so the ball
      // settles instead of creeping forever.
      const decel = BALL.groundFriction * 60 * (ball.owner ? 2.4 : 1);
      const next = Math.max(0, speed - (decel + speed * 0.35) * dt);
      const scale = next / speed;
      ball.vx *= scale;
      ball.vy *= scale;
    }
    ball.spin *= Math.max(0, 1 - BALL.spinDecay * 4 * dt);
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;

  // Ground bounce.
  if (ball.z < 0) {
    ball.z = 0;
    if (ball.vz < -40) {
      ball.vz = -ball.vz * BALL.bounceRestitution;
      ball.bounced = true;
    } else {
      ball.vz = 0;
    }
  }

  // Boards: arcade walls keep the ball alive along every edge.
  const minY = 0, maxY = FIELD.width;
  if (ball.y - BALL.radius < minY) { ball.y = minY + BALL.radius; ball.vy = Math.abs(ball.vy) * BALL.wallRestitution; ball.hitWall = true; }
  if (ball.y + BALL.radius > maxY) { ball.y = maxY - BALL.radius; ball.vy = -Math.abs(ball.vy) * BALL.wallRestitution; ball.hitWall = true; }

  // Cross the goal line and the mouth? then it flies into the net box instead of bouncing.
  const inMouth = Math.abs(ball.y - FIELD.width / 2) < FIELD.goalWidth / 2 && ball.z < FIELD.goalHeight;
  if (!inMouth) {
    if (ball.x - BALL.radius < 0) { ball.x = BALL.radius; ball.vx = Math.abs(ball.vx) * BALL.wallRestitution; ball.hitWall = true; }
    if (ball.x + BALL.radius > FIELD.length) { ball.x = FIELD.length - BALL.radius; ball.vx = -Math.abs(ball.vx) * BALL.wallRestitution; ball.hitWall = true; }
  } else {
    // Inside the net box: the back of the net catches it.
    if (ball.x < -FIELD.goalDepth + BALL.radius) { ball.x = -FIELD.goalDepth + BALL.radius; ball.vx = Math.abs(ball.vx) * 0.2; ball.netHit = -1; }
    if (ball.x > FIELD.length + FIELD.goalDepth - BALL.radius) { ball.x = FIELD.length + FIELD.goalDepth - BALL.radius; ball.vx = -Math.abs(ball.vx) * 0.2; ball.netHit = 1; }
  }

  // Crossbar clang for shots that fly just over.
  if (inMouth && ball.z >= FIELD.goalHeight) {
    const atBar = (ball.x <= 2 && ball.prevX > 2) || (ball.x >= FIELD.length - 2 && ball.prevX < FIELD.length - 2);
    if (atBar) {
      ball.z = FIELD.goalHeight;
      ball.vz = -Math.abs(ball.vz) * 0.5;
      ball.hitPost = true;
    }
  }
  // Goalposts: bounce off the thin uprights at the mouth edges.
  for (const gx of [0, FIELD.length]) {
    for (const py of [FIELD.width / 2 - FIELD.goalWidth / 2, FIELD.width / 2 + FIELD.goalWidth / 2]) {
      const dx = ball.x - gx, dy = ball.y - py;
      if (dx * dx + dy * dy < (BALL.radius + 4) ** 2 && ball.z < FIELD.goalHeight + 6) {
        const d = Math.hypot(dx, dy) || 1;
        ball.x = gx + (dx / d) * (BALL.radius + 4);
        ball.y = py + (dy / d) * (BALL.radius + 4);
        const dot = (ball.vx * dx + ball.vy * dy) / d;
        if (dot < 0) {
          ball.vx -= 1.7 * dot * (dx / d);
          ball.vy -= 1.7 * dot * (dy / d);
          ball.hitPost = true;
        }
      }
    }
  }
}

/** Kick the ball from a player's foot: speed toward (dirX, dirY), lofted by vz,
 *  curled by spin. Returns nothing; the ball is released from any owner. */
export function kickBall(ball, dirX, dirY, speed, vz, spin = 0) {
  const d = Math.hypot(dirX, dirY) || 1;
  ball.vx = (dirX / d) * speed;
  ball.vy = (dirY / d) * speed;
  ball.vz = vz;
  ball.z = Math.max(ball.z, 6);
  ball.spin = spin;
  ball.owner = null;
  ball.controlCooldown = BALL.controlCooldown;
  ball.lastTouchTeam = ball.lastTouchTeam ?? null;
}

/** Where the ball crossed a goal line this step, or null. Checks the mouth only. */
export function goalCrossed(ball) {
  const mouthTop = FIELD.width / 2 - FIELD.goalWidth / 2;
  const mouthBottom = FIELD.width / 2 + FIELD.goalWidth / 2;
  const inMouth = ball.y > mouthTop && ball.y < mouthBottom && ball.z < FIELD.goalHeight;
  if (!inMouth) return null;
  if (ball.prevX >= 0 && ball.x < 0) return 1;        // home conceded at x = 0
  if (ball.prevX <= FIELD.length && ball.x > FIELD.length) return 0; // away conceded at the far line
  return null;
}

/** True when the ball's height makes it controllable by a ground player. */
export function ballControllable(ball) {
  return ball.z < 42 && ball.controlCooldown <= 0;
}

/** Ease a player toward a target point, used by both the AI legs and auto-aim. */
export function moveToward(player, tx, ty, speed, dt) {
  const dx = tx - player.x, dy = ty - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 2) return 0;
  const step = Math.min(d, speed * dt);
  player.x += (dx / d) * step;
  player.y += (dy / d) * step;
  player.facing = Math.atan2(dy, dx);
  player.moving = true;
  return step;
}