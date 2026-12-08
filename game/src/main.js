// FLOODLIGHT DERBY — 5v5 (keeper + 4 outfielders) night-stadium arcade-tactical soccer.
// Owns the world state, silky hybrid controls, automatic receiver switching, and 60 Hz loop.

import { FIELD, TEAMS, PLAYER, BALL, KICKS, MATCH, DIFFICULTIES } from './config.js';
import { Input } from './input.js';
import { Renderer } from './renderer.js';
import { Match } from './match.js';
import { Particles } from './particles.js';
import { Crowd } from './crowd.js';
import { Hud } from './hud.js';
import { AudioFX } from './audio.js';
import { stepBall, kickBall, ballControllable, resolvePlayerCollisions } from './physics.js';
import { updateKeeper, updateOutfielder, assignChasers, formationSpot, findPassTarget } from './ai.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');

function createGame() {
  const game = {
    canvas,
    match: new Match(),
    particles: new Particles(),
    crowd: new Crowd(),
    hud: new Hud(),
    audio: new AudioFX(),
    input: new Input(canvas),
    renderer: new Renderer(canvas),
    players: [],
    ball: makeBall(),
    chasers: [null, null],
    userPlayer: null,
    passPreview: null,      // { player, x, y } highlighted teammate target
    difficultyIndex: 1,     // 0=Easy, 1=Medium, 2=Hard, 3=Professional
    difficulty: DIFFICULTIES[1],
    switchTimer: 0,
    autoSwitchTimer: 0,
    pausedShotScene: false,
  };
  spawnTeams(game);
  resetPositions(game, 0);
  game.userPlayer = game.players.find((p) => p.team === 0 && p.slot === 4);
  applyUrlShotPreset(game);
  return game;
}

function makeBall() {
  return {
    x: FIELD.length / 2, y: FIELD.width / 2, z: 0,
    prevX: FIELD.length / 2, prevY: FIELD.width / 2,
    vx: 0, vy: 0, vz: 0, spin: 0,
    owner: null, lastKicker: null, intendedReceiver: null,
    controlCooldown: 0, lastTouchTeam: null,
    hitWall: false, hitPost: false, netHit: 0, netHitY: FIELD.width / 2, bounced: false,
    kickPulse: 0, shotFlame: false, landing: null, history: [],
  };
}

function spawnTeams(game) {
  for (const team of TEAMS) {
    for (let slot = 0; slot < 5; slot++) {
      const bio = team.roster[slot];
      game.players.push({
        team: team.id,
        slot,
        num: bio.num,
        name: bio.name,
        hair: bio.hair,
        skin: bio.skin,
        isKeeper: slot === 0,
        x: 0, y: 0, vx: 0, vy: 0,
        facing: team.id === 0 ? 0 : Math.PI,
        stride: Math.random() * Math.PI * 2,
        stamina: PLAYER.staminaMax,
        tackleTimer: 0,
        slideTimer: 0,
        lungeVx: 0,
        lungeVy: 0,
        diveTimer: 0,
        thinkTimer: 0,
        holdTimer: 0,
        diving: false,
        moving: false,
      });
    }
  }
}

/** Kick-off and post-goal formation reset. */
function resetPositions(game, kickoffTeam) {
  for (const p of game.players) {
    const spot = formationSpot(p.team, p.slot, FIELD.length / 2, 0);
    p.x = spot.x;
    p.y = spot.y;
    p.vx = p.vy = 0;
    p.slideTimer = 0;
    p.diving = false;
    p.facing = p.team === 0 ? 0 : Math.PI;
    if (p.slot === 4 && p.team === kickoffTeam) {
      p.x = FIELD.length / 2 - (p.team === 0 ? 18 : -18);
      p.y = FIELD.width / 2;
    } else if (p.slot === 4 && p.team !== kickoffTeam) {
      p.x = FIELD.length / 2 + (p.team === 0 ? -105 : 105);
      p.y = FIELD.width / 2;
    }
  }
  const ball = game.ball;
  ball.x = FIELD.length / 2; ball.y = FIELD.width / 2; ball.z = 0;
  ball.prevX = ball.x; ball.prevY = ball.y;
  ball.vx = ball.vy = ball.vz = 0; ball.spin = 0;
  ball.owner = null;
  ball.lastKicker = null;
  ball.intendedReceiver = null;
  ball.landing = null;
  ball.history.length = 0;
  ball.shotFlame = false;
  ball.lastTouchTeam = kickoffTeam;
  ball.controlCooldown = 0.08;

  // Always put user on their striker or closest central player at kickoff.
  const striker = game.players.find((p) => p.team === 0 && p.slot === 4);
  if (striker) game.userPlayer = striker;
}

/** Ball control & dribbling: lively foot cadence + instant control transfer to user's ball carrier! */
function updatePossession(game, dt) {
  const ball = game.ball;
  ball.controlCooldown = Math.max(0, ball.controlCooldown - dt);

  if (ball.owner) {
    const o = ball.owner;
    // CRITICAL COMFORT FIX: if any user outfielder owns the ball, user controls them immediately!
    if (o.team === 0 && !o.isKeeper && game.userPlayer !== o) {
      game.userPlayer = o;
    }

    // Tight, realistic dribble control at the front boot (shielding turns protect the ball!).
    const spd = Math.hypot(o.vx || 0, o.vy || 0);
    const sprinting = spd > PLAYER.walkSpeed * 1.12;
    const cadence = o.moving ? Math.sin(o.stride) * 2.0 : 0;
    const ahead = sprinting ? 18.5 : 14.8;
    const fx = Math.cos(o.facing), fy = Math.sin(o.facing);
    const targetX = o.x + fx * ahead - fy * cadence;
    const targetY = o.y + fy * ahead + fx * cadence;
    const magnet = 1 - Math.exp(-20 * dt);
    ball.x += (targetX - ball.x) * magnet;
    ball.y += (targetY - ball.y) * magnet;
    ball.z = 0;
    ball.vx = o.vx || 0;
    ball.vy = o.vy || 0;
    ball.vz = 0;
    ball.landing = null;
    return;
  }

  // Realistic loose-ball & pass-trapping acquisition:
  // Zero magnetic suction for opponents — requires real physical contact, respects ball travel direction,
  // and deflects hard passes/shots off opponent legs instead of Velcro-gluing them!
  const ballSpd = Math.hypot(ball.vx, ball.vy);
  const fastPass = ballSpd > 200 && ball.lastTouchTeam !== null;
  let best = null, bd = Infinity;
  for (const p of game.players) {
    if (!ballControllable(ball, p)) continue;
    if (p.tackleTimer > 0 && p.slideTimer <= 0) continue;

    const dx = p.x - ball.x;
    const dy = p.y - ball.y;
    const dSq = dx * dx + dy * dy;

    // Anti-suction rule: if a moving ball is already travelling AWAY from an opponent (e.g. you just
    // kicked it away from them, or it already rolled past them), they CANNOT suck it backwards!
    if (p.team === 1 && !p.isKeeper && ballSpd > 75) {
      const movingTowardPlayer = (ball.vx * dx + ball.vy * dy) > 0;
      if (!movingTowardPlayer && dSq > 11 * 11) continue;
    }

    let reach;
    if (p.isKeeper) {
      reach = BALL.controlRadius * 0.95;
    } else if (p === ball.intendedReceiver && p.team === 0) {
      reach = BALL.receiverControlRadius;
    } else if (fastPass && p.team !== ball.lastTouchTeam) {
      reach = BALL.interceptRadius;
    } else if (p.team === 1) {
      reach = BALL.opponentLooseRadius;
    } else {
      reach = BALL.controlRadius;
    }
    // Slight tie-break preference for user's team on 50/50 balls so loose balls never feel biased to CPU.
    const effDSq = p.team === 0 ? dSq * 0.88 : dSq;
    if (effDSq < bd && dSq < reach * reach) {
      bd = effDSq;
      best = p;
    }
  }

  if (best) {
    // If a hard pass/shot (> 450 speed) strikes an opponent outfielder's legs, physically deflect/ricochet it
    // instead of instantly gluing dead to their boot!
    if (best.team === 1 && !best.isKeeper && ballSpd > 450 && ball.lastTouchTeam === 0) {
      const nx = (ball.x - best.x) / (Math.hypot(ball.x - best.x, ball.y - best.y) || 1);
      const ny = (ball.y - best.y) / (Math.hypot(ball.x - best.x, ball.y - best.y) || 1);
      kickBall(ball, nx + (Math.random() - 0.5) * 0.3, ny + (Math.random() - 0.5) * 0.3, ballSpd * 0.34, 22, 0, best);
      best.tackleTimer = 0.22;
      game.audio.kick(0.35);
      game.particles.grass(ball.x, ball.y, 4);
      return;
    }

    ball.owner = best;
    ball.intendedReceiver = null;
    ball.lastTouchTeam = best.team;
    ball.shotFlame = false;
    ball.vx = ball.vy = ball.vz = 0;
    ball.history.length = 0;
    // Place player facing the exact ball point so there is ZERO sideways magnet pull on trap!
    const bx = ball.x - best.x, by = ball.y - best.y;
    const bDist = Math.hypot(bx, by);
    if (bDist > 2) {
      best.facing = Math.atan2(by, bx);
    }
    if (best.team === 1) best.thinkTimer = Math.max(best.thinkTimer || 0, 0.22);
    if (best.team === 0 && !best.isKeeper) {
      game.userPlayer = best;
    }
  }
}

/** Pure WASD / Arrow directional aim (falls back to player facing when standing still).
 *  Mouse is used strictly for triggering pass / loft / shoot buttons, never for cursor aiming. */
function computePassDirection(game, p, axis) {
  if (axis.x || axis.y) return { x: axis.x, y: axis.y };
  return { x: Math.cos(p.facing), y: Math.sin(p.facing) };
}

/** Pure WASD / Arrow shot target: aims cleanly into the opponent's goal,
 *  steered into the top or bottom corner with W/S (or Up/Down). */
function computeShotTarget(game, p, axis) {
  const goalX = FIELD.length;
  const mouthHalf = FIELD.goalWidth * 0.43;

  let cornerY = FIELD.width / 2;
  if (Math.abs(axis.y) > 0.12) {
    cornerY += Math.sign(axis.y) * Math.min(1, Math.abs(axis.y) * 1.25) * mouthHalf;
  } else {
    // Neutral vertical aim: place smoothly toward the open side away from the keeper!
    const oppKeeper = game.players.find((q) => q.team === 1 && q.isKeeper);
    const gkOffset = oppKeeper ? oppKeeper.y - FIELD.width / 2 : 0;
    cornerY += gkOffset > 4 ? -mouthHalf * 0.62 : mouthHalf * 0.62;
  }
  return { x: goalX, y: cornerY };
}

/** Switch userPlayer to the best defensive teammate (or cycle between closest two). */
function switchUserPlayer(game, p) {
  const bx = game.ball.x, by = game.ball.y;
  const mates = game.players.filter((q) => q.team === 0 && !q.isKeeper && q !== p);
  mates.sort((a, b) => ((a.x - bx) ** 2 + (a.y - by) ** 2) - ((b.x - bx) ** 2 + (b.y - by) ** 2));
  const next = mates[0];
  if (next) {
    game.userPlayer = next;
    game.switchTimer = PLAYER.switchCooldown;
    game.autoSwitchTimer = 0.75;
  }
}

/** Update the human-controlled footballer: movement, pass preview, buffered kicks & physical slide tackles. */
function updateUserPlayer(game, dt) {
  const p = game.userPlayer;
  if (!p) return;
  const { input, ball } = game;
  p.moving = false;

  const hasBall = ball.owner === p;
  const incomingToTeam = !ball.owner && (
    ball.intendedReceiver === p ||
    (ball.lastTouchTeam === 0 && Math.hypot(ball.x - p.x, ball.y - p.y) < 150) ||
    Math.hypot(ball.x - p.x, ball.y - p.y) < 72
  );

  const axis = input.moveAxis();
  const sprint = input.sprinting() && p.stamina > PLAYER.staminaMinSprint && (axis.x || axis.y);
  if (sprint) p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * dt);
  else p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt);

  // Active slide-tackle lunge physics!
  if (p.slideTimer > 0) {
    p.slideTimer = Math.max(0, p.slideTimer - dt);
    p.x += p.lungeVx * dt;
    p.y += p.lungeVy * dt;
    p.lungeVx *= Math.exp(-5.5 * dt);
    p.lungeVy *= Math.exp(-5.5 * dt);
    p.vx = p.lungeVx;
    p.vy = p.lungeVy;
    p.moving = true;

    // Check physical contact with the ACTUAL BALL during the user's slide lunge!
    const carrier = ball.owner;
    if (carrier && carrier.team !== 0 && Math.hypot(ball.x - p.x, ball.y - p.y) < PLAYER.tackleContactRadius + 5 && ball.z < 24) {
      ball.owner = p;
      ball.lastTouchTeam = 0;
      p.slideTimer = 0;
      p.tackleTimer = 0.18;
      game.match.stats.tackles[0] += 1;
      game.match.announce('CLEAN SLIDING TACKLE!', '#7cff9b', 1.35);
      game.particles.grass(ball.x, ball.y, 9);
      game.particles.shockwave(ball.x, ball.y, '#7cff9b');
      game.particles.jolt(0.32);
    } else if (!carrier && ballControllable(ball, p) && Math.hypot(ball.x - p.x, ball.y - p.y) < BALL.controlRadius) {
      ball.owner = p;
      ball.lastTouchTeam = 0;
      p.slideTimer = 0;
    }
  } else {
    // Responsive arcade-tactical acceleration & crisp braking.
    const topSpeed = hasBall
      ? (sprint ? PLAYER.dribbleSprintSpeed : PLAYER.dribbleSpeed)
      : (sprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed);

    let desiredX = axis.x * topSpeed;
    let desiredY = axis.y * topSpeed;

    // Strong pass-receive intercept assist: when a pass is travelling to p, smoothly pull p
    // onto the ball's path so holding the previous direction key never makes you run past your own pass!
    if (!ball.owner && ball.intendedReceiver === p) {
      let ix, iy;
      if (ball.landing) {
        ix = ball.landing.x;
        iy = ball.landing.y;
      } else {
        // Project receiver onto the ball's forward velocity ray to find the closest intercept point!
        const bspd = Math.hypot(ball.vx, ball.vy);
        if (bspd > 40) {
          const bnx = ball.vx / bspd, bny = ball.vy / bspd;
          const proj = Math.max(0, Math.min(260, (p.x - ball.x) * bnx + (p.y - ball.y) * bny));
          ix = ball.x + bnx * proj;
          iy = ball.y + bny * proj;
          // If receiver is already right on the line, step slightly toward the approaching ball.
          if (Math.hypot(ix - p.x, iy - p.y) < 16) {
            ix = ball.x + bnx * Math.max(0, proj - 18);
            iy = ball.y + bny * Math.max(0, proj - 18);
          }
        } else {
          ix = ball.x;
          iy = ball.y;
        }
      }
      const dx = ix - p.x, dy = iy - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 4 && d < 420) {
        // During the first 0.25s after switching to receiver, prioritize catching the pass cleanly.
        const grace = (p.receiveGrace ?? 0) > 0;
        const assistW = grace ? 0.90 : ((axis.x || axis.y) ? 0.65 : 0.96);
        const userW = 1 - assistW;
        const interceptSpd = Math.max(topSpeed, PLAYER.sprintSpeed * 0.92);
        desiredX = desiredX * userW + (dx / d) * interceptSpd * assistW;
        desiredY = desiredY * userW + (dy / d) * interceptSpd * assistW;
      }
    }
    if ((p.receiveGrace ?? 0) > 0) p.receiveGrace = Math.max(0, p.receiveGrace - dt);

    if (Math.hypot(desiredX, desiredY) > 5) {
      p.vx += Math.max(-PLAYER.accel * dt, Math.min(PLAYER.accel * dt, desiredX - p.vx));
      p.vy += Math.max(-PLAYER.accel * dt, Math.min(PLAYER.accel * dt, desiredY - p.vy));
    } else {
      p.vx += Math.max(-PLAYER.brake * dt, Math.min(PLAYER.brake * dt, -p.vx));
      p.vy += Math.max(-PLAYER.brake * dt, Math.min(PLAYER.brake * dt, -p.vy));
    }
    if (Math.abs(p.vx) < 3) p.vx = 0;
    if (Math.abs(p.vy) < 3) p.vy = 0;

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    const spd = Math.hypot(p.vx, p.vy);
    if (spd > 14) {
      const targetAng = Math.atan2(p.vy, p.vx);
      let diff = targetAng - p.facing;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      p.facing += diff * Math.min(1, 18 * dt);
      p.moving = true;
      p.stride = (p.stride + spd * dt * 0.13) % (Math.PI * 2);
    }
  }

  // Keep within turf apron bounds.
  p.x = Math.max(-FIELD.margin + 36, Math.min(FIELD.length + FIELD.margin - 36, p.x));
  p.y = Math.max(-FIELD.margin + 36, Math.min(FIELD.width + FIELD.margin - 36, p.y));

  // Live Pass-Target Preview: strictly follows WASD / Arrow direction (or facing when standing still)!
  const standing = !(axis.x || axis.y);
  if (hasBall && game.match.state === 'play') {
    const aimDir = computePassDirection(game, p, axis);
    game.passPreview = findPassTarget(game.players, 0, p, aimDir.x, aimDir.y, false, standing);
  } else {
    game.passPreview = null;
  }

  // Execute On-Ball Actions (including buffered One-Touch Passes & First-Time Volleys!).
  if (hasBall && game.match.state === 'play') {
    const wasOneTouch = (p.touchAge ?? 1) < 0.16;
    p.touchAge = (p.touchAge ?? 0) + dt;

    if (input.take('pass')) {
      input.take('tackle');
      const dir = computePassDirection(game, p, axis);
      const target = findPassTarget(game.players, 0, p, dir.x, dir.y, false, standing);
      const tx = target ? target.x : ball.x + dir.x * 280;
      const ty = target ? target.y : ball.y + dir.y * 280;
      const dist = Math.hypot(tx - ball.x, ty - ball.y);
      // Silky calibrated speed: snappy short 1-2s, crisp driven cross-field passes!
      const passSpd = Math.max(450, Math.min(750, 390 + dist * 0.85));

      // Pure flat straight-line ground pass (vz = 0, spin = 0).
      kickBall(ball, tx - ball.x, ty - ball.y, passSpd, 0, 0, p);
      ball.z = 0;
      if (target) {
        ball.intendedReceiver = target.player;
        game.userPlayer = target.player;
        target.player.touchAge = 0;
        target.player.receiveGrace = 0.25;
      }
      game.match.stats.passes[0] += 1;
      if (wasOneTouch) game.match.announce('ONE-TOUCH PASS!', '#18e4ff', 1.15);
      game.audio.kick(0.38);
      game.particles.shockwave(ball.x, ball.y, '#18e4ff');
      game.particles.grass(p.x, p.y, 4);
      return;
    }

    if (input.take('loft')) {
      const dir = computePassDirection(game, p, axis);
      const target = findPassTarget(game.players, 0, p, dir.x, dir.y, true, standing);
      const tx = target ? target.x : Math.min(FIELD.length - 40, ball.x + dir.x * 320 + 50);
      const ty = target ? target.y : ball.y + dir.y * 320;
      const dist = Math.hypot(tx - ball.x, ty - ball.y);
      // Match horizontal speed to flight time (tFlight = 2 * vz / g) so the ball drops right on target!
      const vz = KICKS.loftVz;
      const tFlight = (2 * vz) / BALL.gravity;
      const loftSpd = Math.max(360, Math.min(720, (dist / Math.max(0.25, tFlight)) * 1.06));

      kickBall(ball, tx - ball.x, ty - ball.y, loftSpd, vz, 0, p);
      if (target) {
        ball.intendedReceiver = target.player;
        game.userPlayer = target.player;
        target.player.touchAge = 0;
        target.player.receiveGrace = 0.28;
      }
      game.match.stats.passes[0] += 1;
      game.match.announce('LOFTED THROUGH BALL!', '#ffd452', 1.35);
      game.audio.kick(0.58);
      game.particles.shockwave(ball.x, ball.y, '#ffd452');
      game.particles.trailBurst();
      return;
    }

    const power = input.takeShot();
    if (power !== null) {
      input.take('tackle');
      const aim = computeShotTarget(game, p, axis);
      const speed = KICKS.shotMinSpeed + power * (KICKS.shotMaxSpeed - KICKS.shotMinSpeed);
      const vz = 48 + power * KICKS.shotVzFromPower;
      // Straight, true strike directly toward the aimed corner (no random sideways swerve!).
      kickBall(ball, aim.x - ball.x, aim.y - ball.y, speed, vz, 0, p);
      game.match.stats.shots[0] += 1;
      const gdx = FIELD.length - ball.x, gdy = FIELD.width / 2 - ball.y;
      const gd = Math.hypot(gdx, gdy) || 1;
      const ad = Math.hypot(aim.x - p.x, aim.y - p.y) || 1;
      if (((gdx / gd) * (aim.x - p.x)) / ad + ((gdy / gd) * (aim.y - p.y)) / ad > 0.84) {
        game.match.stats.onTarget[0] += 1;
      }
      if (wasOneTouch) game.match.announce('FIRST-TIME VOLLEY!', '#ff2e55', 1.4);
      else if (power > 0.72) game.match.announce('THUNDERBOLT STRIKE!', '#ffd452', 1.3);
      game.match.emit('shot', { team: 0 });
      game.audio.kick(0.5 + power * 0.5);
      game.particles.shockwave(p.x, p.y, '#ffd452');
      game.particles.grass(p.x, p.y, 7);
      game.particles.trailBurst();
      game.particles.jolt(0.22 + power * 0.25);
      return;
    }
  } else {
    p.touchAge = 0;
  }

  // Dedicated Switch (`Q` / `Tab`) OR pressing Pass (`E`/`J`/`X`/`Left Click`) while clearly defending!
  game.switchTimer = Math.max(0, game.switchTimer - dt);
  const defending = !hasBall && !incomingToTeam;
  if (game.switchTimer <= 0 && (input.take('switch') || (defending && input.take('pass')))) {
    switchUserPlayer(game, p);
  }

  // Off-Ball Slide-Tackle Lunge (`Space` / `Right-Click` / `F` / `L` / `Z`) when defending!
  if (defending && input.take('tackle') && p.tackleTimer <= 0 && game.match.state === 'play') {
    input.cancelCharge();
    p.tackleTimer = PLAYER.tackleCooldown;
    p.slideTimer = PLAYER.tackleLungeDuration;

    // Aim lunge toward nearby ball/carrier, or movement direction if close.
    const targetX = ball.owner ? ball.owner.x + (ball.owner.vx || 0) * 0.08 : ball.x;
    const targetY = ball.owner ? ball.owner.y + (ball.owner.vy || 0) * 0.08 : ball.y;
    const distBall = Math.hypot(targetX - p.x, targetY - p.y);
    let lx, ly;
    if (distBall < 180) {
      lx = (targetX - p.x) / (distBall || 1);
      ly = (targetY - p.y) / (distBall || 1);
    } else if (axis.x || axis.y) {
      lx = axis.x; ly = axis.y;
    } else {
      lx = Math.cos(p.facing); ly = Math.sin(p.facing);
    }
    p.facing = Math.atan2(ly, lx);
    p.lungeVx = lx * PLAYER.tackleLungeSpeed;
    p.lungeVy = ly * PLAYER.tackleLungeSpeed;
    game.audio.tackle();
    game.particles.grass(p.x, p.y, 8);
  }

  // Smart defensive auto-switch: ONLY helps when opponent breaks far away and user isn't mid-slide!
  game.autoSwitchTimer = Math.max(0, game.autoSwitchTimer - dt);
  const ourTeamHasOrReceiving = (ball.owner && ball.owner.team === 0) || (ball.intendedReceiver && ball.intendedReceiver.team === 0);
  if (!ourTeamHasOrReceiving && p.slideTimer <= 0 && game.match.state === 'play' && game.autoSwitchTimer <= 0) {
    game.autoSwitchTimer = 0.45;
    let closest = null, closestD = Infinity;
    for (const q of game.players) {
      if (q.team !== 0 || q.isKeeper) continue;
      const d = (q.x - ball.x) ** 2 + (q.y - ball.y) ** 2;
      if (d < closestD) { closestD = d; closest = q; }
    }
    if (closest && closest !== game.userPlayer) {
      const currentD = (game.userPlayer.x - ball.x) ** 2 + (game.userPlayer.y - ball.y) ** 2;
      // Only auto-switch if current player is quite far (> 210 units) and teammate is much closer.
      if (currentD > 210 * 210 && closestD < currentD * 0.42) {
        game.userPlayer = closest;
      }
    }
  }
}

function handleEvents(game) {
  const m = game.match;
  for (const e of m.events) {
    switch (e.kind) {
      case 'whistle': game.audio.whistle(); break;
      case 'fulltime': game.audio.whistle(true); game.crowd.excite(1.1); break;
      case 'goal': {
        game.audio.goalRoar();
        game.crowd.goalCelebration();
        game.particles.goalConfetti(e.data.team, FIELD.length, FIELD.width);
        game.particles.jolt(1);
        game.renderer.ledGoalFlash = { team: e.data.team, timer: MATCH.celebrationSeconds };
        break;
      }
      case 'shot': {
        game.crowd.excite(0.55);
        game.audio.crowdOoh();
        break;
      }
      case 'keeperCatch': game.crowd.excite(0.35); break;
      case 'resetPositions': resetPositions(game, m.kickoffTeam()); break;
    }
  }
  m.events.length = 0;

  if (game.ball.hitPost) {
    game.ball.hitPost = false;
    game.audio.postClang();
    game.particles.jolt(0.65);
    game.particles.shockwave(game.ball.x, game.ball.y, '#ffffff');
    game.crowd.excite(0.85);
    game.audio.crowdOoh();
    game.match.announce('OFF THE WOODWORK!', '#ffd452', 1.45);
  }
  if (game.ball.netHit !== 0) {
    const side = game.ball.netHit < 0 ? 'left' : 'right';
    game.renderer.netRipple[side] = 1;
    game.renderer.netRippleY[side] = game.ball.netHitY;
    game.ball.netHit = 0;
  }
}

function step(game, dt) {
  if (game.pausedShotScene) return;
  const m = game.match;

  if (m.state === 'title' || m.state === 'fulltime') {
    game.input.update(dt, false);

    // Update pointer cursor when hovering interactive menu pills.
    const mx = game.input.mouse.x, my = game.input.mouse.y;
    const overBtn = game.hud.hitboxes.some((b) => mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h);
    game.canvas.style.cursor = overBtn ? 'pointer' : 'default';

    // Keyboard difficulty selection (1-4 or Left/Right).
    const mk = game.input.takeMenuKey();
    if (mk === '1' || mk === '2' || mk === '3' || mk === '4') {
      game.difficultyIndex = Number(mk) - 1;
      game.difficulty = DIFFICULTIES[game.difficultyIndex];
    } else if (mk === 'left') {
      game.difficultyIndex = (game.difficultyIndex + DIFFICULTIES.length - 1) % DIFFICULTIES.length;
      game.difficulty = DIFFICULTIES[game.difficultyIndex];
    } else if (mk === 'right') {
      game.difficultyIndex = (game.difficultyIndex + 1) % DIFFICULTIES.length;
      game.difficulty = DIFFICULTIES[game.difficultyIndex];
    }

    // Mouse clicks on difficulty pills or Kick Off / Play Again button.
    let startNow = game.input.take('start');
    const click = game.input.takeUiClick();
    if (click) {
      const hit = game.hud.hitboxes.find(
        (b) => click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h
      );
      if (hit?.kind === 'difficulty') {
        game.difficultyIndex = hit.index;
        game.difficulty = DIFFICULTIES[hit.index];
      } else if (hit?.kind === 'start') {
        startNow = true;
      }
    }

    if (startNow) {
      game.canvas.style.cursor = 'default';
      game.audio.ensure();
      m.startMatch();
      resetPositions(game, 0);
    }
    game.crowd.update(dt);
    game.particles.update(dt, game.ball);
    return;
  }
  game.canvas.style.cursor = 'default';

  const p = game.userPlayer;
  const canChargeShot = m.state === 'play' && p && (
    game.ball.owner === p ||
    (!game.ball.owner && (game.ball.intendedReceiver === p || Math.hypot(game.ball.x - p.x, game.ball.y - p.y) < 125))
  );
  game.input.update(dt, !!canChargeShot);

  game.renderer.netRipple.left = Math.max(0, game.renderer.netRipple.left - dt * 1.45);
  game.renderer.netRipple.right = Math.max(0, game.renderer.netRipple.right - dt * 1.45);
  if (game.renderer.ledGoalFlash) {
    game.renderer.ledGoalFlash.timer = Math.max(0, game.renderer.ledGoalFlash.timer - dt);
    if (game.renderer.ledGoalFlash.timer <= 0) game.renderer.ledGoalFlash = null;
  }

  const frozen = (m.state === 'kickoff' && m.stateTimer > 0) || m.state === 'goal' || m.state === 'halftime';

  if (!frozen) {
    m.update(dt, game.ball, game.players);

    for (const pl of game.players) {
      if (pl.tackleTimer > 0) pl.tackleTimer = Math.max(0, pl.tackleTimer - dt);
      if (pl.slideTimer > 0 && pl !== game.userPlayer) {
        pl.slideTimer = Math.max(0, pl.slideTimer - dt);
        pl.x += (pl.lungeVx || 0) * dt;
        pl.y += (pl.lungeVy || 0) * dt;
        pl.lungeVx *= Math.exp(-5.5 * dt);
        pl.lungeVy *= Math.exp(-5.5 * dt);
        // Physical contact check for AI slide tackle: only steals if sliding boot ACTUALLY hits the ball!
        const carrier = game.ball.owner;
        if (!pl.slideHit && carrier && carrier.team !== pl.team &&
            Math.hypot(game.ball.x - pl.x, game.ball.y - pl.y) < PLAYER.tackleContactRadius && game.ball.z < 22) {
          pl.slideHit = true;
          pl.slideTimer = 0;
          if (Math.random() < 0.6) {
            game.ball.owner = pl;
            game.ball.lastTouchTeam = pl.team;
            if (pl.team === 0) game.userPlayer = pl;
            game.match.stats.tackles[pl.team] += 1;
          } else {
            const ang = Math.atan2(game.ball.y - pl.y, game.ball.x - pl.x);
            kickBall(game.ball, Math.cos(ang), Math.sin(ang), 230, 30, 0, pl);
          }
          game.particles.grass(game.ball.x, game.ball.y, 6);
        }
      }
      if (pl !== game.userPlayer) {
        pl.stamina = Math.min(PLAYER.staminaMax, pl.stamina + PLAYER.staminaRegen * 0.8 * dt);
      }
    }

    assignChasers(game);
    updateUserPlayer(game, dt);
    for (const pl of game.players) {
      if (pl.isKeeper) updateKeeper(pl, game, dt);
      else if (pl !== game.userPlayer && pl.slideTimer <= 0) updateOutfielder(pl, game, dt);
    }
    resolvePlayerCollisions(game.players);

    if (m.state === 'play' || m.state === 'kickoff') {
      stepBall(game.ball, dt);
      updatePossession(game, dt);
      if (m.state === 'play' && game.ball.owner) {
        m.stats.possession[game.ball.owner.team] += 1;
      }
    }
  } else {
    m.update(dt, game.ball, game.players);
  }

  handleEvents(game);
  game.crowd.update(dt);
  game.particles.update(dt, game.ball);
  game.audio.setCrowdLevel(Math.min(1, game.crowd.hype + game.crowd.jolt));
}

/** Optional URL preset scenes (?shot=play, ?shot=pass, ?shot=goal, ?shot=end, ?shot=start)
 *  used by shots.json to render real browser screenshots of key match states. */
function applyUrlShotPreset(game) {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (!shot) return;

  const m = game.match;
  const bySlot = (team, slot) => game.players.find((p) => p.team === team && p.slot === slot);

  if (shot === 'start') {
    m.state = 'title';
    return;
  }

  // Common live-match baseline for action screenshots.
  m.state = 'play';
  m.half = 2;
  m.halftimeDone = true;
  m.clock = 78.4;
  m.score = [2, 1];
  m.stats = {
    possession: [58, 42],
    shots: [7, 4],
    onTarget: [5, 3],
    passes: [24, 17],
    tackles: [6, 5],
    saves: [2, 3],
  };

  if (shot === 'play' || shot === 'cover') {
    // 01-cover.jpg: Full-pitch midfield-to-box attacking move showing both teams, ball in flight,
    // scoreboard, clock, tactical radar, floodlight beams, and all four packed crowd terraces!
    m.clock = 43.0;
    m.half = 1;
    m.score = [1, 1];
    const poses = [
      [0, 0, 26, 340, 0],
      [0, 1, 310, 350, -0.08],
      [0, 2, 540, 185, 0.22],
      [0, 3, 565, 500, -0.28],
      [0, 4, 785, 295, 0.10],
      [1, 0, 1054, 338, Math.PI],
      [1, 1, 865, 335, 3.0],
      [1, 2, 665, 245, 2.9],
      [1, 3, 640, 445, -2.85],
      [1, 4, 455, 335, Math.PI],
    ];
    for (const [t, s, x, y, f] of poses) {
      const pl = bySlot(t, s);
      pl.x = x; pl.y = y; pl.facing = f; pl.moving = true; pl.stride = s * 0.95;
    }
    const runner = bySlot(0, 4);
    runner.stamina = 84;
    game.userPlayer = runner;
    const b = game.ball;
    b.owner = null;
    b.intendedReceiver = runner;
    b.x = 670; b.y = 236; b.z = 38;
    b.vx = 540; b.vy = 78; b.vz = 55;
    b.shotFlame = false;
    b.landing = { x: 850, y: 290, t: 0.34 };
    b.history = [];
    for (let i = 0; i < 11; i++) {
      const k = (11 - i) / 11;
      b.history.push({ x: 670 - k * 124, y: 236 - k * 46, z: Math.max(4, 38 - k * 24), speed: 580, flame: false });
    }
    game.particles.shockwave(546, 188, '#18e4ff');
    m.announce('LOFTED THROUGH BALL · #7 COSTA!', '#18e4ff', 3.0);
    game.crowd.excite(0.65);
    game.pausedShotScene = true;
  } else if (shot === 'action' || shot === 'pass') {
    // 02-action.jpg: High-intensity pressing & charged power strike showing stamina ring,
    // active Shot Power bar + player charge arc, shot aim trajectory, diving keeper & minimap!
    m.clock = 78.4;
    m.half = 2;
    m.score = [2, 1];
    const poses = [
      [0, 0, 28, 340, 0],
      [0, 1, 405, 325, 0.05],
      [0, 2, 685, 175, 0.24],
      [0, 3, 660, 515, -0.26],
      [0, 4, 810, 382, -0.26],
      [1, 0, 1052, 306, Math.PI],
      [1, 1, 875, 342, 2.85],
      [1, 2, 755, 250, 2.5],
      [1, 3, 772, 438, -2.35],
      [1, 4, 530, 332, Math.PI],
    ];
    for (const [t, s, x, y, f] of poses) {
      const pl = bySlot(t, s);
      pl.x = x; pl.y = y; pl.facing = f; pl.moving = true; pl.stride = s * 1.15;
    }
    const striker = bySlot(0, 4);
    striker.stamina = 68;
    game.userPlayer = striker;
    const presser = bySlot(1, 3);
    presser.slideTimer = 0.16;

    const b = game.ball;
    b.owner = striker;
    b.x = striker.x + Math.cos(striker.facing) * 16;
    b.y = striker.y + Math.sin(striker.facing) * 16;
    b.z = 0;
    game.input.shootHeld = 0.76;
    game.input.keys.add('w');
    game.particles.grass(presser.x, presser.y, 8);
    game.crowd.excite(0.85);
    m.announce('HIGH PRESS · CHARGING POWER SHOT!', '#ffd452', 3.0);
    game.pausedShotScene = true;
  } else if (shot === 'goal') {
    // Goal celebration: ball bulging the net, confetti & LED boards flashing!
    m.clock = 94.0;
    m.score = [3, 1];
    m.state = 'goal';
    m.stateTimer = MATCH.celebrationSeconds - 0.65;
    m.celebratingTeam = 0;
    m.lastGoalInfo = { team: 0, scorerName: 'NOVA', scorerNum: 9, time: "71'" };
    const poses = [
      [0, 0, 30, 340, 0],
      [0, 1, 460, 330, 0],
      [0, 2, 790, 225, 0.4],
      [0, 3, 810, 470, -0.4],
      [0, 4, 940, 395, 2.2],
      [1, 0, 1055, 385, Math.PI],
      [1, 1, 955, 310, Math.PI],
      [1, 2, 780, 330, Math.PI],
      [1, 3, 735, 430, Math.PI],
      [1, 4, 560, 340, Math.PI],
    ];
    for (const [t, s, x, y, f] of poses) {
      const pl = bySlot(t, s);
      pl.x = x; pl.y = y; pl.facing = f;
    }
    game.userPlayer = bySlot(0, 4);
    const b = game.ball;
    b.x = FIELD.length + 42; b.y = 300; b.z = 8;
    game.renderer.netRipple.right = 0.85;
    game.renderer.netRippleY.right = 300;
    game.renderer.ledGoalFlash = { team: 0, timer: 2.5 };
    game.crowd.goalCelebration();
    game.particles.goalConfetti(0, FIELD.length, FIELD.width);
    for (let i = 0; i < 25; i++) game.particles.update(1 / 60, game.ball);
    game.pausedShotScene = true;
  } else if (shot === 'end') {
    m.clock = MATCH.seconds;
    m.score = [3, 1];
    m.state = 'fulltime';
    m.goalLog = [
      { team: 0, scorerName: 'COSTA', scorerNum: 7, time: "19'" },
      { team: 1, scorerName: 'VARGA', scorerNum: 11, time: "38'" },
      { team: 0, scorerName: 'SILVA', scorerNum: 8, time: "54'" },
      { team: 0, scorerName: 'NOVA', scorerNum: 9, time: "71'" },
    ];
    game.crowd.excite(0.8);
    game.pausedShotScene = true;
  }
}

function draw(game) {
  const r = game.renderer;
  const W = r.canvas.clientWidth;
  const H = r.canvas.clientHeight;
  r.beginFrame(game, W, H);
  r.drawStadium(game);
  r.drawTacticalGuides(game);

  const sorted = [...game.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) r.drawPlayer(p, game);

  r.drawBall(game.ball);
  r.drawGoalTopOverlay(game);
  r.drawParticles(game.particles);
  r.drawFloodlightBeams();

  r.beginScreenSpace();
  game.hud.draw(r.ctx, game, W, H);
}

export function run() {
  const game = createGame();
  statusEl.textContent = 'Floodlight Derby: press Enter, Space, or Click to kick off.';

  const FRAME = 1 / 60;
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    acc += Math.min(0.1, (now - last) / 1000);
    last = now;
    while (acc >= FRAME) {
      step(game, FRAME);
      acc -= FRAME;
    }
    game.input.world = game.renderer.toWorld(game.input.mouse.x, game.input.mouse.y);
    draw(game);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

run();
