// Stage bosses. All face +Z (toward the player) with their feet at y = 0.
import * as THREE from 'three';
import { Builder, uber, U, BEND_PARS, clamp, lerp, damp, rng } from './core.js';

const C = (h) => new THREE.Color(h), t0 = C('#000');
const R = (a, b) => a + Math.random() * (b - a);

const ICE = `{ vec3 wn = normalize(vWn); float nv = clamp(dot(normalize(vNormal), normalize(vViewPosition)),0.0,1.0); float lift = smoothstep(-.7,.8,wn.y); vec3 o2 = outgoingLight*mix(vec3(.22,.44,.84), vec3(1.15,1.45,1.62), lift); o2 = o2/(1.0+.35*max(o2.r,max(o2.g,o2.b))); o2 = mix(o2, vec3(.012,.055,.24), pow(1.0-nv,2.2)*.85); outgoingLight = mix(o2, outgoingLight, step(.5,flashK)*.5); }`;
function bossMat(atlas, kind, u) {
  return uber({
    map: atlas.map, key: 'boss' + kind, custom: {
      uniforms: u, fpars: 'uniform float uDmg,uChg; uniform vec3 uCrack;',
      vpars: 'varying vec3 vOp;', vert: 'vOp = position;',
      color: '',
      out: (kind === 'hail_golem' ? ICE : '') + `{ vec2 q = vec2(vOpF.x+vOpF.z*.7, vOpF.y+vOpF.z*.3)*.055; float cr = texture2D(uNoise,q).a; float br = texture2D(uNoise,q*.37+.2).r;
        float open = .05+.13*uDmg; float ck = smoothstep(open,open*.25,cr)*step(br,.18+uDmg*.50)*step(.02,uDmg); outgoingLight = mix(outgoingLight, uCrack*(2.2+1.2*sin(uWorld.y*9.0+vOpF.y*2.0)), ck*step(emitK,.12)*step(vMat.y,.8)); outgoingLight += uCrack*uChg*uChg*.04; }`.replace(/vOpF/g, 'vOp'),
    },
  });
}
const wrapF = (m) => { m.defines.CLEARFOG = 1; const o = m.onBeforeCompile; m.onBeforeCompile = (s) => { o(s); s.fragmentShader = s.fragmentShader.replace('uniform float uDmg', 'varying vec3 vOp; uniform float uDmg'); }; return m; };
const mesh = (b, m, p, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(b.build ? b.build() : b, m); o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; o.position.set(x, y, z); p.add(o); return o; };
const grp = (p, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };

class Boss {
  constructor(kind, atlas, half, crack, K = 1) {
    this.K = K; const o = this.obj = new THREE.Group(); half.x *= K; half.y *= K; half.z *= K; // particles and glows are authored at scale 1
    this.PW = { p: null, emit(ty, x, y, z, vx, vy, vz, l, s0, s1, r, g, b, a, gr, dr, sp, fo) { const q = o.position; this.p.emit(ty, q.x + (x - q.x) * K, q.y + (y - q.y) * K, q.z + (z - q.z) * K, vx * K, vy * K, vz, l, s0 * K, s1 * K, r, g, b, a, gr, dr, sp, fo); } };
    this.GW = { g: null, add(x, y, z, s, r, g, b, a) { const q = o.position; this.g.add(q.x + (x - q.x) * K, q.y + (y - q.y) * K, q.z + (z - q.z) * K, s * K, r, g, b, a); } };
    this.kind = kind; this.half = { ...half }; this.cy = half.y; this.st = {}; this.f = 0; this.t = 0; this.u = { uDmg: { value: 0 }, uChg: { value: 0 }, uCrack: { value: C(crack) } }; this.dmg = this.chg = this.open = 0; this.lastF = -1;
    this.mat = wrapF(bossMat(atlas, kind, this.u)); this.glowMat = uber({ map: atlas.map, key: 'bglow' }); this.isBoss = true; this.sc = grp(this.obj); this.sc.scale.setScalar(K); this.root = grp(this.sc); this._live = false;
  }
  flash() { if (this.t - this.lastF > .36) { this.lastF = this.t; this.f = 1; } else this.f = Math.max(this.f, .22); } // governed so rapid fire never strobes
  set(n, v) { this.st[n] = v; }
  reset() { this.st = {}; this.f = 0; this.dmg = this.chg = this.open = 0; this.t = 0; this.lastF = -1; this.obj.position.set(0, 0, -160); this.obj.rotation.set(0, 0, 0); this.obj.scale.set(1, 1, 1); this.obj.visible = true; }
  base(dt) { this.t += dt; this.f = Math.max(0, this.f - dt * 8); this.dmg = damp(this.dmg, clamp(this.st.damage || 0), 5, dt); this.chg = damp(this.chg, clamp(this.st.charge || 0), 12, dt); this.u.uDmg.value = this.dmg; this.u.uChg.value = this.chg; this.mat.userData.flash.value = this.f * .42; this.glowMat.userData.flash.value = this.f * .3; this.open = damp(this.open, clamp(this.st.open || 0), 9, dt); this.weakFx(); }
  // weak point: gold target ring that closes in and pulses while h.set('open', 1)
  addWeak(parent, x, y, z, r) {
    this.wk = grp(parent, x, y, z); const m = this.wkM = uber({ key: 'weak' }); m.defines.CLEARFOG = 1; const b = new Builder(); b.tor(r, r * .085, 6, 30, { c: '#ffd23f', e: 2.2 });
    for (let i = 0; i < 4; i++) { b.push(0, 0, 0, 0, 0, i * Math.PI / 2); b.cone(r * .22, r * .5, 3, { y: r * 1.42, rx: Math.PI, c: '#ffffff', e: 2 }); b.pop(); }
    this.wkA = mesh(b, m, this.wk); this.wkA.castShadow = false;
  }
  weakFx() { const w = this.wk; if (!w) return; w.visible = this.open > .03; if (!w.visible) return; w.scale.setScalar(lerp(2.4, 1, this.open) * (1 + .10 * Math.sin(this.t * 9))); this.wkA.rotation.z = this.t * 1.6; this.wkM.userData.glow.value = this.open * (1 + .35 * Math.sin(this.t * 9)); }
}

// ------------------------------------------------------------------ HAIL GOLEM
class Golem extends Boss {
  constructor(atlas) {
    super('hail_golem', atlas, { x: 3.4, y: 4.4, z: 2.4 }, '#ff7a2a', 1.5);
    const r = rng(21), hi = C('#bfe6fb'), lo = C('#2f86d6'), dk = C('#123a80');
    const stone = (b, x, y, z, s, y0, y1, sy = 1) => b.ico(s, 1, { x, y, z, sy, rx: r() * 6, ry: r() * 6, flat: true, r: .13, m: .05, e: .05, fn: (X, Y, Z) => { const k = .86 + .22 * Math.abs(Math.sin(X * 6 / s + x) * Math.cos(Z * 5 / s + Y * 4 / s)); return [X * k, Y * k, Z * k]; }, cf: (X, Y) => t0.copy(Y > lerp(y0, y1, .5) ? lo : dk).lerp(Y > lerp(y0, y1, .5) ? hi : lo, clamp((Y - y0) / (y1 - y0) * 1.6 % 1.0 * .8 + r() * .28)).getHex() });
    const spike = (b, x, y, z, h, rx, rz, w = .3) => b.cone(w, h, 5, { x, y, z, rx, rz, flat: true, r: .08, c: '#dff5ff', e: .18 });
    // torso with a hollow glowing chest
    let b = new Builder(); [[0, 4.2, -.7, 2.1], [-1.5, 5.4, -.2, 1.65], [1.5, 5.4, -.2, 1.65], [0, 6.1, -.9, 1.7], [-1.25, 3.5, .25, 1.25], [1.25, 3.5, .25, 1.25], [0, 2.7, 0, 1.45], [-2.35, 5.9, -.3, 1.25], [2.35, 5.9, -.3, 1.25], [0, 5.9, .55, .95], [-.95, 2.6, .5, .8], [.95, 2.6, .5, .8]].forEach(q => stone(b, ...q, 1.8, 7.4));
    [[-2.7, 7.0, -.5, 1.7, -.2, .5], [2.7, 7.0, -.5, 1.7, -.2, -.5], [-1.7, 7.3, -.9, 2.1, -.3, .25], [1.7, 7.3, -.9, 2.1, -.3, -.25], [-3.3, 6.3, -.4, 1.3, 0, 1.0], [3.3, 6.3, -.4, 1.3, 0, -1.0]].forEach(q => spike(b, ...q, .42)); this.torso = grp(this.root); mesh(b, this.mat, this.torso);
    b = new Builder(); b.sph(.95, 14, 10, { x: 0, y: 4.45, z: .95, c: '#5fe0ff', e: 1.6 }); b.ico(.55, 0, { y: 4.45, z: 1.7, flat: true, c: '#e8ffff', e: 2.6 }); this.core = mesh(b, this.glowMat, this.torso);
    b = new Builder(); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + .3; stone(b, Math.cos(a) * 1.35, 4.45 + Math.sin(a) * 1.25, 1.25, .5, 3, 6); } mesh(b, this.mat, this.torso);
    // head
    this.head = grp(this.torso, 0, 7.1, .55); b = new Builder(); stone(b, 0, .55, 0, 1.25, -.4, 1.8, .92); stone(b, -.75, .15, .45, .55, -.4, 1.2); stone(b, .75, .15, .45, .55, -.4, 1.2); for (let i = 0; i < 7; i++) { const a = (i - 3) / 3; spike(b, a * 1.0, 1.55 - Math.abs(a) * .35, -.05, 1.5 - Math.abs(a) * .55, -.12, -a * .55, .26); }
    for (const s of [-1, 1]) b.box(.95, .30, .5, { x: s * .48, y: .98, z: 1.0, rz: s * -.42, c: '#d6efff', r: .12, b: .08 }); for (let i = 0; i < 6; i++) spike(b, -.55 + i * .22, .06, 1.10, .42, Math.PI, 0, .10); mesh(b, this.mat, this.head);
    b = new Builder(); for (const s of [-1, 1]) b.sph(.24, 12, 8, { x: s * .45, y: .72, z: 1.08, sx: 1.35, sy: .8, rz: s * -.35, c: '#8ff2ff', e: 5 }); b.box(1.2, .30, .3, { y: -.06, z: .88, c: '#5fe0ff', e: 1.6, b: .1 }); this.eyes = mesh(b, this.glowMat, this.head);
    this.jaw = grp(this.head, 0, -.25, .3); b = new Builder(); stone(b, 0, -.25, .35, .78, -1, .5, .6); for (let i = 0; i < 5; i++) spike(b, -.45 + i * .225, .12, .98, .36, 0, 0, .09); mesh(b, this.mat, this.jaw);
    // arms: shoulder pivot with huge fists
    this.arms = [-1, 1].map(s => { const g = grp(this.torso, s * 3.0, 5.8, -.1); let q = new Builder(); stone(q, s * .55, -.9, 0, .95, -4, 0); stone(q, s * .85, -2.1, .3, .85, -4, 0); mesh(q, this.mat, g); const f = grp(g, s * .95, -3.2, .5); q = new Builder(); stone(q, 0, -.3, 0, 1.45, -1.7, 1.2); for (const [x, y, z, k] of [[-.9, -.8, .8, .6], [0, -1.0, 1.0, .62], [.9, -.8, .8, .6], [s * -1.0, .1, .7, .55]]) stone(q, x, y, z, k, -1.7, 1.2); for (let i = 0; i < 3; i++) spike(q, (i - 1) * .7, .85, -.3, 1.1, -.5, -(i - 1) * .3, .26); mesh(q, this.mat, f); g.userData.f = f; return g; });
    this.legs = [-1, 1].map(s => { const g = grp(this.root, s * 1.35, 2.2, 0), q = new Builder(); stone(q, 0, -.4, 0, 1.0, -2.2, .6); stone(q, s * .1, -1.45, .25, 1.05, -2.2, .6, .8); stone(q, -.4, -1.85, .95, .45, -2.2, 0); stone(q, .45, -1.85, .95, .45, -2.2, 0); mesh(q, this.mat, g); return g; });
    this.addWeak(this.torso, 0, 4.45, 2.35, 1.35);
    // the hailstone it winds up to throw
    b = new Builder(); stone(b, 0, 0, 0, 1.35, -1.3, 1.3); this.orb = mesh(b, this.mat, this.root, 0, 11, .6);
  }
  update(dt, P, glows) {
    this.PW.p = P; this.GW.g = glows; P = this.PW; glows = this.GW; this.base(dt); const t = this.t, c = this.chg, d = this.dmg, w = Math.sin(t * 3.4); this.root.position.y = Math.abs(w) * .28; this.root.rotation.z = Math.sin(t * 3.4) * .035; this.torso.rotation.y = Math.sin(t * 1.7) * .09; this.torso.rotation.x = -.06 * c + .05; this.torso.scale.y = 1 + Math.sin(t * 2.2) * .012;
    this.legs[0].rotation.x = w * .42; this.legs[1].rotation.x = -w * .42; this.head.rotation.y = Math.sin(t * 1.3) * .14; this.head.rotation.x = .10 - c * .30 + this.f * -.2; this.jaw.rotation.x = .10 + c * .42 + Math.max(0, Math.sin(t * 2.1)) * .08;
    this.arms.forEach((a, i) => { const s = i ? 1 : -1; a.rotation.x = lerp(s * w * .45 - .15, -2.75 + Math.sin(t * 34) * .03, c); a.rotation.z = lerp(s * (.18 + Math.sin(t * 2) * .05), s * -.12, c); });
    this.orb.visible = c > .06; this.orb.scale.setScalar(Math.max(.01, c * 1.15)); this.orb.rotation.set(t * 3, t * 2, 0); this.orb.position.y = 11.2 + c * .6;
    const pulse = .8 + .2 * Math.sin(t * 5); this.glowMat.userData.glow.value = pulse * (.62 + c * .35 + this.open * .5); this.glowMat.color.setRGB(lerp(1, 1.8, Math.max(d * .75, c * .8)), lerp(1, .42, Math.max(d * .75, c * .7)), lerp(1, .25, Math.max(d * .75, c * .8))); this.core.scale.setScalar(1);
    const o = this.obj.position, ry = this.obj.rotation.y; const cr = lerp(.25, 1.2, Math.max(d * .8, c)), cg = lerp(.75, .35, Math.max(d * .8, c)), cb = lerp(1.1, .15, Math.max(d * .8, c)); glows.add(o.x, o.y + 4.5, o.z + 2.4, 4.5 + c * 5, cr, cg, cb, (.10 + c * .08) * pulse); for (const s of [-1, 1]) glows.add(o.x + s * .45, o.y + 7.85, o.z + 2.0, 1.8 + c, cr, cg + .15, cb, .6);
    if (o.z > -130 && Math.random() < dt * 14) P.emit(9, o.x + R(-3.5, 3.5), o.y + R(.3, 2), o.z + R(0, 2), R(-1, 1), -.6, 3, R(.9, 1.5), 1, 3.4, .62, .82, 1.05, .25, 0, .6, 0, false); if (Math.random() < dt * 34) P.emit(6, o.x + R(-3.4, 3.4), o.y + R(3, 8), o.z + 1.5, R(-1, 1), 1, 2, 1, .10, .06, .9, 1.4, 1.9, .5, -12, .5, 8, false); if (c > .2 && Math.random() < dt * 60) { const a = R(0, 6.28); P.emit(1, o.x + Math.cos(a) * 5, o.y + 11.5 + Math.sin(a) * 5, o.z + .6, -Math.cos(a) * 11, -Math.sin(a) * 11, 0, .4, .09, .03, .8, 1.8, 3, 1, 0, 0, 0, false); } if (d > .55 && Math.random() < dt * 16 * d) P.emit(3, o.x + R(-2, 2), o.y + R(3, 7), o.z + 1.6, R(-1, 1), 3, 2, 1.3, .6, 2.4, .9, .95, 1, .3, 0, .6, 0, false);
  }
}

// ------------------------------------------------------------------ THE HIT-AND-RUN
class HitRun extends Boss {
  constructor(atlas) {
    super('hitrun', atlas, { x: 3.6, y: 3.6, z: 4.2 }, '#ff5a14', 1.45);
    const rust = C('#b4471a'), d1 = C('#5e2411'), g1 = C('#73767c'), n = (x, y, z) => { const v = Math.sin(x * 2.3 + z * 1.4) + Math.sin(z * 2.1 - y * 2.7) + Math.sin(x * 4.4 + y * 3.1) * .7; return t0.copy(v > 1.0 ? g1 : v < -1.0 ? d1 : rust).getHex(); }; const P = { cf: n, r: .55, m: .35 }, S = { c: '#aeb5c0', m: .95, r: .24 }, K = { c: '#121217', r: .7 };
    this.body = grp(this.root, 0, 3.0, 0); let b = new Builder();
    // front (+Z) = snout; hulking pickup shape
    b.prof([[-4.0, .2], [-4.1, 1.5], [-1.4, 1.6], [1.2, 1.7], [3.3, 1.35], [3.8, .9], [3.8, .1], [3.2, -.2], [-3.6, -.2]], 4.3, { ...P, b: .16, bs: 2, steps: 5 }); b.prof([[-1.5, 1.55], [-1.15, 3.0], [.35, 3.05], [1.45, 1.6]], 3.7, { ...P, b: .12, steps: 3, fn: (x, y, z) => { const t = clamp((y - 1.6) / 1.4); return [x * lerp(1, .80, t), y, z]; } });
    b.prof([[1.52, 1.72], [.52, 2.94], [.40, 2.88], [1.3, 1.72]], 3.15, { c: '#0b0a12', r: .06, m: .7, b: .01, fn: (x, y, z) => { const t = clamp((y - 1.6) / 1.4); return [x * lerp(1, .82, t), y, z]; } });
    b.box(1.9, 1.0, 1.9, { y: 1.9, z: 2.1, ...S, b: .12 }); b.box(1.3, .6, 1.2, { y: 2.6, z: 2.05, c: '#23252d', m: .7, r: .35, b: .1 }); b.box(1.5, .3, .3, { y: 2.75, z: 2.7, c: '#ff3a1a', e: 1.5 }); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.tube([[s * .8, 1.7, 1.3 + i * .45], [s * 1.5, 1.95, 1.3 + i * .45], [s * 1.95, 1.55, 1.1 + i * .45]], .13, { ...S, ts: 5, rs: 6 });
    for (const s of [-1, 1]) { b.prof([[-1.1, 0], [-.8, .75], [.8, .75], [1.2, 0], [.9, -.1], [.6, .45], [-.6, .45], [-.8, -.1]], 1.6, { ...P, x: s * 2.75, y: .5, z: 2.35, b: .06 }); b.prof([[-1.1, 0], [-.8, .75], [.8, .75], [1.2, 0], [.9, -.1], [.6, .45], [-.6, .45], [-.8, -.1]], 1.6, { ...P, x: s * 2.75, y: .5, z: -2.55, b: .06 }); b.cyl(.21, .24, 3.6, 12, { ...S, x: s * 2.0, y: 2.9, z: -1.7 }); b.tor(.24, .07, 6, 14, { x: s * 2.0, y: 4.7, z: -1.7, rx: Math.PI / 2, c: '#ff7a1e', e: 2 }); for (let i = 0; i < 3; i++) b.cone(.17, .75, 6, { ...S, x: s * 2.35, y: 1.9, z: -3.3 + i * .8, rz: s * -.5 }); b.quad(2.6, .75, { x: s * 2.17, y: .72, z: -.6, ry: s * Math.PI / 2, uv: 'sLapsed', r: .8 }); }
    // angry brow, grille mouth and spiked ram bar
    for (const s of [-1, 1]) b.box(1.65, .36, .5, { x: s * 1.08, y: 1.52, z: 3.72, rz: s * .34, ...P, b: .1 }); b.box(3.5, 1.15, .2, { y: .38, z: 3.82, c: '#060608', b: .06 });
    for (let i = 0; i < 9; i++) { b.cone(.19, .62, 4, { ...S, x: -1.55 + i * .3875, y: .66, z: 3.98, rx: Math.PI }); if (i < 8) b.cone(.19, .56, 4, { ...S, x: -1.36 + i * .3875, y: .10, z: 3.98 }); }
    b.box(5.1, .55, .55, { y: -.42, z: 4.05, ...S, b: .14 }); b.quad(4.4, .42, { y: -.42, z: 4.34, uv: 'stripes', r: .6 }); for (let i = 0; i < 7; i++) b.cone(.20, .9, 6, { ...S, x: -2.25 + i * .75, y: -.42, z: 4.7, rx: Math.PI / 2 }); b.quad(1.35, .7, { x: 1.35, y: -1.0, z: 4.2, rz: -.13, uv: 'noplate' });
    b.cyl(.03, .04, 3.4, 5, { x: -1.6, y: 4.2, z: -.9, rz: .12, ...K }); mesh(b, this.mat, this.body);
    b = new Builder(); for (const s of [-1, 1]) { b.sph(.42, 14, 10, { x: s * 1.42, y: 1.08, z: 3.82, sz: .5, sx: 1.25, c: '#ff2a12', e: 4.5 }); b.sph(.16, 10, 8, { x: s * 1.36, y: 1.08, z: 4.04, c: '#fff6d8', e: 5 }); } for (let i = 0; i < 5; i++) b.cyl(.17, .17, .12, 12, { rx: Math.PI / 2, x: -1.2 + i * .6, y: 3.22, z: .5, c: '#ff8a2a', e: 3 }); b.box(3.2, .5, .06, { y: .38, z: 3.93, c: '#ff3a10', e: .9, b: 0 }); this.eyes = mesh(b, this.glowMat, this.body);
    b = new Builder(); b.box(3.4, .12, .4, { y: 3.22, z: .3, ...K }); const F = []; for (let i = 0; i <= 6; i++) F.push(i); b.add(new THREE.PlaneGeometry(1.7, 1.0, 8, 3), { x: -2.55, y: 5.2, z: -.9, c: '#1a1016', fn: (x, y) => [x, y - (x < -.6 ? Math.abs(Math.sin(y * 9)) * .2 : 0), Math.sin(x * 4) * .16] }); b.add(new THREE.PlaneGeometry(1.7, 1.0, 8, 3), { x: -2.55, y: 5.2, z: -.9, ry: Math.PI, c: '#1a1016', fn: (x, y) => [x, y, Math.sin(-x * 4) * .16] }); b.quad(.75, .75, { x: -2.5, y: 5.2, z: -.72, uv: 'warn', e: .4 }); mesh(b, this.mat, this.body);
    this.addWeak(this.body, 0, .75, 5.2, 1.5);
    // chassis: axles, shocks
    b = new Builder(); b.box(2.1, .5, 6.6, { y: 2.5, c: '#1b1b20' }); for (const z of [-2.55, 2.35]) { b.cyl(.24, .24, 5.4, 10, { rz: Math.PI / 2, y: 1.85, z, ...S }); b.sph(.55, 10, 8, { y: 1.85, z, ...S }); for (const s of [-1, 1]) { b.cyl(.13, .13, 1.6, 8, { x: s * 1.6, y: 2.4, z: z + .4, rz: s * .3, c: '#ffb020', m: .4 }); for (let i = 0; i < 4; i++) b.tor(.22, .05, 5, 10, { x: s * (1.72 - i * .08), y: 2.0 + i * .26, z: z + .4, rx: Math.PI / 2, ...S }); } } mesh(b, this.mat, this.root);
    b = new Builder(); const WR = 1.9; b.push(0, 0, 0, 0, 0, Math.PI / 2); b.lathe([[1.0, -.8], [1.65, -.86], [WR, -.6], [WR, .6], [1.65, .86], [1.0, .8]], 26, { c: '#17171b', r: .92 }); b.cyl(1.05, 1.05, 1.2, 18, { c: '#3a2016', m: .5, r: .5 }); for (const s of [-1, 1]) { b.tor(1.05, .12, 7, 22, { rx: Math.PI / 2, y: s * .74, c: '#ff6a1c', e: .8 }); b.cone(.38, .9, 8, { ...S, y: s * 1.0, rx: s < 0 ? Math.PI : 0 }); for (let i = 0; i < 6; i++) { b.push(0, s * .66, 0, 0, i * 1.047, 0); b.box(.85, .16, .26, { x: .6, ...S }); b.pop(); } } b.pop(); for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; b.push(0, Math.cos(a) * WR, Math.sin(a) * WR, a, 0, 0); b.box(.82, .30, .34, { x: i % 2 ? .42 : -.42, c: '#232329', r: .95, b: .06 }); b.pop(); } const wg = b.build(); this.wheels = [[-2.9, 2.35], [2.9, 2.35], [-2.9, -2.55], [2.9, -2.55]].map(([x, z]) => mesh(wg, this.mat, this.root, x, WR, z));
  }
  update(dt, P, glows) {
    this.PW.p = P; this.GW.g = glows; P = this.PW; glows = this.GW; this.base(dt); const t = this.t, c = this.chg, d = this.dmg, rev = Math.sin(t * 31) * (.02 + c * .06); for (const w of this.wheels) w.rotation.x += dt * (9 + c * 16); this.body.position.y = 3.0 + Math.abs(Math.sin(t * 4.2)) * .22 + rev; this.body.rotation.z = Math.sin(t * 2.6) * .05 + d * .05; this.body.rotation.x = Math.sin(t * 4.2) * .03 - c * .10; this.root.rotation.x = -c * .20; this.root.position.y = c * .9 + Math.max(0, Math.sin(t * 4.2)) * .1; this.root.rotation.y = Math.sin(t * 1.1) * .07; this.eyes.scale.setScalar(1);
    this.glowMat.userData.glow.value = (.55 + .10 * Math.sin(t * 12)) * (1 + c * .8) * (d > .6 && Math.sin(t * 27) > .6 ? .25 : 1); const o = this.obj.position, y = o.y + this.root.position.y; for (const s of [-1, 1]) { glows.add(o.x + s * 1.42, y + 4.15 + c * .8, o.z + 4.4, 2.2 + c * 1.6, 1.0, .16, .05, .34); if (Math.random() < dt * (16 + c * 16)) P.emit(2, o.x + s * 2.0, y + 7.8, o.z - 1.7, R(-1, 1), 4 + c * 4, 1, .42 + c * .1, .34, .85 + c * .35, 1, 1, 1, .8, 0, 1, 2, false); if (Math.random() < dt * 12) P.emit(3, o.x + s * 2.0, y + 8.6, o.z - 1.7, R(-1, 1), 4, 2, 1.4, .8, 2.8, .07, .06, .07, 0, 0, .6, 1, false); if (Math.random() < dt * 26) P.emit(3, o.x + s * 2.9, .4, o.z + R(-3, 3), s * R(0, 2), R(.5, 2), 5, .8, .6, 2.0, .30, .26, .22, .05, 0, 1, 1, false); }
    glows.add(o.x, y + 3.5, o.z + 4.8, 4 + c * 2, 1.0, .25, .05, .06 + c * .10); if (d > .3 && Math.random() < dt * 50 * d) P.emit(3, o.x + R(-1.5, 1.5), y + 5.2, o.z + 2.4, R(-1, 1), 4, 4, 1.3, .7, 3.0, .06, .05, .06, 0, 0, .6, 1, false); if (d > .6 && Math.random() < dt * 40) P.emit(2, o.x + R(-1.4, 1.4), y + 5.0, o.z + 2.3, 0, 3.5, 2, .5, .6, 1.5, 1, 1, 1, .8, 0, .8, 1, false); if (Math.random() < dt * (6 + d * 26)) P.emit(1, o.x + R(-2.5, 2.5), y + R(2.5, 4), o.z + 4.3, R(-6, 6), R(2, 7), R(2, 9), .6, .06, .03, 3.4, 1.8, .5, 1, -14, .5, 0, false);
  }
}

// ------------------------------------------------------------------ BARON LAPSE, THE TWISTER
class Twister extends Boss {
  constructor(atlas) {
    super('twister', atlas, { x: 3.8, y: 8, z: 3.2 }, '#d84bff', .80); this.fun = [];
    const funnel = (r0, r1, h, tw, a, col) => { const pts = []; for (let i = 0; i <= 18; i++) { const k = i / 18; pts.push(new THREE.Vector2(lerp(r0, r1, Math.pow(k, 1.7)) + Math.sin(k * 9) * .22, k * h)); } const g = new THREE.LatheGeometry(pts, 36); const m = new THREE.ShaderMaterial({ uniforms: { uBend: U.uBend, uWorld: U.uWorld, uNoise: U.uNoise, uBolt: U.uBolt, uTw: { value: tw }, uA: { value: a }, uC: { value: C(col) }, uF: { value: 0 }, uDmg: this.u.uDmg, uChg: this.u.uChg }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: BEND_PARS + `varying vec2 vUv; varying vec3 vN; varying float vS; uniform float uTw; void main(){ vUv=uv; vec3 p=position; float k=uv.y; float s=uWorld.y; p.x+=sin(s*2.1+k*4.0)*(1.0-k)*1.1+sin(s*3.7+k*9.0)*.25; p.z+=cos(s*1.7+k*3.4)*(1.0-k)*.8; vec4 w=modelMatrix*vec4(p,1.0); vec4 mv=viewMatrix*vec4(bendPos(w.xyz),1.0); vN=normalize(normalMatrix*normal); vS=abs(dot(vN,normalize(-mv.xyz))); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `varying vec2 vUv; varying vec3 vN; varying float vS; uniform vec4 uWorld; uniform sampler2D uNoise; uniform float uTw,uA,uBolt,uF,uDmg,uChg; uniform vec3 uC; void main(){ float k=vUv.y; vec2 q=vec2(vUv.x*2.0-uWorld.y*uTw, k*1.1+vUv.x*1.0-uWorld.y*.16); float n=texture2D(uNoise,q).r*.6+texture2D(uNoise,q*vec2(2.0,3.0)).g*.5; float st=texture2D(uNoise,vec2(vUv.x*1.0-uWorld.y*uTw*1.4,k*5.0+vUv.x*2.0)).r; float a=smoothstep(.28,.70,n*.75+st*.35)*uA*smoothstep(0.0,.35,vS+.08)*smoothstep(0.0,.05,k)*smoothstep(1.0,.90,k); vec3 c=uC*(.35+1.25*n)*(.55+.8*max(vN.y*.4+vN.x*.45+.35,0.0)); c+=vec3(.75,.25,1.0)*pow(st,5.0)*(1.2+uChg*4.0); c*=1.0+uBolt*1.6; c=mix(c,vec3(2.2),uF*.6); gl_FragColor=vec4(c,a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }); const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 50 + this.fun.length; this.root.add(o); this.fun.push(o); return o; };
    funnel(.7, 3.4, 11.5, .55, .95, '#3a3f52'); funnel(1.1, 4.5, 11.5, .38, .75, '#6d7690'); funnel(1.9, 5.6, 10.5, .27, .38, '#8d99b8');
    // storm-cloud head
    const cl = (b, x, y, z, r, sd, lo = '#272a44', hi = '#8b8fb8') => b.ico(r, 2, { x, y, z, r: .95, fn: (X, Y, Z) => { const k = 1 + .07 * Math.sin(X * 8 / r + sd) * Math.sin(Y * 7 / r) * Math.sin(Z * 9 / r + sd); return [X * k, Y * k * .93, Z * k]; }, cf: (X, Y) => t0.set(lo).lerp(C(hi), clamp((Y + 2.6) / 6.2)).getHex() });
    this.head = grp(this.root, 0, 12.2, .4); let b = new Builder(); [[0, .3, 0, 3.0], [-2.5, .2, .1, 1.9], [2.5, .2, .1, 1.9], [-1.5, 1.9, -.2, 1.8], [1.5, 1.9, -.2, 1.8], [0, 2.2, -.4, 1.9], [-3.6, -.7, -.1, 1.25], [3.6, -.7, -.1, 1.25], [-1.6, -1.6, .3, 1.6], [1.6, -1.6, .3, 1.6], [0, -2.1, .4, 1.5], [0, -.5, 2.55, .72]].forEach((q, i) => cl(b, ...q, i)); 
    for (const s of [-1, 1]) { b.box(2.0, .62, .7, { x: s * 1.42, y: 1.62, z: 2.72, rz: s * .46, c: '#14152a', b: .2, seg: 2 }); b.tube([[s * .35, -.98, 3.05], [s * 1.3, -1.35, 3.25], [s * 2.5, -.95, 2.9], [s * 3.05, -.1, 2.75], [s * 2.55, .32, 2.8], [s * 2.25, -.05, 2.9]], .24, { c: '#ece9ff', r: .6, e: .16, ts: 18, rs: 8 }); }
    mesh(b, this.mat, this.head);
    b = new Builder(); for (const s of [-1, 1]) { b.sph(.72, 16, 10, { x: s * 1.28, y: .68, z: 2.55, sx: 1.2, sy: .72, sz: .5, rz: s * .34, c: '#e85cff', e: 3.6 }); b.sph(.24, 10, 8, { x: s * 1.18, y: .64, z: 2.98, sy: 1.3, c: '#ffffff', e: 5 }); } this.mouth = grp(this.head, 0, -1.75, 2.35); mesh(b, this.glowMat, this.head); b = new Builder(); b.sph(1, 18, 10, { sx: 1.55, sy: .62, sz: .35, c: '#8a1fd0', e: 1.5 }); for (let i = 0; i < 8; i++) { const x = -1.15 + i * .33; b.cone(.17, .52, 4, { x, y: .34 - x * x * .12, z: .30, rx: Math.PI, c: '#ffffff', e: 1.4 }); b.cone(.15, .40, 4, { x: x + .1, y: -.34 + x * x * .12, z: .30, c: '#ffffff', e: 1.4 }); } mesh(b, this.glowMat, this.mouth);
    b = new Builder(); b.tor(1.0, .11, 8, 28, { x: 1.3, y: .66, z: 2.98, c: '#ffd966', m: 1, r: .15, e: .5 }); b.tube([[2.25, .4, 2.9], [2.7, -1.2, 2.8], [2.5, -2.8, 2.6]], .045, { c: '#ffd966', m: 1, r: .2, e: .5 });
    // top hat made of cloud with a gold policy-ribbon band
    this.hat = grp(this.head, .25, 3.6, -.2); this.hat.rotation.z = -.13; mesh(b, this.mat, this.head); b = new Builder(); b.cyl(3.0, 3.2, .42, 26, { y: 0, c: '#1b1c34', r: .85 }); b.lathe([[0, 0], [1.95, 0], [1.85, 1.6], [2.15, 3.7], [2.05, 3.95], [0, 3.95]], 26, { c: '#1f2140', r: .85, hs: 2 }); b.cyl(1.96, 2.0, .72, 26, { y: .75, c: '#ffd24a', m: .7, r: .3, e: .3, open: true }); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28; cl(b, Math.cos(a) * 3.0, .05, Math.sin(a) * 3.0, .62, i, '#1b1d36', '#565a86'); } for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28; cl(b, Math.cos(a) * 1.5, 4.0, Math.sin(a) * 1.5, .75, i, '#1f2140', '#6d71a2'); } b.quad(1.25, 1.25, { y: .85, z: 2.08, uv: 'warn', e: .8 }); mesh(b, this.mat, this.hat);
    // cloud hands with lightning claws
    this.hands = [-1, 1].map(s => { const g = grp(this.root, s * 7, 8.5, 1.5), q = new Builder(); cl(q, 0, 0, 0, 1.15, s); cl(q, s * .75, .45, 0, .7, 2); for (let i = 0; i < 4; i++) { const x = (i - 1.5) * .62; cl(q, x, -.75, .65, .46, i); q.cone(.17, 1.05, 5, { x, y: -1.55, z: .95, rx: Math.PI - .4, c: '#f2b8ff', e: 2.6 }); } mesh(q, this.mat, g); return g; });
    this.addWeak(this.head, 1.3, .66, 3.5, 1.35);
    // orbiting wreckage
    const mk = (seed, n, r0, r1, y0, y1) => { const q = new Builder(), r = rng(seed); for (let i = 0; i < n; i++) { const a = i / n * 6.28 + r(), rr = lerp(r0, r1, r()), y = lerp(y0, y1, r()); q.push(Math.cos(a) * rr, y, Math.sin(a) * rr, r() * 6, r() * 6, r() * 6, .8 + r() * .7); const k = i % 6; if (k === 0) { q.box(2.2, .14, 1.5, { c: '#8f3b2e' }); q.box(.12, .4, 1.7, { x: -.7, y: -.2, c: '#c99a5e' }); q.box(.12, .4, 1.7, { x: .7, y: -.2, c: '#c99a5e' }); } else if (k === 1) { q.tor(.55, .22, 8, 16, { c: '#1a1a1e' }); } else if (k === 2) { q.box(.14, 1.9, .14, { c: '#6d4a2c' }); q.box(.7, .5, .9, { y: 1.0, c: '#3f7dff', r: .4, m: .4 }); } else if (k === 3) { for (let j = 0; j < 4; j++) q.box(.16, 1.5, .08, { x: j * .34 - .5, c: '#efe9da' }); q.box(1.5, .14, .1, { y: .3, c: '#efe9da' }); } else if (k === 4) { q.cyl(.4, .5, 1.1, 12, { c: '#8b96a4', m: .8, r: .3 }); } else { q.cyl(.16, .24, 2.8, 7, { c: '#5b3d28' }); q.ico(.7, 1, { y: 1.4, c: '#4d7a35' }); } q.pop(); } return q.build(); };
    this.rings = [[3, 9, 4.2, 5.2, 1.0, 4.5, 2.6], [5, 10, 5.6, 7.4, 4.5, 9.5, 1.8]].map(q => { const o = mesh(mk(...q), this.mat, this.root); o.userData.v = q[6]; return o; });
  }
  update(dt, P, glows) {
    this.PW.p = P; this.GW.g = glows; P = this.PW; glows = this.GW; this.base(dt); const t = this.t, c = this.chg, d = this.dmg; for (const f of this.fun) f.material.uniforms.uF.value = this.f; for (const r of this.rings) { r.rotation.y += dt * r.userData.v * (1 + c * 1.1); r.position.y = Math.sin(t * 1.3 + r.userData.v) * .5; }
    this.head.position.set(Math.sin(t * 1.15) * .9, 12.2 + Math.sin(t * 1.9) * .35 - c * .3, .4 + c * 1.2); this.head.rotation.set(.12 + c * .12 - this.f * .1, Math.sin(t * .9) * .16, Math.sin(t * 1.4) * .06); this.hat.position.y = 3.6 + this.f * .5 + Math.max(0, Math.sin(t * 1.9)) * .1; this.hat.rotation.z = -.13 - d * .16; this.mouth.scale.set(1 + c * .12, .55 + c * .95 + Math.abs(Math.sin(t * 3)) * .25, 1);
    this.hands.forEach((h, i) => { const s = i ? 1 : -1; h.position.set(s * lerp(6.9 + Math.sin(t * 1.4 + i) * .5, 5.2, c), lerp(8.2 + Math.sin(t * 1.8 + i * 2) * .8, 15.5, c), 1.6 + c); h.rotation.z = s * lerp(.2, 2.5, c); h.rotation.x = -.2 - c * .3; });
    this.glowMat.userData.glow.value = (.9 + .15 * Math.sin(t * 9)) * (1 + c * 1.5); this.glowMat.color.setRGB(1 + d * .8, 1 - d * .35, 1 - d * .55); const o = this.obj.position, hx = o.x + this.head.position.x, hy = o.y + this.head.position.y; for (const s of [-1, 1]) { glows.add(hx + s * 1.28, hy + .7, o.z + 3.6, 3.4 + c * 2, 1.0, .25, 1.2, .6); const h = this.hands[i2(s)].position; glows.add(o.x + h.x, o.y + h.y, o.z + h.z + 1, 3 + c * 4, .8, .4, 1.4, .3 + c * .7); if (c > .25 && Math.random() < dt * 60) P.emit(1, o.x + h.x, o.y + h.y, o.z + h.z + 1, R(-10, 10), R(-10, 10), R(-4, 10), .3, .07, .02, 2.0, 1.2, 4, 1, 0, 0, 0, false); }
    if (Math.random() < dt * 40) { const a = R(0, 6.28); P.emit(3, o.x + Math.cos(a) * 2.5, .5, o.z + Math.sin(a) * 2.5, Math.cos(a + 1.7) * 9, R(.5, 3), Math.sin(a + 1.7) * 9, 1.1, 1.0, 3.6, .17, .16, .20, 0, 0, 1.2, 2, false); } if (d > .4 && Math.random() < dt * 22 * d) P.emit(1, hx + R(-3, 3), hy + R(-2, 3), o.z + 3, R(-7, 7), R(-3, 7), R(0, 6), .5, .07, .02, 3.4, 1.0, 3.6, 1, -8, 0, 0, false);
  }
}
const i2 = (s) => (s > 0 ? 1 : 0);

export const BOSSES = { hail_golem: Golem, hitrun: HitRun, twister: Twister };
