// Authored wave patterns. Each pattern writes spawn orders by ARRIVAL distance: the
// player's odometer reading when the thing reaches the truck. Movers use a speed ratio r
// (0.35 = drives at 35% of our speed), so arrival spacing holds at any speed, boosting included.
// c.px is the running "safe path": every obstacle row leaves a gap reachable from the last one.
import { SPAWN_Z, clamp, lerp } from './config.js';

export const LANES = [-5.25, -1.75, 1.75, 5.25];
export const COLS = [-5.5, -2.75, 0, 2.75, 5.5];

export class Course {
  constructor(rng) { this.rng = rng; this.queue = []; this.D = 0; this.px = 0; this.diff = 0; this.head = 0; }
  at(d, kind, x, o) {
    const r = o && o.r !== undefined ? o.r : 0;
    this.queue.push({ s: kind === 'hint' ? d : d - SPAWN_Z / (1 - r), d, kind, x, r, o: o || null });
  }
  finish() { this.queue = this.queue.slice(this.head).sort((a, b) => a.s - b.s); this.head = 0; }
  // Lateral metres a relaxed driver covers over a stretch of road.
  reach(len) { return len * lerp(0.115, 0.155, clamp(this.diff, 0, 1)); }
}

const coins = (c, d0, len, x0, x1, step = 9) => {
  const n = Math.max(1, Math.round(len / step));
  for (let i = 0; i <= n; i++) { const t = i / n, s = t * t * (3 - 2 * t); c.at(d0 + len * t, 'policy', lerp(x0, x1, s)); }
};
const traf = (c) => { const v = c.rng(); return v < 0.5 ? 'car' : v < 0.86 ? 'suv' : 'semi'; };
// Loose hazards beside the safe path so quiet stretches still have teeth later on.
const stray = (c, d0, len) => {
  const n = Math.round(c.diff * len / 42);
  for (let i = 0; i < n; i++) {
    const side = c.px > 0 ? -1 : 1, x = clamp(c.px + side * c.rng.range(3.6, 8), -5.6, 5.6);
    if (Math.abs(x - c.px) > 3.3) c.at(d0 + (i + 0.5) * len / n, c.rng() < 0.6 ? 'debris' : 'hail', x);
  }
};
const nearest = (arr, x) => arr.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
function nextGap(c, arr, len) {
  const ok = arr.filter((x) => Math.abs(x - c.px) <= c.reach(len) + 0.3 && Math.abs(x - c.px) > 0.5);
  return ok.length && c.rng() < 0.85 ? c.rng.pick(ok) : nearest(arr, c.px);
}

export const P = {
  // ---- stage 1 teaching beats
  teach(c) {
    c.at(84, 'hint', 0, { hint: 'steer' });
    coins(c, 70, 90, 0, -4, 8); coins(c, 168, 80, -4, 4, 8);
    c.at(200, 'hint', 0, { hint: 'shoot' });
    c.at(300, 'debris', 3.4); c.at(318, 'cone', 0.6); c.at(330, 'debris', 0.2); c.at(352, 'debris', -2.4);
    coins(c, 372, 36, -2, 0, 9);
    c.at(424, 'pu_comprehensive', 0); c.at(318, 'hint', 0, { hint: 'grab' });
    for (const x of [-5.5, -2.75, 0]) c.at(500, 'hail', x);
    for (const x of [0, 2.75, -5.5]) c.at(556, 'hail', x);
    coins(c, 575, 45, 0, 3.5, 9);
    c.px = 1.75; c.D = 650;
  },
  breath(c, len = 130) {
    const to = clamp(c.px + c.rng.range(-4, 4), -4.8, 4.8);
    coins(c, c.D + 25, len - 45, c.px, to); stray(c, c.D + 60, len - 60); c.px = to; c.D += len;
  },
  // Rows of slow traffic. Thread the gaps.
  weave(c, rows = 5) {
    const gap = lerp(56, 43, clamp(c.diff, 0, 1)), r = 0.34;
    c.D += 88;
    for (let i = 0; i < rows; i++) {
      const three = c.rng() < c.diff * 0.8, g = nextGap(c, LANES, three ? 24 : gap); // a full squeeze only ever opens next door
      const others = LANES.filter((x) => x !== g);
      let skip = three ? 9 : others.reduce((a, b) => (Math.abs(b - g) < Math.abs(a - g) ? b : a));
      let long = 0;
      for (const x of others) if (x !== skip) { const k = traf(c); if (k === 'semi') long = 15; c.at(c.D + c.rng.range(-4, 4), k, x, { r }); }
      if (i % 2 === 0) coins(c, c.D - 8, 18, g, g, 9);
      c.px = g; c.D += gap + long; // leave room to get past a semi before the next squeeze
    }
    c.D += 25;
  },
  // Oncoming cars in the left lanes, slow ones on the right.
  oncoming(c, n = 5) {
    c.D += 88;
    const gap = lerp(62, 48, clamp(c.diff, 0, 1));
    for (let i = 0; i < n; i++) {
      const g = nextGap(c, LANES, gap);
      for (const x of LANES) {
        if (x === g) continue;
        if (x < 0 && c.rng() < 0.6) c.at(c.D, c.rng() < 0.7 ? 'car' : 'suv', x, { r: -0.45, face: 1 });
        else if (x > 0 && c.rng() < 0.65) c.at(c.D, c.rng() < 0.6 ? 'car' : 'suv', x, { r: 0.34 });
      }
      coins(c, c.D - 9, 18, g, g, 9);
      c.px = g; c.D += gap;
    }
    c.D += 30;
  },
  // Rows of hail with rings on the road first.
  hail(c, rows = 4) {
    const gap = lerp(62, 48, clamp(c.diff, 0, 1));
    c.D += 30;
    for (let i = 0; i < rows; i++) {
      const g = nextGap(c, COLS, gap);
      const wide = c.rng() > c.diff ? clamp(g + (g > 0 ? -2.75 : 2.75), -5.5, 5.5) : 99;
      for (const x of COLS) if (Math.abs(x - g) > 0.1 && Math.abs(x - wide) > 0.1) c.at(c.D, 'hail', x);
      c.at(c.D, 'policy', g); c.px = g; c.D += gap;
    }
    c.D += 15;
  },
  deer(c, groups = 2) {
    for (let i = 0; i < groups; i++) {
      c.D += 70;
      const dir = c.rng.sign(), n = 1 + (c.rng() < c.diff ? 1 : 0) + (c.diff > 0.7 && c.rng() < 0.5 ? 1 : 0);
      const x0 = clamp(c.px + c.rng.range(-1, 1), -4, 4);
      c.at(c.D - 2, 'warn', 0, { why: 'deer' });
      for (let k = 0; k < n; k++) c.at(c.D + k * 3, 'deer', x0 + dir * -1 * k * 2.3, { dir });
      const g = x0 > 0 ? x0 - 4.4 : x0 + 4.4;
      const safe = dir > 0 ? Math.max(-5.2, x0 - 4.4 - (n - 1) * 2.3) : Math.min(5.2, x0 + 4.4 + (n - 1) * 2.3);
      c.px = Math.abs(safe - x0) > 2.5 ? safe : g;
      c.D += 35;
    }
  },
  // Storm-felled trees drop across part of the road.
  trees(c, n = 3) {
    const gap = lerp(82, 66, clamp(c.diff, 0, 1));
    c.D += 45;
    for (let i = 0; i < n; i++) {
      const open = lerp(6.2, 4.9, clamp(c.diff, 0, 1.1)), side = i === 0 ? c.rng.sign() : -c.side;
      c.side = side;
      c.at(c.D, 'tree', 0, { side, width: 14 - open });
      const g = side * (7 - open / 2) * -1;
      if (Math.abs(g - c.px) > c.reach(gap) + 1.5) c.D += 0;
      coins(c, c.D - 12, 24, g, g, 8); c.px = g; c.D += gap;
    }
    c.D += 10;
  },
  debris(c, n = 9) {
    c.D += 25;
    for (let i = 0; i < n; i++) {
      c.at(c.D, 'debris', c.rng.range(-5.4, 5.4), { drift: c.rng.range(-1, 1) * (1 + c.diff * 2) });
      if (c.rng() < c.diff * 0.6) c.at(c.D + 3, 'debris', c.rng.range(-5.4, 5.4));
      c.D += lerp(30, 21, clamp(c.diff, 0, 1));
    }
    c.D += 20;
  },
  // Road works: a cone funnel that slides sideways.
  cones(c) {
    c.D += 25; let x = clamp(c.px, -3.4, 3.4);
    const to = -Math.sign(x || c.rng.sign()) * 3.2;
    for (let i = 0; i < 9; i++) {
      const g = lerp(x, to, i / 8);
      c.at(c.D, 'cone', g - 3.1); c.at(c.D, 'cone', g + 3.1);
      if (i % 2) c.at(c.D, 'policy', g);
      c.D += 15;
    }
    c.px = to; c.D += 20;
  },
  gremlins(c, n = 6) {
    c.D += 20;
    const shape = c.rng.int(3), base = c.rng.range(-2, 2);
    for (let i = 0; i < n; i++) {
      const o = { r: 0.5, hold: 0, shape, idx: i, n };
      const x = shape === 0 ? base + (i - (n - 1) / 2) * 1.6 : shape === 1 ? base : (i % 2 ? 1 : -1) * 3.2;
      c.at(c.D + (shape === 0 ? Math.abs(i - (n - 1) / 2) * 8 : i * 15), 'gremlin', x, o);
    }
    c.D += shape === 0 ? 75 : n * 15 + 20;
  },
  // Imps harassing you while something else is going on: does not advance the course.
  imps(c, n = 4) { const D = c.D, px = c.px; c.D += 60; P.gremlins(c, n); c.D = D; c.px = px; },
  // Turrets hover ahead and shoot at you.
  clouds(c, n = 2) {
    c.D += 30;
    for (let i = 0; i < n; i++) c.at(c.D + i * 25, 'cloudling', n === 1 ? 0 : lerp(-3.8, 3.8, i / (n - 1)), { r: 0 });
    c.D += 190 + n * 20;
  },
  lightning(c, rows = 4) {
    const gap = lerp(60, 47, clamp(c.diff, 0, 1));
    c.D += 35;
    for (let i = 0; i < rows; i++) {
      const g = nextGap(c, LANES, gap);
      const others = LANES.filter((x) => x !== g);
      const skip = c.rng() < 1 - c.diff ? c.rng.pick(others) : 99;
      for (const x of others) if (x !== skip) c.at(c.D, 'bolt_mark', x);
      c.at(c.D, 'policy', g); c.px = g; c.D += gap;
    }
    c.D += 15;
  },
  reckless(c, n = 2) {
    c.D += 40;
    for (let i = 0; i < n; i++) { c.at(c.D, 'reckless', c.rng.pick(LANES), { r: 0.15 }); c.D += lerp(95, 68, clamp(c.diff, 0, 1)); }
  },
  neighbor(c, side) {
    side = side || (c.px > 0 ? 1 : -1);
    coins(c, c.D + 20, 40, c.px, side * 4.6, 9);
    c.at(c.D + 72, 'neighbor', side * 4.9, { side }); c.px = side * 4.6; stray(c, c.D + 45, 45);
    c.px = side * 4.6; c.D += 95;
  },
  // One pickup on the safe path, so taking it never costs a hit.
  give(c, kind) {
    c.at(c.D + 28, kind, clamp(c.px, -4.8, 4.8)); stray(c, c.D + 5, 45); c.D += 50;
  },
  // Two pickups at once: a choice.
  choice(c, a, b) {
    c.at(c.D + 32, a, -3.2); c.at(c.D + 32, b, 3.2); c.D += 60; c.px = 0;
  }
};

export const SCRIPTS = {
  elkin: [
    ['teach'], ['breath', 60], ['weave', 4], ['neighbor'], ['gremlins', 6], ['give', 'pu_liability'], ['debris', 7],
    ['breath', 100], ['give', 'pu_comprehensive'], ['deer', 2], ['neighbor'], ['weave', 6], ['give', 'pu_roadside'], ['cones'],
    ['choice', 'pu_comprehensive', 'pu_liability'], ['trees', 2], ['gremlins', 7], ['breath', 100],
    ['give', 'pu_umuim'], ['reckless', 2], ['neighbor'], ['give', 'pu_comprehensive'], ['hail', 5], ['give', 'pu_roadside']
  ],
  valley: [
    ['breath', 180], ['give', 'pu_collision'], ['weave', 5], ['gremlins', 7], ['neighbor'], ['give', 'pu_umuim'], ['reckless', 3],
    ['breath', 90], ['give', 'pu_comprehensive'], ['deer', 3], ['clouds', 2], ['give', 'pu_liability'], ['debris', 9], ['neighbor'],
    ['imps', 5], ['give', 'pu_roadside'], ['oncoming', 6], ['cones'], ['choice', 'pu_comprehensive', 'pu_liability'], ['trees', 3],
    ['gremlins', 8], ['hail', 4], ['neighbor'], ['give', 'pu_umuim'], ['reckless', 4], ['give', 'pu_rental'], ['give', 'pu_collision'],
    ['imps', 5], ['weave', 6], ['give', 'pu_roadside']
  ],
  ridge: [
    ['breath', 170], ['give', 'pu_comprehensive'], ['lightning', 4], ['gremlins', 8], ['neighbor'], ['give', 'pu_liability'], ['clouds', 3],
    ['debris', 10], ['give', 'pu_comprehensive'], ['imps', 5], ['trees', 4], ['breath', 80], ['deer', 3],
    ['neighbor'], ['choice', 'pu_umuim', 'pu_liability'], ['imps', 4], ['reckless', 4], ['give', 'pu_collision'], ['weave', 7],
    ['give', 'pu_roadside'], ['imps', 4], ['hail', 6], ['neighbor'], ['clouds', 3], ['give', 'pu_comprehensive'], ['lightning', 6], ['gremlins', 9], ['give', 'pu_roadside']
  ]
};

// Endless pulls from this pool; each entry brings its own useful coverage now and then.
const POOL = [
  ['pu_collision', 'weave', 5], ['pu_collision', 'oncoming', 5], ['pu_comprehensive', 'hail', 5], ['pu_comprehensive', 'deer', 3],
  ['pu_comprehensive', 'trees', 3], ['pu_comprehensive', 'debris', 9], ['pu_liability', 'gremlins', 8], ['pu_liability', 'clouds', 3],
  ['pu_comprehensive', 'lightning', 5], ['pu_umuim', 'reckless', 3]
];

export function buildStage(id, rng, cfg) {
  const c = new Course(rng), script = SCRIPTS[id];
  script.forEach((s, i) => {
    c.diff = lerp(cfg.diff0, cfg.diff1, i / script.length);
    P[s[0]](c, ...s.slice(1));
  });
  c.finish(); c.length = c.D + 60;
  return c;
}

export function buildEndless(rng, loop) {
  const c = new Course(rng), diff = Math.min(1.25, 0.45 + loop * 0.14);
  let last = -1, prev = -1;
  P.breath(c, 170);
  const waves = 9 + Math.min(4, loop);
  for (let i = 0; i < waves; i++) {
    c.diff = diff;
    let k; do k = rng.int(POOL.length); while (k === last || k === prev); prev = last; last = k;
    const w = POOL[k];
    if (rng() < 0.72 - Math.min(0.2, loop * 0.03)) P.give(c, w[0]);
    if (rng() < 0.15 + loop * 0.08 && w[1] !== 'gremlins') P.imps(c, 4);
    P[w[1]](c, w[2]);
    if (i % 3 === 1) P.neighbor(c); else if (i % 3 === 2) P.breath(c, 90);
    if (i === (waves >> 1)) P.give(c, rng() < 0.25 ? 'pu_rental' : 'pu_roadside');
  }
  P.give(c, 'pu_roadside');
  c.finish(); c.length = c.D + 60;
  return c;
}
