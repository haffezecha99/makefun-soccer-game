// Live Tactical Mentality System (Keys 1-3 during match):
// 1: DEFENSIVE (Compact Low Block), 2: BALANCED (Diamond), 3: ATTACKING (High Press).

export const TACTICS = [
  {
    key: '1',
    id: 'defensive',
    name: 'DEFENSIVE',
    subtitle: 'LOW BLOCK · COUNTER',
    color: '#38bdf8',
    lineShift: -95,       // shifts team deeper toward own goal
    wingSpread: 0.78,     // tucks wingers narrower to clog central lanes
    attackPush: 0.62,     // cautious forward support runs
    extraPresser: false,  // single disciplined presser
    staminaDrainMul: 0.88,
  },
  {
    key: '2',
    id: 'balanced',
    name: 'BALANCED',
    subtitle: 'DIAMOND · CONTROL',
    color: '#7cff9b',
    lineShift: 0,
    wingSpread: 1.0,
    attackPush: 1.0,
    extraPresser: false,
    staminaDrainMul: 1.0,
  },
  {
    key: '3',
    id: 'attacking',
    name: 'ATTACKING',
    subtitle: 'HIGH LINE · GEGENPRESS',
    color: '#ffd452',
    lineShift: 95,        // pushes defensive & midfield line high up the pitch
    wingSpread: 1.16,     // stretches play wide and overlaps into the box
    attackPush: 1.42,     // aggressive box-crashing runs
    extraPresser: true,   // activates 2nd AI teammate presser when out of possession
    staminaDrainMul: 1.14,
  },
];

export function getTactic(index) {
  return TACTICS[Math.max(0, Math.min(TACTICS.length - 1, index | 0))];
}
