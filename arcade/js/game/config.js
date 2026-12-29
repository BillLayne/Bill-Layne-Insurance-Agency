// Every tunable number for the game lives here. Distances are metres, times are seconds.
export const TICK = 1 / 60;

export const ROAD = 7;            // road half width
export const PLAYER = { hx: 0.95, hz: 2.1, limit: 6.0 };
export const SPAWN_Z = 165;       // entities appear this far ahead
export const DESPAWN_Z = 14;

export const STEER = {
  keySpeed: 15.5,                 // top sideways speed on keys / stick
  keyAccel: 11,                   // how fast we reach it (1/s)
  keyBrake: 15,                   // how fast we stop
  dragStiff: 19,                  // touch: how tightly the truck follows the thumb
  dragMax: 30
};

export const BOOST = { mult: 1.5, drain: 0.36, regen: 0.045, nearMiss: 0.2, min: 0.12 };

export const GUN = { rate: 7.5, speed: 135, range: 118, assist: 2.6 };
export const SHIELD_TIME = 11;
export const LIABILITY_TIME = 12;
export const INVULN = 1.1;        // after taking damage
export const COMBO = { step: 8, maxMult: 8, hold: 2.6 };

export const SCORE = {
  coin: 10, nearMiss: 60, kill: { cone: 10, debris: 25, hail: 30, gremlin: 50, cloudling: 100, reckless: 150 },
  block: 200, rescue: 250, pickup: 50, boss: 3000, clear: 1000
};

// Damage before the stage multiplier. cov = the coverage that would have absorbed it.
export const HURT = {
  car: [20, 'collision', 'car'], suv: [22, 'collision', 'car'], semi: [28, 'collision', 'car'], cone: [5, 'collision', null],
  hail: [16, 'comprehensive', 'hail'], debris: [15, 'comprehensive', 'debris'], tree: [24, 'comprehensive', 'tree'],
  deer: [18, 'comprehensive', 'deer'], lightning: [20, 'comprehensive', 'lightning'],
  gremlin: [12, 'comprehensive', 'gremlin'], cloudling: [14, 'comprehensive', 'lightning'],
  zap: [11, 'comprehensive', 'lightning'], iceshard: [11, 'comprehensive', 'hail'],
  reckless: [24, 'umuim', 'reckless'], wheel: [15, 'umuim', 'reckless'],
  golem: [22, 'comprehensive', 'hail'], hitrun: [24, 'umuim', 'reckless'], twister: [22, 'comprehensive', 'debris']
};

export const HP = { cone: 1, debris: 2, hail: 3, gremlin: 2, cloudling: 6, reckless: 13 };

export const STAGES = {
  elkin: { boss: 'golem', length: 3250, v0: 37, v1: 49, bossV: 46, dmg: 1.2, diff0: 0.0, diff1: 0.45, storm0: 0.0, storm1: 0.5, bossHp: 400 },
  valley: { boss: 'hitrun', length: 3750, v0: 44, v1: 55, bossV: 50, dmg: 1.65, diff0: 0.4, diff1: 0.8, storm0: 0.3, storm1: 0.75, bossHp: 470 },
  ridge: { boss: 'twister', length: 4150, v0: 48, v1: 60, bossV: 54, dmg: 1.45, diff0: 0.65, diff1: 1.0, storm0: 0.55, storm1: 1.0, bossHp: 520 }
};
export const STAGE_ORDER = ['elkin', 'valley', 'ridge'];
export const BOSS_KIND = { golem: 'hail_golem', hitrun: 'hitrun', twister: 'twister' };

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export function makeRng(seed) {
  let s = seed >>> 0 || 1;
  const f = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (a, b) => a + (b - a) * f();
  f.int = (n) => Math.floor(f() * n);
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  f.sign = () => (f() < 0.5 ? -1 : 1);
  return f;
}
