// Leaf, needle and grass cards: painted alpha textures plus branching tree builders.
import * as THREE from 'three';
import { Builder, rng, lerp, clamp } from './core.js';

const S = 1024, H = S / 2;
// atlas cells (u0, v0, u1, v1): broadleaf A, broadleaf B, needle bough, grass tuft + bark strip
const cell = (x, y, w, h) => [(x + 2) / S, 1 - (y + h - 2) / S, (x + w - 2) / S, 1 - (y + 2) / S];
export const LEAF = { a: cell(0, 0, H, H), b: cell(H, 0, H, H), pine: cell(0, H, H, H), grass: cell(H, H, H, H - 130), bark: cell(H, S - 126, H - 110, 126), vine: cell(H, 0, H, H) };

export function makeLeafAtlas(aniso) {
  const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), r = rng(77);
  const leaf = (x, y, l, w, a, col, vein) => {
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * .25, -w, l * .7, -w * .8, l, 0); g.bezierCurveTo(l * .7, w * .8, l * .25, w, 0, 0); g.fill();
    g.fillStyle = 'rgba(0,0,0,.13)'; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * .25, w, l * .7, w * .8, l, 0); g.fill(); g.strokeStyle = vein; g.lineWidth = 1.4; g.beginPath(); g.moveTo(0, 0); g.lineTo(l * .92, 0); g.stroke(); g.restore();
  };
  const cluster = (X, Y, n, len, tight) => { // twigs radiating from the lower middle, leaves along them
    const tw = []; for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + (i - 4) * .36 + (r() - .5) * .2, L = 130 + r() * 80; tw.push([a, L]); g.strokeStyle = '#4b3a28'; g.lineWidth = 5; g.beginPath(); g.moveTo(X + 256, Y + 300); g.quadraticCurveTo(X + 256 + Math.cos(a) * L * .5, Y + 300 + Math.sin(a) * L * .5 + 14, X + 256 + Math.cos(a) * L, Y + 300 + Math.sin(a) * L); g.stroke(); }
    for (let i = 0; i < n; i++) { const [a, L] = tw[r() * 9 | 0], t = Math.pow(r(), .7), px = X + 256 + Math.cos(a) * L * t + (r() - .5) * tight, py = Y + 285 + Math.sin(a) * L * t + (r() - .5) * tight; const d = Math.hypot(px - X - 256, py - Y - 256); if (d > 205) continue; const v = 118 + i / n * 95 + (r() - .5) * 60, wm = (r() - .5) * 26; leaf(px, py, len * (.7 + r() * .6), len * (.24 + r() * .12), r() * 6.28, `rgb(${clamp(v + wm, 0, 255) | 0},${clamp(v, 0, 255) | 0},${clamp(v * .72, 0, 255) | 0})`, 'rgba(255,255,235,.28)'); }
  };
  cluster(0, 0, 210, 46, 95); cluster(H, 0, 120, 72, 110);
  // pine bough: central stem with side twigs bristling with needles
  { const X = 0, Y = H; const needles = (x0, y0, x1, y1, L, n) => { for (let i = 0; i < n; i++) { const t = i / n, x = lerp(x0, x1, t), y = lerp(y0, y1, t), a = Math.atan2(y1 - y0, x1 - x0) + (i % 2 ? 1 : -1) * (.5 + r() * .55), l = L * (.65 + r() * .5) * (1 - t * .35), v = 88 + r() * 105; g.strokeStyle = `rgb(${v * .86 | 0},${v | 0},${v * .72 | 0})`; g.lineWidth = 2.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } };
    g.strokeStyle = '#4a3524'; g.lineWidth = 8; g.beginPath(); g.moveTo(X + 256, Y + 505); g.lineTo(X + 256, Y + 30); g.stroke();
    for (let i = 0; i < 15; i++) { const t = i / 15, y = Y + 480 - t * 430; for (const s of [-1, 1]) { const L = (1 - t * .78) * 215, ex = X + 256 + s * L, ey = y - L * .42; g.lineWidth = 3.5; g.strokeStyle = '#4a3524'; g.beginPath(); g.moveTo(X + 256, y); g.lineTo(ex, ey); g.stroke(); needles(X + 256, y, ex, ey, 40, 46); } } needles(X + 256, Y + 490, X + 256, Y + 40, 36, 90); }
  // grass tuft
  { const X = H, Y = H, h = H - 130; for (let i = 0; i < 190; i++) { const x = X + 40 + r() * 432, top = Y + 20 + r() * 170 + Math.abs(x - X - 256) * .5, v = 100 + r() * 110, b = (r() - .5) * 80; g.strokeStyle = `rgb(${v | 0},${v * .98 | 0},${v * .62 | 0})`; g.lineWidth = 3 + r() * 3; g.beginPath(); g.moveTo(x, Y + h); g.quadraticCurveTo(x + b * .2, (top + Y + h) / 2, x + b, Math.min(top, Y + h - 20)); g.stroke(); } }
  // bark
  { const X = H, Y = S - 126; g.fillStyle = '#7d6a58'; g.fillRect(X, Y, H, 126); for (let i = 0; i < 260; i++) { const v = r() < .5 ? 40 : 150; g.fillStyle = `rgba(${v},${v * .86 | 0},${v * .7 | 0},.35)`; g.fillRect(X + r() * H, Y + r() * 126, 2 + r() * 5, 20 + r() * 70); } }
  g.fillStyle = '#fff'; g.fillRect(S - 104, S - 124, 104, 124); // untextured parts sample this patch
  // bleed colour into transparent texels so mips do not go dark
  const im = g.getImageData(0, 0, S, S), d = im.data; for (let q = 0; q < 4; q++) { const x0 = (q % 2) * H, y0 = (q >> 1) * H; let R = 0, G = 0, B = 0, n = 0; for (let y = y0; y < y0 + H; y += 3) for (let x = x0; x < x0 + H; x += 3) { const k = (y * S + x) * 4; if (d[k + 3] > 200) { R += d[k]; G += d[k + 1]; B += d[k + 2]; n++; } } R /= n; G /= n; B /= n; for (let y = y0; y < y0 + H; y++) for (let x = x0; x < x0 + H; x++) { const k = (y * S + x) * 4, a = d[k + 3]; if (a < 128) { d[k] = R; d[k + 1] = G; d[k + 2] = B; if (a < 1) d[k + 3] = 1; } } }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer.slice(0)), S, S, THREE.RGBAFormat); // data texture avoids premultiply loss
  { const src = t.image.data, row = S * 4, tmp = new Uint8Array(row); for (let y = 0; y < H; y++) { const a = y * row, b = (S - 1 - y) * row; tmp.set(src.subarray(a, a + row)); src.copyWithin(a, b, b + row); src.set(tmp, b); } }
  t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.needsUpdate = true; return t;
}

const BARK = { rect: LEAF.bark, r: .95 };
const swayAt = (x, y, z) => [y * .013, y * .004, y * .009, x * .8 + z * .6];
function limb(b, p0, p1, r0, r1, seg = 6) { const a = new THREE.Vector3(...p0), c = new THREE.Vector3(...p1), d = c.clone().sub(a), l = d.length(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), e = new THREE.Euler().setFromQuaternion(q), m = a.add(c).multiplyScalar(.5); b.cyl(r1, r0, l, seg, { ...BARK, x: m.x, y: m.y, z: m.z, rx: e.x, ry: e.y, rz: e.z, c: '#8f8274', open: true }); }

// broadleaf tree: tapering trunk, two orders of limbs, leaf cards gathered at limb ends
export function broadleaf(seed, { h = 6, spread = 2, cards = 90, trunk = .16, clear = 2.1, size = 1.15, cellName = 'a' } = {}) {
  const b = new Builder(), r = rng(seed), tips = []; const fork = [(r() - .5) * .25, clear + .3, (r() - .5) * .25]; limb(b, [0, -.1, 0], fork, trunk, trunk * .72, 8); limb(b, fork, [fork[0] * 1.6, h * .72, fork[2] * 1.5], trunk * .7, trunk * .2, 6); tips.push([fork[0] * 1.6, h * .86, fork[2] * 1.5]);
  const n = 6; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + r() * .6, up = lerp(.35, .95, r()), L = spread * (.62 + r() * .35), y0 = clear + r() * (h - clear) * .28, s0 = [fork[0], y0, fork[2]], e = [Math.cos(a) * L, y0 + (h - y0) * up * .62, Math.sin(a) * L]; limb(b, s0, e, trunk * .42, trunk * .12, 5); tips.push(e); for (let k = 0; k < 2; k++) { const a2 = a + (k ? .7 : -.7) + (r() - .5) * .4, e2 = [e[0] * .72 + Math.cos(a2) * L * .5, e[1] + (r() - .1) * h * .15, e[2] * .72 + Math.sin(a2) * L * .5]; limb(b, [e[0] * .6 + fork[0] * .4, lerp(y0, e[1], .6), e[2] * .6 + fork[2] * .4], e2, trunk * .2, trunk * .06, 4); tips.push(e2); } }
  const cy = lerp(clear, h, .52); for (let i = 0; i < cards; i++) { const t = tips[i % tips.length], a = r() * 6.283, q = Math.acos(2 * r() - 1), R = .75 * Math.cbrt(r()) * size, x = t[0] + Math.sin(q) * Math.cos(a) * R, y = Math.max(clear * .92, t[1] + Math.cos(q) * R * .75), z = t[2] + Math.sin(q) * Math.sin(a) * R, sz = size * (.75 + r() * .5);
    // darker inside and underneath, brighter at the sunlit rim
    const out = clamp(Math.hypot(x, (y - cy) * 1.1, z) / (spread * 1.15)), v = lerp(.34, 1, out) * lerp(.72, 1.06, clamp((y - clear) / (h - clear))) * (.86 + r() * .28); const c = new THREE.Color(v, v, v).getHex();
    b.quad(sz * 1.5, sz * 1.5, { x, y, z, rx: (r() - .5) * 1.1, ry: r() * 6.283, rz: (r() - .5) * 1.2, rect: LEAF[cellName], c, t: 1, r: .78, nf: (X, Y, Z) => [X, (Y - cy) * 1.15 + .5, Z], an: (X, Y, Z) => swayAt(X, Y, Z) }); }
  return b.build();
}
// conifer: whorls of drooping needle boughs, irregular lengths
export function conifer(seed, { h = 10, w = 2.1, rows = 11, per = 6, bare = .16 } = {}) {
  const b = new Builder(), r = rng(seed); limb(b, [0, -.1, 0], [0, h * .97, 0], h * .019, h * .003, 6);
  for (let i = 0; i < rows; i++) { const t = i / (rows - 1), y = h * lerp(bare, .95, Math.pow(t, .92)), L = w * Math.pow(1 - t * .93, .85) * (.86 + r() * .28), n = Math.max(3, Math.round(per * (1 - t * .4))), off = r() * 6.28; for (let k = 0; k < n; k++) { const a = off + k / n * 6.283 + (r() - .5) * .35, l = L * (.8 + r() * .4), v = lerp(.40, 1, t) * (.75 + r() * .45), c = new THREE.Color(v, v, v).getHex(), droop = lerp(.42, -.35, t) + (r() - .5) * .2;
    const g = new THREE.PlaneGeometry(l * .95, l * 1.12, 2, 1), P = g.attributes.position; for (let q = 0; q < P.count; q++) { const u = P.getY(q) + l * .56, x = P.getX(q); P.setXYZ(q, x, -u * u * .10 / l - Math.abs(x) * .28, -u); } // flat bough pointing -z, tips drooping
    b.add(g, { x: 0, y, z: 0, ry: a, rx: 0, rect: LEAF.pine, c, t: 1, r: .85, fn: null, nf: (X, Y, Z) => [X, L * .75 + (Y - y) * .4, Z], an: (X, Y, Z) => [Y * .006, Math.hypot(X, Z) * .02, Y * .004, a] }); const pr = b.parts[b.parts.length - 1]; if (droop) for (let q = 0; q < pr.count; q++) { const d = Math.hypot(pr.p[q * 3], pr.p[q * 3 + 2]); pr.p[q * 3 + 1] -= d * droop; } } }
  return b.build();
}
export function bush(seed, size = .7, cards = 14) { const b = new Builder(), r = rng(seed); for (let i = 0; i < cards; i++) { const a = r() * 6.283, R = size * .8 * Math.sqrt(r()), y = size * (.35 + r() * .75) * (1 - R / size * .35), v = lerp(.38, 1, y / size / 1.1) * (.8 + r() * .35); b.quad(size * 1.5, size * 1.5, { x: Math.cos(a) * R, y, z: Math.sin(a) * R, rx: (r() - .5) * .9, ry: r() * 6.28, rz: (r() - .5) * .8, rect: LEAF.a, c: new THREE.Color(v, v, v).getHex(), t: 1, r: .8, nf: (X, Y, Z) => [X, Y + .25, Z], an: (X, Y) => [Y * .05, 0, Y * .03, a] }); } return b.build(); }
export function tuft(seed) { const b = new Builder(), r = rng(seed); for (let i = 0; i < 5; i++) { const g = new THREE.PlaneGeometry(1.5, .62); g.translate(0, .29, 0); b.add(g, { x: (r() - .5) * 1.6, z: (r() - .5) * 1.6, ry: r() * 3.1, rect: LEAF.grass, cf: (x, y) => { const v = y < .1 ? .42 : .95; return new THREE.Color(v, v, v).getHex(); }, t: 1, r: .9, nf: () => [0, 1, .2], an: (X, Y) => [Y * .10, 0, Y * .05, i] }); } return b.build(); }
// 12 m of trellised vines as overlapping leaf cards
export function vineCards(seed) { const b = new Builder(), r = rng(seed); for (let i = 0; i < 4; i++) b.cyl(.05, .06, 1.95, 5, { ...BARK, x: -5.6 + i * 3.7, y: .97, c: '#9a8a76' }); for (let i = 0; i < 6; i++) b.cyl(.03, .05, .95, 4, { ...BARK, x: -5 + i * 2, y: .47, rz: (r() - .5) * .3, c: '#6d5a48' });
  for (let i = 0; i < 26; i++) { const x = -5.9 + i * .47, k = i % 2, y = k ? 1.62 + r() * .2 : 1.12 + r() * .15, v = (k ? .95 : .55) * (.8 + r() * .35); b.quad(1.25, 1.15, { x, y, z: (r() - .5) * .35, ry: (r() - .5) * 1.5 + (r() < .5 ? Math.PI : 0), rx: (r() - .5) * .7, rz: r() * 6, rect: LEAF.vine, c: new THREE.Color(v, v, v).getHex(), t: 1, r: .7, nf: (X, Y, Z) => [0, Y - .9, Z * 2.2 + .1], an: () => [.02, .03, .05, i] }); } return b.build(); }

// hazard: a downed oak across the lane, 8 m wide, with road-crew barricade and amber beacons
export function fallenTree() {
  const b = new Builder(), r = rng(9), pts = [[4.0, .52, .05, .40], [2.4, .50, -.05, .37], [.6, .52, .08, .33], [-1.2, .58, -.02, .25], [-2.8, .70, .10, .15], [-3.9, .85, .05, .06]];
  for (let i = 0; i < pts.length - 1; i++) limb(b, pts[i].slice(0, 3), pts[i + 1].slice(0, 3), pts[i][3], pts[i + 1][3], 10); b.add(new THREE.CircleGeometry(.40, 14), { x: 4.0, y: .52, z: .05, ry: Math.PI / 2, c: '#d8b27c', r: .85 }); for (let i = 0; i < 9; i++) b.cone(.05 + r() * .05, .3 + r() * .4, 4, { x: 4.1, y: .52 + (r() - .5) * .6, z: .05 + (r() - .5) * .6, rz: -1.57 + (r() - .5) * .7, c: '#caa06a', r: .9 });
  const tips = []; for (let i = 0; i < 9; i++) { const x = .8 - i * .5, s = i % 2 ? 1 : -1, e = [x - .9 - r() * .3, .85 + r() * .85, s * (.45 + r() * .55)]; limb(b, [x, .58, 0], e, .10 - i * .006, .03, 5); tips.push(e); const e2 = [e[0] - .3, e[1] + .25 * (r() - .3), e[2] + s * .25]; limb(b, [(x + e[0]) / 2, (e[1] + .58) / 2, e[2] / 2], e2, .04, .015, 4); tips.push(e2); }
  const G = ['#7f9a4a', '#6d8a42', '#93a052', '#b08a3a']; for (let i = 0; i < 84; i++) { const t = tips[i % tips.length], y = Math.max(.22, t[1] + (r() - .5) * .9), v = .45 + .55 * clamp((y - .2) / 1.5); b.quad(1.15, 1.15, { x: t[0] + (r() - .5) * .9, y, z: t[2] + (r() - .5) * .8, rx: (r() - .5) * 1.4, ry: r() * 6.28, rz: r() * 6.28, rect: LEAF[i % 3 ? 'a' : 'b'], c: new THREE.Color(G[i % 7 ? r() * 3 | 0 : 3]).multiplyScalar(v).getHex(), t: 1, r: .8, nf: (X, Y, Z) => [(X + 1.5) * .3, Y, Z + .2], an: () => [.03, .04, .03, i] }); }
  b.push(1.9, 0, .72); for (const s of [-1, 1]) { b.box(.05, 1.25, .05, { b: 0, x: s * .82, y: .62, z: .16, rx: -.22, c: '#8f949b', r: .5 }); b.box(.05, 1.25, .05, { b: 0, x: s * .82, y: .62, z: -.12, rx: .22, c: '#8f949b', r: .5 }); b.cyl(.09, .09, .07, 12, { rx: Math.PI / 2, x: s * .82, y: 1.33, z: .02, c: '#ffa21e', e: 4 }); b.cyl(.105, .105, .05, 12, { rx: Math.PI / 2, x: s * .82, y: 1.33, z: -.01, c: '#222428' }); }
  for (const y of [1.08, .72]) for (let i = 0; i < 10; i++) b.box(.19, .22, .03, { b: 0, x: -.855 + i * .19, y, z: .06, c: i % 2 ? '#f4f4f0' : '#f0641a', r: .5, e: .25, fn: (X, Y, Z) => [X + Y * .6, Y, Z] }); b.pop();
  return b.build();
}
