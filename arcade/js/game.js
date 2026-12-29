// Storm Shield: Carolina - the rules. Pure logic: no DOM, no three.js import, so the same
// code runs in the browser and in the headless balance simulator (tools/sim-game.mjs).
import { TICK, PLAYER, SPAWN_Z, DESPAWN_Z, STEER, BOOST, GUN, SHIELD_TIME, LIABILITY_TIME, INVULN, COMBO, SCORE, HURT, HP,
  STAGES, STAGE_ORDER, clamp, lerp, makeRng } from './game/config.js';
import { buildStage, buildEndless, LANES } from './game/patterns.js';
import { Boss, BOSSES } from './game/bosses.js';
import { TimeKeeper } from './game/time.js';

const TRAFFIC = { car: 1, suv: 1, semi: 1 };
const SMASHABLE = { cone: 1, debris: 1, hail: 1, gremlin: 1, cloudling: 1 };
const GROUPS = { car: 'traffic', suv: 'traffic', semi: 'traffic', reckless: 'foe', cone: 'foe', debris: 'foe', hail: 'foe', gremlin: 'foe', cloudling: 'foe',
  tree: 'solid', deer: 'deer', bolt_mark: 'mark', policy: 'coin', neighbor: 'neighbor', iceshard: 'shot', zap: 'shot', wheel: 'shot', lane: 'lane' };
const HIT_FX = { hail: 'hitIce', debris: 'hitWood', cone: 'spark', gremlin: 'spark', cloudling: 'spark', reckless: 'hitMetal' };
const FALLBACK = { x: 0.9, y: 0.9, z: 0.9 };
const SHIELDS = { collision: 1, comprehensive: 1, umuim: 1 };
const zero = () => ({ collision: 0, comprehensive: 0, umuim: 0, liability: 0, roadside: 0, rental: 0 });

export class Game {
  // hooks: { boss(), clear(), over(), hint(id) }
  constructor({ gfx, ui, audio, STORY, hooks, makeVec }) {
    Object.assign(this, { gfx, ui, audio, STORY, hooks });
    this.ents = []; this.free = []; this.bolts = []; this.freeBolts = [];
    this.v = makeVec ? makeVec() : { x: 0, y: 0, z: 0 };
    this.input = { axis: 0, dragging: false, dragDx: 0, boost: false, claim: false, fire: true };
    this.hudData = { score: 0, combo: 0, mult: 1, health: 100, claim: 0, boost: 1, progress: 0, lives: 0, boss: null, shield: null, weapon: null };
    this.hudBoss = { name: '', hp: 1 }; this.hudShield = { type: '', t: 0, max: SHIELD_TIME }; this.hudWeapon = { type: 'liability', t: 0, max: LIABILITY_TIME };
    this.gfxState = { speed: 0, distance: 0, playerX: 0, boost: 0, time: 0, paused: false };
    this.godMode = false; this.log = null; this.phase = 'idle'; this.boss = null; this.time = 0; this.px = 0; this.ppx = 0; this.W = 30; this.dist = 0; this.pdist = 0;
    this.scr = { x: 0, y: 0, visible: true }; this.clock = new TimeKeeper(); this.reduce = { shake: false, flash: false }; this.flashN = 0; this.flashAt = -9; this.barkRng = makeRng(99); this.lastBark = {}; this.run = null;
  }

  // ---------------------------------------------------------------- run setup
  begin(mode, stageId, opts = {}) {
    this.clear();
    this.mode = mode; this.stageId = stageId; this.cfg = STAGES[stageId];
    this.seed = opts.seed !== undefined ? opts.seed : (Math.random() * 1e9) | 0; this.rng = makeRng(this.seed);
    const keep = opts.carry; // { score, rental }
    this.score = keep ? keep.score : 0; this.rentals = keep ? keep.rental : 0;
    this.time = 0; this.runTime = keep ? keep.time : 0; this.dist = this.pdist = 0; this.loop = opts.loop || 0;
    this.health = 100; this.claim = keep ? keep.claim : 0.25; this.boostMeter = 1; this.boostE = 0; this.boosting = false;
    this.combo = 0; this.comboT = 0; this.mult = 1; this.maxCombo = 0; this.kills = 0; this.rescues = 0; this.blocked = zero(); this.exposed = zero(); this.hits = 0; this.bySource = {};
    this.shield = null; this.shieldT = 0; this.liabT = 0; this.inv = 0; this.wind = 0; this.fireT = 0; this.muzzleT = 0;
    this.px = this.ppx = this.target = 0; this.vx = 0; this.W = this.cfg.v0; this.clock.reset(); this.tinted = false; this.claimBuf = 0; this.boostBuf = 0; this.skid = 0; this.heat = 0; this.flashAt = -9; this.barkT = 0; this.tipT = 0; this.warnT = 0; this.popT = 0; this.popK = 0; this.nmT = 0; this.blockT = 0; this.hurtSlow = 0; this.boomT = 0; this.lowT = 0;
    this.boss = null; this.bossTime = 0; this.doneT = 0; this.claimSaid = this.claim >= 1; this.retryAtBoss = false; this.thunderT = 6;
    this.course = mode === 'endless' ? buildEndless(this.rng, this.loop) : buildStage(stageId, this.rng, this.cfg);
    this.phase = 'run'; this.scoreAtBoss = 0; this.segStart = 0;
    this.gfx.player.setDamage(0); this.gfx.player.setShield(null, 0); this.gfx.setStorm(this.cfg.storm0); this.gfx.slowmoTint(0);
    this.ui.warning(false);
    if (opts.atBoss) { this.course.queue.length = 0; this.dist = this.pdist = this.course.length; this.px = 0; }
  }
  clear() {
    for (const e of this.ents) this.drop(e);
    this.ents.length = 0;
    for (const b of this.bolts) { this.gfx.release(b.h); b.h = null; this.freeBolts.push(b); }
    this.bolts.length = 0;
    if (this.boss) { this.gfx.release(this.boss.h); this.boss = null; }
  }
  drop(e) {
    if (e.h) this.gfx.release(e.h); if (e.mark) this.gfx.release(e.mark);
    e.h = e.mark = null; this.free.push(e);
  }
  get stats() {
    return { score: Math.round(this.score), stageId: this.stageId, mode: this.mode, time: Math.round(this.runTime), maxCombo: this.maxCombo, rescues: this.rescues, kills: this.kills,
      blocked: { ...this.blocked }, exposed: { ...this.exposed }, distance: Math.round(this.dist), loop: this.loop };
  }

  // ---------------------------------------------------------------- spawning
  spawn(kind, x, z, r, o) {
    if (kind === 'hint') { this.hooks.hint(o.hint); return null; }
    if (kind === 'warn') { this.warnT = 1.6; this.ui.warning(true); this.sfx('warning', 0); this.tip('Deer crossing!'); return null; }
    const e = this.free.pop() || {};
    e.kind = kind; e.group = GROUPS[kind] || 'pickup'; e.x = e.ox = e.lx = x; e.z = e.lz = z; e.r = r; e.t = 0; e.dead = false; e.passed = false; e.hold = 0; e.fireT = 0.9; e.vz = null; e.vx = 0; e.spin = 0; e.state = 0; e.mark = null;
    e.o = o; e.hp = HP[kind] || 0; e.maxHp = e.hp; e.h = null; e.hy = 0.9; e.gone = 0; e.dead = false; e.y = 0; e.mag = 0; e.rx = this.rng() * 6; e.vy = 0;
    const gk = kind === 'bolt_mark' || kind === 'lane' ? 'lightning_mark' : kind;
    const wid = kind === 'tree' ? o.width : 0;
    e.h = this.gfx.spawn(gk, kind === 'tree' ? { width: wid, side: o.side } : kind === 'neighbor' ? { side: o.side } : kind === 'lane' ? { radius: o.w } : undefined);
    const hf = e.h.half || FALLBACK;
    e.hx = hf.x; e.hy = hf.y; e.hz = hf.z;
    switch (kind) {
      case 'tree': e.hx = wid / 2; e.hz = 0.8; e.edge = -o.side * 0 + o.side * 7.3; e.x = e.ox = o.side * (7 - wid / 2); break;
      case 'hail': e.mark = this.gfx.spawn('lightning_mark'); e.land = o && o.land || 46; e.y = 40; e.hx = Math.min(e.hx, 1.15); break;
      case 'debris': e.hx = Math.min(e.hx, 1.1); e.y = 1.1; e.hx = Math.max(0.8, e.hx); e.vx = o && o.drift || 0; if (o && o.fromX !== undefined) { e.state = 1; e.lx = e.x = o.fromX; } break;
      case 'cone': if (o && o.fromX !== undefined) { e.state = 1; e.lx = e.x = o.fromX; } break;
      case 'bolt_mark': e.hx = 1.25; e.hz = 0.6; break;
      case 'lane': e.hx = o.w; e.hz = 0; e.vz = 0; e.life = o.life; break;
      case 'deer': e.hx = 0.9; e.hz = 0.9; break;
      case 'gremlin': e.y = 3; break;
      case 'cloudling': e.y = 5; break;
      case 'neighbor': e.hx = 2.4; e.hz = 2; break;
      case 'policy': e.hx = 1.0; e.y = 1.1; break;
      default: if (e.group === 'pickup') { e.hx = 1.5; e.y = 1.4; }
    }
    e.py = e.y;
    this.place(e);
    this.ents.push(e);
    return e;
  }
  spawnAhead(kind, x, dz, o) { return this.spawn(kind, x, -dz, o && o.r || 0, o); }
  lane(x, w, life) { return this.spawn('lane', x, -4, 0, { w, life }); }
  shoot(kind, x, y, z, tx, speed) {
    const e = this.spawn(kind, x, z, 0, null); const T = -z / speed;
    e.vz = speed; e.vx = (tx - x) / T; e.y = e.py = y; e.vy = (1 - y) / T; e.hx = kind === 'wheel' ? 0.75 : 0.42; e.hz = 0.6; return e;
  }
  fan(kind, b, aim, n, gap, speed) { for (let i = 0; i < n; i++) { const tx = aim + (i - (n - 1) / 2) * gap; if (Math.abs(tx) < 9) this.shoot(kind, b.x, 2.5, b.z + 2, tx, speed); } }

  // ---------------------------------------------------------------- helpers
  sfx(name, x = 0, vol) { this.audio.sfx(name, vol === undefined ? { pan: clamp(x / 8, -1, 1) } : { pan: clamp(x / 8, -1, 1), vol }); }
  fxAt(name, x, y, z, opts) { const v = this.v; v.x = x; v.y = y; v.z = z; this.gfx.fx(name, v, opts); }
  popup(text, x, y, z, kind) { const v = this.v; v.x = x; v.y = y; v.z = z; const s = this.gfx.toScreen(v, this.scr); if (s && s.visible !== false) this.ui.popup(text, s.x, s.y, kind); }
  say(list, key, pri = 0, who) {
    if (!list || !list.length || (this.barkT > 0 && pri < 2) || (this.barkT > (this.boss ? 0.5 : 1.4) && pri < 3)) return;
    let i = Math.floor(this.barkRng() * list.length); if (i === this.lastBark[key]) i = (i + 1) % list.length; this.lastBark[key] = i;
    this.ui.bark(list[i], who); this.barkT = this.boss ? 4.5 : 2.4;
  }
  tip(text) { if (this.tipT > 0) return; this.tipT = 1.2; this.ui.banner(text, '', 'tip'); }
  slow(scale, sec, tint = 0) { this.clock.slow(scale, sec); if (tint) { this.tinted = true; this.gfx.slowmoTint(tint); } }
  shake(a) { this.gfx.shake(this.reduce.shake && !this.gfx.setReduce ? a * 0.2 : a); }
  // Screen flashes: never more than 3 a second, and barely there with "Reduce flashes" on.
  flash(color, amt) {
    if (this.clock.now - this.flashAt < 0.34) return; this.flashAt = this.clock.now;
    if (color === 'hurt') { if (this.gfx.hurt) this.gfx.hurt(1); } else if (!this.reduce.flash) this.gfx.flashScreen(color, amt);
  }
  addScore(n, m = true) { const v = Math.round(n * (m ? this.mult : 1)); this.score += v; return v; }
  addCombo(n) {
    this.combo += n; this.comboT = COMBO.hold; if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    const m = Math.min(COMBO.maxMult, 1 + Math.floor(this.combo / COMBO.step));
    if (m > this.mult) { this.mult = m; this.sfx('combo'); if (m >= 4) this.say(this.STORY.barks.combo, 'combo'); }
  }
  addClaim(n) { this.claim = Math.min(1, this.claim + n); if (this.claim >= 1 && !this.claimSaid) { this.claimSaid = true; this.sfx('powerup'); this.say(this.STORY.barks.claimReady, 'cr', 1); } }

  // ---------------------------------------------------------------- fixed tick
  // rdt is real seconds; slow-mo and hitstop scale it here.
  update(rdt = TICK) {
    const dt = rdt * this.clock.step(rdt); this.simScale = this.clock.scale;
    if (this.tinted && !this.clock.slowed) { this.tinted = false; this.gfx.slowmoTint(0); }
    this.time += dt; this.barkT -= rdt; this.tipT -= rdt; this.popT -= rdt; if (this.inv > 0) this.inv -= dt;
    if (this.warnT > 0) { this.warnT -= dt; if (this.warnT <= 0) this.ui.warning(false); }
    if (this.phase === 'idle') { this.pdist = this.dist; this.dist += this.W * dt; this.ppx = this.px; return; }
    if (this.phase !== 'dead' && this.phase !== 'cut' && this.phase !== 'won') this.runTime += dt;
    this.move(dt);
    this.spawnDue();
    this.fire(dt);
    this.updateBolts(dt);
    if (this.boss) this.updateBoss(dt);
    this.updateEnts(dt);
    this.timers(dt);
    if (this.log) this.log(this);
    if (this.phase === 'run' && this.dist >= this.course.length) this.toBoss();
  }

  move(dt) {
    const inp = this.input; this.ppx = this.px;
    const live = this.phase === 'run' || this.phase === 'boss';
    if (!live) { inp.dragDx = 0; const tx = this.phase === 'dead' ? this.px : 0; this.vx += ((tx - this.px) * 3 - this.vx) * Math.min(1, dt * 6); this.px += this.vx * dt; this.target = this.px; }
    else {
      if (inp.dragDx) { this.target = clamp(this.target + inp.dragDx, -PLAYER.limit, PLAYER.limit); inp.dragDx = 0; }
      if (Math.abs(inp.axis) > 0.05) {
        const want = inp.axis * STEER.keySpeed, k = want * this.vx < 0 ? STEER.keyBrake * 1.4 : STEER.keyAccel;
        this.vx += (want - this.vx) * (1 - Math.exp(-k * dt)); this.keyed = true;
      } else if (this.keyed && !inp.dragging) { this.vx *= Math.exp(-STEER.keyBrake * dt); if (Math.abs(this.vx) < 0.2) { this.keyed = false; } this.target = this.px; }
      else { this.keyed = false; const want = clamp((this.target - this.px) * STEER.dragStiff, -STEER.dragMax, STEER.dragMax); this.vx += (want - this.vx) * (1 - Math.exp(-26 * dt)); }
      this.px += (this.vx + this.wind) * dt; if (this.wind) this.target = clamp(this.target + this.wind * dt, -PLAYER.limit, PLAYER.limit);
      if (this.px > PLAYER.limit) { this.px = PLAYER.limit; this.vx = Math.min(0, this.vx); } else if (this.px < -PLAYER.limit) { this.px = -PLAYER.limit; this.vx = Math.max(0, this.vx); }
      if (this.keyed) this.target = this.px;
    }
    // boost
    if (inp.boost && !this.boostWas) this.boostBuf = 0.22; else this.boostBuf -= dt; this.boostWas = inp.boost; // a quick tap still gives a real burst
    const want = (inp.boost || this.boostBuf > 0) && live && (this.boosting ? this.boostMeter > 0 : this.boostMeter > BOOST.min);
    if (want && !this.boosting) { this.sfx('boost'); this.shake(0.15); }
    this.boosting = !!want;
    this.boostMeter = clamp(this.boostMeter + (want ? -BOOST.drain : BOOST.regen) * dt, 0, 1);
    this.boostE += ((want ? 1 : 0) - this.boostE) * (1 - Math.exp(-7 * dt));
    const slip = live ? clamp((Math.abs(this.vx) - 10) / 8, 0, 1) : 0; this.skid += (slip - this.skid) * (1 - Math.exp(-(slip > this.skid ? 16 : 7) * dt));
    // road speed
    const c = this.cfg, prog = clamp((this.dist - this.segStart) / (this.course.length - this.segStart), 0, 1);
    let v = this.phase === 'run' ? lerp(c.v0, c.v1, prog) : this.phase === 'dead' ? 6 : c.bossV;
    if (this.mode === 'endless') v = Math.min(74, v * (1 + this.loop * 0.035));
    v *= 1 + (BOOST.mult - 1) * this.boostE;
    if (this.hurtSlow > 0) { this.hurtSlow -= dt; v *= 0.82; }
    this.W += (v - this.W) * (1 - Math.exp(-(this.phase === 'dead' ? 3 : 4) * dt));
    this.pdist = this.dist; this.dist += this.W * dt;
    if (live) this.score += this.W * dt * 0.8 * (this.boosting ? 2 : 1);
  }

  spawnDue() {
    const q = this.course.queue, c = this.course;
    if (this.phase !== 'run') return;
    while (c.head < q.length && q[c.head].s <= this.dist) {
      const s = q[c.head++], z = -(s.d - this.dist) * (1 - s.r);
      if (z < -2 || s.kind === 'hint') this.spawn(s.kind, s.x, z, s.r, s.o);
    }
  }

  // ---------------------------------------------------------------- player guns
  hostile(e) { return e.hp > 0 && !e.dead && e.gone === 0 && !(e.kind === 'hail' && e.y > 6); }
  fire(dt) {
    this.fireT -= dt;
    if (!(this.phase === 'run' || this.phase === 'boss') || !this.input.fire || this.fireT > 0) return;
    this.fireT = 1 / GUN.rate; const px = this.px;
    // light aim assist: bend toward the closest thing roughly in front
    let best = null, bs = 1e9;
    for (const e of this.ents) {
      if (!this.hostile(e) || e.z > -5 || e.z < -GUN.range + 10) continue;
      const dx = Math.abs(e.x - px); if (dx > GUN.assist + e.hx * 0.5) continue;
      const s = -e.z + dx * 14; if (s < bs) { bs = s; best = e; }
    }
    const b = this.boss; let tx = px, ty = 1.2, tz = -60;
    if (best) { const T = -best.z / (GUN.speed + this.W); tx = best.x + (best.ax || 0) * T; ty = Math.max(0.8, best.y); tz = best.z; }
    else if (b && b.state !== 'dead' && Math.abs(b.x - px) < b.hx + 1.6) { tx = b.x + clamp(px - b.x, -b.hx * 0.6, b.hx * 0.6); ty = b.def.aimY; tz = b.z; }
    const k = Math.min(1, 1), T = Math.max(0.05, -(tz + 3) / GUN.speed);
    this.bolt(px, clamp((tx - px) / T, -30, 30) * k, (ty - 1.2) / T, 1);
    if (this.liabT > 0) { this.bolt(px - 0.5, clamp((tx - px) / T, -30, 30) * 0.5 - 7, (ty - 1.2) / T, 0.6); this.bolt(px + 0.5, clamp((tx - px) / T, -30, 30) * 0.5 + 7, (ty - 1.2) / T, 0.6); }
    this.gfx.fx('muzzle', this.gfx.player.muzzle || this.v); this.sfx('fire', px, 0.35);
  }
  bolt(x, vx, vy, dmg) {
    const b = this.freeBolts.pop() || {}; b.x = b.lx = x; b.y = b.py = 1.2; b.z = b.lz = -3; b.vx = vx; b.vy = vy; b.dmg = dmg; b.t = 0; b.h = this.gfx.spawn('bolt'); this.bolts.push(b);
    b.h.obj.position.set(x, 1.2, -3); b.h.obj.rotation.set(0, Math.atan2(-vx, GUN.speed), 0);
  }
  updateBolts(dt) {
    const bs = this.bolts, boss = this.boss;
    for (let i = bs.length - 1; i >= 0; i--) {
      const b = bs[i]; b.lx = b.x; b.lz = b.z; b.py = b.y; b.x += b.vx * dt; b.z -= GUN.speed * dt; b.y = Math.max(0.5, b.y + b.vy * dt);
      let hit = b.z < -GUN.range;
      if (!hit) for (const e of this.ents) {
        if (e.hp <= 0 || !this.hostile(e)) continue;
        if (e.z + e.hz + 0.6 < b.z || e.lz - e.hz - 0.6 > b.lz) continue;       // swept in z
        if (Math.abs(e.x - b.x) > e.hx + 0.55) continue;
        hit = true; this.hitFoe(e, b.dmg, b); break;
      }
      if (!hit && boss && boss.state !== 'dead' && b.z <= boss.z + boss.hz && b.lz >= boss.z - boss.hz && Math.abs(b.x - boss.x) < boss.hx + 0.5) {
        hit = true; const d = boss.damage(this, b.dmg);
        if (d) {
          this.fxAt(boss.hitN++ % 6 === 0 ? boss.def.fx : 'spark', b.x, b.y, boss.z + boss.hz); this.addClaim(0.0034); this.comboT = Math.max(this.comboT, 1.2);
          this.addScore(boss.open ? 4 : 2); this.sfx('hit', b.x, boss.open ? 0.7 : 0.35);
          if (boss.open && this.popT <= 0) { this.popT = 1.4; this.popup('WEAK POINT', b.x, b.y + 1, boss.z, 'crit'); }
        }
      }
      if (hit) { this.gfx.release(b.h); b.h = null; bs[i] = bs[bs.length - 1]; bs.pop(); this.freeBolts.push(b); }
    }
  }
  hitFoe(e, dmg, b) {
    e.hp -= dmg; e.h.flash();
    if (e.hp <= 0) this.kill(e, 'gun'); else { this.fxAt(HIT_FX[e.kind] || 'spark', b.x, b.y, e.z + e.hz); this.sfx('hit', e.x, 0.4); }
  }
  kill(e, how) {
    e.dead = true; this.kills++; this.addCombo(1);
    const base = SCORE.kill[e.kind] || 50, pts = this.addScore(how === 'ram' ? base * 1.5 : base);
    this.addClaim(e.kind === 'reckless' ? 0.12 : e.kind === 'cloudling' ? 0.09 : e.kind === 'cone' ? 0.01 : 0.035);
    if (HIT_FX[e.kind]) this.fxAt(HIT_FX[e.kind], e.x, Math.max(1, e.y), e.z);
    if (e.kind !== 'cone') { this.fxAt('explosion', e.x, Math.max(1, e.y), e.z); this.sfx('explosion', e.x, clamp(1 + e.z / 160, 0.3, 1)); this.shake(e.kind === 'reckless' ? 0.45 : 0.12); }
    if (e.kind === 'reckless' || e.kind === 'cloudling') this.clock.stop('medium');
    if (base >= 100 || (base >= 25 && e.z > -75 && this.time > this.popK)) { this.popK = this.time + 0.16; this.popup('+' + pts, e.x, Math.max(1, e.y) + 1, e.z, e.kind === 'reckless' ? 'crit' : 'score'); }
  }

  claimBlast() {
    if (this.claim < 1 || !(this.phase === 'run' || this.phase === 'boss')) return false;
    this.claim = 0; this.claimSaid = false; this.inv = Math.max(this.inv, 1.2);
    this.fxAt('claimBlast', this.px, 1, 0); this.flash('#ffd966', 0.55); this.shake(1.2); this.sfx('claimBlast'); if (this.audio.duck) this.audio.duck(0.6, 0.8);
    this.clock.stop('large'); this.slow(0.28, 0.65, 1); this.ui.banner('CLAIM BLAST', '', 'blast');
    let n = 0;
    for (const e of this.ents) {
      if (e.dead || e.gone) continue;
      if (e.hp > 0) { this.kill(e, 'blast'); n++; }
      else if (e.group === 'shot' || e.group === 'mark') { e.dead = true; this.fxAt('spark', e.x, 1.2, e.z); this.addScore(10); }
      else if (e.group === 'solid') { e.dead = true; this.fxAt('hitWood', e.x, 1.2, e.z); this.addScore(40); }
      else if (e.group === 'traffic') { e.gone = 1; e.vx = e.x >= this.px ? 9 : -9; }  // neighbours are gently pushed clear, never hurt
    }
    const b = this.boss; if (b) { const d = b.damage(this, b.max * 0.11 / (b.open ? 2 : 1)); if (d) { this.popup('CLAIM FILED!', b.x, 5, b.z, 'crit'); this.addScore(300); } }
    if (n > 3) this.popup(n + ' CLEARED', this.px, 4, -8, 'combo');
    return true;
  }

  // ---------------------------------------------------------------- damage
  hurt(kind, e) {
    const [dmg0, cov, bark] = HURT[kind];
    if (this.phase !== 'run' && this.phase !== 'boss') return 'none';
    if (this.shield === cov && this.shieldT > 0) {
      if (this.blockT > this.time) return 'block'; this.blockT = this.time + 0.35;
      this.blocked[cov]++; const p = this.addScore(SCORE.block); this.addCombo(2); this.addClaim(0.1);
      this.fxAt('shieldHit', this.px, 1.2, -2); this.sfx('shield', this.px); this.shake(0.35); this.clock.stop('medium');
      this.popup('BLOCKED +' + p, this.px, 3, -2, 'good'); this.say(this.STORY.barks.block[cov], 'b' + cov, 2);
      return 'block';
    }
    if (this.inv > 0) return 'none';
    this.exposed[cov]++; this.hits++; this.bySource[kind] = (this.bySource[kind] || 0) + 1;
    this.inv = INVULN; this.hurtSlow = 0.5; this.combo = Math.floor(this.combo / 2); this.mult = Math.min(COMBO.maxMult, 1 + Math.floor(this.combo / COMBO.step));
    const scale = this.cfg.dmg * (this.mode === 'endless' ? 1 + this.loop * 0.06 : 1);
    if (!this.godMode) this.health -= dmg0 * scale;
    this.sfx('hurt', this.px); this.shake(0.85); this.flash('hurt'); this.clock.stop(dmg0 >= 20 ? 'large' : 'medium');
    this.fxAt('hitMetal', (this.px + e.x) / 2, 1.2, -2);
    this.popup('-' + Math.round(dmg0 * scale), this.px, 3, -2, 'bad');
    if (bark) this.say(this.STORY.barks.hit[bark], 'h' + bark, 2);
    if (this.health <= 0) this.wreck(); else if (this.health < 32 && this.time > this.lowT) { this.lowT = this.time + 9; this.barkT = Math.min(this.barkT, 0); this.say(this.STORY.barks.lowHealth, 'low', 2); }
    this.gfx.player.setDamage(1 - clamp(this.health / 100, 0, 1));
    return 'hit';
  }
  wreck() {
    this.fxAt('explosion', this.px, 1, 0);
    if (this.rentals > 0) {
      this.rentals--; this.blocked.rental++; this.health = 70; this.inv = 2.8; this.sfx('powerup'); this.fxAt('heal', this.px, 1, 0);
      this.gfx.player.setDamage(0.3); this.ui.banner('RENTAL TRUCK', 'Back in it', 'good'); this.barkT = 0; this.say(this.STORY.barks.extraLife, 'xl', 3); this.slow(0.35, 0.5);
      for (const e of this.ents) if (e.z > -45 && (e.hp > 0 || e.group === 'shot' || e.group === 'mark')) e.dead = true;
      return;
    }
    this.health = 0; this.phase = 'dead'; this.doneT = 1.5; this.boosting = false; this.fxAt('bigExplosion', this.px, 1, 0); this.sfx('bigExplosion'); this.clock.stop('large'); this.slow(0.3, 0.9, 0.6); this.shake(1.4); this.wind = 0; this.ui.warning(false);
  }
  collect(e) {
    e.dead = true; const kind = e.kind;
    if (kind === 'policy') { this.addScore(SCORE.coin); this.boostMeter = Math.min(1, this.boostMeter + 0.012); this.addClaim(0.004); this.comboT = Math.max(this.comboT, 1.6); this.fxAt('pickup', e.x, 1.2, e.z, { color: '#ffd966', small: true }); this.sfx('pickup', e.x, 0.5); return; }
    const key = kind.slice(3), cov = this.STORY.coverages[key];
    this.addScore(SCORE.pickup); this.addCombo(2); this.fxAt('pickup', e.x, 1.4, e.z, { color: cov && cov.color }); this.sfx('powerup', e.x); this.ui.toast(key);
    if (SHIELDS[key]) { this.shield = key; this.shieldT = SHIELD_TIME; }
    else if (key === 'liability') { this.liabT = LIABILITY_TIME; this.blocked.liability++; }
    else if (key === 'roadside') { this.health = Math.min(100, this.health + 40); this.blocked.roadside++; this.gfx.player.setDamage(1 - this.health / 100); this.fxAt('heal', this.px, 1, 0); }
    else if (key === 'rental') { if (this.rentals >= 1) this.addScore(500); this.rentals = 1; }
    this.say(this.STORY.barks.pickup[key], 'p' + key, 1);
  }

  // ---------------------------------------------------------------- everything on the road
  // Player x-range blocked by e right now, for collisions, the bot and the fairness checker.
  blocks(e) { return e.hx * (e.group === 'traffic' ? 0.92 : 0.86) + PLAYER.hx; }
  dangerous(e) {
    if (e.dead || e.gone) return false;
    switch (e.group) { case 'coin': case 'pickup': case 'neighbor': case 'lane': return false; case 'mark': return e.state === 0; }
    return !(e.kind === 'hail' && e.y > 2.6) && !(e.kind === 'cloudling');
  }
  updateEnts(dt) {
    const es = this.ents, W = this.W, px = this.px;
    for (let i = es.length - 1; i >= 0; i--) {
      const e = es[i];
      if (!e.dead) this.step(e, dt, W);
      if (!e.dead) {
        // swept: the span covered this tick against the truck's box
        const front = e.z + e.hz, back = e.lz - e.hz, over = front > -PLAYER.hz && back < PLAYER.hz;
        const dx = Math.abs(e.x - px);
        if (over) {
          if (this.phase === 'over' || this.phase === 'dead') { /* wrecked: nothing more to collect or hit */ }
          else if (e.group === 'coin' || e.group === 'pickup') { if (dx < e.hx + 1.25) this.collect(e); }
          else if (e.group === 'neighbor') { if (!e.passed && dx < e.hx + 0.6) this.rescue(e); }
          else if (e.group === 'mark') { if (e.state === 0 && e.z > -1.2) this.strike(e, dx); }
          else if (this.dangerous(e) && dx < this.blocks(e)) this.crash(e);
          else if (e.group !== 'shot') e.close = Math.min(e.close === undefined ? 99 : e.close, dx - this.blocks(e));
        } else if (e.z - e.hz > PLAYER.hz && !e.passed) {
          e.passed = true;
          if ((e.group === 'traffic' || e.kind === 'reckless' || e.group === 'deer' || e.group === 'solid') && !e.gone && e.close < 1.15) this.nearMiss(e);
        }
      }
      if (e.dead || e.z > DESPAWN_Z + e.hz || e.y > 45 || (e.life !== undefined && e.kind === 'lane' && e.t > e.life)) { e.close = undefined; e.ax = 0; this.drop(e); es[i] = es[es.length - 1]; es.pop(); }
    }
  }
  step(e, dt, W) {
    e.lx = e.x; e.lz = e.z; e.py = e.y; e.t += dt;
    if (e.vz !== null) { e.z += e.vz * dt; if (e.group === 'shot') { e.x += e.vx * dt; e.y += e.vy * dt; } }
    else if (e.hold > 0) e.hold -= dt;
    else e.z += W * (1 - e.r) * dt;
    if (e.gone) { e.x += e.vx * dt; e.spin += dt * 2; return; }
    switch (e.kind) {
      case 'hail': {
        const fall = (-e.land - e.z) / Math.max(20, W); // seconds until landing
        if (fall > 0) { e.y = 1 + Math.min(1, fall / 0.55) * 34; e.h.obj.visible = fall < 0.56; }
        else if (e.state === 0) { e.state = 1; e.y = 1; e.h.obj.visible = true; this.fxAt('hitIce', e.x, 0.6, e.z); this.fxAt('dust', e.x, 0.2, e.z); this.sfx('hit', e.x, 0.6); this.shake(0.12); if (e.mark) { this.gfx.release(e.mark); e.mark = null; } }
        if (e.mark) e.mark.set('charge', clamp(1.15 - fall / 2, 0, 1));
        break;
      }
      case 'debris': case 'cone': {
        if (e.state === 1) { const u = Math.min(1, e.t / 0.42); e.x = lerp(e.o.fromX, e.ox, u); e.y = (e.kind === 'debris' ? 1.1 : 0) + Math.sin(u * Math.PI) * 3; if (u >= 1) e.state = 2; }
        else if (e.kind === 'debris') { e.x += e.vx * dt; if (Math.abs(e.x) > 5.9) e.vx = -e.vx; e.y = 1.0 + Math.abs(Math.sin(e.t * 3.2 + e.rx)) * 0.8; }
        break;
      }
      case 'deer': { const u = Math.max(e.z, -82); e.x = e.ox + e.o.dir * u * 0.15; if (e.z > -82 && e.state === 0) { e.state = 1; e.h.set('run', 1); } break; }
      case 'tree': { // stands at the roadside, wobbles, comes down
        const u = clamp((e.z + 128) / 58, 0, 1); e.fall = u * u * u; if (u >= 1 && e.state === 0) { e.state = 1; this.shake(0.3); this.sfx('hit', e.x, 0.9); this.fxAt('dust', e.x, 0.4, e.z); } break;
      }
      case 'reckless': {
        if (e.state === 0) { e.x = e.ox + Math.sin(e.t * 5) * 0.5; if (e.z > -96) { e.state = 1; e.again = 0; e.h.set('swerve', 1); this.sfx('warning', e.x, 0.6); e.from = e.x; e.to = LANES.reduce((a, b) => (Math.abs(b - this.px) < Math.abs(a - this.px) ? b : a)); if (Math.abs(e.to - e.x) < 1) e.to = e.x > 0 ? e.x - 3.5 : e.x + 3.5; } }
        else if (e.state === 1) {
          const z0 = e.again ? -52 : -78, len = e.again ? 28 : 34, u = clamp((e.z - z0) / len, 0, 1); e.x = lerp(e.from, e.to, u * u * (3 - 2 * u));
          if (u >= 1) { e.state = 2; e.h.set('swerve', 0); }
        } else if (e.state === 2 && !e.again && this.cfg.diff1 > 0.7 && e.rx > 3) { // some change their mind
          e.again = 1; e.state = 1; e.h.set('swerve', 1); e.from = e.x; e.to = Math.abs(this.px - e.x) > 1.8 ? e.x + Math.sign(this.px - e.x) * 3.5 : e.x;
        }
        e.ax = (e.x - e.lx) / dt; break;
      }
      case 'gremlin': {
        const o = e.o, p = e.t * 1.5;
        if (o.shape === 0) e.x = e.ox + Math.sin(p) * 2.6; else if (o.shape === 1) e.x = e.ox + Math.sin(e.z * 0.055) * 3.4; else e.x = Math.cos(p + o.idx * 0) * e.ox * 1.4;
        if (e.z > -46 && e.z < -10) e.ox += clamp(this.px - e.x, -1, 1) * 3.4 * dt; // they lean in at you
        e.x = clamp(e.x, -6, 6); const low = clamp((e.z + 42) / 26, 0, 1); e.y = lerp(3.2 + Math.sin(e.t * 4 + o.idx) * 0.5, 1.3, low); e.ax = (e.x - e.lx) / dt;
        if (this.cfg.diff1 > 0.6 && e.state === 0 && e.z > -72 && o.idx % 2 === 1) { e.state = 1; this.shoot('iceshard', e.x, e.y, e.z, clamp(this.px, -5, 5), 46); }
        break;
      }
      case 'cloudling': {
        if (e.state === 0 && e.z >= -44) { e.state = 1; e.t = 0; e.hold = 99; }
        if (e.state === 1) {
          e.x = clamp(e.ox + Math.sin(e.t * 0.9 + e.rx) * 1.8, -6, 6); e.y = 4.6 + Math.sin(e.t * 2) * 0.4; e.fireT -= dt; e.ax = (e.x - e.lx) / dt;
          e.h.set('charge', clamp(1 - e.fireT / 0.6, 0, 1));
          if (e.fireT <= 0) { e.fireT = lerp(1.9, 1.35, this.cfg.diff1); this.shoot('zap', e.x, e.y - 1, e.z + 1, clamp(this.px, -5.5, 5.5), 42); this.sfx('fire', e.x, 0.4); }
          if (e.t > 4.5) { e.state = 2; e.vz = 0; e.hold = 0; e.hp = 0; }
        } else if (e.state === 2) e.y += 14 * dt;
        break;
      }
      case 'bolt_mark': e.h.set('charge', clamp(1 + (e.z + 1.2) / 75, 0, 1)); break;
      case 'lane': e.h.set('charge', clamp(e.t / e.life, 0, 1)); break;
      case 'wheel': e.y = 0.9 + Math.abs(Math.sin(e.t * 7)) * 0.9; break;
      default:
        if ((e.group === 'coin' || e.group === 'pickup') && e.z > -15 && e.z < 3) { // magnet
          const dx = this.px - e.x, reach = e.group === 'pickup' ? 3.4 : 2.7; if (Math.abs(dx) < reach) e.x += dx * Math.min(1, dt * 11);
        }
    }
  }
  strike(e, dx) {
    e.state = 1; e.dead = true; this.fxAt('lightning', e.x, 0, e.z); this.sfx('thunder', e.x, 0.6); this.shake(0.25);
    if (dx < e.hx + 0.65) this.hurt('lightning', e);
  }
  crash(e) {
    const kind = e.kind;
    if (this.boosting && SMASHABLE[kind]) { this.kill(e, 'ram'); this.shake(0.3); this.clock.stop('medium'); this.popup('SMASH!', e.x, 2.5, -2, 'combo'); return; }
    const res = this.hurt(kind, e);
    if (res === 'none') { if (e.group !== 'traffic' && e.group !== 'solid' && kind !== 'reckless') return; if (this.inv > 0) return; }
    if (e.group === 'deer') { e.gone = 1; e.vx = (e.o.dir || 1) * 16; e.passed = true; return; }        // bounds away unhurt
    if (e.group === 'traffic') { e.gone = 1; e.vx = e.x >= this.px ? 11 : -11; e.passed = true; return; }
    if (e.group === 'shot') { e.dead = true; return; }
    if (e.hp > 0) { e.dead = true; this.fxAt(HIT_FX[kind] || 'spark', e.x, Math.max(1, e.y), e.z); this.fxAt('explosion', e.x, 1, e.z - 2); this.sfx('explosion', e.x, 0.8); return; } // no points for crashing
    if (e.group === 'solid') { e.dead = true; this.fxAt('hitWood', this.px, 1.2, -2); this.fxAt('explosion', this.px, 1, -3); }
  }
  nearMiss(e) {
    const p = this.addScore(SCORE.nearMiss); this.addCombo(1); this.boostMeter = Math.min(1, this.boostMeter + BOOST.nearMiss); this.addClaim(0.03);
    this.fxAt('nearMiss', (e.x + this.px) / 2, 1, 0); this.sfx('nearMiss', e.x); if (this.time > this.nmT) this.popup('NEAR MISS +' + p, (e.x + this.px) / 2, 2.6, -1, 'combo'); this.say(this.STORY.barks.nearMiss, 'nm');
  }
  rescue(e) {
    e.passed = true; this.rescues++; const p = this.addScore(SCORE.rescue); this.addCombo(3); this.addClaim(0.12); this.health = Math.min(100, this.health + 4);
    e.h.set('rescued', 1); this.fxAt('confetti', e.x, 2, -2); this.sfx('rescue', e.x); this.popup('RESCUED +' + p, e.x, 4, -4, 'good'); this.say(this.STORY.barks.rescue, 'res', 1, 'neighbor');
  }

  // ---------------------------------------------------------------- boss flow
  toBoss() {
    this.phase = 'cut'; this.retryAtBoss = true; this.scoreAtBoss = this.score; this.boosting = false; this.ui.warning(false); this.inv = 0;
    for (const e of this.ents) if (e.z < -20 && e.group !== 'coin') e.dead = true;
    this.gfx.setStorm(this.cfg.storm1); this.makeBoss(); this.hooks.boss();
  }
  makeBoss() { // rolls into view behind the dialogue; the fight starts at startBoss()
    const hp = this.cfg.bossHp * (this.mode === 'endless' ? 0.8 + this.loop * 0.09 : 1);
    this.boss = new Boss(this, this.cfg.boss, hp); this.hudBoss.name = this.stageStory().bossName;
  }
  startBoss() {
    if (!this.boss) this.makeBoss();
    if (this.boss.t > 1.5) this.boss.t = Math.min(this.boss.t, 1.2); // a beat to get ready
    this.phase = 'boss'; this.bossTime = 0; this.inv = 1; this.shake(0.8); this.sfx('warning'); this.sfx('thunder', 0, 0.8);
  }
  stageStory() { return this.STORY.stages.find((s) => s.id === this.stageId) || this.STORY.stages[0]; }
  updateBoss(dt) {
    const b = this.boss; if (this.phase === 'boss') this.bossTime += dt; b.update(this, dt);
    if (b.state === 'dead') {
      this.boomT = (this.boomT || 0) - dt;
      if (this.boomT <= 0) { this.boomT = 0.13; this.fxAt('explosion', b.x + this.rng.range(-3, 3), this.rng.range(1, 6), b.z + 2); this.sfx('explosion', b.x, 0.7); this.shake(0.4); }
      if (b.t > 1.5) {
        this.fxAt('bigExplosion', b.x, 3, b.z); this.fxAt('claimBlast', b.x, 1, b.z); this.fxAt('confetti', this.px, 4, -8); this.sfx('bigExplosion'); this.shake(1.6); this.flash('#ffffff', 0.6);
        this.gfx.release(b.h); this.boss = null; this.doneT = 2.0; this.gfx.setStorm(this.cfg.storm0 * 0.5);
        const p = this.addScore(SCORE.boss, false) + this.addScore(Math.max(0, 90 - this.bossTime) * 40, false); this.popup('+' + p, 0, 4, -20, 'crit');
      }
      return;
    }
    if (b.z + b.hz > -PLAYER.hz && b.pvz - b.hz < PLAYER.hz && b.state !== 'enter' && Math.abs(b.x - this.px) < b.hx * 0.9 + PLAYER.hx) this.hurt(b.id, b);
  }
  bossPhase(b, ph) {
    for (const e of this.ents) if (e.group === 'shot' || e.group === 'mark' || e.hp > 0 || e.kind === 'lane') { e.dead = true; }
    this.fxAt('bigExplosion', b.x, 3, b.z); this.sfx('bigExplosion', b.x, 0.8); this.shake(1); this.clock.stop('large'); this.slow(0.35, 0.5); this.ui.banner(ph === 1 ? 'IT IS ANGRY NOW' : 'FINAL ROUND', '', 'warn');
    this.say(this.STORY.barks.bossHit, 'bh', 2); b.pickT = Math.min(b.pickT, 0.6);
  }
  bossDown() {
    this.phase = 'won'; this.wind = 0; for (const e of this.ents) if (e.group !== 'coin') e.dead = true;
    this.clock.stop('large'); this.slow(0.3, 0.9, 0.5); this.kills++; this.addClaim(0.2); this.inv = 9;
  }
  nextLoop() { // endless keeps rolling: new road, new weather, no menus
    this.loop++; const i = (STAGE_ORDER.indexOf(this.stageId) + 1) % 3; this.stageId = STAGE_ORDER[i]; this.cfg = STAGES[this.stageId];
    const c = buildEndless(this.rng, this.loop), off = this.dist; for (const q of c.queue) { q.s += off; q.d += off; } c.length += off;
    this.course = c; this.segStart = off; this.phase = 'run'; this.inv = 2.5; this.retryAtBoss = false;
    this.gfx.transition(this.stageId, 3.5); this.gfx.setStorm(this.cfg.storm0); this.audio.music(this.stageId); this.ui.banner('ROUND ' + (this.loop + 1), this.stageStory().name, 'stage'); this.sfx('win');
  }

  timers(dt) {
    this.updateHeat(dt);
    if (this.phase === 'cut') return;
    if (this.shieldT > 0) { this.shieldT -= dt; if (this.shieldT <= 0) { this.shield = null; this.sfx('ui', 0, 0.5); } }
    if (this.liabT > 0) this.liabT -= dt;
    if (this.combo > 0) { this.comboT -= dt; if (this.comboT <= 0) { this.combo = Math.max(0, this.combo - COMBO.step); this.comboT = 0.7; this.mult = Math.min(COMBO.maxMult, 1 + Math.floor(this.combo / COMBO.step)); } }
    if (this.input.claim) { this.input.claim = false; this.claimBuf = 0.4; } // pressed a hair early? it still fires
    if (this.claimBuf > 0) { this.claimBuf -= dt; if (this.claimBlast()) this.claimBuf = 0; }
    if (this.phase === 'run') {
      const p = this.progress; this.gfx.setStorm(lerp(this.cfg.storm0, this.cfg.storm1, p));
      if (this.stageId === 'ridge') { this.thunderT -= dt; if (this.thunderT <= 0) { this.thunderT = 5 + this.rng() * 7; this.fxAt('lightning', this.rng.sign() * this.rng.range(22, 45), 0, -this.rng.range(70, 130)); this.sfx('thunder', 0, 0.4); } }
    }
    if (this.doneT > 0) {
      this.doneT -= dt;
      if (this.doneT <= 0) {
        if (this.phase === 'dead') { this.phase = 'over'; this.hooks.over(); }
        else if (this.phase === 'won') { if (this.mode === 'endless') this.nextLoop(); else { this.addScore(SCORE.clear + this.health * 40 + (this.hits ? 0 : 3000), false); this.phase = 'cleared'; this.hooks.clear(); } }
      }
    }
  }
  // 0 calm road, ~.6 busy, 1 final boss phase. Drives the music layers.
  updateHeat(dt) {
    let near = 0; for (const e of this.ents) if (!e.dead && e.z > -110 && (e.hp > 0 || e.group === 'traffic' || e.group === 'shot' || e.group === 'mark' || e.group === 'solid' || e.group === 'deer')) near++;
    const want = this.phase === 'boss' && this.boss ? 0.75 + this.boss.phase * 0.125 : this.phase === 'cut' ? 0.25 : this.phase === 'run' ? clamp(0.12 + near * 0.09, 0, 0.75) : 0.3;
    this.heat += (want - this.heat) * (1 - Math.exp(-(want > this.heat ? 1.6 : 0.5) * dt));
  }
  get progress() { return clamp((this.dist - this.segStart) / (this.course.length - this.segStart), 0, 1); }

  // ---------------------------------------------------------------- presentation
  place(e) { this.pose(e, 1); }
  pose(e, a) {
    const o = e.h.obj, x = lerp(e.lx, e.x, a), y = lerp(e.py, e.y, a), z = lerp(e.lz, e.z, a);
    if (e.kind === 'tree') {
      const ang = (1 - (e.fall || 0)) * 1.45, w = e.hx, sd = e.o.side, base = sd * 7; // hinge at the roadside
      o.position.set(base - sd * Math.cos(ang) * w, Math.sin(ang) * w + (this.treeY || 0), z); o.rotation.set(0, sd > 0 ? Math.PI : 0, sd > 0 ? ang : ang); return;
    }
    o.position.set(x, y, z);
    if (e.group === 'traffic') { const f = e.o && e.o.face ? Math.PI : 0; o.rotation.set(0, f + (e.gone ? e.spin * Math.sign(e.vx) * -1 : 0), 0); }
    else if (e.kind === 'reckless') o.rotation.set(0, -(e.ax || 0) * 0.035, 0);
    else if (e.kind === 'deer') o.rotation.set(0, e.o.dir > 0 ? -Math.PI / 2 : Math.PI / 2, 0);
    else if (e.kind === 'iceshard' || e.kind === 'zap') o.rotation.set(0, Math.atan2(e.vx, e.vz || 1), 0);
    if (e.mark) e.mark.obj.position.set(x, 0.03, z);
  }
  // Interpolated transforms, then graphics + HUD. a = fraction into the next tick.
  present(a, dt, paused) {
    for (const e of this.ents) if (e.h) this.pose(e, a);
    for (const b of this.bolts) b.h.obj.position.set(lerp(b.lx, b.x, a), lerp(b.py, b.y, a), lerp(b.lz, b.z, a));
    const x = lerp(this.ppx, this.px, a), p = this.gfx.player, b = this.boss;
    if (b) b.h.obj.position.set(lerp(b.pvx, b.x, a), lerp(b.pvy, b.y, a), lerp(b.pvz, b.z, a));
    p.obj.position.x = x; p.setSteer(clamp((this.vx || 0) / 14, -1, 1)); p.setBoost(this.boostE || 0);
    p.setShield(this.shield || null, this.shield ? (this.shieldT > 2.5 ? 1 : 0.35 + 0.65 * Math.abs(Math.sin(this.shieldT * 6))) : 0);
    if (p.setBlink) p.setBlink(this.inv > 0 && this.phase !== 'won' ? 1 : 0);
    const s = this.gfxState, sc = this.simScale === undefined ? 1 : this.simScale;
    s.speed = this.W; s.distance = lerp(this.pdist, this.dist, a); s.playerX = x; s.boost = this.boostE || 0; s.time = this.time; s.paused = !!paused;
    this.gfx.update(paused ? 0 : dt * sc, s);
  }
  hud() {
    const h = this.hudData; h.score = Math.round(this.score); h.combo = this.combo; h.mult = this.mult; h.health = Math.max(0, this.health); h.claim = this.claim; h.boost = this.boostMeter; h.progress = this.phase === 'run' ? this.progress : 1; h.lives = this.rentals;
    if (this.boss && this.phase === 'boss') { this.hudBoss.hp = this.boss.hp / this.boss.max; h.boss = this.hudBoss; } else h.boss = null;
    if (this.shield) { this.hudShield.type = this.shield; this.hudShield.t = this.shieldT; h.shield = this.hudShield; }
    else if (this.liabT > 0) { this.hudShield.type = 'liability'; this.hudShield.t = this.liabT; h.shield = this.hudShield; } else h.shield = null; // one chip: the shield wins, triple shot shows itself
    this.ui.hud(h);
  }
}
export { STAGES, STAGE_ORDER, BOSSES };
