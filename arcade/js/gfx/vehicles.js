// Traffic built the same way as the hero truck: one lofted, clearcoated body with glass,
// door gaps and wheel arches masked in the paint shader, plus real wheels and LED lamps.
import * as THREE from 'three';
import { Builder, uber, clamp, lerp } from './core.js';
import { skin, sst, PAINT, REFL } from './truck.js';

const n = (v) => (Number.isInteger(v) ? v + '.0' : String(v));
const BK = { c: '#0d0e11', r: .65, b: 0 }, CH = { c: '#9aa1ab', m: .95, r: .2, b: 0 };
// z0/z1 nose and tail, hw half width, wf/wr axles, R tyre, belt(z) shoulder height,
// cab: base/roof heights, front and rear z at base/roof, half widths; gl: side-glass band; pil/door: z cuts
const SPEC = {
  car: { z0: -2.32, z1: 2.32, hw: .91, wf: -1.42, wr: 1.38, R: .335, sill: .26, belt: (z) => z < -.7 ? lerp(.76, .95, sst(-2.32, -.8, z)) : lerp(.95, 1.0, sst(.6, 1.9, z)) - .05 * sst(2.0, 2.32, z), cab: [.90, 1.42, -1.02, -.10, 1.80, .86, .80, .575], gl: [1.0, 1.345], pil: .22, door: [-.86, .24, 1.12] },
  suv: { z0: -2.34, z1: 2.34, hw: .965, wf: -1.42, wr: 1.42, R: .385, sill: .34, belt: (z) => lerp(.98, 1.16, sst(-2.34, -.9, z)), cab: [1.08, 1.80, -1.12, -.34, 2.30, 2.02, .885, .70], gl: [1.23, 1.68], pil: .20, pil2: 1.22, door: [-.90, .22, 1.18] },
  reckless: { z0: -2.44, z1: 2.36, hw: .955, wf: -1.52, wr: 1.42, R: .36, sill: .27, belt: (z) => z < -.6 ? lerp(.84, .98, sst(-2.44, -.9, z)) : lerp(.98, 1.03, sst(.6, 1.9, z)), cab: [.94, 1.38, -.80, .06, 1.92, .92, .82, .60], gl: [1.05, 1.30], pil: 9, door: [-.72, .80], rust: 1 },
  semi: { z0: -6.75, z1: -4.35, hw: 1.13, wf: -5.75, wr: 99, R: .50, sill: .62, belt: (z) => lerp(1.62, 1.98, sst(-6.75, -4.9, z)), cab: [1.05, 3.45, -4.98, -4.50, -2.72, -2.80, 1.16, 1.04], gl: [2.12, 2.92], pil: 9, cap: -3.62, door: [-3.52], noRear: 1 },
};

function shell(S) {
  const b = new Builder(), P = { c: '#ffffff', t: 1, r: .42, m: .30 }, L = S.z1 - S.z0;
  const ks = [0, .006, .022, .055, .10, .16, .24, .33, .43, .55, .68, .79, .88, .94, .975, .994, 1], Z = ks.map(k => S.z0 + k * L);
  const sec = (z) => {
    const nose = sst(S.z0 + .42, S.z0, z), tail = sst(S.z1 - .30, S.z1, z), hw = S.hw - nose * .15 - tail * .07, T = S.belt(z) - nose * .10 - tail * .03, bot = S.sill + nose * .08 + tail * .08;
    const fl = .035 * (Math.exp(-Math.pow((z - S.wf) / (S.R * 1.35), 4)) + Math.exp(-Math.pow((z - S.wr) / (S.R * 1.35), 4))), h = T - bot, q = [[hw - .10, bot], [hw - .02, bot + .05], [hw + fl, bot + h * .30], [hw + .006 + fl, bot + h * .52], [hw + fl * .4, bot + h * .78], [hw - .035, T - .05], [hw - .075, T - .015], [hw - .15, T]];
    const hood = sst(S.cab[2] + .25, S.cab[2] - .2, z) * (1 - nose); for (const k of [.62, .34, 0]) q.push([hw * k, T + .035 * (1 - k * k) * hood]); return q;
  };
  const Q = Z.map(sec), m = Q[0].length, nv = m * 2 - 2; b.add(skin(Z.length - 1, nv, (i, j) => { const k = j < m ? j : nv - j, q = Q[i][k]; return [(j < m ? 1 : -1) * q[0], q[1], Z[i]]; }), P);
  for (const [i, z] of [[0, S.z0], [Z.length - 1, S.z1]]) b.add(skin(m - 1, 1, (k, j) => [(j ? 1 : -1) * (z === S.z0 ? 1 : -1) * Q[i][k][0], Q[i][k][1], z]), P);
  const [y0, y1, f0, f1, r0, r1, w0, w1] = S.cab, H = y1 - y0, N = 28, Y = [[y0, 0], [y0 + H * .35, 0], [y0 + H * .72, 0], [y1 - .07, .012], [y1 - .03, .05], [y1 - .005, .13], [y1 + .008, .42]];
  b.add(skin(Y.length - 1, N, (i, j) => { const [y, ins] = Y[i], t = clamp((y - y0) / H), f = lerp(f0, f1, t), r = lerp(r0, r1, t), w = lerp(w0, w1, Math.pow(t, 1.15)), a = -j / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = .32, hz = (r - f) / 2; return [Math.sign(c) * Math.pow(Math.abs(c), e) * Math.max(0, w - ins), y, (f + r) / 2 + Math.sign(s) * Math.pow(Math.abs(s), e) * Math.max(0, hz - ins)]; }, true), P);
  return b;
}
function wheel(b, x, z, R, w = .11, rim = '#8d939c', dual = 0) {
  b.push(x, R, z, 0, 0, Math.PI / 2); b.lathe([[R * .64, -w], [R * .88, -w * 1.05], [R, -w * .55], [R, w * .55], [R * .88, w * 1.05], [R * .64, w]], 16, { c: '#101113', r: .82 });
  const s = x > 0 ? -1 : 1, y = s * w * .78; b.cyl(R * .63, R * .63, w * 1.2, 12, { c: '#08080a', r: 1 }); b.tor(R * .64, R * .03, 3, 14, { rx: Math.PI / 2, y: s * w, c: rim, m: .9, r: .28 });
  if (dual) b.cyl(R * .5, R * .5, .02, 10, { y, c: rim, m: .9, r: .35 }); else for (let i = 0; i < 5; i++) { b.push(0, y, 0, 0, i * Math.PI * .4, 0); b.box(R * .56, .02, R * .20, { x: R * .34, c: rim, m: .9, r: .3, b: 0 }); b.pop(); } b.cyl(R * .16, R * .18, .03, 8, { y: y * 1.12, c: rim, m: .9, r: .3 }); b.pop();
  if (dual) { b.push(x + s * w * 2.4, R, z, 0, 0, Math.PI / 2); b.cyl(R, R, w * 2, 12, { c: '#0d0e10', r: .9 }); b.pop(); }
}
function common(b, S, rim) {
  const mid = (S.z0 + S.z1) / 2; b.box(S.hw * 1.7, .16, (S.z1 - S.z0) * .94, { ...BK, y: S.sill + .06, z: mid });
  for (const s of [-1, 1]) for (const z of [S.wf, S.wr]) { if (z > 50) continue; b.cyl(S.R + .075, S.R + .075, S.hw * .55, 16, { rz: Math.PI / 2, x: s * S.hw * .72, y: S.R, z, c: '#060607', r: 1, open: true, inv: true }); wheel(b, s * (S.hw - .115), z, S.R, .11, rim); }
  for (const s of [-1, 1]) { const y = S.gl[0] + .03, z = S.cab[2] + .36, x = S.cab[6] + .12; b.box(.16, .03, .05, { ...BK, x: s * (x - .07), y: y - .03, z }); b.box(.17, .12, .09, { c: '#15171b', r: .35, x: s * (x + .04), y: y + .03, z, b: .035 }); }
}
const LED = { c: '#ff1414', b: 0 }, HEAD = { c: '#fff2da', b: 0 };
export const BUILD = {
  car() {
    const S = SPEC.car, b = shell(S), z = S.z1 + .012; common(b, S);
    for (const s of [-1, 1]) { b.box(.40, .13, .03, { c: '#1a0405', r: .08, b: .012, x: s * .58, y: .80, z: z - .01 }); b.box(.36, .028, .012, { ...LED, e: 2.6, x: s * .58, y: .835, z: z + .008 }); b.box(.028, .10, .012, { ...LED, e: 2.6, x: s * .755, y: .80, z: z + .008 }); b.box(.12, .03, .012, { c: '#ffe9d0', r: .2, x: s * .50, y: .775, z: z + .008, b: 0 }); b.box(.34, .10, .03, { c: '#0a0c10', r: .06, b: .012, x: s * .52, y: .62, z: S.z0 - .008 }); b.box(.28, .022, .012, { ...HEAD, e: 3, x: s * .53, y: .655, z: S.z0 - .028 }); b.cyl(.032, .032, .012, 10, { ...HEAD, e: 3, rx: Math.PI / 2, x: s * .56, y: .61, z: S.z0 - .028 }); b.cyl(.038, .038, .08, 10, { ...CH, rx: Math.PI / 2, x: s * .50, y: .36, z: S.z1 - .01 }); }
    b.box(.74, .012, .01, { ...LED, e: 1.6, y: .835, z: z + .004 }); b.box(1.42, .16, .05, { ...BK, y: .42, z: S.z1 - .01, b: .02 }); b.box(.34, .155, .012, { c: '#e9e6da', r: .5, b: 0, y: .60, z }); b.box(.30, .02, .013, { c: '#2a3a78', b: 0, y: .645, z: z + .002 }); b.box(.95, .16, .04, { ...BK, y: .46, z: S.z0 - .005 }); b.box(.62, .07, .03, { ...BK, y: .64, z: S.z0 - .006 });
    return b.build();
  },
  suv() {
    const S = SPEC.suv, b = shell(S), z = S.z1 + .012; common(b, S, '#a7adb6');
    for (const s of [-1, 1]) { b.box(.15, .46, .03, { c: '#1a0405', r: .08, b: .015, x: s * .765, y: .98, z: z - .01 }); b.box(.025, .40, .012, { ...LED, e: 2.6, x: s * .815, y: .98, z: z + .008 }); b.box(.10, .025, .012, { ...LED, e: 2.6, x: s * .765, y: 1.17, z: z + .008 }); b.box(.32, .13, .03, { c: '#0a0c10', r: .06, b: .015, x: s * .60, y: .84, z: S.z0 - .008 }); b.box(.28, .022, .012, { ...HEAD, e: 3, x: s * .60, y: .885, z: S.z0 - .028 }); for (const k of [-.06, .06]) b.cyl(.036, .036, .012, 10, { ...HEAD, e: 3, rx: Math.PI / 2, x: s * .60 + k, y: .83, z: S.z0 - .028 }); b.cyl(.014, .014, 1.9, 6, { ...CH, rx: Math.PI / 2, x: s * .63, y: 1.86, z: .85 }); for (const k of [0, 1.7]) b.box(.03, .06, .06, { ...BK, x: s * .63, y: 1.83, z: k }); b.cyl(.04, .04, .08, 10, { ...CH, rx: Math.PI / 2, x: s * .55, y: .40, z: S.z1 }); }
    b.box(1.66, .22, .07, { ...BK, y: .56, z: S.z1 + .01, b: .03 }); b.box(.80, .035, .02, { ...CH, y: 1.09, z }); b.box(.36, .165, .012, { c: '#e9e6da', r: .5, b: 0, y: .95, z }); b.box(.32, .02, .013, { c: '#2a3a78', b: 0, y: 1.0, z: z + .002 }); b.box(1.2, .06, .22, { c: '#101216', r: .3, y: 1.80, z: 2.06, b: .02 }); b.box(.34, .015, .012, { ...LED, e: 2, y: 1.80, z: 2.18 }); b.box(.7, .22, .03, { ...BK, y: .80, z: S.z0 - .005 }); for (let i = 0; i < 4; i++) b.box(.66, .014, .02, { ...CH, y: .72 + i * .05, z: S.z0 - .022 }); b.box(1.2, .14, .05, { ...BK, y: .52, z: S.z0 });
    return b.build();
  },
  reckless() {
    const S = SPEC.reckless, b = shell(S), z = S.z1 + .012; common(b, S, '#5b4536');
    // one lamp out, taped plate, hanging bumper, scoop and spoiler: battered but real
    b.box(.40, .12, .03, { c: '#1a0405', r: .15, b: .012, x: -.60, y: .84, z: z - .01 }); b.box(.34, .07, .012, { ...LED, e: 3.4, x: -.60, y: .84, z: z + .008 }); b.box(.40, .12, .03, { c: '#120608', r: .7, b: .012, x: .60, y: .84, z: z - .01 }); b.box(.12, .07, .012, { ...LED, e: .8, x: .72, y: .84, z: z + .008 });
    for (const s of [-1, 1]) { b.box(.40, .13, .03, { c: '#08080a', r: .2, b: .012, x: s * .60, y: .70, z: S.z0 - .008 }); b.box(.30, .035, .014, { c: '#ff4a22', e: 4.5, b: 0, rz: s * -.22, x: s * .60, y: .71, z: S.z0 - .028 }); b.box(.05, .20, .12, { ...BK, x: s * .62, y: 1.12, z: 2.12 }); b.cyl(.055, .055, .16, 10, { c: '#3a3634', m: .6, r: .6, rx: Math.PI / 2, x: s * .55, y: .34, z: S.z1 + .02 }); }
    b.box(1.62, .035, .26, { c: '#101114', r: .5, rx: .14, rz: .035, y: 1.235, z: 2.14, b: .012 }); b.box(1.70, .13, .07, { c: '#6f747b', m: .6, r: .5, rz: .07, y: .47, z: S.z1 + .03, b: .03 }); b.quad(.42, .22, { x: .06, y: .64, z: z + .012, rz: -.10, uv: 'noplate' });
    b.box(.52, .16, .62, { c: '#17181c', r: .6, y: 1.02, z: -1.42, b: .05 }); b.box(.44, .08, .02, { c: '#030303', y: 1.04, z: -1.74, b: 0 }); b.box(1.2, .20, .03, { ...BK, y: .60, z: S.z0 - .006 });
    return b.build();
  },
  semi() {
    const S = SPEC.semi, b = shell(S);
    // tractor
    b.box(1.0, .30, 9.6, { ...BK, y: .72, z: -1.6 }); for (const s of [-1, 1]) { b.cyl(S.R + .09, S.R + .09, .5, 16, { rz: Math.PI / 2, x: s * .82, y: S.R, z: S.wf, c: '#060607', r: 1, open: true, inv: true }); wheel(b, s * .98, S.wf, S.R, .14, '#c0c5cc'); for (const z of [-3.1, -2.0]) wheel(b, s * 1.05, z, S.R, .14, '#c0c5cc', 1); for (const z of [5.0, 6.1]) wheel(b, s * 1.05, z, S.R, .14, '#c0c5cc', 1);
      b.cyl(.30, .30, 1.1, 14, { ...CH, rx: Math.PI / 2, x: s * 1.0, y: .74, z: -4.0 }); b.cyl(.075, .075, 2.7, 10, { ...CH, x: s * 1.14, y: 2.65, z: -2.62 }); b.box(.12, .42, .06, { ...BK, x: s * 1.42, y: 2.45, z: -4.72, b: .02 }); b.box(.3, .03, .03, { ...BK, x: s * 1.24, y: 2.62, z: -4.72 });
      b.box(.34, .20, .04, { c: '#0a0c10', r: .06, b: .015, x: s * .72, y: 1.12, z: S.z0 - .01 }); b.box(.28, .05, .014, { ...HEAD, e: 3, x: s * .72, y: 1.14, z: S.z0 - .034 }); }
    b.box(.95, .82, .05, { ...CH, y: 1.16, z: S.z0 - .01, b: .02 }); for (let i = 0; i < 6; i++) b.box(.86, .05, .02, { ...BK, y: .84 + i * .125, z: S.z0 - .04 }); b.box(2.1, .28, .16, { ...CH, y: .56, z: S.z0 + .02, b: .05 }); for (let i = -2; i < 3; i++) b.box(.10, .05, .06, { c: '#ffab2e', e: 2, b: 0, x: i * .36, y: 3.44, z: -4.38 });
    // box trailer: corner posts, rib lines, door hardware, underride guard, skirts, flaps
    const w = 2.5, Z = 2.45, L = 9.0, W = { c: '#d9dad6', r: .42, m: .12 }; b.box(w, 2.72, L, { ...W, y: 2.46, z: Z, b: .03 }); for (const s of [-1, 1]) { for (let i = 0; i < 9; i++) b.box(.012, 2.5, .04, { c: '#a9aca9', m: .3, r: .4, b: 0, x: s * 1.256, y: 2.46, z: Z - 4 + i }); b.quad(4.6, 1.15, { x: s * 1.268, y: 2.75, z: Z, ry: s * Math.PI / 2, uv: 'sCoffee', r: .5 }); for (const y of [1.12, 3.80]) b.box(.03, .10, L, { ...CH, x: s * 1.25, y, z: Z }); b.box(.03, .55, 4.4, { c: '#c9cbc8', r: .5, b: 0, x: s * 1.2, y: .80, z: .9 }); for (let i = 0; i < 4; i++) b.box(.012, .05, .12, { c: '#ffab2e', e: 1.4, b: 0, x: s * 1.275, y: 1.12, z: Z - 3.6 + i * 2.4 }); b.box(.44, .52, .02, { ...BK, x: s * 1.0, y: .40, z: 6.72 }); }
    const R = Z + L / 2 + .01; b.box(2.34, 2.5, .02, { c: '#c4c6c3', r: .45, m: .15, b: 0, y: 2.45, z: R }); b.box(.025, 2.5, .03, { ...BK, y: 2.45, z: R + .01 }); for (const s of [-1, 1]) for (const x of [.28, .82]) { b.cyl(.018, .018, 2.5, 6, { ...CH, x: s * x, y: 2.45, z: R + .045 }); for (const y of [1.35, 3.5]) b.box(.09, .07, .05, { ...CH, x: s * x, y, z: R + .035 }); b.box(.20, .03, .03, { ...CH, x: s * (x - .08), y: 1.85, z: R + .06 }); } for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.box(.05, .10, .05, { ...BK, x: s * 1.19, y: 1.5 + i * .65, z: R + .015 });
    b.quad(2.3, .13, { y: 1.13, z: R + .03, uv: 'stripes', e: .35, r: .5 }); b.box(2.2, .10, .08, { c: '#b9bcc0', m: .5, r: .4, b: 0, y: .55, z: R - .05 }); b.quad(2.1, .08, { y: .55, z: R, uv: 'stripes', e: .35 }); for (const s of [-1, 1]) { b.box(.07, .5, .07, { ...BK, x: s * .7, y: .82, z: R - .08 }); for (const k of [0, .18]) b.cyl(.055, .055, .03, 10, { ...LED, e: 2.8, rx: Math.PI / 2, x: s * (1.05 - k), y: .98, z: R + .02 }); b.box(.12, .04, .03, { ...LED, e: 2.4, x: s * 1.1, y: 3.86, z: R }); } for (const x of [-.14, 0, .14]) b.box(.08, .035, .03, { ...LED, e: 2.4, x, y: 3.86, z: R });
    return b.build();
  },
};

function shader(S) {
  const [y0, y1, f0, f1, r0, r1, w0, w1] = S.cab, gc = (S.gl[0] + S.gl[1]) / 2, gh = (S.gl[1] - S.gl[0]) / 2, H = y1 - y0, belt = S.belt(0), gaps = S.door.map(z => `gapL(p.z-(${n(z)}))`).reduce((a, c) => `max(${a},${c})`);
  return {
    ...PAINT, uniforms: REFL,
    vert: `vOp = position; vOn = normal; if(aMat.w<.1){ float zc=abs(position.z-(${n(S.wf)}))<abs(position.z-(${n(S.wr)}))?${n(S.wf)}:${n(S.wr)}; vec2 d=vec2(position.y-${n(S.R)},position.z-zc); if(abs(position.x)>${n(S.hw * .6)} && dot(d,d)<${n((S.R + .01) ** 2)}){ float a=iFx.y, s=sin(a), c=cos(a); transformed.yz=vec2(${n(S.R)},zc)+vec2(d.x*c-d.y*s,d.x*s+d.y*c); } }`,
    color: `glassK=0.0; gapK=0.0; vMatX=1.0; if(vMat.w>.5){ vMatX=0.0; vec3 p=vOp; vec3 on=normalize(vOn); float ax=abs(p.x);
  float arch=min(length(vec2(p.z-(${n(S.wf)}),p.y-${n(S.R)})), length(vec2(p.z-(${n(S.wr)}),p.y-${n(S.R)}))); if(ax>${n(S.hw * .5)} && arch<${n(S.R + .06)}) discard;
  float t=clamp((p.y-${n(y0)})/${n(H)},0.0,1.0), zf=mix(${n(f0)},${n(f1)},t), zr=mix(${n(r0)},${n(r1)},t), w=mix(${n(w0)},${n(w1)},pow(t,1.15)), d=1.0;
  if(p.y>${n(S.gl[0] - .05)} && p.z>${n(f0 - .02)}){ if(abs(on.x)>.55){ float a=zf+.16, b=min(zr-.17,${n(S.cap ?? 90)}); d=rbox(vec2(p.z-(a+b)*.5,p.y-${n(gc)}),vec2((b-a)*.5,${n(gh)}),.06); d=max(d,.022-abs(p.z-(${n(S.pil)})));${S.pil2 ? `d=max(d,.022-abs(p.z-(${n(S.pil2)})));` : ''} }
    else if(on.z<-.2) d=rbox(vec2(p.x,p.y-${n(gc)}),vec2(w-.07,${n(gh + .03)}),.06);${S.noRear ? '' : ` else if(on.z>.2) d=rbox(vec2(p.x,p.y-${n(gc)}),vec2(w-.09,${n(gh - .01)}),.06);`} }
  float aa=fwidth(d)+.001; glassK=1.0-smoothstep(-aa,aa,d); float seal=(1.0-smoothstep(.015,.015+aa,d))*(1.0-glassK);
  if(abs(on.x)>.5 && p.y>${n(S.sill + .1)}) gapK=${gaps}*(1.0-glassK); if(on.y>.5&&p.z<${n(f0 - .05)}) gapK=max(gapK,gapL(ax-${n(S.hw * .80)}));
  float lip=step(${n(S.hw * .5)},ax)*(1.0-smoothstep(${n(S.R + .078)},${n(S.R + .084)},arch))*step(p.y,${n(belt)}); float sill=1.0-smoothstep(${n(S.sill + .07)},${n(S.sill + .078)},p.y);
  ${S.rust ? `float rn=texture2D(uNoise,p.zy*.31+p.x*.23).r*.65+texture2D(uNoise,p.zy*1.3+p.x).g*.42; float ru=smoothstep(.54,.64,rn+(1.0-smoothstep(.3,.75,p.y))*.12); vec3 pc=mix(vec3(.30,.055,.020),vec3(.17,.18,.19),step(abs(p.z-.04),.76)*step(.5,abs(on.x))*step(p.x,0.0)); diffuseColor.rgb*=pc*(.7+.5*texture2D(uNoise,p.zy*2.7).g); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.045,.016)*(.4+1.3*texture2D(uNoise,p.zy*3.1).r),ru); vMatX=ru*.85;` : 'diffuseColor.rgb*=.88+.24*texture2D(uNoise,p.zy*.35+p.x*.2).r; diffuseColor.rgb*=1.0-.30*(1.0-smoothstep(.2,.55,p.y)); /* road film low on the doors */'}
  float tr=max(max(lip,sill),seal); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012),tr); vMatX=max(vMatX,tr); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.004,.006,.008),glassK); diffuseColor.rgb*=1.0-.92*gapK; }`,
    surf: 'if(vMat.w>.5){ roughnessFactor=mix(mix(roughnessFactor,.78,vMatX),.05,glassK); metalnessFactor*=1.0-max(vMatX,glassK); }',
    norm: 'if(vMat.w>.5){ vec3 fk=vec3(texture2D(uNoise,vOp.zy*5.3).b,texture2D(uNoise,vOp.xz*6.1).b,texture2D(uNoise,vOp.xy*5.7).b)-.5; normal=normalize(normal+fk*.08*(1.0-glassK)); }',
  };
}
const mats = {};
export function vehicleMat(kind, atlas) {
  if (mats[kind]) return mats[kind]; const m = uber({ physical: true, instanced: true, map: atlas.map, clearcoat: 1, clearcoatRoughness: kind === 'reckless' ? .30 : .05, key: 'veh' + kind, custom: shader(SPEC[kind]) }); m.defines.CLEARFOG = 1; m.defines.NO_RIM = 1;
  const old = m.onBeforeCompile; m.onBeforeCompile = (s) => { old(s); s.fragmentShader = s.fragmentShader.replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>').replace(/material\.clearcoat = clearcoat;/, 'material.clearcoat = clearcoat*(1.0-vMatX);').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= 1.0-vMatX;'); };
  return mats[kind] = m;
}
