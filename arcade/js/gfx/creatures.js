// White-tailed deer and the waving neighbour, modelled as elliptical sweeps along bones.
import * as THREE from 'three';
import { Builder, clamp } from './core.js';
import { skin } from './truck.js';
const C = (h) => new THREE.Color(h);
// stations: [x, y, z, half width, half depth]
export function sweep(b, st, seg, o) {
  const V = st.map(s => new THREE.Vector3(s[0], s[1], s[2])), S = [], X = new THREE.Vector3(1, 0, 0);
  for (let i = 0; i < V.length; i++) { const t = V[Math.min(i + 1, V.length - 1)].clone().sub(V[Math.max(i - 1, 0)]).normalize(), a = X.clone().addScaledVector(t, -t.x).normalize(), u = new THREE.Vector3().crossVectors(t, a); S.push([a, u]); }
  const g = skin(st.length - 1, seg, (i, j) => { const a = j / seg * Math.PI * 2, c = Math.cos(a) * st[i][3], s = Math.sin(a) * st[i][4], [A, B] = S[i], p = V[i]; return [p.x + A.x * c + B.x * s, p.y + A.y * c + B.y * s, p.z + A.z * c + B.z * s]; }, true);
  const N = g.attributes.normal, P = g.attributes.position, m = (st.length >> 1) * (seg + 1); if (N.getX(m) * (P.getX(m) - V[st.length >> 1].x) + N.getY(m) * (P.getY(m) - V[st.length >> 1].y) + N.getZ(m) * (P.getZ(m) - V[st.length >> 1].z) < 0) { const I = g.index.array; for (let i = 0; i < I.length; i += 3) { const q = I[i]; I[i] = I[i + 2]; I[i + 2] = q; } for (let i = 0; i < N.array.length; i++) N.array[i] *= -1; }
  return b.add(g, o);
}
export function deer() { // faces -Z
  const b = new Builder(), coat = C('#7d5c3c'), dark = C('#4c3522'), pale = C('#d9c9ae'), t = C('#000'), F = { r: .92 }, bob = () => [0, .10, 0, 1.2];
  const hide = (lo, hi) => (x, y, z) => t.copy(pale).lerp(coat, clamp((y - lo) / (hi - lo))).lerp(dark, clamp((y - 1.30) * 2.2) * .55).offsetHSL(0, 0, Math.sin(x * 40 + z * 31) * Math.sin(y * 37) * .012).getHex();
  sweep(b, [[0, 1.18, .82, .03, .03], [0, 1.20, .76, .13, .17], [0, 1.18, .58, .19, .24], [0, 1.14, .30, .185, .225], [0, 1.10, 0, .195, .235], [0, 1.09, -.30, .19, .26], [0, 1.14, -.50, .16, .25], [0, 1.22, -.62, .10, .17]], 12, { ...F, cf: hide(.90, 1.06), an: bob });
  sweep(b, [[0, 1.18, -.44, .13, .21], [0, 1.38, -.60, .10, .155], [0, 1.60, -.74, .075, .11], [0, 1.78, -.84, .068, .09], [0, 1.86, -.88, .05, .06]], 10, { ...F, cf: (x, y, z) => t.copy(coat).lerp(pale, clamp((-z - .84 + (y - 1.7) * .5) * 7)).getHex(), an: bob });
  sweep(b, [[0, 1.89, -.76, .03, .03], [0, 1.91, -.80, .075, .08], [0, 1.89, -.92, .082, .085], [0, 1.84, -1.04, .055, .06], [0, 1.80, -1.16, .038, .042], [0, 1.785, -1.21, .024, .026]], 10, { ...F, cf: (x, y, z) => (z < -1.17 ? C('#17110d') : t.copy(coat).lerp(pale, clamp((1.83 - y) * 14) * .8)).getHex(), an: bob });
  for (const s of [-1, 1]) {
    b.add(new THREE.ConeGeometry(.05, .19, 6), { ...F, x: s * .125, y: 1.985, z: -.79, rz: s * -1.0, rx: -.2, sz: .45, c: '#6a4d33', an: bob }); b.sph(.018, 7, 5, { x: s * .073, y: 1.91, z: -.94, c: '#ffe2a0', e: 1.6, r: .1, an: bob });
    const A = { c: '#b9a27e', r: .6, rs: 5, an: bob }; b.tube([[s * .035, 1.95, -.82], [s * .11, 2.10, -.74], [s * .21, 2.24, -.77], [s * .22, 2.38, -.92]], .015, { ...A, ts: 8 }); b.tube([[s * .12, 2.11, -.74], [s * .11, 2.27, -.80]], .010, { ...A, ts: 2 }); b.tube([[s * .19, 2.21, -.76], [s * .18, 2.38, -.79]], .010, { ...A, ts: 2 });
    const leg = (x, z, ph, hind) => { const an = (X, Y) => { const k = clamp(.95 - Y, 0, 1); return [0, Math.max(0, k - .5) * .15, k * .72, ph]; }, cf = (X, Y) => (Y < .07 ? C('#15100c') : t.copy(coat).lerp(dark, clamp((.6 - Y) * 1.2)).getHex && t).getHex();
      sweep(b, hind ? [[x, 1.10, z, .085, .16], [x, .88, z - .03, .075, .12], [x, .68, z + .06, .045, .06], [x, .54, z + .11, .032, .038], [x, .30, z + .06, .024, .027], [x, .09, z + .03, .028, .032], [x, .0, z, .03, .045]] : [[x, 1.02, z, .07, .10], [x, .80, z + .02, .052, .07], [x, .56, z, .034, .04], [x, .32, z, .024, .027], [x, .09, z, .027, .032], [x, .0, z - .03, .03, .045]], 7, { ...F, cf, an }); };
    leg(s * .11, -.42, s < 0 ? 0 : .7, false); leg(s * .115, .56, s < 0 ? 3.3 : 4.0, true);
  }
  sweep(b, [[0, 1.30, .76, .04, .03], [0, 1.44, .84, .07, .035], [0, 1.58, .86, .05, .025], [0, 1.64, .85, .012, .01]], 7, { ...F, c: '#f1ece0', an: bob }); // raised white flag
  return b.build();
}
export function person(b) { // about 1.75 m, faces +Z, right arm waves
  const hop = () => [0, .02, 0, 1], SK = { c: '#b98058', r: .6 }, SH = { r: .88, cf: (x, y, z) => { const p = (Math.floor(x * 14) + Math.floor(y * 14)) & 1, q = Math.floor(y * 14) & 1; return C(p ? '#8e2f2a' : q ? '#6b211f' : '#a8463a').getHex(); } }, JN = { c: '#34486b', r: .9 };
  for (const s of [-1, 1]) { sweep(b, [[s * .09, .92, 0, .095, .11], [s * .10, .70, .01, .08, .09], [s * .105, .48, .02, .062, .068], [s * .11, .28, 0, .055, .062], [s * .115, .10, -.01, .058, .066]], 9, { ...JN, an: hop }); sweep(b, [[s * .115, .06, -.10, .035, .04], [s * .115, .07, -.03, .05, .06], [s * .12, .05, .08, .048, .042], [s * .12, .035, .17, .03, .025]], 8, { c: '#4a3222', r: .7 }); }
  sweep(b, [[0, .88, 0, .165, .115], [0, 1.02, 0, .155, .11], [0, 1.20, .01, .175, .12], [0, 1.36, .01, .195, .115], [0, 1.45, 0, .15, .085], [0, 1.50, 0, .06, .06]], 14, { ...SH, an: hop }); b.cyl(.165, .165, .035, 14, { y: .92, sz: .72, c: '#2a1c12', r: .6, an: hop });
  sweep(b, [[0, 1.46, 0, .052, .055], [0, 1.55, .01, .05, .055]], 8, { ...SK, an: hop }); sweep(b, [[0, 1.535, .035, .04, .04], [0, 1.58, .025, .066, .078], [0, 1.65, .012, .078, .096], [0, 1.72, .005, .076, .094], [0, 1.77, 0, .05, .06], [0, 1.785, 0, .01, .01]], 12, { ...SK, an: hop });
  b.sph(.014, 6, 5, { y: 1.645, z: .108, sz: 1.3, ...SK, an: hop }); for (const s of [-1, 1]) { b.sph(.010, 6, 5, { x: s * .029, y: 1.672, z: .096, c: '#14100d', r: .1, an: hop }); b.sph(.018, 6, 5, { x: s * .078, y: 1.655, z: 0, sx: .5, ...SK, an: hop }); } b.box(.045, .008, .01, { y: 1.603, z: .098, c: '#f3e6dc', b: 0, an: hop });
  b.sph(.090, 14, 7, { y: 1.70, z: 0, th: 1.55, sz: 1.12, c: '#17204f', r: .85, an: hop }); b.box(.13, .012, .09, { y: 1.715, z: .125, rx: .16, c: '#17204f', r: .85, b: .005, an: hop }); b.box(.05, .03, .008, { y: 1.745, z: .094, rx: -.3, c: '#d9a233', b: 0, an: hop }); b.sph(.088, 10, 6, { y: 1.665, z: -.022, sz: .95, sy: .8, c: '#35251a', r: .95, an: hop });
  const wave = (x, y) => { const k = clamp(y - 1.42, 0, 1); return [-k * .55, 0, 0, 0]; };
  sweep(b, [[.17, 1.42, 0, .058, .062], [.27, 1.36, .02, .052, .056], [.33, 1.44, .05, .045, .05], [.33, 1.62, .07, .038, .042], [.32, 1.70, .08, .034, .038]], 8, { ...SH, an: wave }); sweep(b, [[.32, 1.68, .08, .026, .03], [.32, 1.76, .085, .040, .022], [.32, 1.83, .085, .044, .016], [.32, 1.90, .085, .036, .010]], 7, { ...SK, an: wave });
  sweep(b, [[-.17, 1.42, 0, .058, .062], [-.24, 1.24, -.01, .05, .055], [-.27, 1.08, .02, .042, .046], [-.26, .94, .06, .034, .038]], 8, { ...SH, an: hop }); sweep(b, [[-.26, .95, .06, .024, .028], [-.26, .86, .075, .022, .038], [-.255, .78, .08, .014, .026]], 7, { ...SK, an: hop });
}
