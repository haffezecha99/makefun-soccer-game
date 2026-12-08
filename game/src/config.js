// FLOODLIGHT DERBY — tuning constants: pitch dimensions, ball physics,
// player handling, kick curves, original clubs, formations and stadium palette.

// The pitch, in world units. Goals sit on x = 0 (home, left) and x = FIELD.length (away, right).
export const FIELD = {
  length: 1080,
  width: 680,
  margin: 165,          // turf apron around the touchlines
  goalWidth: 204,       // mouth of the goal along y
  goalDepth: 58,        // net depth outside the goal line
  goalHeight: 64,       // crossbar height (z)
  circleRadius: 92,
  boxDepth: 168,
  boxWidth: 404,
  sixDepth: 58,
  sixWidth: 188,
};

// Match flow: 2:00 broadcast match split cleanly into two 60-second halves.
export const MATCH = {
  seconds: 120,
  celebrationSeconds: 3.0,
  kickoffFreezeSeconds: 1.0,
  halftimeSeconds: 1.8,
  fullTitle: 'FLOODLIGHT DERBY',
  quarterFinalTag: 'NIGHT CUP · QUARTER-FINAL',
};

// 2.5-D ball physics: gravity, air drag, grass friction, bounce and spin curl.
export const BALL = {
  radius: 10.5,
  gravity: 1120,
  airDrag: 0.15,
  groundFriction: 2.05,
  bounceRestitution: 0.58,
  wallRestitution: 0.66,
  minKickSpeed: 280,
  maxKickSpeed: 1280,
  controlRadius: 20,
  opponentLooseRadius: 14.5, // opponent must genuinely touch a loose ball with their boot (zero magnet gap!)
  receiverControlRadius: 27, // smooth effortless first-touch trap for your pass receiver
  interceptRadius: 13.5,     // opponent must physically block a pass line with their body
  controlCooldown: 0.24,     // brief window after a kick before same kicker re-traps
  spinDecay: 2.8,
};

// Player movement, sprint stamina, physical slide-tackle lunge and switching.
export const PLAYER = {
  radius: 13.5,
  walkSpeed: 232,
  dribbleSpeed: 218,
  sprintSpeed: 352,
  dribbleSprintSpeed: 326,
  accel: 1950,
  brake: 2350,
  staminaMax: 100,
  staminaDrain: 18.5,     // per second while sprinting
  staminaRegen: 12.5,     // per second while off sprint
  staminaMinSprint: 8,
  tackleRange: 32,
  tackleContactRadius: 21, // sliding boot must physically reach the ball to dispossess
  tackleLungeSpeed: 500,
  tackleLungeDuration: 0.25,
  tackleCooldown: 0.72,
  switchCooldown: 0.18,
  inputBufferSeconds: 0.28,
  aiThinkInterval: 0.11,
  keeperDiveSpeed: 640,
  keeperRange: 165,
};

// Kick tuning for ground passes, lofted through-balls and charged curved shots.
export const KICKS = {
  passSpeed: 640,
  passLoftVz: 0,
  loftSpeed: 575,
  loftVz: 355,
  shotMinSpeed: 690,
  shotMaxSpeed: 1280,
  shotVzFromPower: 330,
  curvePerSpin: 125,
};

// Two original night-league clubs: Electric Cyan vs Crimson & Gold.
export const TEAMS = [
  {
    id: 0,
    name: 'AZURE VOLTA',
    short: 'VOL',
    kit: '#18e4ff',
    kitDark: '#0a708c',
    shorts: '#0a1e38',
    trim: '#f0ffff',
    accent: '#7cff9b',
    gkKit: '#a8ff35',
    gkShorts: '#1b3610',
    scoreBg: '#0b3948',
    home: true,           // attacks toward x = FIELD.length
    roster: [
      { num: 1,  name: 'VEGA',   hair: '#241811', skin: '#e6b48a' },
      { num: 4,  name: 'SATO',   hair: '#14161d', skin: '#f0c7a0' },
      { num: 7,  name: 'COSTA',  hair: '#3b2414', skin: '#c98d63' },
      { num: 8,  name: 'SILVA',  hair: '#1c1714', skin: '#9c6442' },
      { num: 9,  name: 'NOVA',   hair: '#e8c468', skin: '#eab88f' },
    ],
  },
  {
    id: 1,
    name: 'CRIMSON SPURS',
    short: 'CSP',
    kit: '#ff2e55',
    kitDark: '#8f0f28',
    shorts: '#220a14',
    trim: '#ffd452',
    accent: '#ffd452',
    gkKit: '#ff9f1c',
    gkShorts: '#361e06',
    scoreBg: '#47101e',
    home: false,          // attacks toward x = 0
    roster: [
      { num: 1,  name: 'ROSSI',  hair: '#2b1d12', skin: '#eab88f' },
      { num: 3,  name: 'KONE',   hair: '#111116', skin: '#7a4b31' },
      { num: 6,  name: 'BRANDT', hair: '#c99b49', skin: '#f2c9a5' },
      { num: 10, name: 'DIAZ',   hair: '#1d1612', skin: '#d49a6e' },
      { num: 11, name: 'VARGA',  hair: '#4a2c18', skin: '#e8b78e' },
    ],
  },
];

// Formation anchors (keeper + diamond 1-2-1), measured from own goal line (0..1).
export const FORMATION = [
  { role: 'GK',  gx: 0.035, gy: 0.50 },
  { role: 'DEF', gx: 0.21,  gy: 0.50 },
  { role: 'MID', gx: 0.43,  gy: 0.22 },
  { role: 'MID', gx: 0.43,  gy: 0.78 },
  { role: 'ST',  gx: 0.64,  gy: 0.50 },
];

// Four selectable CPU difficulty tiers: Easy, Medium, Hard, and Professional.
export const DIFFICULTIES = [
  {
    id: 'easy',
    label: 'EASY',
    color: '#7cff9b',
    speedScale: 0.78,
    keeperScale: 0.72,
    thinkInterval: 0.24,
    tackleCooldownScale: 2.35,
    shotSpread: 78,
    shotPowerScale: 0.84,
    pressDist: 70,
  },
  {
    id: 'medium',
    label: 'MEDIUM',
    color: '#18e4ff',
    speedScale: 0.94,
    keeperScale: 0.92,
    thinkInterval: 0.14,
    tackleCooldownScale: 1.75,
    shotSpread: 48,
    shotPowerScale: 0.96,
    pressDist: 88,
  },
  {
    id: 'hard',
    label: 'HARD',
    color: '#ffd452',
    speedScale: 1.05,
    keeperScale: 1.08,
    thinkInterval: 0.09,
    tackleCooldownScale: 1.35,
    shotSpread: 28,
    shotPowerScale: 1.08,
    pressDist: 105,
  },
  {
    id: 'professional',
    label: 'PROFESSIONAL',
    color: '#ff2e55',
    speedScale: 1.15,
    keeperScale: 1.24,
    thinkInterval: 0.055,
    tackleCooldownScale: 1.05,
    shotSpread: 14,
    shotPowerScale: 1.16,
    pressDist: 122,
  },
];

// Vibrant night-stadium broadcast palette.
export const COLORS = {
  turfA: '#19582a',
  turfB: '#144922',
  turfApron: '#0f381a',
  sky: '#060911',
  stand: '#101622',
  standSeat: '#1c273d',
  line: 'rgba(246,255,250,0.94)',
  lineGlow: 'rgba(190,245,255,0.22)',
  floodCone: 'rgba(195,235,255,0.12)',
  flash: '#ffffff',
};
