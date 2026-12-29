// Boss fights. Each boss is a list of phases; each phase cycles attacks:
//   wind (telegraph, boss glows) -> act (danger) -> rest (weak point open, double damage).
import { BOSS_KIND, clamp, lerp } from './config.js';
import { LANES, COLS } from './patterns.js';

const ROW_REACH = 6.2; // sideways m/s a relaxed player can cover between rows

function gapRow(g, b, arr, dt, fill) {
  const ok = arr.filter((x) => Math.abs(x - b.gap) <= ROW_REACH * dt && Math.abs(x - b.gap) > 0.5);
  b.gap = ok.length ? g.rng.pick(ok) : arr.reduce((p, q) => (Math.abs(q - b.gap) < Math.abs(p - b.gap) ? q : p));
  for (const x of arr) if (Math.abs(x - b.gap) > 0.1) fill(x);
}
const every = (b, sec) => { if (b.next <= 0) { b.next += sec; return true; } return false; };
const near = (arr, x) => arr.reduce((p, q) => (Math.abs(q - x) < Math.abs(p - x) ? q : p));
const beginRows = (g, b, arr) => { b.gap = near(arr, g.px); b.next = 0; };

export const ATTACKS = {
  // --- Hail Golem
  hailRain: {
    wind: 0.8, act: 2.7, rest: 1.3, tip: 'Watch the rings!',
    start(g, b) { beginRows(g, b, COLS); },
    tick(g, b, t) {
      const gap = b.phase === 2 ? 0.78 : 0.92;
      if (t < 2.4 && every(b, gap)) gapRow(g, b, COLS, gap, (x) => g.spawnAhead('hail', x, 78, { land: 26 }));
    }
  },
  shardFan: {
    wind: 0.75, act: 1.9, rest: 1.1,
    start(g, b) { b.next = 0; b.n = 0; },
    tick(g, b, t) {
      if (t < 1.75 && every(b, 0.62)) {
        const odd = b.n++ % 2 === 0, k0 = b.phase === 0 ? 1 : 2;
        g.fan('iceshard', b, g.px, odd ? k0 * 2 + 1 : k0 * 2, 5.0, 33); g.sfx('fire', b.x);
      }
    }
  },
  slam: { // leaps down one half of the road
    wind: 1.15, act: 0.8, rest: 1.9, tip: 'Other side!',
    start(g, b) { b.side = g.px >= 0 ? 1 : -1; g.lane(b.side * 3.6, 3.4, 1.95); },
    windTick(g, b, t, dt) { b.tx = b.side * 3.6; },
    tick(g, b, t, dt) {
      const u = t / 0.8; b.x += (b.side * 3.6 - b.x) * Math.min(1, dt * 14);
      b.z = lerp(b.homeZ, -1, u * u); b.y = Math.sin(u * Math.PI) * 5;
      if (u > 0.96 && !b.hitFx) { b.hitFx = 1; g.shake(1); g.fxAt('hitIce', b.x, 0.5, -2); g.fxAt('dust', b.x, 0.3, -2); g.sfx('explosion', b.x); }
    },
    after(g, b) { b.restZ = -17; }
  },
  // --- The Hit-and-Run
  wheels: {
    wind: 0.7, act: 2.2, rest: 1.1, tip: 'Dodge the wheels!',
    start(g, b) { b.next = 0; b.n = 0; },
    tick(g, b, t) {
      const gap = b.phase === 2 ? 0.42 : 0.55;
      b.tx = g.px * 0.6;
      if (t < 2 && every(b, gap)) {
        const k = b.n++ % 3;
        g.shoot('wheel', b.x + (k - 1) * 1.6, 1, b.z + 3, clamp(g.px + (k === 0 ? 0 : k === 1 ? 3.4 : -3.4), -6, 6), 30); g.sfx('fire', b.x);
      }
    }
  },
  brake: { // lines up with you, then slams the brakes
    wind: 1.35, act: 0.95, rest: 1.8, tip: 'Brake check! Move!',
    start(g, b) { b.side = g.px; b.locked = 0; },
    windTick(g, b, t) { if (t < 0.55) b.side = clamp(g.px, -4.8, 4.8); else if (!b.locked) { b.locked = 1; g.lane(b.side, 2.1, 1.75); g.sfx('warning', b.x); } b.tx = b.side; b.fast = 1; },
    tick(g, b, t, dt) {
      const u = t / 0.95; b.x += (b.side - b.x) * Math.min(1, dt * 14); b.z = lerp(b.homeZ, 1, u * u);
      if (u > 0.9 && !b.hitFx) { b.hitFx = 1; g.shake(0.8); g.fxAt('dust', b.x, 0.3, -2); g.sfx('explosion', b.x); }
    },
    after(g, b) { b.restZ = -16; }
  },
  dump: { // tips junk out of the bed, with a gap
    wind: 0.75, act: 2.5, rest: 1.1,
    start(g, b) { beginRows(g, b, COLS); },
    tick(g, b, t) {
      const gap = b.phase === 2 ? 0.8 : 0.95;
      if (t < 2.3 && every(b, gap)) gapRow(g, b, COLS, gap, (x) => {
        const e = g.spawnAhead(g.rng() < 0.75 ? 'debris' : 'cone', x, -b.z, { r: 0.42, fromX: b.x }); if (e) e.y = 2.5;
      });
    }
  },
  posse: { // friends without insurance either
    wind: 0.6, act: 2.6, rest: 1.0, tip: 'He brought friends!',
    start(g, b) { b.next = 0.05; b.n = 0; },
    tick(g, b, t) { if (b.n < (b.phase === 2 ? 3 : 2) && every(b, 1.0)) { b.n++; g.spawnAhead('reckless', g.rng.pick(LANES), 120, { r: 0.1 }); } }
  },
  // --- Baron Lapse
  bolts: {
    wind: 0.7, act: 2.9, rest: 1.2, tip: 'Watch the rings!',
    start(g, b) { beginRows(g, b, LANES); },
    tick(g, b, t) {
      const gap = b.phase === 2 ? 0.74 : 0.88;
      if (t < 2.6 && every(b, gap)) gapRow(g, b, LANES, gap, (x) => g.spawnAhead('bolt_mark', x, 74, null));
    }
  },
  fling: { // debris sweeps across the road like a clock hand
    wind: 0.7, act: 2.6, rest: 1.1,
    start(g, b) { b.next = 0; b.n = 0; b.side = g.rng.sign(); },
    tick(g, b, t) {
      if (t < 2.4 && every(b, 0.24)) {
        const k = b.n++ % 6; const e = g.spawnAhead('debris', b.side * (5.5 - k * 2.0), -b.z, { r: 0.36, fromX: b.x }); if (e) e.y = 4;
        if (k === 5) b.next += 0.4;
      }
    }
  },
  zaps: {
    wind: 0.7, act: 2.1, rest: 1.1,
    start(g, b) { b.next = 0; b.n = 0; },
    tick(g, b, t) { if (t < 1.95 && every(b, b.phase === 2 ? 0.5 : 0.6)) { const odd = b.n++ % 2 === 0; g.fan('zap', b, g.px, odd ? 5 : 4, 4.9, 37); g.sfx('fire', b.x); } }
  },
  sweep: { // the whole tornado comes down one side
    wind: 1.25, act: 1.0, rest: 2.0, tip: 'Twister! Other side!',
    start(g, b) { b.side = g.px >= 0 ? 1 : -1; g.lane(b.side * 3.7, 3.3, 2.2); },
    windTick(g, b) { b.tx = b.side * 3.7; },
    tick(g, b, t, dt) { const u = t; b.x += (b.side * 3.7 - b.x) * Math.min(1, dt * 12); b.z = lerp(b.homeZ, 0, u * u); if (u > 0.9 && !b.hitFx) { b.hitFx = 1; g.shake(1); g.sfx('thunder', b.x); } },
    after(g, b) { b.restZ = -18; }
  },
  gale: { // wind drags you sideways while trees come down
    wind: 0.8, act: 3.4, rest: 1.2, tip: 'Hold on! Steer into it!',
    start(g, b) { b.next = 0; b.n = 0; b.side = g.rng.sign(); g.wind = b.side * 3.2; g.sfx('thunder', 0); },
    tick(g, b, t) { if (b.n < 2 && every(b, 1.5)) { b.n++; g.spawnAhead('tree', 0, 100, { side: b.n % 2 ? b.side : -b.side, width: 7.6 }); } if (t > 3.2) g.wind = 0; },
    after(g) { g.wind = 0; }
  }
};

export const BOSSES = {
  golem: {
    kind: BOSS_KIND.golem, homeZ: -36, sway: 3.0, cov: 'pu_comprehensive', fx: 'hitIce', aimY: 3,
    phases: [['hailRain', 'shardFan'], ['slam', 'hailRain', 'shardFan'], ['slam', 'shardFan', 'slam', 'hailRain']]
  },
  hitrun: {
    kind: BOSS_KIND.hitrun, homeZ: -33, sway: 3.6, cov: 'pu_umuim', fx: 'hitMetal', aimY: 2,
    phases: [['wheels', 'brake'], ['dump', 'wheels', 'brake', 'posse'], ['brake', 'posse', 'wheels', 'brake', 'dump']]
  },
  twister: {
    kind: BOSS_KIND.twister, homeZ: -40, sway: 2.6, cov: 'pu_comprehensive', fx: 'spark', aimY: 4,
    phases: [['bolts', 'zaps'], ['sweep', 'fling', 'zaps', 'bolts'], ['gale', 'sweep', 'zaps', 'sweep', 'bolts', 'fling']]
  }
};

export class Boss {
  constructor(g, id, hp) {
    const d = BOSSES[id];
    this.id = id; this.def = d; this.kind = d.kind; this.homeZ = d.homeZ; this.max = hp; this.hp = hp;
    this.x = 0; this.y = 0; this.z = -150; this.pvx = 0; this.pvy = 0; this.pvz = -150; this.tx = 0;
    this.phase = 0; this.idx = 0; this.state = 'enter'; this.t = 0; this.life = 0; this.next = 0; this.open = false; this.atk = null;
    this.gap = 0; this.side = 1; this.n = 0; this.hitFx = 0; this.fast = 0; this.restZ = 0; this.pickT = 5; this.pickN = 0; this.charge = -1; this.flashT = 0; this.hitN = 0;
    this.h = g.gfx.spawn(d.kind, {}); const hf = this.h.half || { x: 2.5, y: 3, z: 2 };
    this.hx = clamp(hf.x, 1.9, 3.1); this.hz = clamp(hf.z, 1.4, 3);
  }
  go(s) { this.state = s; this.t = 0; this.next = 0; this.hitFx = 0; this.fast = 0; }
  setCharge(v) { if (v !== this.charge) { this.charge = v; this.h.set('charge', v); } }
  update(g, dt) {
    this.pvx = this.x; this.pvy = this.y; this.pvz = this.z;
    this.t += dt; this.life += dt; this.next -= dt;
    const a = this.atk, d = this.def;
    if (this.state === 'enter') {
      const u = clamp(this.t / 1.5, 0, 1); this.z = lerp(-150, this.homeZ, 1 - (1 - u) * (1 - u) * (1 - u));
      if (this.t > 1.9 && g.phase === 'boss') this.go('idle');
      if (this.t > 1.5) this.x = Math.sin((this.life - 1.5) * 0.75) * 1.5;
      return;
    }
    if (this.state === 'dead') { this.x += Math.sin(this.life * 40) * 0.05; this.setCharge(this.t * 8 % 1); return; }
    // sway toward a target; drift around when nothing better to do
    if (this.state === 'idle' || this.state === 'act') this.tx = Math.sin(this.life * 0.75) * d.sway;
    if (this.state === 'idle') {
      this.open = false; this.setCharge(0); this.z += (this.homeZ - this.z) * Math.min(1, dt * 4); this.y *= 0.9;
      if (this.t > lerp(0.75, 0.4, this.phase / 2)) {
        const list = d.phases[this.phase]; this.name = list[this.idx++ % list.length]; this.atk = ATTACKS[this.name];
        this.go('wind'); this.atk.start(g, this); this.next = 0;
        if (this.atk.tip) g.tip(this.atk.tip); g.sfx('warning', this.x);
      }
    } else if (this.state === 'wind') {
      this.setCharge(clamp(this.t / a.wind, 0, 1));
      if (a.windTick) a.windTick(g, this, this.t, dt);
      if (this.t >= a.wind) { this.go('act'); this.setCharge(1); }
    } else if (this.state === 'act') {
      a.tick(g, this, this.t, dt);
      if (this.t >= a.act) { this.restZ = this.homeZ + 6; if (a.after) a.after(g, this); this.go('rest'); this.open = true; this.setCharge(0); this.h.set('open', 1); }
    } else if (this.state === 'rest') {
      this.z += (this.restZ - this.z) * Math.min(1, dt * 7); this.y *= 0.88; this.tx = this.x * 0.97;
      if (this.t >= a.rest) { this.open = false; this.h.set('open', 0); this.go('idle'); }
    }
    if (this.state !== 'act' || (this.atk !== ATTACKS.slam && this.atk !== ATTACKS.brake && this.atk !== ATTACKS.sweep))
      this.x += (this.tx - this.x) * Math.min(1, dt * (this.fast || this.state === 'wind' ? 6 : 2));
    // coverage deliveries
    this.pickT -= dt;
    if (this.pickT <= 0) {
      this.pickT = 10.5; const k = this.pickN++;
      const kind = k % 3 === 0 ? d.cov : k % 3 === 1 ? 'pu_liability' : g.health < 60 ? 'pu_roadside' : d.cov;
      g.spawnAhead(kind, clamp(this.x + (this.x > 0 ? -4 : 4), -5, 5), 60, { r: 0.5 });
    }
  }
  damage(g, dmg) {
    if (this.state === 'enter' || this.state === 'dead') return 0;
    if (this.open) dmg *= 2;
    this.hp -= dmg; if (this.life > this.flashT) { this.flashT = this.life + (this.open ? 0.4 : 0.6); if (!g.reduce.flash) this.h.flash(); } /* a boss can fill the view: under 3 whole-body flashes a second, none with Reduce flashes */ this.h.set('damage', 1 - Math.max(0, this.hp) / this.max);
    if (this.hp <= 0) { this.hp = 0; this.go('dead'); this.open = false; g.bossDown(); return dmg; }
    const ph = this.hp > this.max * 0.67 ? 0 : this.hp > this.max * 0.34 ? 1 : 2;
    if (ph > this.phase) {
      this.phase = ph; this.idx = 0; this.atk = ATTACKS[this.def.phases[ph][0]]; this.go('idle'); this.t = -1.0; this.y = 0; g.wind = 0; this.open = false; this.h.set('open', 0);
      this.h.set('phase', ph); g.bossPhase(this, ph);
    }
    return dmg;
  }
}
