// FLOODLIGHT DERBY — a 4-a-side night soccer game under the floodlights.
// This module owns the game object, the fixed-timestep loop and the frame draw.

import { FIELD, TEAMS, PLAYER, KICKS, BALL, MATCH } from './config.js';
import { Input } from './input.js';
import { Renderer } from './renderer.js';
import { Match } from './match.js';
import { Particles } from './particles.js';
import { Crowd } from './crowd.js';
import { Hud } from './hud.js';
import { AudioFX } from './audio.js';
import { stepBall, kickBall, ballControllable, moveToward } from './physics.js';
import { updateKeeper, updateOutfielder, assignChasers, formationSpot } from './ai.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');

/** Build the world: one shared game object every module reads. */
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
    switchTimer: 0,
    kickCd: 0,
  };
  spawnTeams(game);
  resetPositions(game, 0);
  game.userPlayer = game.players.find((p) => p.team === 0 && p.slot === 4);
  return game;
}

function makeBall() {
  return {
    x: FIELD.length / 2, y: FIELD.width / 2, z: 0,
    prevX: FIELD.length / 2, prevY: FIELD.width / 2,
    vx: 0, vy: 0, vz: 0, spin: 0,
    owner: null, controlCooldown: 0, lastTouchTeam: null,
    hitWall: false, hitPost: false, netHit: 0, bounced: false,
  };
}

/** Two sides of five (keeper + four... three outfield): 4 outfielders each. */
function spawnTeams(game) {
  let num = 1;
  for (const team of TEAMS) {
    for (let slot = 0; slot < 5; slot++) {
      game.players.push({
        team: team.id,
        slot,
        num: slot === 0 ? 1 : num++,
        isKeeper: slot === 0,
        x: 0, y: 0, facing: 0,
        stamina: PLAYER.staminaMax,
        tackleTimer: 0, thinkTimer: 0, holdTimer: 0,
        diving: false, moving: false,
      });
    }
  }
}

/** Kick-off (and post-goal restart): everyone to their shape, ball centred. */
function resetPositions(game, kickoffTeam) {
  for (const p of game.players) {
    const spot = formationSpot(p.team, p.slot, FIELD.length / 2);
    p.x = spot.x;
    p.y = spot.y;
    p.facing = p.team === 0 ? 0 : Math.PI;
    if (p.slot === 4 && p.team === kickoffTeam) { p.x = FIELD.length / 2 - (p.team === 0 ? 26 : -26); p.y = FIELD.width / 2; }
  }
  const ball = game.ball;
  ball.x = FIELD.length / 2; ball.y = FIELD.width / 2; ball.z = 0;
  ball.vx = ball.vy = ball.vz = 0; ball.spin = 0;
  ball.owner = null;
  ball.lastTouchTeam = kickoffTeam;
  ball.controlCooldown = 0.3;
}

/** Possession: whoever's closest controls it when it's low and slow enough. */
function updatePossession(game, dt) {
  const ball = game.ball;
  ball.controlCooldown = Math.max(0, ball.controlCooldown - dt);

  if (ball.owner) {
    // Dribble: the ball rides a few pixels ahead of the owner's feet.
    const o = ball.owner;
    const ahead = 16;
    ball.x = o.x + Math.cos(o.facing) * ahead;
    ball.y = o.y + Math.sin(o.facing) * ahead;
    ball.z = 0;
    ball.vx = 0; ball.vy = 0; ball.vz = 0;
    return;
  }

  if (!ballControllable(ball)) return;

  let best = null, bd = Infinity;
  for (const p of game.players) {
    if (p.tackleTimer > 0) continue;
    const d = (p.x - ball.x) ** 2 + (p.y - ball.y) ** 2;
    const reach = p.isKeeper ? PLAYER.tackleRange * 1.3 : PLAYER.tackleRange;
    if (d < bd && d < reach * reach) { bd = d; best = p; }
  }
  if (best) {
    // Only steal it if it's not freshly off the same kicker's boot... or it's a hard steal.
    const sameTeamFresh = ball.lastTouchTeam === best.team && ball.controlCooldown > 0;
    if (!sameTeamFresh || Math.hypot(ball.vx, ball.vy) < 140) {
      ball.owner = best;
      ball.lastTouchTeam = best.team;
      ball.vx = ball.vy = 0;
    }
  }
}

/** The human-controlled player. */
function updateUserPlayer(game, dt) {
  const p = game.userPlayer;
  const { input, ball } = game;
  p.moving = false;

  const axis = input.moveAxis();
  const sprint = input.sprinting() && p.stamina > PLAYER.staminaMinSprint && (axis.x || axis.y);
  if (sprint) p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * dt);
  else p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt);

  if (axis.x || axis.y) {
    const speed = sprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    p.x += axis.x * speed * dt;
    p.y += axis.y * speed * dt;
    p.facing = Math.atan2(axis.y, axis.x);
    p.moving = true;
  }
  // Keep the aim facing the mouse when standing still.
  if (!p.moving && input.world) {
    const dx = input.world.x - p.x, dy = input.world.y - p.y;
    if (Math.hypot(dx, dy) > 30) p.facing = Math.atan2(dy, dx);
  }

  // Bounds: stay on the apron.
  p.x = Math.max(-FIELD.margin + 40, Math.min(FIELD.length + FIELD.margin - 40, p.x));
  p.y = Math.max(-FIELD.margin + 40, Math.min(FIELD.width + FIELD.margin - 40, p.y));

  // Actions only on the ball.
  if (ball.owner === p && game.match.state === 'play') {
    const aim = input.world;
    let tx = aim.x, ty = aim.y;
    if (!(axis.x || axis.y)) {
      // Fallback: kick the way we face.
      tx = p.x + Math.cos(p.facing) * 300;
      ty = p.y + Math.sin(p.facing) * 300;
    }

    if (input.take('pass')) {
      kickBall(ball, tx - p.x, ty - p.y, KICKS.passSpeed, 0);
      ball.lastTouchTeam = 0;
      game.match.stats.passes[0] += 1;
      game.audio.kick(0.3);
      game.particles.grass(p.x, p.y, 3);
    } else if (input.take('loft')) {
      kickBall(ball, tx - p.x, ty - p.y, KICKS.loftSpeed, KICKS.loftVz);
      ball.lastTouchTeam = 0;
      game.match.stats.passes[0] += 1;
      game.audio.kick(0.5);
      game.particles.trailBurst(ball);
    }

    const power = input.takeShot();
    if (power !== null && power > 0.06) {
      const speed = KICKS.shotMinSpeed + power * (KICKS.shotMaxSpeed - KICKS.shotMinSpeed);
      const vz = 60 + power * KICKS.shotVzFromPower;
      const spin = (Math.random() - 0.5) * 2;
      kickBall(ball, tx - p.x, ty - p.y, speed, vz, spin * KICKS.curvePerSpin * 0.4);
      ball.lastTouchTeam = 0;
      game.match.stats.shots[0] += 1;
      // Roughly on target if the aim line points into the far goal.
      const gdx = FIELD.length - ball.x, gdy = FIELD.width / 2 - ball.y;
      const aimd = Math.hypot(gdx, gdy) || 1;
      if ((gdx / aimd) * (tx - p.x) / Math.hypot(tx - p.x, ty - p.y) > 0.86) game.match.stats.onTarget[0] += 1;
      game.audio.kick(power);
      game.particles.trailBurst(ball);
    }
  }

  // Tackle: lunge at a nearby opponent carrier.
  if (input.take('tackle') && p.tackleTimer <= 0 && game.match.state === 'play') {
    p.tackleTimer = PLAYER.tackleCooldown;
    game.audio.tackle();
    game.particles.grass(p.x, p.y, 6);
    const carrier = ball.owner;
    if (carrier && carrier.team !== 0 && Math.hypot(carrier.x - p.x, carrier.y - p.y) < PLAYER.tackleRange * 1.4) {
      if (Math.random() < 0.7) {
        ball.owner = p;
        ball.lastTouchTeam = 0;
        game.match.stats.tackles[0] += 1;
      } else {
        kickBall(ball, Math.cos(p.facing), Math.sin(p.facing), 280, 30);
        ball.lastTouchTeam = 0;
      }
      game.particles.jolt(0.3);
    }
  }

  // Switch: hand control to another team-0 outfielder.
  game.switchTimer = Math.max(0, game.switchTimer - dt);
  if (input.take('switch') && game.switchTimer <= 0) {
    game.switchTimer = PLAYER.switchCooldown;
    const mates = game.players.filter((q) => q.team === 0 && !q.isKeeper && q !== p);
    mates.sort((a, b) => (a.y - game.ball.y) ** 2 + (a.x - game.ball.x) ** 2 - ((b.y - game.ball.y) ** 2 + (b.x - game.ball.x) ** 2));
    if (mates[0]) game.userPlayer = mates[0];
  }
}

/** Reactions to match events: audio, crowd, particles, and restarts. */
function handleEvents(game) {
  const m = game.match;
  for (const e of m.events) {
    switch (e.kind) {
      case 'whistle': game.audio.whistle(); break;
      case 'fulltime': game.audio.whistle(true); game.crowd.excite(1); break;
      case 'goal': {
        game.audio.goalRoar();
        game.crowd.goalCelebration();
        game.particles.goalConfetti(e.data.team, FIELD.length, FIELD.width);
        game.particles.jolt(1);
        break;
      }
      case 'shot': {
        game.crowd.excite(0.5);
        game.audio.crowdOoh();
        break;
      }
      case 'keeperCatch': game.crowd.excite(0.3); break;
      case 'resetPositions': resetPositions(game, m.kickoffTeam()); break;
    }
  }
  m.events.length = 0;

  // Ball impacts outside events: posts, walls.
  if (game.ball.hitPost) {
    game.ball.hitPost = false;
    game.audio.postClang();
    game.particles.jolt(0.6);
    game.crowd.excite(0.8);
    game.audio.crowdOoh();
  }
  if (game.ball.netHit !== 0) {
    game.renderer.netRipple[game.ball.netHit < 0 ? 'left' : 'right'] = 1;
    game.ball.netHit = 0;
  }
}

/** One fixed logic step. */
function step(game, dt) {
  const m = game.match;

  if (m.state === 'title' || m.state === 'fulltime') {
    if (game.input.take('start')) {
      game.audio.ensure();
      m.startMatch();
      resetPositions(game, 0);
    }
    game.crowd.update(dt);
    game.particles.update(dt, game.ball);
    return;
  }

  game.input.update(dt);
  game.renderer.netRipple.left = Math.max(0, game.renderer.netRipple.left - dt * 1.6);
  game.renderer.netRipple.right = Math.max(0, game.renderer.netRipple.right - dt * 1.6);

  // Frozen phases: the countdown before kick-off, and the goal celebration.
  const frozen = (m.state === 'kickoff' && m.stateTimer > 0) || m.state === 'goal';

  if (!frozen) {
    m.update(dt, game.ball, game.players);

    // Everyone: stamina regen for AI, tackle timers.
    for (const p of game.players) {
      if (p.tackleTimer > 0) p.tackleTimer -= dt;
      if (p !== game.userPlayer) p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * 0.7 * dt);
    }

    assignChasers(game);
    updateUserPlayer(game, dt);
    for (const p of game.players) {
      if (p.isKeeper) updateKeeper(p, game, dt);
      else if (p !== game.userPlayer) updateOutfielder(p, game, dt);
    }
    if (m.state === 'play') {
      stepBall(game.ball, dt);
      updatePossession(game, dt);
      // Possession stats tick.
      if (game.ball.owner) m.stats.possession[game.ball.owner.team] += 1;
    } else if (m.state === 'kickoff') {
      stepBall(game.ball, dt);
      updatePossession(game, dt);
    }
  } else {
    m.update(dt, game.ball, game.players);
  }

  handleEvents(game);
  game.crowd.update(dt);
  game.particles.update(dt, game.ball);
  game.audio.setCrowdLevel(Math.min(1, game.crowd.hype + game.crowd.jolt));
}

/** One rendered frame. */
function draw(game) {
  const r = game.renderer;
  const W = r.canvas.clientWidth;
  const H = r.canvas.clientHeight;
  r.beginFrame(game, W, H);
  r.drawStadium(game);
  r.drawAim(game);
  // Players sorted by y so nearer ones overlap farther ones.
  const sorted = [...game.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) r.drawPlayer(p, game);
  r.drawBall(game.ball);
  r.drawParticles(game.particles);
  // Stamina ring in world space.
  if (game.match.state === 'play' && game.userPlayer) game.hud.staminaRing(r.ctx, game.userPlayer);
  r.ctx.setTransform(1, 0, 0, 1, 0, 0);
  game.hud.draw(r.ctx, game, W, H);
}

/** Main loop at a fixed 60 Hz logic step. */
export function run() {
  const game = createGame();
  statusEl.textContent = 'Floodlight Derby: press Enter to kick off.';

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
    // Mouse world position for aiming.
    game.input.world = game.renderer.toWorld(game.input.mouse.x, game.input.mouse.y);
    draw(game);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

run();