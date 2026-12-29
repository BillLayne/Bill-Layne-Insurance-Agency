// Traffic, hazards, enemies, shots and pickups. Every kind is one InstancedMesh,
// so h.obj is a plain transform that gameplay moves and we copy to the GPU.
import * as THREE from 'three';
import { Builder, uber, foliage, U, BEND_PARS, FOG_PARS, clamp, lerp, damp, rng } from './core.js';
import { COVERAGE } from './atlas.js';
import { BUILD, vehicleMat } from './vehicles.js';
import { deer, person } from './creatures.js';
import { fallenTree } from './foliage.js';

const C = (h) => new THREE.Color(h);
const PAINTS = ['#d8432f', '#e9e4d8', '#2f7fd0', '#3a9a6a', '#e0a52c', '#8f96a3', '#7a4fb0', '#24272f'];

function hail() { const b = new Builder(), r = rng(4), h = C('#eef9ff'), l = C('#2f8fe0'), t = C('#000'); b.ico(1, 1, { flat: true, r: .12, m: .05, e: .30, fn: (x, y, z) => { const k = .84 + .26 * Math.abs(Math.sin(x * 7 + y * 5) * Math.cos(z * 6 - y * 3)); return [x * k, y * k, z * k]; }, cf: (x, y) => t.copy(l).lerp(h, clamp(y * .5 + .5 + (r() - .5) * .2)).getHex() }); for (let i = 0; i < 9; i++) { const a = i * 2.4, y = 1 - 2 * (i + .5) / 9, q = Math.sqrt(1 - y * y); b.push(Math.cos(a) * q * .78, y * .78, Math.sin(a) * q * .78); b.ico(.3, 0, { flat: true, rx: a, c: '#a8e2ff', r: .1, e: .35 }); b.pop(); } return b.build(); }
function debrisRoof() { const b = new Builder(), r = rng(2); b.box(3.4, .16, 2.4, { c: '#6b5138', r: .9 }); for (let i = 0; i < 5; i++) for (let k = 0; k < 6; k++) if (r() > .12) b.box(.56, .06, .55, { x: -1.42 + k * .57, y: .13 + (r()) * .04, z: -.98 + i * .48, rx: .10, c: ['#8f3b2e', '#a5483a', '#7a3127', '#b5604c'][r() * 4 | 0], r: .85, b: .015 }); for (let i = 0; i < 4; i++) b.box(.12, .22, 2.9, { x: -1.4 + i * .95, y: -.16, z: .1 * i, c: '#c99a5e', r: .9 }); b.box(.5, .7, .5, { x: .9, y: .4, z: .3, rz: .3, c: '#a0503e' }); return b.build(); }
function debrisTramp() { const b = new Builder(); b.tor(1.45, .08, 7, 26, { rx: Math.PI / 2, c: '#c8d0da', m: .95, r: .2 }); b.cyl(1.2, 1.2, .03, 24, { c: '#15161c', r: .6 }); b.tor(1.32, .13, 5, 26, { rx: Math.PI / 2, y: .02, sz: .35, c: '#2f8cff', r: .5, e: .2 }); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; b.cyl(.05, .05, 1.0, 6, { x: Math.cos(a) * 1.42, y: -.5, z: Math.sin(a) * 1.42, c: '#c8d0da', m: .95, r: .2 }); } return b.build(); }
function debrisCan() { const b = new Builder(); b.lathe([[0, -.75], [.50, -.75], [.56, -.6], [.62, .55], [.68, .58], [.68, .66]], 16, { c: '#7f8a96', m: .85, r: .35 }); for (let i = 0; i < 3; i++) b.tor(.57 + i * .025, .03, 5, 16, { rx: Math.PI / 2, y: -.42 + i * .36, c: '#a4aebb', m: .9, r: .3 }); b.cyl(.72, .74, .08, 16, { x: .55, y: .92, rz: -.6, c: '#98a3b0', m: .9, r: .3 }); b.box(.4, .34, .4, { x: -.1, y: .8, c: '#e8e2d2', rz: .4 }); b.box(.3, .4, .3, { x: .2, y: .85, z: .2, c: '#4b9a5a', rz: -.3 }); for (const s of [-1, 1]) b.tor(.14, .03, 5, 10, { x: s * .63, y: .2, c: '#ccd', m: .9, r: .3 }); return b.build(); }
function cone() { const b = new Builder(); b.box(.72, .07, .72, { y: .035, c: '#e4551a', b: .02 }); b.cone(.29, .95, 14, { y: .52, c: '#ff6a1c', r: .5, e: .35 }); b.cyl(.155, .215, .17, 14, { y: .50, c: '#fff', e: .7, open: true }); b.cyl(.085, .125, .13, 14, { y: .75, c: '#fff', e: .7, open: true }); return b.build(); }
function gremlin() { // faces +Z (toward the player)
  const b = new Builder(), sk = '#6a45e8', dk = '#2a1668', bob = () => [0, .07, 0, 0];
  b.sph(.62, 16, 12, { sy: 1.05, sz: .9, c: sk, r: .45, an: bob, cf: (x, y, z) => C(dk).lerp(C('#8d63ff'), clamp(y * .8 + .55)).getHex() }); b.sph(.46, 12, 9, { y: -.12, z: .24, sy: 1.05, sz: .8, c: '#c9b2ff', r: .6, an: bob });
  for (const s of [-1, 1]) {
    b.sph(.215, 12, 9, { x: s * .235, y: .25, z: .46, sy: 1.15, rz: s * .25, c: '#fff36a', e: 2.6, an: bob }); b.sph(.085, 8, 6, { x: s * .21, y: .22, z: .665, c: '#14062e', an: bob }); b.box(.36, .10, .16, { x: s * .25, y: .47, z: .54, rz: s * -.45, c: dk, an: bob, b: .04 });
    b.cone(.15, .62, 7, { x: s * .36, y: .78, rz: s * -.45, c: '#ffd23f', e: 1.0, an: bob }); b.cone(.10, .32, 5, { x: s * .68, y: .32, rz: s * -1.25, c: sk, an: bob });
    // bat wings
    const wing = (X, Y) => { const k = Math.max(0, Math.abs(X) - .5); return [0, k * .75, 0, 0]; }; const w = new THREE.BufferGeometry(); const P = [[.45, .15], [1.0, .85], [1.95, .75], [1.75, .15], [1.45, .28], [1.25, -.25], [.95, .02], [.7, -.35]].map(q => [q[0] * s, q[1]]); const v = []; for (let i = 1; i < P.length - 1; i++) { const T = s > 0 ? [P[0], P[i + 1], P[i]] : [P[0], P[i], P[i + 1]]; for (const q of T) v.push(q[0], q[1], -.18); for (const q of [T[0], T[2], T[1]]) v.push(q[0], q[1], -.20); } w.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); w.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(v.length / 3 * 2), 2)); w.computeVertexNormals(); b.add(w, { c: '#ff4fa0', r: .5, e: .55, an: wing });
    b.tube([[s * .45, .15, -.19], [s * 1.0, .87, -.19], [s * 1.95, .77, -.19]], .05, { c: dk, an: wing, ts: 8, rs: 5 }); b.sph(.14, 8, 6, { x: s * .52, y: -.32, z: .38, c: sk, an: bob }); b.sph(.15, 8, 6, { x: s * .22, y: -.70, z: .1, c: dk, an: bob });
  }
  b.box(.52, .15, .08, { y: -.14, z: .585, c: '#1b0630', an: bob, b: .05 }); for (let i = 0; i < 5; i++) b.cone(.05, .13, 4, { x: -.19 + i * .095, y: -.11 - (i % 2) * .05, z: .64, rx: i % 2 ? 0 : Math.PI, c: '#fff', e: .8, an: bob });
  b.tube([[0, -.4, -.5], [0, -.7, -.9], [.3, -.45, -1.2]], .06, { c: sk }); b.cone(.14, .3, 4, { x: .36, y: -.34, z: -1.24, rz: -.6, c: '#ffd23f', e: 1.6 });
  return b.build();
}
function cloudling() {
  const b = new Builder(), lo = C('#2c3358'), hi = C('#a9b8ea'), t = C('#000'); const w = (x, y, z) => [Math.sin(y * 3) * .03, .05, 0, x * 2]; const pf = (x, y, z, r) => b.ico(r, 2, { x, y, z, r: .9, an: w, cf: (X, Y) => t.copy(lo).lerp(hi, clamp((Y + .55) / 1.5)).getHex(), fn: (X, Y, Z) => { const k = 1 + .05 * Math.sin(X * 9 / r) * Math.sin(Y * 8 / r + Z * 7 / r); return [X * k, Y * k * .92, Z * k]; } });
  pf(0, .15, 0, .85); pf(-.85, -.05, .05, .6); pf(.85, -.05, .05, .6); pf(-.42, .62, -.05, .55); pf(.45, .56, -.05, .6); pf(-1.35, -.2, 0, .36); pf(1.35, -.2, 0, .36);
  for (const s of [-1, 1]) { b.sph(.20, 12, 8, { x: s * .32, y: .14, z: .74, sx: 1.15, c: '#7ff4ff', e: 3.2, an: w }); b.box(.50, .17, .22, { x: s * .34, y: .36, z: .82, rz: s * -.42, c: '#1b2146', an: w, b: .06 }); }
  b.box(.62, .13, .1, { y: -.26, z: .80, c: '#0c1030', an: w, b: .05 }); for (let i = 0; i < 6; i++) b.box(.07, .11, .05, { x: -.225 + i * .09, y: -.25 + (i % 2) * .04, z: .86, c: '#eaffff', e: 1.6, an: w, b: 0 });
  for (const s of [-1, 0, 1]) { b.push(s * .55, -.62, .2, 0, 0, s * .15); b.box(.10, .42, .06, { x: .06, y: 0, rz: .5, c: '#ffe94a', e: 3.4, b: 0 }); b.box(.10, .42, .06, { x: -.02, y: -.30, rz: .5, c: '#ffe94a', e: 3.4, b: 0 }); b.box(.26, .07, .06, { x: .02, y: -.15, rz: .1, c: '#ffe94a', e: 3.4, b: 0 }); b.pop(); }
  return b.build();
}
const bolt = () => { const b = new Builder(); b.sph(.17, 10, 8, { sz: 5.0, c: '#ffe08a', e: 7 }); b.sph(.09, 8, 6, { z: -.1, sz: 7.5, c: '#ffffff', e: 10 }); for (const s of [-1, 1]) b.box(.04, .34, .5, { x: 0, z: .45, rz: s * .785, c: '#ffb020', e: 5, b: 0 }); return b.build(); };
const iceshard = () => { const b = new Builder(); b.cone(.24, 1.5, 5, { rx: Math.PI / 2, z: .3, flat: true, c: '#c8f0ff', e: 1.1, r: .1 }); b.cone(.24, .5, 5, { rx: -Math.PI / 2, z: -.7, flat: true, c: '#7fd0ff', e: 1.1, r: .1 }); return b.build(); };
const zap = () => { const b = new Builder(); b.ico(.32, 0, { flat: true, c: '#ffffff', e: 7 }); for (let i = 0; i < 7; i++) b.cone(.11, .75, 4, { rx: i * 1.9, rz: i * 2.7, c: '#c06bff', e: 5 }); return b.build(); };
function bigWheel(R = 1) { const b = new Builder(); b.push(0, 0, 0, 0, 0, Math.PI / 2); b.lathe([[.5 * R, -.34 * R], [.86 * R, -.38 * R], [R, -.26 * R], [R, .26 * R], [.86 * R, .38 * R], [.5 * R, .34 * R]], 22, { c: '#17171b', r: .9 }); b.cyl(.56 * R, .56 * R, .56 * R, 14, { c: '#8a3d1c', m: .6, r: .5 }); for (const s of [-1, 1]) { b.tor(.55 * R, .06 * R, 6, 18, { rx: Math.PI / 2, y: s * .33 * R, c: '#ff7a1e', e: 1.4 }); b.cone(.20 * R, .42 * R, 7, { y: s * .46 * R, rx: s < 0 ? Math.PI : 0, c: '#c9ced8', m: .9, r: .25 }); for (let i = 0; i < 5; i++) { b.push(0, s * .31 * R, 0, 0, i * 1.2566, 0); b.box(.42 * R, .08 * R, .14 * R, { x: .32 * R, c: '#5b5f68', m: .8, r: .35 }); b.pop(); } } b.pop(); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; b.push(0, Math.cos(a) * R, Math.sin(a) * R, a, 0, 0); b.box(.34 * R, .14 * R, .17 * R, { x: (i % 2 ? .19 : -.19) * R, c: '#212228', r: .95, b: .03 * R }); b.pop(); } return b.build(); }
function coin() { const b = new Builder(); b.push(0, 0, 0, Math.PI / 2, 0, 0); b.cyl(.66, .66, .13, 26, { c: '#e09a18', m: .9, r: .22, e: .35 }); b.tor(.65, .075, 7, 26, { rx: Math.PI / 2, c: '#ffd45a', m: .95, r: .16, e: .55 }); b.pop(); for (const s of [0, Math.PI]) b.add(new THREE.CircleGeometry(.60, 26), { ry: s, z: s ? -.071 : .071, uv: 'coin', r: .35, m: .3, e: .25 }); return b.build(); }
function medal(key) {
  const b = new Builder(), col = COVERAGE[key]; const hex = (r, d, o) => b.cyl(r, r, d, 6, { rx: Math.PI / 2, ...o });
  b.push(0, 0, 0, 0, 0, 0); hex(1.10, .20, { c: C(col).multiplyScalar(.75).getHex(), m: .3, r: .3, e: .7 }); hex(1.0, .26, { c: '#ffffff', e: .35, r: .3 }); b.pop();
  for (const s of [0, Math.PI]) { const g = new THREE.CircleGeometry(.90, 6, Math.PI / 6 + Math.PI / 3); b.add(g, { ry: s, z: s ? -.135 : .135, uv: key, r: .5, e: .12 }); }
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + Math.PI / 6; b.sph(.11, 8, 6, { x: Math.cos(a) * 1.13, y: Math.sin(a) * 1.13, c: col, e: 3 }); }
  return b.build();
}
function neighborGeo() { // ring portal plus a waving neighbour on a welcome mat; drives through along z
  const b = new Builder(); b.tor(2.35, .13, 8, 36, { y: 1.9, c: '#4dffa0', e: 2.6 }); b.tor(2.08, .04, 6, 36, { y: 1.9, c: '#ffffff', e: 3 }); b.tor(2.62, .04, 6, 36, { y: 1.9, c: '#ffd966', e: 2.4 });
  b.push(0, 5.15, 0); b.cyl(.72, .72, .14, 24, { rx: Math.PI / 2, c: '#ffffff', e: .9 }); for (const s of [0, Math.PI]) b.add(new THREE.CircleGeometry(.64, 24), { ry: s, z: s ? -.08 : .08, uv: 'home' }); b.cone(.24, .45, 4, { y: -.98, rx: Math.PI, c: '#4dffa0', e: 3 }); b.pop();
  // person
  b.push(3.25, 0, .1, 0, -.25, 0, 1.18); b.box(1.3, .03, .9, { y: .015, c: '#6b4a30', r: .95, b: .01 }); person(b);
  b.pop(); return b.build();
}

// kind table: geometry, hitbox half extents, pool size, behaviour
const T = (geo, half, max, o = {}) => ({ geo, half, max, ...o });
const G = (x, y, z, s, c, a) => ({ x, y, z, s, c: C(c), a });
export const KINDS = {
  car: T(BUILD.car, [.93, .72, 2.15], 14, { veh: 1, rate: 24, paint: 1, blob: [2.5, 5.2], gl: [G(-0.6, 0.82, 2.36, 0.8, '#ff2a20', .45), G(0.6, 0.82, 2.36, 0.8, '#ff2a20', .45), G(-0.55, 0.63, -2.38, 1.2, '#ffe2b0', .38), G(0.55, 0.63, -2.38, 1.2, '#ffe2b0', .38)] }),
  suv: T(BUILD.suv, [1.02, .98, 2.3], 10, { veh: 1, rate: 24, paint: 1, blob: [2.7, 5.4], gl: [G(-0.79, 0.98, 2.38, 0.85, '#ff2a20', .45), G(0.79, 0.98, 2.38, 0.85, '#ff2a20', .45), G(-0.6, 0.85, -2.4, 1.2, '#ffe2b0', .38), G(0.6, 0.85, -2.4, 1.2, '#ffe2b0', .38)] }),
  semi: T(BUILD.semi, [1.28, 1.95, 6.8], 5, { veh: 1, rate: 24, paint: 1, blob: [3.3, 14.5], gl: [G(-1.0, 0.98, 7.0, 0.9, '#ff2a20', .45), G(1.0, 0.98, 7.0, 0.9, '#ff2a20', .45), G(-0.72, 1.13, -6.82, 1.2, '#ffe2b0', .38), G(0.72, 1.13, -6.82, 1.2, '#ffe2b0', .38)] }),
  reckless: T(BUILD.reckless, [1.0, .76, 2.35], 8, { veh: 1, rate: 24, blob: [2.7, 5.4], gl: [G(-.60, .84, 2.40, 1.2, '#ff2a20', .6), G(-.60, .71, -2.50, 1.5, '#ff4a20', .6), G(.60, .71, -2.50, 1.5, '#ff4a20', .6)] }),
  hail: T(hail, [.92, .92, .92], 24, { air: 1, blob: [2.2, 2.2], spin: [1.7, .8, 0], gl: [G(0, 0, -.5, 4.2, '#38a0ff', .45)] }),
  debris0: T(debrisRoof, [1.5, .8, 1.2], 6, { air: 1, blob: [3, 3], spin: [2.2, .6, 1.1] }),
  debris1: T(debrisTramp, [1.4, .8, 1.4], 6, { air: 1, blob: [3, 3], spin: [1.9, .4, 1.5] }),
  debris2: T(debrisCan, [.75, .85, .75], 6, { air: 1, blob: [2, 2], spin: [3.4, .2, 1.2] }),
  tree: T(fallenTree, [4, .9, .8], 6, { leaf: 1, rate: 3, blob: [8.8, 2.8], gl: [G(1.08, 1.33, .78, 1.2, '#ffa21e', .8), G(2.72, 1.33, .78, 1.2, '#ffa21e', .8)], blink: 1 }),
  deer: T(deer, [.45, 1.0, 1.0], 8, { anim: 1, rate: 13, blob: [1.3, 2.8], lit: 2.2, gl: [G(0, 1.9, -.95, 1.0, '#fff0c0', .7)], beam: ['#ff5a78', .95, 0], beamC: C('#ff4468') }),
  cone: T(cone, [.36, .5, .36], 24, { blob: [1, 1] }),
  gremlin: T(gremlin, [.85, .75, .6], 18, { anim: 1, rate: 15, air: 1, blob: [2, 1.6], bank: 1, gl: [G(-.23, .25, .6, .9, '#fff04a', .5), G(.23, .25, .6, .9, '#fff04a', .5)] }),
  cloudling: T(cloudling, [1.2, .85, .8], 12, { anim: 1, rate: 3.2, air: 1, blob: [3, 2.2], gl: [G(0, -.75, .2, 2.6, '#ffe04a', .28), G(0, .1, .7, 2.0, '#50d8ff', .32)] }),
  bolt: T(bolt, [.28, .28, .85], 70, { gl: [G(0, 0, 0, 1.7, '#ffb02a', .85)], noShadow: 1 }),
  iceshard: T(iceshard, [.3, .3, .7], 40, { gl: [G(0, 0, .3, 1.7, '#58c8ff', .7)], noShadow: 1, roll: 7 }),
  zap: T(zap, [.38, .38, .38], 30, { gl: [G(0, 0, 0, 2.4, '#a050ff', .95)], noShadow: 1, spin: [9, 12, 0] }),
  wheel: T(() => bigWheel(.95), [.45, .95, .95], 12, { air: 1, blob: [1.6, 2.6], gl: [G(0, 0, 0, 3.2, '#ff6a1e', .4)], rollx: 9 }),
  policy: T(coin, [.7, .7, .5], 50, { air: 1, face: 2.6, hover: .10, blob: [1.1, .9], blobK: .5, gl: [G(0, 0, -.4, 2.6, '#ffb020', .30)], minY: 1.0 }),
  neighbor: T(neighborGeo, [2.1, 2, 1.0], 4, { anim: 1, rate: 8, noShadow: 0, beam: ['#40ff9a', 1.6, 3.25], gl: [G(0, 1.9, 0, 6.5, '#28e080', .16)] }),
};
for (const k of Object.keys(COVERAGE)) KINDS['pu_' + k] = T(() => medal(k), [1.05, 1.05, .6], 4, { air: 1, face: 0, sway: .42, hover: .14, blob: [1.8, 1.4], blobK: .6, beam: [COVERAGE[k], 1.0, 0], gl: [G(0, 0, -.6, 4.6, COVERAGE[k], .20)], minY: 1.45, cover: k });

const _m = new THREE.Matrix4(), _l = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _one = new THREE.Vector3(1, 1, 1);
const DUMMY = [0, 0, 0];

export class Entities {
  constructor(atlas, group, leafMap) {
    this.atlas = atlas; this.carShadow = true;
    this.group = group; this.k = {}; this.mats = { a: uber({ instanced: true, map: atlas.map }), b: uber({ instanced: true, anim: true, map: atlas.map }), leaf: foliage(leafMap, false) }; for (const k in this.mats) this.mats[k].defines.CLEARFOG = 1; this.live = [];
    // contact shadows / landing markers
    const bg = new THREE.PlaneGeometry(1, 1); bg.rotateX(-Math.PI / 2); this.blobs = new THREE.InstancedMesh(bg, new THREE.ShaderMaterial({ uniforms: { uBend: U.uBend, uWorld: U.uWorld }, transparent: true, depthWrite: false,
      vertexShader: BEND_PARS + 'attribute float iA; varying vec2 vUv; varying float vA; void main(){ vUv=uv*2.0-1.0; vA=iA; vec4 w=instanceMatrix*vec4(position,1.0); gl_Position=projectionMatrix*viewMatrix*vec4(bendPos(w.xyz),1.0); }', fragmentShader: 'varying vec2 vUv; varying float vA; void main(){ vec2 q=max(abs(vUv)-.4,0.0)/.6; float a=pow(max(1.0-length(q),0.0),1.5)*vA; gl_FragColor=vec4(0.0,0.0,0.02,a); }' }), 90);
    this.blobA = new THREE.InstancedBufferAttribute(new Float32Array(90), 1); this.blobA.setUsage(THREE.DynamicDrawUsage); bg.setAttribute('iA', this.blobA); this.blobs.frustumCulled = false; this.blobs.renderOrder = -4; group.add(this.blobs);
    // vertical light beams for pickups and rescues
    const cg = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true); cg.translate(0, .5, 0); this.beams = new THREE.InstancedMesh(cg, new THREE.ShaderMaterial({ uniforms: { uBend: U.uBend, uWorld: U.uWorld, uFogDen: U.uFogDen }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: BEND_PARS + 'attribute vec3 iC; varying vec3 vC; varying float vY; varying float vF; uniform float uFogDen; void main(){ vC=iC; vY=position.y; vec4 w=instanceMatrix*vec4(position,1.0); vec4 mv=viewMatrix*vec4(bendPos(w.xyz),1.0); vec3 n=normalize(mat3(viewMatrix)*mat3(instanceMatrix)*vec3(normal.x,0.0,normal.z)); vF=sq(abs(dot(n,normalize(-mv.xyz))))*exp(-uFogDen*uFogDen*mv.z*mv.z*.4); gl_Position=projectionMatrix*mv; }', fragmentShader: 'varying vec3 vC; varying float vY; varying float vF; void main(){ gl_FragColor=vec4(vC*pow(1.0-vY,2.2)*vF*.24,1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }), 24);
    this.beamC = new THREE.InstancedBufferAttribute(new Float32Array(72), 3); this.beamC.setUsage(THREE.DynamicDrawUsage); cg.setAttribute('iC', this.beamC); this.beams.frustumCulled = false; this.beams.renderOrder = 54; group.add(this.beams);
    // lightning ground telegraph
    const mg = new THREE.PlaneGeometry(2, 2); mg.rotateX(-Math.PI / 2); this.marks = new THREE.InstancedMesh(mg, new THREE.ShaderMaterial({ uniforms: { uBend: U.uBend, uWorld: U.uWorld }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: BEND_PARS + 'attribute float iA; varying vec2 vUv; varying float vA; void main(){ vUv=uv*2.0-1.0; vA=iA; vec4 w=instanceMatrix*vec4(position,1.0); gl_Position=projectionMatrix*viewMatrix*vec4(bendPos(w.xyz),1.0); }',
      fragmentShader: `varying vec2 vUv; varying float vA; uniform vec4 uWorld; void main(){ float r=length(vUv), t=uWorld.y, aa=min(fwidth(r)*1.2,.16); float an=atan(vUv.y,vUv.x); float ring=smoothstep(.10+aa,.05,abs(r-.84)); float dash=smoothstep(.06,.0,abs(r-.64))*step(.45,fract(an*1.273+t*(.6+vA*2.0))); float fill=step(r,.72*vA)*(.35+.4*smoothstep(.72*vA-.12,.72*vA,r));
        vec2 q=vUv*vec2(1.0,-1.0)*1.7; float b1=step(abs(q.x-(q.y-.05)*.45-.05),.17)*step(0.0,q.y)*step(q.y,.62); float b2=step(abs(q.x-(q.y+.05)*.45+.05),.17)*step(q.y,.08)*step(-.62,q.y)*step(-.62-q.y*.0,q.y); float ic=max(b1,b2*smoothstep(-.62,-.60,q.y)); float pl=.85+.15*sin(t*(6.0+vA*8.0)); vec3 c=mix(vec3(.55,1.15,2.2),vec3(2.4,.10,.35),smoothstep(.15,.75,vA)); float a=max(max(ring,dash),fill)*pl; float disc=smoothstep(1.0,.97-aa,r); vec3 o=c*a*1.5+vec3(2.2)*ic; float al=max(max(a*.75,ic),.80); /* dark pad so it reads on bright roads */ gl_FragColor=vec4((o+vec3(.004,.006,.02))*disc,al*disc);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }), 20);
    this.markA = new THREE.InstancedBufferAttribute(new Float32Array(20), 1); this.markA.setUsage(THREE.DynamicDrawUsage); mg.setAttribute('iA', this.markA); this.marks.frustumCulled = false; this.marks.renderOrder = -3; group.add(this.marks);
  }
  mesh(kind) {
    let K = this.k[kind]; if (K) return K; const D = KINDS[kind], geo = D.geo();
    const tint = new THREE.InstancedBufferAttribute(new Float32Array(D.max * 3).fill(1), 3), fx = new THREE.InstancedBufferAttribute(new Float32Array(D.max * 4), 4); tint.setUsage(THREE.DynamicDrawUsage); fx.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iTint', tint); geo.setAttribute('iFx', fx);
    const im = new THREE.InstancedMesh(geo, D.veh ? vehicleMat(kind, this.atlas) : D.leaf ? this.mats.leaf : D.anim ? this.mats.b : this.mats.a, D.max); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; im.castShadow = !D.noShadow && (this.carShadow || !D.veh); im.receiveShadow = !D.noShadow; im.count = 0; im.visible = false; this.group.add(im);
    return this.k[kind] = { D, im, tint, fx, live: [], free: [] };
  }
  setShadows(on) { this.carShadow = on; for (const k in this.k) { const K = this.k[k]; if (K.im) K.im.castShadow = !K.D.noShadow && (on || !K.D.veh); } }
  handle(kind) {
    const E = this, h = { kind, obj: new THREE.Object3D(), half: { x: 1, y: 1, z: 1 }, cy: 0, _f: 0, _t: 0, _st: {}, _key: kind, _live: false, _tint: new THREE.Color(1, 1, 1), _r: 1, _seed: 0, _sw: 0,
      flash() { h._f = 1; }, set(n, v) { h._st[n] = v; } }; return h;
  }
  spawn(kind, opts = {}) {
    let key = kind; if (kind === 'debris') key = 'debris' + ((opts.variant ?? (Math.random() * 3 | 0)) % 3);
    const isMark = kind === 'lightning_mark'; const K = isMark ? (this.k.mark || (this.k.mark = { live: [], free: [], D: { max: 20 } })) : KINDS[key] ? this.mesh(key) : null; if (!K) throw new Error('gfx.spawn: unknown kind ' + kind);
    const h = K.free.pop() || this.handle(kind); h.kind = kind; h._key = isMark ? 'mark' : key; h._f = 0; h._t = 0; h._live = true; h._seed = Math.random() * 6.28; for (const s in h._st) h._st[s] = 0;
    h.obj.position.set(opts.x || 0, opts.y ?? 0, opts.z ?? -160); h.obj.rotation.set(0, 0, 0); h.obj.scale.set(1, 1, 1); h.obj.visible = true; h._r = opts.size || opts.scale || 1; h._w = 1; h._mir = opts.side < 0 ? -1 : 1;
    const H = isMark ? [opts.radius || 2, .2, opts.radius || 2] : K.D.half; h.half.x = H[0] * (isMark ? 1 : h._r); h.half.y = H[1] * (isMark ? 1 : h._r); h.half.z = H[2] * (isMark ? 1 : h._r);
    h.cy = isMark || (K.D.air || K.D.noShadow) && kind !== 'neighbor' ? 0 : h.half.y; if (isMark) h._r = opts.radius || 2; if (key === 'tree') { const w = opts.width || 8; h._w = w / 8; h.half.x = w / 2; }
    if (!isMark && K.D.paint) h._tint.set(opts.color || PAINTS[Math.random() * PAINTS.length | 0]); else h._tint.set(opts.color && !isMark ? opts.color : 0xffffff);
    if (K.live.length >= K.D.max) { const o = K.live.shift(), j = this.live.indexOf(o); if (j >= 0) this.live.splice(j, 1); o._live = false; o._lost = true; } h._lost = false; K.live.push(h); this.live.push(h); return h;
  }
  release(h) { if (!h || !h.kind) return; const K = this.k[h._key]; if (!K) return; const i = K.live.indexOf(h); if (i >= 0) K.live.splice(i, 1); const j = this.live.indexOf(h); if (j >= 0) this.live.splice(j, 1); if (h._live || h._lost) { h._live = false; h._lost = false; K.free.push(h); } }
  update(dt, P, speed, emitOK) {
    for (const h of this.live) {
      h._t += dt; if (h._f > 0) h._f = Math.max(0, h._f - dt * 7); const p = h.obj.position; h._sw = damp(h._sw, h._st.swerve || 0, 8, dt);
      if (!emitOK || p.z > 8 || p.z < -120) continue;
      if (h.kind === 'reckless') { if (Math.random() < dt * 22) { const k = .08 + Math.random() * .06, c = Math.cos(h.obj.rotation.y); P.emit(3, p.x + (Math.random() - .5) * .8, .9, p.z + 2.2 * c, (Math.random() - .5), 1.4, 2, 1.0, .35, 1.7, k, k, k, 0, .4, .8, 1); if (Math.random() < .3) P.emit(1, p.x, .4, p.z + 2.3 * c, (Math.random() - .5) * 4, 2, 5, .4, .04, .02, 3.4, 1.4, .3, 1, -10); } }
      else if (h.kind === 'hail') { if (p.y > 1.4 && Math.random() < dt * 40) P.emit(3, p.x + (Math.random() - .5) * .8, p.y + .8, p.z, 0, 1, 0, .6, .4, 1.0, .65, .85, 1.1, .3, 0, 1); }
      else if (h.kind === 'wheel') { if (Math.random() < dt * 45) P.emit(2, p.x, p.y + (Math.random() - .3) * .8, p.z - .6, 0, 1.5, -6, .4, .4, .9, 1, 1, 1, .8, 0, 1, 1); }
      else if (h.kind === 'zap') { if (Math.random() < dt * 30) P.emit(1, p.x, p.y, p.z, (Math.random() - .5) * 8, (Math.random() - .5) * 8, (Math.random() - .5) * 8, .25, .04, .02, 1.8, .8, 3.4, 1); }
      else if (h._key.charCodeAt(0) === 112 && h._key.charCodeAt(1) === 117) { if (Math.random() < dt * 9) { const a = Math.random() * 6.28, c = this.k[h._key].D.gl[0].c; P.emit(5, p.x + Math.cos(a) * 1.3, Math.max(p.y, 1.4) + Math.sin(a) * 1.2, p.z, 0, .9, 0, .6, .3, .06, c.r * 2, c.g * 2, c.b * 2, 1); } }
      else if (h.kind === 'cloudling' && (h._st.charge || 0) > .3) { if (Math.random() < dt * 40) P.emit(1, p.x + (Math.random() - .5) * 2, p.y - .6, p.z + .5, (Math.random() - .5) * 5, -3, 2, .2, .05, .02, 3.2, 3, .8, 1); }
    }
  }
  sync(time, glows, night) {
    let nb = 0, nw = 0, nm = 0;
    for (const key in this.k) {
      const K = this.k[key], L = K.live; if (key === 'mark') { for (const h of L) { if (!h.obj.visible || nm >= 20) continue; const p = h.obj.position, c = clamp(h._st.charge ?? 0); _m.compose(_v.set(p.x, .06, p.z), _q.identity(), _s.set(h._r, 1, h._r)); this.marks.setMatrixAt(nm, _m); this.markA.array[nm++] = c; if (nw < 24) { _m.compose(_v.set(p.x, 0, p.z), _q.identity(), _s.set(h._r * .5, 7, h._r * .5)); this.beams.setMatrixAt(nw, _m); const a = this.beamC.array; a[nw * 3] = lerp(.5, 2.4, c); a[nw * 3 + 1] = lerp(1.2, .15, c); a[nw * 3 + 2] = lerp(2.6, .5, c); nw++; } } continue; }
      const D = K.D; let n = 0;
      for (const h of L) {
        const o = h.obj; if (!o.visible) continue; const p = o.position; const t = h._t, sd = h._seed;
        let ly = 0, rx = 0, ry = 0, rz = 0; if (D.minY && p.y < D.minY) ly = D.minY - p.y;
        if (D.hover) ly += Math.sin(t * 3 + sd) * D.hover; if (D.sway) ry = Math.sin(t * 2.1 + sd) * D.sway; if (D.face) ry = t * D.face + p.z * .12; if (D.spin) { rx = t * D.spin[0] + sd; ry = t * D.spin[1]; rz = t * D.spin[2]; } if (D.rollx) rx = t * D.rollx; if (D.roll) rz = t * D.roll; if (D.bank) { rz = Math.sin(t * 2.3 + sd) * .16; rx = .08; }
        const jolt = D.paint || key === 'reckless' ? Math.sin(t * 21 + sd) * .008 : 0; if (key === 'reckless') { rz = h._sw * .16 + Math.sin(t * 9) * .02; ry = -h._sw * .18; }
        let ch = h._st.charge || 0, sh = 1; if (key === 'neighbor' && p.z > -6) { ch = -.36 * clamp((p.z + 6) / 6); sh = 1 - .98 * clamp((p.z - 2) / 5); } // the ring dims and closes behind you instead of flashing past the lens
        const pul = 1 + ch * .10 * Math.sin(t * 40) + h._f * .10; o.updateMatrix();
        _l.compose(_v.set(0, (ly + jolt) / (o.scale.y || 1), 0), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(h._r * h._w * h._mir * pul * sh, h._r * pul * sh, h._r * pul * sh)); _m.multiplyMatrices(o.matrix, _l); K.im.setMatrixAt(n, _m);
        K.tint.array[n * 3] = h._tint.r; K.tint.array[n * 3 + 1] = h._tint.g; K.tint.array[n * 3 + 2] = h._tint.b; if (D.lit && night) for (let i = 0; i < 3; i++) K.tint.array[n * 3 + i] *= D.lit; /* headlights pick deer out of the dark */ const f = n * 4, F = K.fx.array; F[f] = h._f; F[f + 1] = t * (D.rate || 0) + sd; F[f + 2] = ch; F[f + 3] = h._st.damage || 0; n++;
        if (D.blob && nb < 90 && p.z < 9) { const hgt = D.air ? Math.max(0, p.y - D.half[1]) : 0, k = 1 / (1 + hgt * .10), sc = h._r * (1 + hgt * .05); _q.setFromAxisAngle(_v.set(0, 1, 0), o.rotation.y); _m.compose(_v.set(p.x, .035, p.z), _q, _s.set(D.blob[0] * sc * h._w, 1, D.blob[1] * sc)); this.blobs.setMatrixAt(nb, _m); this.blobA.array[nb++] = .60 * k * (D.blobK || 1); }
        if (D.gl && p.z < 8 && p.z > -150 && (night || !D.lit)) { const c = Math.cos(o.rotation.y), s = Math.sin(o.rotation.y), sc = h._r * (o.scale.x || 1); const bk = D.blink ? (Math.sin(t * 9) > 0 ? 1 : .12) : 1; for (const g of D.gl) { const X = g.x * sc * h._w, Z = g.z * sc; if (g.z < -1 && c > .3 && !night) continue; glows.add(p.x + X * c + Z * s, p.y + ly + g.y * sc, p.z - X * s + Z * c, g.s * sc, g.c.r, g.c.g, g.c.b, g.a * bk * (1 + ch * 2)); } }
        if (D.beam && nw < 24) { _m.compose(_v.set(p.x + D.beam[2] * h._mir, 0, p.z), _q.identity(), _s.set(D.beam[1], 13, D.beam[1])); this.beams.setMatrixAt(nw, _m); const g = D.beamC || D.gl[0].c, a = this.beamC.array; a[nw * 3] = g.r; a[nw * 3 + 1] = g.g; a[nw * 3 + 2] = g.b; nw++; }
      }
      if (K.im.count || n) { K.im.count = n; K.im.visible = n > 0; K.im.instanceMatrix.needsUpdate = K.tint.needsUpdate = K.fx.needsUpdate = true; }
    }
    this.blobs.count = nb; this.blobs.visible = nb > 0; this.blobs.instanceMatrix.needsUpdate = this.blobA.needsUpdate = true; this.beams.count = nw; this.beams.visible = nw > 0; this.beams.instanceMatrix.needsUpdate = this.beamC.needsUpdate = true; this.marks.count = nm; this.marks.visible = nm > 0; this.marks.instanceMatrix.needsUpdate = this.markA.needsUpdate = true;
  }
}
