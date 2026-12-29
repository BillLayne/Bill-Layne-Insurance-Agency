// A competent, imperfect driver. skill 0..1 changes reaction time, look-ahead, noise and habits.
import { makeRng, clamp } from './config.js';
export class Bot {
  constructor(skill = 0.7, seed = 7) { this.s = clamp(skill, 0, 1); this.rng = makeRng(seed); this.t = 0; this.goal = 0; this.aim = 0; this.lag = 0; this.lapse = 0; this.boostT = 0; }
  // where will e be when it reaches the truck, and when
  eta(g, e) { const v = e.vz !== null ? e.vz : g.W * (1 - e.r); return v > 1 ? (-e.z - 2) / v : 9; }
  xAt(g, e, T) {
    if (e.kind === 'deer') return e.ox; if (e.group === 'shot') return e.x + e.vx * Math.max(0, T);
    if (e.kind === 'reckless') return e.state === 1 ? e.to : e.x; if (e.kind === 'debris') return e.state === 1 ? e.ox : e.x + e.vx * Math.max(0, T); return e.x;
  }
  drive(g, dt) {
    const i = g.input, s = this.s; this.t -= dt; i.fire = true;
    // Human limits: a glance takes time, the hand follows late, and attention wanders.
    if (this.lapse > 0) this.lapse -= dt;
    else if (this.t <= 0) {
      this.t = 0.42 - 0.3 * s; this.lag = 0.34 - 0.26 * s; this.think(g);
      if (this.rng() < (1 - s) * 0.26) this.lapse = 0.4 + this.rng() * 1.2 * (1.25 - s);
    }
    this.lag -= dt; if (this.lag <= 0) this.aim = this.goal;
    const d = this.aim - g.px; i.axis = Math.abs(d) < 0.15 ? 0 : clamp(d * 0.9, -1, 1);
  }
  think(g) {
    const s = this.s, look = 0.6 + s * 0.9, i = g.input; let best = 1e9, bx = this.goal, threat = 0;
    const missSome = this.rng() < (1 - s) * 0.3; // moments of not noticing
    for (let x = -5.75; x <= 5.76; x += 0.5) {
      let c = Math.abs(x - g.px) * 0.35 + Math.abs(x) * 0.12;
      for (const e of g.ents) {
        if (e.dead || e.gone || e.z > 5) continue;
        const T = this.eta(g, e);
        if (e.group === 'coin') { if (T < 1.4 && T > 0) c -= Math.max(0, 1.6 - Math.abs(e.x - x)) * 0.7; continue; }
        if (e.group === 'pickup') { if (T < 2 && T > 0) c -= Math.max(0, 2 - Math.abs(e.x - x)) * (3 + s * 3); continue; }
        if (e.group === 'neighbor') { if (T < 1.8 && T > 0) c -= Math.max(0, 2.4 - Math.abs(e.x - x)) * 3; continue; }
        if (e.group === 'lane') { if (!missSome && Math.abs(e.x - x) < e.hx + 1.5) c += 60; continue; }
        if (missSome) continue;
        const danger = g.dangerous(e) || (e.kind === 'hail'); if (!danger || T > look) { if (e.hp > 0 && T < 3 && T > look) c += Math.min(1.5, Math.abs(e.x - x) * 0.2) * s; continue; }
        const ex = this.xAt(g, e, T), w = g.blocks(e) - 0.5 + s * 0.95, d = Math.abs(ex - x);
        if (d < w) { c += 40 * (1.3 - Math.max(0, T) / look) + (w - d) * 5; threat++; }
        else if (s > 0.45 && T < 0.45 && T > -0.2 && (ex - x) * (ex - g.px) < 0) c += 30; // don't drive through it
      }
      const b = g.boss; if (b && b.state !== 'dead') { c += Math.abs(clamp(b.x, -5, 5) - x) * (b.open ? 2.2 : 0.7) * (0.5 + s); if (b.z > -14 && Math.abs(b.x - x) < b.hx + 1.4) c += 50; }
      if (c < best) { best = c; bx = x; }
    }
    this.goal = clamp(bx + (this.rng() - 0.5) * (1 - s) * 4, -5.9, 5.9);
    if (g.claim >= 1 && (best > 25 || (g.boss && g.boss.phase > 0) || this.rng() < 0.02 + s * 0.02)) i.claim = true;
    this.boostT -= 0.2;
    if (g.boostMeter > 0.7 && best < 3 && g.phase === 'run' && this.rng() < 0.12 * s) this.boostT = 0.6 + this.rng();
    i.boost = this.boostT > 0;
  }
}
