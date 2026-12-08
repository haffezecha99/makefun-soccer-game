// FLOODLIGHT DERBY — tuning constants: the pitch, the ball, the two teams and the match clock.

// The pitch, in world units (1 unit ~ 1 cm). Goals sit on x = 0 (home, left) and x = FIELD.length (away, right).
export const FIELD = {
  length: 1050,
  width: 680,
  margin: 170,          // apron of turf drawn around the lines
  goalWidth: 200,       // mouth of the goal, along y
  goalDepth: 55,        // how deep the net box goes, outside the line
  goalHeight: 60,       // crossbar height (z)
  circleRadius: 91.5,
  boxDepth: 165,
  boxWidth: 400,
  sixDepth: 55,
  sixWidth: 183,
};

// Match flow. The broadcast clock runs 2:00 of real time, split in two halves.
export const MATCH = {
  seconds: 120,
  celebrationSeconds: 3.2,
  kickoffFreezeSeconds: 1.4,
  fullTitle: 'FLOODLIGHT DERBY',
  quarterFinalTag: 'NIGHT CUP · QUARTER-FINAL',
};

// Ball physics: gravity, air drag, ground friction, restitution and rolling.
export const BALL = {
  radius: 11,
  gravity: 1150,
  airDrag: 0.16,
  groundFriction: 1.9,
  bounceRestitution: 0.62,
  wallRestitution: 0.68,
  minKickSpeed: 260,
  maxKickSpeed: 1250,
  controlRadius: 30,     // how close a player must be to take the ball
  controlCooldown: 0.35,  // seconds after a kick before the kicker's team can re-take instantly
  spinDecay: 3.2,
};

// Players: speed, sprint, stamina, turning and tackling.
export const PLAYER = {
  radius: 13,
  walkSpeed: 215,
  sprintSpeed: 340,
  staminaMax: 100,
  staminaDrain: 21,      // per second while sprinting
  staminaRegen: 9.5,      // per second otherwise
  staminaMinSprint: 12,   // below this the sprint cuts out
  tackleRange: 46,
  tackleLungeSpeed: 470,
  tackleCooldown: 0.9,
  switchCooldown: 0.25,
  aiThinkInterval: 0.09,
  keeperDiveSpeed: 640,
  keeperRange: 150,       // how far the keeper roams from his line
};

// Kick tuning per action.
export const KICKS = {
  passSpeed: 520,
  passLoftVz: 130,
  loftSpeed: 620,
  loftVz: 380,
  shotMinSpeed: 640,
  shotMaxSpeed: 1250,
  shotVzFromPower: 340,  // extra rise per unit of charge
  curvePerSpin: 90,       // sideways acceleration per unit of spin
};

// The two original night-league clubs: Electric Cyan vs Crimson & Gold.
export const TEAMS = [
  {
    id: 0,
    name: 'AZURE VOLTA',
    short: 'VOL',
    kit: '#26e2ff',
    kitDark: '#0b7f9b',
    trim: '#eaffff',
    gkKit: '#b7ff3c',
    scoreBg: '#0c3540',
    home: true,           // attacks toward x = FIELD.length
  },
  {
    id: 1,
    name: 'CRIMSON SPURS',
    short: 'CSP',
    kit: '#ff3d5a',
    kitDark: '#8a1023',
    trim: '#ffd166',
    gkKit: '#ff9d2e',
    scoreBg: '#40101b',
    home: false,          // attacks toward x = 0
  },
];

// Formation anchors for the three outfielders plus keeper, as fractions of the
// pitch measured from a team's own goal line (gx = 0 at own goal, 1 at the far one).
export const FORMATION = [
  { role: 'GK',   gx: 0.035, gy: 0.50 },
  { role: 'DEF',  gx: 0.20,  gy: 0.50 },
  { role: 'MID',  gx: 0.42,  gy: 0.24 },
  { role: 'MID',  gx: 0.42,  gy: 0.76 },
  { role: 'ST',   gx: 0.62,  gy: 0.50 },
];

// Night broadcast palette.
export const COLORS = {
  turfA: '#12351c',
  turfB: '#0e2b16',
  sky: '#07090f',
  stand: '#141a26',
  standSeat: '#1d2740',
  line: 'rgba(244,255,248,0.92)',
  floodCone: 'rgba(190,230,255,0.10)',
  flash: '#ffffff',
};