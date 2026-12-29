// The Shield Runner: armoured navy pickup, seen from behind for the whole game.
import * as THREE from 'three';
import { Builder, uber, U, BEND_PARS, clamp, damp, lerp } from './core.js';
import { COVERAGE } from './atlas.js';

const GOLD = '#d9a233', DARK = '#0c0d10', STEEL = '#5b626d', NAVY = '#0a266e';
const WF = -1.78, WR = 1.62, WRAD = .47, WX = .84; // axle positions, tyre radius, track half-width

// indexed grid skin from a function (u step, v step) -> [x, y, z]
export function skin(nu, nv, f, closeV = false) {
  const P = [], I = [], T = []; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { P.push(...f(i, j)); T.push(i / nu, j / nv); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + 1, c = a + nv + 1, d = c + 1; I.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); g.computeVertexNormals();
  if (closeV) { const N = g.attributes.normal, s = nv + 1; for (let i = 0; i <= nu; i++) { const a = i * s, b = a + nv, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); } }
  return g;
}
export const sst = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
function bodyGeo() {
  const b = new Builder(), P = { c: NAVY, r: .42, m: .42 };
  const Z = [-2.84, -2.82, -2.76, -2.64, -2.45, -2.2, -1.95, -1.78, -1.55, -1.3, -1.05, -.7, -.2, .3, .8, 1.1, 1.3, 1.5, 1.62, 1.8, 2.05, 2.3, 2.42, 2.49, 2.515, 2.52];
  // cross-section from left sill over the top to right sill; clean shoulder gives one highlight band
  const half = [[-.10, 0], [-.025, .06], [0, .20], [.006, .40], [0, .54], [-.022, .62]], top = [[-.045, -.05], [-.085, -.015], [-.15, 0]];
  const sec = (z) => {
    const nose = sst(-2.45, -2.84, z), tail = sst(2.38, 2.52, z), hw = .955 - nose * .13 - tail * .05, T = z < -1.05 ? lerp(1.02, 1.17, sst(-2.84, -1.2, z)) - nose * .10 : 1.17 + .035 * sst(1.02, 1.16, z), bot = .43 + nose * .10 + tail * .06;
    const fl = .05 * (Math.exp(-Math.pow((z - WF) / .60, 4)) + Math.exp(-Math.pow((z - WR) / .60, 4))); const pts = [];
    for (const [dx, dy] of half) { const y = Math.min(bot + dy, T - .06); pts.push([hw + dx + fl * (1 - sst(.92, 1.10, y)), y]); } for (const [dx, dy] of top) pts.push([hw + dx, T + dy]);
    const hood = sst(-1.0, -1.35, z) * (1 - nose); for (const k of [.72, .46, .40, .2, 0]) pts.push([hw * k, T + .035 * (1 - k * k) * hood + (k < .45 ? .035 : 0) * hood]);
    return pts;
  };
  const S = Z.map(sec), m = S[0].length, nv = m * 2 - 2; b.add(skin(Z.length - 1, nv, (i, j) => { const k = j < m ? j : nv - j, q = S[i][k]; return [(j < m ? 1 : -1) * q[0], q[1], Z[i]]; }), P);
  for (const [i, z] of [[0, -2.84], [Z.length - 1, 2.52]]) { const q = S[i], g = skin(m - 1, 1, (k, j) => [(j ? 1 : -1) * (z < 0 ? 1 : -1) * q[k][0], q[k][1], z]); b.add(g, P); }
  // greenhouse: rounded plan rings from belt line to roof, closed on top. Glass is masked in the shader so panes sit flush.
  const ring = (y) => { const t = clamp((y - 1.12) / .64); return { f: lerp(-1.22, -.40, t), r: lerp(1.10, .82, t), w: lerp(.885, .705, Math.pow(t, 1.15)) }; };
  const Y = [[1.10, 0], [1.3, 0], [1.5, 0], [1.68, 0], [1.76, .012], [1.805, .05], [1.832, .12], [1.85, .30], [1.856, .66]], N = 44;
  b.add(skin(Y.length - 1, N, (i, j) => { const [y, ins] = Y[i], R = ring(Math.min(y, 1.76)), a = -j / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = .30, X = Math.sign(c) * Math.pow(Math.abs(c), e), Zz = Math.sign(s) * Math.pow(Math.abs(s), e), hz = (R.r - R.f) / 2; return [X * Math.max(0, R.w - ins * .9), y, (R.f + R.r) / 2 + Zz * Math.max(0, hz - ins)]; }, true), P);
  b.box(1.62, .05, 1.32, { ...P, y: 1.212, z: 1.80, b: .022, seg: 2 }); // colour-matched hard bed cover
  for (const s of [-1, 1]) b.box(.20, .15, .19, { ...P, x: s * .84, y: .60, z: 2.59, b: .05, seg: 2 });
  b.box(1.40, .42, .03, { ...P, y: .985, z: 2.512, b: .014 });
  return b.build();
}
export const PAINT = {
  vpars: 'varying vec3 vOp; varying vec3 vOn;', vert: 'vOp = position; vOn = normal;',
  fpars: `varying vec3 vOp; varying vec3 vOn; float glassK, gapK;
float rbox(vec2 p, vec2 b, float r){ vec2 q=abs(p)-b+r; return length(max(q,0.0))+min(max(q.x,q.y),0.0)-r; }
float gapL(float x){ float w=max(fwidth(x)*.8,.0045); return 1.0-smoothstep(w*.5,w*1.5,abs(x)); }`,
  color: `{ vec3 p=vOp; vec3 on=normalize(vOn); float ax=abs(p.x);
  float arch=min(length(vec2(p.z-(${WF}),p.y-.47)), length(vec2(p.z-${WR},p.y-.47))); if(ax>.5 && arch<.555 && p.y<1.1) discard;
  float t=clamp((p.y-1.12)/.64,0.0,1.0); float zf=mix(-1.22,-.40,t), zr=mix(1.10,.82,t), w=mix(.885,.705,pow(t,1.15)); float d=1.0;
  if(p.y>1.16){ if(abs(on.x)>.55){ float a=zf+.17, b=zr-.15; d=rbox(vec2(p.z-(a+b)*.5,p.y-1.455),vec2((b-a)*.5,.235),.07); d=max(d,.022-abs(p.z-.13)); }
    else if(on.z<-.25) d=rbox(vec2(p.x,p.y-1.45),vec2(w-.075,.275),.06); else if(on.z>.35) d=rbox(vec2(p.x,p.y-1.46),vec2(w-.10,.215),.07); }
  float aa=fwidth(d)+.001; glassK=1.0-smoothstep(-aa,aa,d); float seal=(1.0-smoothstep(.016,.016+aa,d))*(1.0-glassK);
  gapK=0.0; if(abs(on.x)>.5 && p.y<1.15 && p.y>.55) gapK=max(gapL(p.z+.93), max(gapL(p.z-.13), gapL(p.z-1.01))); if(p.y<1.5) gapK=max(gapK, gapL(p.z-1.125)*step(.55,p.y)); if(on.y>.5&&p.z<-1.1) gapK=max(gapK, gapL(ax-.80)); if(abs(on.x)>.5&&p.z<-2.0||p.z<-2.5) gapK=max(gapK,gapL(p.y-1.005)*step(p.z,-1.2));
  float lip=step(.5,ax)*step(p.y,1.1)*(1.0-smoothstep(.585,.59,arch)); float sill=1.0-smoothstep(.505,.512,p.y);
  float pin=(1.0-smoothstep(.007,.007+fwidth(p.y),abs(p.y-1.035)))*step(.55,abs(on.x))*step(-2.35,p.z)*step(p.z,2.36)*(1.0-gapK);
  diffuseColor.rgb*=.86+.28*texture2D(uNoise,p.zy*.35+p.x*.2).r; 
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.50,.27,.05),pin); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012),max(max(lip,sill),seal)); vMatX=max(max(lip,sill),seal);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.004,.006,.008),glassK); diffuseColor.rgb*=1.0-.92*gapK; }`,
  surf: 'roughnessFactor=mix(mix(roughnessFactor,.75,vMatX),.05,glassK); metalnessFactor*=1.0-max(vMatX,glassK);',
  norm: '{ vec3 fk=vec3(texture2D(uNoise,vOp.zy*5.3).b,texture2D(uNoise,vOp.xz*6.1).b,texture2D(uNoise,vOp.xy*5.7).b)-.5; normal=normalize(normal+fk*.10*(1.0-glassK)); }', // metallic flake under the smooth clearcoat
  // street-side reflections that slide along the clearcoat: trace the reflected ray to the building line and shade it procedurally
  out: `{ vec3 I=normalize(vWp-cameraPosition), nn=normalize((vec4(nonPerturbedNormal,0.0)*viewMatrix).xyz), rr=reflect(I,nn); float fr=.05+.95*pow(clamp(1.0-dot(-I,nn),0.0,1.0),5.0);
  if(abs(rr.x)>.08){ float tt=(sign(rr.x)*12.0-vWp.x)/rr.x; vec3 h=vWp+rr*tt; float s=h.z-uBend.w; float wall=smoothstep(uReflH.x,uReflH.x-1.2,h.y+2.0*texture2D(uNoise,vec2(s/60.0,.3)).r)*step(0.0,h.y)*exp(-abs(h.z)*.012);
    float lamp=exp(-sq((mod(s,24.0)-12.0)*.55)-sq((h.y-4.3)*.8))*uReflH.y; vec3 wc=uReflC*(.35+.9*texture2D(uNoise,vec2(s/40.0,h.y*.07)).g); float k=min(fr*2.2,1.0)*smoothstep(.06,.45,abs(rr.x))*(1.0-vMatX)*mix(1.0,1.5,glassK);
    outgoingLight+=uRim*pow(clamp(1.0-dot(-I,nn),0.0,1.0),4.0)*max(nn.y*.7+.3,0.0)*.55;
    outgoingLight=mix(outgoingLight, outgoingLight*.55+wc*.6, wall*k*.8)+vec3(1.0,.72,.40)*lamp*k*2.2; } }`,
};
PAINT.fpars += ' float vMatX; uniform vec4 uReflH; uniform vec3 uReflC;';
export const REFL = { uReflH: { value: new THREE.Vector4(9, 1, 0, 0) }, uReflC: { value: new THREE.Color(.2, .1, .08) } };

function detailGeo() {
  const b = new Builder(), CH = { c: '#8d949e', m: .95, r: .2 }, BK = { c: DARK, r: .62 }, GD = { c: GOLD, m: .95, r: .28 };
  b.box(1.45, .22, 4.7, { c: DARK, y: .50, z: -.1, r: .9 }); for (const z of [WF, WR]) b.cyl(.05, .05, 1.6, 8, { rz: Math.PI / 2, y: WRAD, z, c: '#2a2c31', m: .7, r: .5 }); b.sph(.17, 10, 8, { y: .45, z: WR, c: '#2a2c31', m: .7, r: .5 });
  for (const s of [-1, 1]) for (const z of [WF, WR]) { b.cyl(.575, .575, .56, 22, { rz: Math.PI / 2, x: s * .69, y: .47, z, c: '#060607', r: 1, open: true, inv: true, fn: (a, h, c) => [Math.max(a, -.04), h, c] }); b.cyl(.58, .58, .02, 22, { rz: Math.PI / 2, x: s * .42, y: .47, z, c: '#050506', r: 1, fn: (a, h, c) => [Math.max(a, -.04), h, c] }); }
  for (const s of [-1, 1]) {
    b.box(.10, .05, 2.0, { x: s * 1.0, y: .40, z: -.1, c: '#24262b', m: .6, r: .45, b: .02 }); for (const z of [-.7, .5]) b.box(.2, .03, .05, { x: s * .9, y: .42, z, ...BK }); // side step
    for (const z of [-.02, .88]) b.box(.028, .032, .17, { x: s * .972, y: 1.075, z, c: NAVY, r: .3, m: .6, b: .012 }); // handles
    b.box(.24, .035, .06, { x: s * .94, y: 1.25, z: -.92, ...BK, b: .01 }); b.box(.20, .155, .11, { x: s * 1.075, y: 1.30, z: -.93, c: NAVY, r: .25, m: .5, b: .05, seg: 2 }); b.box(.165, .12, .01, { x: s * 1.075, y: 1.30, z: -.872, c: '#aebdd0', m: 1, r: .03, b: 0 });
    b.box(.012, .05, .22, { x: s * .963, y: .93, z: -1.22, ...GD, b: .004 }); // fender badge
  }
  // ---- rear: tailgate recess, name applique, camera handle, step bumper, tow hitch
  b.quad(1.12, .27, { y: .985, z: 2.532, uv: 'sTail', r: .28, m: .1 }); for (const y of [1.155, .815]) b.box(1.36, .012, .012, { y, z: 2.535, ...GD, b: .003 }); b.box(.20, .03, .02, { y: 1.185, z: 2.53, ...BK, b: .008 });
  for (const s of [-1, 1]) b.box(.155, .46, .05, { x: s * .795, y: .965, z: 2.505, c: '#14060a', r: .08, b: .02 }); // smoked lamp housing
  b.box(1.84, .185, .20, { y: .60, z: 2.60, c: '#7d838c', m: .92, r: .26, b: .05, seg: 2 }); b.box(.86, .02, .17, { y: .70, z: 2.61, c: '#111', r: .95, b: .006 });
  b.quad(.34, .17, { y: .605, z: 2.712, uv: 'plate', r: .5 }); b.box(.37, .20, .012, { y: .605, z: 2.702, ...BK, b: 0 }); b.box(.09, .09, .18, { y: .455, z: 2.58, c: '#1a1b1f', m: .5, r: .6, b: .01 }); b.box(1.4, .10, .10, { y: .46, z: 2.42, ...BK });
  for (const s of [-1, 1]) { b.box(.30, .34, .02, { x: s * .86, y: .29, z: WR + .60, ...BK, b: .005 }); b.cyl(.078, .074, .30, 18, { x: s * .50, y: .415, z: 2.58, rx: Math.PI / 2, c: '#6f7580', m: 1, r: .22, open: true }); b.cyl(.066, .066, .02, 16, { x: s * .50, y: .415, z: 2.62, rx: Math.PI / 2, c: '#ff7a22', e: .5 }); b.tor(.078, .008, 6, 18, { x: s * .50, y: .415, z: 2.73, ...CH }); }
  // ---- tonneau cover, rails, sport bar
 for (const z of [1.55, 1.98]) b.box(1.58, .006, .012, { y: 1.235, z, c: '#050506', b: 0 }); for (const s of [-1, 1]) b.box(.055, .035, 1.34, { x: s * .845, y: 1.222, z: 1.80, c: '#1b1d22', r: .6, b: .012 });
  b.add(new THREE.PlaneGeometry(.66, .66), { rx: -Math.PI / 2, y: 1.2375, z: 1.77, uv: 'emblem', r: .55 });
  for (const s of [-1, 1]) b.tube([[s * .80, 1.20, 1.62], [s * .76, 1.45, 1.40], [s * .70, 1.76, 1.13], [s * .60, 1.80, 1.10]], .032, { c: '#16181d', m: .5, r: .38, ts: 10, rs: 8 }); b.cyl(.032, .032, 1.22, 8, { rz: Math.PI / 2, y: 1.80, z: 1.10, c: '#16181d', m: .5, r: .38 });
  // roof bar housing
  b.box(1.12, .075, .13, { y: 1.895, z: -.26, c: '#0a0b0e', r: .4, b: .025, seg: 2 }); for (const s of [-1, 1]) b.box(.04, .07, .06, { x: s * .5, y: 1.855, z: -.26, ...BK, b: .01 });
  // ---- nose
  b.box(1.30, .30, .06, { y: .83, z: -2.83, c: '#07080a', r: .55, b: .03 }); for (let i = 0; i < 5; i++) b.box(1.24, .016, .03, { y: .73 + i * .052, z: -2.865, c: '#3a3e45', m: .9, r: .3, b: .005 }); b.box(1.36, .02, .05, { y: .99, z: -2.845, ...CH, b: .008 });
  b.quad(.27, .27, { y: .835, z: -2.892, ry: Math.PI, uv: 'emblem', r: .3 }); for (const s of [-1, 1]) b.box(.27, .19, .08, { x: s * .735, y: .885, z: -2.79, c: '#06070a', r: .06, b: .03, seg: 2 });
  b.box(1.80, .23, .20, { y: .565, z: -2.86, c: '#17191e', r: .55, b: .06, seg: 2 }); b.box(1.10, .05, .16, { y: .455, z: -2.88, c: '#7d838c', m: .9, r: .32, b: .02 }); for (const s of [-1, 1]) b.tor(.045, .014, 6, 12, { x: s * .42, y: .56, z: -2.985, ...GD });
  b.tube([[-.52, .60, -2.95], [-.47, .93, -3.0], [-.36, 1.03, -2.99], [.36, 1.03, -2.99], [.47, .93, -3.0], [.52, .60, -2.95]], .026, { c: '#15171b', m: .6, r: .35, ts: 20, rs: 8 });
  for (const s of [-1, 1]) b.tube([[s * .62, 1.185, -1.02], [s * .30, 1.20, -1.10], [s * .06, 1.185, -1.05]], .010, { ...BK, ts: 5, rs: 4 }); b.cyl(.006, .009, .55, 5, { x: .62, y: 1.36, z: -1.24, rx: .25, ...BK });
  return b.build();
}
const wheelGeo = (hi = true) => { // forged ten-spoke wheel, disc brake, road tyre with fine shoulder tread
  const b = new Builder(), R = WRAD; b.push(0, 0, 0, 0, 0, Math.PI / 2);
  b.lathe([[.295, -.125], [.33, -.142], [.40, -.146], [.445, -.128], [.464, -.095], [R, -.05], [R, .05], [.464, .095], [.445, .128], [.40, .146], [.33, .142], [.295, .125]], hi ? 32 : 24, { c: '#101113', r: .82 });
  for (const y of [-.055, 0, .055]) b.tor(R - .001, .005, 3, 28, { rx: Math.PI / 2, y, c: '#020203', r: 1 }); b.cyl(.30, .30, .20, 24, { c: '#1c1e22', m: .8, r: .4, open: true }); b.cyl(.205, .205, .03, 24, { c: '#6a6d72', m: .9, r: .35 }); b.cyl(.27, .27, .16, 20, { c: '#060607', r: 1 });
  for (const s of [-1, 1]) { b.tor(.297, .014, 5, 28, { rx: Math.PI / 2, y: s * .125, c: '#b9bec6', m: .95, r: .22 }); for (let i = 0; i < 10; i++) { b.push(0, s * .112, 0, 0, i * Math.PI / 5, 0); b.box(.225, .022, .034, { x: .175, c: '#8a9099', m: .9, r: .3, b: hi ? .009 : 0, fn: (x, y, z) => [x, y - (x < 0 ? s * .012 : 0), z * (x < 0 ? .75 : 1.15)] }); b.pop(); } b.cyl(.052, .058, .03, 16, { y: s * .122, c: GOLD, m: .95, r: .25 }); }
  b.pop();
  if (hi) for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; for (const s of [-1, 1]) { b.push(0, Math.cos(a + s * .04) * .459, Math.sin(a + s * .04) * .459, a + s * .04, 0, 0); b.box(.05, .012, .03, { b: 0, x: s * .105, rz: s * -.42, c: '#0b0c0e', r: .95 }); b.pop(); } }
  return b.build();
};
function tailGeo() { const b = new Builder(); for (const s of [-1, 1]) { b.box(.022, .40, .012, { x: s * .848, y: .965, z: 2.533, c: '#ff1016', e: 1, b: .004 }); for (const y of [1.158, .772]) b.box(.115, .022, .012, { x: s * .80, y, z: 2.533, c: '#ff1016', e: 1, b: .004 }); b.box(.05, .055, .010, { x: s * .775, y: 1.03, z: 2.532, c: '#ff1016', e: .45, b: .004 }); b.box(.05, .055, .010, { x: s * .775, y: .90, z: 2.532, c: '#ffd0a0', e: .10, b: .004 }); } b.box(1.30, .010, .010, { y: 1.215, z: 2.528, c: '#ff1016', e: .7, b: .002 }); b.box(.34, .016, .012, { y: 1.765, z: .86, c: '#ff1016', e: .8, b: .003 }); return b.build(); }
function headGeo() { const b = new Builder(); for (const s of [-1, 1]) { for (const x of [.69, .79]) b.cyl(.036, .036, .02, 14, { rx: Math.PI / 2, x: s * x, y: .885, z: -2.835, c: '#fff3dc', e: 1 }); b.box(.22, .012, .012, { x: s * .735, y: .955, z: -2.838, c: '#ffffff', e: .9, b: .003 }); b.box(.012, .13, .012, { x: s * .855, y: .89, z: -2.832, c: '#ffffff', e: .9, b: .003 }); b.box(.11, .035, .02, { x: s * .66, y: .565, z: -2.965, c: '#ffe2a8', e: .6, b: .01 }); } return b.build(); }
function barGeo(side) { const b = new Builder(); for (let i = 0; i < 5; i++) b.box(.088, .040, .134, { x: side * (.06 + i * .104), y: 1.897, z: -.26, c: side < 0 ? '#ffab1e' : '#4a86ff', e: 1, b: .008 }); return b.build(); }
function turretGeo() {
  const b = new Builder(), GM = { c: '#23262d', m: .75, r: .36 };
  b.cyl(.20, .23, .06, 22, { y: .03, ...GM }); b.box(.30, .13, .42, { y: .125, z: .02, ...GM, b: .035, seg: 2 }); b.box(.31, .012, .36, { y: .155, z: .02, c: GOLD, m: .95, r: .3, b: .004 }); b.box(.09, .05, .012, { y: .13, z: .235, c: '#59c8ff', e: 1.6, b: .01 });
  for (const s of [-1, 1]) { b.cyl(.030, .034, .62, 12, { x: s * .085, y: .13, z: -.46, rx: Math.PI / 2, c: '#3a3e46', m: .9, r: .28 }); b.cyl(.044, .044, .15, 12, { x: s * .085, y: .13, z: -.72, rx: Math.PI / 2, c: '#17191d', m: .8, r: .4 }); b.tor(.036, .008, 6, 14, { x: s * .085, y: .13, z: -.797, c: '#ffc04a', e: 1.0 }); for (let i = 0; i < 4; i++) b.tor(.040, .006, 5, 12, { x: s * .085, y: .13, z: -.28 - i * .075, ...GM }); }
  return b.build();
}

const FX = `uniform float uTime; ${BEND_PARS}`;
const tailFrag = '\n #include <tonemapping_fragment>\n #include <colorspace_fragment>\n}';
function flameMat() { return new THREE.ShaderMaterial({ uniforms: { uK: { value: 0 }, uBend: U.uBend, uWorld: U.uWorld, uNoise: U.uNoise }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  vertexShader: BEND_PARS + 'uniform float uK; varying vec2 vUv; varying float vF; void main(){ vUv=uv; vec3 p=position; float k=uv.y; p.xy*=1.0+.25*sin(uWorld.y*50.0+k*9.0)*k; vec4 w=modelMatrix*vec4(p,1.0); vec4 mv=viewMatrix*w; vec3 n=normalize(normalMatrix*normal); vF=abs(dot(n,normalize(-mv.xyz))); gl_Position=projectionMatrix*mv; }',
  fragmentShader: `varying vec2 vUv; varying float vF; uniform float uK; uniform vec4 uWorld; uniform sampler2D uNoise; void main(){ float k=1.0-vUv.y; float n=texture2D(uNoise,vec2(vUv.x*.5,k*.35-uWorld.y*1.7)).r; float a=pow(vF,1.3)*smoothstep(1.0,.15,k+(n-.5)*.7)*uK; vec3 c=mix(vec3(4.5,1.3,.18),vec3(1.0,2.2,5.5),smoothstep(.42,.05,k)); c=mix(c,vec3(5.0,4.6,4.0),smoothstep(.16,.0,k)*.8); gl_FragColor=vec4(c*a,1.0);` + tailFrag }); }
function coneMat() { return new THREE.ShaderMaterial({ uniforms: { uK: { value: 0 }, uBend: U.uBend, uWorld: U.uWorld, uHeadCol: U.uHeadCol, uNoise: U.uNoise }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  vertexShader: BEND_PARS + 'varying vec3 vP; varying float vF; varying vec3 vW; void main(){ vP=position; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; vec4 mv=viewMatrix*vec4(bendPos(w.xyz),1.0); vF=abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz))); gl_Position=projectionMatrix*mv; }',
  fragmentShader: 'varying vec3 vP; varying vec3 vW; varying float vF; uniform float uK; uniform vec4 uBend; uniform vec3 uHeadCol; uniform sampler2D uNoise; void main(){ float d=clamp(-vP.z/20.0,0.0,1.0); float n=texture2D(uNoise,vec2(vW.x*.06,(vW.z-uBend.w)*.03+vW.y*.05)).r; float a=pow(vF,1.6)*pow(1.0-d,2.2)*smoothstep(0.0,.02,d)*(.5+n)*uK; gl_FragColor=vec4(uHeadCol*a*.32,1.0);' + tailFrag }); }
const COVERS = Object.keys(COVERAGE);
function shieldMat() { return new THREE.ShaderMaterial({ uniforms: { uCol: { value: new THREE.Color('#7fc4ff') }, uK: { value: 0 }, uHit: { value: 0 }, uBend: U.uBend, uWorld: U.uWorld, uNoise: U.uNoise }, transparent: true, depthWrite: false, side: THREE.FrontSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  vertexShader: BEND_PARS + 'varying vec3 vN; varying vec3 vP; varying vec3 vV; void main(){ vP=position; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.0); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*vec4(bendPos(w.xyz),1.0); }',
  fragmentShader: `varying vec3 vN; varying vec3 vP; varying vec3 vV; uniform vec3 uCol; uniform float uK,uHit; uniform vec4 uWorld; uniform sampler2D uNoise;
vec4 hexa(vec2 p){ vec2 s=vec2(1.0,1.7320508); vec4 h=floor(vec4(p,p-vec2(.5,1.0))/s.xyxy)+.5; vec4 q=vec4(p-h.xy*s,p-(h.zw+.5)*s); vec4 r=dot(q.xy,q.xy)<dot(q.zw,q.zw)?vec4(q.xy,h.xy):vec4(q.zw,h.zw+.5); vec2 a=abs(r.xy); return vec4(r.xy,.5-max(dot(a,s*.5),a.x),fract(sin(dot(r.zw,vec2(12.9,78.2)))*43758.5)); }
void main(){ vec3 n=normalize(vN); float f=pow(1.0-max(dot(n,vV),0.0),2.4); vec3 an=abs(vP)/max(max(abs(vP.x),abs(vP.y)),abs(vP.z)); vec2 q=an.y>.95?vP.xz:(an.x>.95?vP.zy:vP.xy); q*=5.2; vec4 h=hexa(q);
 float edge=smoothstep(.075,.01,h.z); float tw=.5+.5*sin(uWorld.y*3.0+h.w*6.28); float sweep=pow(max(0.0,1.0-abs(fract(uWorld.y*.45)*3.4-1.4-vP.y*1.2)),4.0);
 float a=f*.95+edge*(.055+.55*f+.55*sweep+.9*uHit)+h.w*tw*.030*(1.0+f*5.0)+sweep*.05+uHit*.30; float flick=smoothstep(0.0,.3,uK)*(uK<.3?.6+.4*step(.0,sin(uWorld.y*26.0)):1.0); gl_FragColor=vec4((uCol*1.25+vec3(.25)*edge*f)*a*flick,1.0);` + tailFrag }); }
function blobMat() { return new THREE.ShaderMaterial({ uniforms: { uBend: U.uBend, uWorld: U.uWorld }, transparent: true, depthWrite: false, vertexShader: BEND_PARS + 'varying vec2 vUv; void main(){ vUv=uv*2.0-1.0; vec4 w=modelMatrix*vec4(position,1.0); gl_Position=projectionMatrix*viewMatrix*vec4(bendPos(w.xyz),1.0); }', fragmentShader: 'varying vec2 vUv; void main(){ vec2 q=max(abs(vUv)-.45,0.0)/.55; float a=pow(max(1.0-length(q),0.0),1.6)*.62; gl_FragColor=vec4(0.0,0.0,0.0,a); }' }); }

export class Truck {
  constructor(atlas) {
    this.obj = new THREE.Group(); this.rig = new THREE.Group(); this.obj.add(this.rig); this.muzzle = new THREE.Vector3(0, 2.4, -1.6);
    this.paint = uber({ physical: true, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: 1.25, key: 'paint', custom: { uniforms: REFL, ...PAINT } }); this.detail = uber({ map: atlas.map, envMapIntensity: 1.15, key: 'det' }); this.detail.defines.NO_RIM = this.paint.defines.NO_RIM = 1;
    const add = (g, m, p = this.rig, sh = true) => { const o = new THREE.Mesh(g, m); o.castShadow = sh; o.receiveShadow = true; o.frustumCulled = false; p.add(o); return o; };
    this.body = add(bodyGeo(), this.paint); this.det = add(detailGeo(), this.detail);
    const lm = () => { const m = uber({ map: atlas.map, key: 'lamp' }); return m; };
    this.tailM = lm(); this.headM = lm(); this.barA = lm(); this.barB = lm();
    add(tailGeo(), this.tailM, this.rig, false); add(headGeo(), this.headM, this.rig, false); add(barGeo(-1), this.barA, this.rig, false); add(barGeo(1), this.barB, this.rig, false);
    this.turret = new THREE.Group(); this.turret.position.set(0, 1.85, .28); this.rig.add(this.turret); this.gun = add(turretGeo(), this.detail, this.turret);
    this.wgHi = wheelGeo(); this.wgLo = wheelGeo(false); const wg = this.wgHi; this.wheels = [[-WX, WF], [WX, WF], [-WX, WR], [WX, WR]].map(([x, z]) => { const s = new THREE.Group(); s.position.set(x, WRAD, z); this.obj.add(s); const m = add(wg, this.detail, s, false); return { s, m, front: z < 0 }; });
    const fg = new THREE.CylinderGeometry(.095, .012, 1, 14, 6, true); fg.rotateX(Math.PI / 2 * -1); fg.translate(0, 0, .5); this.flM = flameMat(); this.flames = [-1, 1].map(s => { const o = add(fg, this.flM, this.rig, false); o.position.set(s * .50, .415, 2.70); o.renderOrder = 57; o.receiveShadow = false; return o; });
    const cg = new THREE.CylinderGeometry(.12, 4.2, 20, 14, 8, true); cg.rotateX(Math.PI / 2); cg.translate(0, 0, -10); this.coneM = coneMat(); this.cones = [-1, 1].map(s => { const o = add(cg, this.coneM, this.rig, false); o.position.set(s * .735, .885, -2.85); o.rotation.x = -.035; o.scale.y = .55; o.renderOrder = 56; o.receiveShadow = false; return o; });
    this.shM = shieldMat(); this.shield = add(new THREE.SphereGeometry(1, 36, 22), this.shM, this.obj, false); this.shield.scale.set(1.75, 1.6, 3.55); this.shield.position.y = 1.0; this.shield.renderOrder = 58; this.shield.visible = false; this.shield.receiveShadow = false;
    const bl = new THREE.PlaneGeometry(2.9, 7.0); bl.rotateX(-Math.PI / 2); this.blob = add(bl, blobMat(), this.obj, false); this.blob.position.y = .03; this.blob.receiveShadow = false; this.blob.renderOrder = -5;
    this.steer = 0; this.steerT = 0; this.boost = 0; this.boostT = 0; this.shK = 0; this.shT = 0; this.shType = null; this.dmg = 0; this.recoil = 0; this.t = 0; this.susp = 0; this.suspV = 0; this.smokeT = 0; this.spin = 0; this.hitK = 0; this.px = 0;
  }
  // plain paint for a device whose driver cannot build the full car-paint shader
  safePaint() { if (this.safe) return; this.safe = true; const m = uber({ key: 'paintsafe' }); m.defines.NO_RIM = 1; m.envMapIntensity = this.paint.envMapIntensity; this.body.material = this.paint = m; }
  setDetail(hi) { for (const w of this.wheels) w.m.geometry = hi ? this.wgHi : this.wgLo; this.det.castShadow = this.gun.castShadow = hi; }
  setSteer(v) { this.steerT = clamp(v, -1, 1); }
  setBoost(v) { this.boostT = clamp(v); }
  setShield(type, k = 1) { if (!type || k <= 0) { this.shT = 0; return; } if (type !== this.shType) { this.shType = type; this.shM.uniforms.uCol.value.set(COVERAGE[type] || '#7fc4ff'); this.shK = Math.max(this.shK, .02); this.hitK = 1; } this.shT = clamp(k, .001, 1); }
  setDamage(v) { this.dmg = clamp(v); }
  hit() { this.hitK = 1; }
  kick(v) { this.suspV += v; }
  update(dt, speed, night, P, FXdist, quality, glows) {
    this.t += dt; const t = this.t;
    this.steer = damp(this.steer, this.steerT, 9, dt); this.boost = damp(this.boost, this.boostT, 7, dt);
    const rough = Math.sin(t * 17) * .006 + Math.sin(t * 29.3) * .005; 
    // small fixed sub-steps: one long step on a slow phone would make this spring explode and fling the truck off screen
    for (let left = Math.min(dt, .1); left > 1e-5; left -= .012) { const h = Math.min(left, .012); this.suspV += (-this.susp * 190 - this.suspV * 13) * h; this.susp += this.suspV * h; }
    if (!(Math.abs(this.susp) < .5)) { this.susp = 0; this.suspV = 0; }
    const sp = clamp(speed / 40);
    this.rig.position.y = this.susp + rough * sp * 2.2; this.rig.rotation.z = this.steer * .085 + Math.sin(t * 13) * .003 * sp; this.rig.rotation.x = this.boost * .035 + Math.sin(t * 9.1) * .004 * sp - this.susp * .12; this.rig.rotation.y = 0;
    this.obj.rotation.y = -this.steer * .16;
    this.spin -= speed * dt / WRAD; for (const w of this.wheels) { w.m.rotation.x = this.spin; w.s.rotation.y = w.front ? -this.steer * .38 : 0; }
    this.recoil = damp(this.recoil, 0, 16, dt); this.gun.position.z = this.recoil * .16; this.turret.rotation.y = -this.steer * .10;
    this.tailM.userData.glow.value = lerp(2.6, 6.5, Math.max(this.boost * .4, clamp(-this.suspV * .4))) * (this.dmg > .7 && Math.sin(t * 31) > .3 ? .35 : 1); this.headM.userData.glow.value = 4.5;
    const f = Math.floor(t * 7) % 4; this.barA.userData.glow.value = f < 2 ? (f === 0 ? 7 : 2.5) : .5; this.barB.userData.glow.value = f >= 2 ? (f === 2 ? 7 : 2.5) : .5;
    const fl = .22 + this.boost * 1.25; for (const o of this.flames) { const j = 1 + Math.sin(t * 47 + o.position.x * 9) * .12; o.scale.set(.8 + this.boost * .55, .8 + this.boost * .55, (.35 + this.boost * 2.1) * j); } this.flM.uniforms.uK.value = fl * clamp(sp * 1.5 + .25);
    this.coneM.uniforms.uK.value = U.uHead.value.w * .34;
    this.shK = damp(this.shK, this.shT, 8, dt); this.hitK = damp(this.hitK, 0, 5, dt); this.shield.visible = this.shK > .02; this.shM.uniforms.uK.value = this.shK > .3 ? 1 : this.shK; this.shM.uniforms.uHit.value = this.hitK; const pop = 1 + this.hitK * .07; this.shield.scale.set(1.75 * pop, 1.6 * pop, 3.55 * pop);
    const d = this.dmg; this.paint.color.setRGB(1 - d * .45, 1 - d * .5, 1 - d * .55); this.paint.clearcoat = 1 - d * .7;
    this.muzzle.set(this.obj.position.x - this.steer * .1, this.obj.position.y + 1.98 + this.rig.position.y, this.obj.position.z - .60);
    const x = this.obj.position.x, z = this.obj.position.z;
    if (d > .45) { this.smokeT -= dt; if (this.smokeT < 0) { this.smokeT = lerp(.16, .05, d); const k = d > .75 ? .06 : .20; P.emit(3, x + (Math.random() - .5) * .8, 1.25, z - 2.0, (Math.random() - .5), 2.2, speed * .35, .9, .35, 1.5, k, k, k * 1.05, 0, 0, .8, 1, false); if (d > .75 && Math.random() < .5) P.emit(2, x + (Math.random() - .5) * .7, 1.2, z - 2.1, 0, 1.8, speed * .2, .4, .3, .7, 1, 1, 1, .8, 0, .5, 1, false); } }
    if (this.boost > .3) { this.smokeT -= dt; for (const s of [-1, 1]) if (Math.random() < .55) P.emit(1, x + s * .50, .42, z + 3, (Math.random() - .5) * 2, Math.random() * 1.5, 10 + Math.random() * 14, .28, .035, .02, 3.4, 1.8, .5, 1, -4, 0, 0, false); }
    // tyre smoke on hard steer and on boost launch, dust from the shoulder, splashes through puddles
    const slip = Math.abs(this.steerT - this.steer) + Math.abs(this.steer) * .5, launch = Math.max(0, this.boostT - this.boost), dry = 1 - U.uWet.value * .6; this.puffT = (this.puffT || 0) - dt;
    if (sp > .3 && this.puffT < 0 && (slip > .72 || launch > .25)) { this.puffT = .035; const k = clamp((slip - .5) + launch), v = lerp(.34, .52, dry); for (const s of [-1, 1]) P.emit(10, x + s * .86 + (Math.random() - .5) * .2, .22, z + 1.9, (Math.random() - .5) * 1.4 - this.steer * 1.5, .5 + Math.random() * .8, 2 + speed * .12, .6 + Math.random() * .35, .25, 1.1 + k * .8, v, v, v * 1.02, 0, .5, 1.3, (Math.random() - .5) * 2, false); }
    if (sp > .2 && Math.abs(x) > 5.6 && Math.random() < .75) { const s = Math.sign(x); P.emit(10, x + s * .9, .15, z + (Math.random() < .5 ? 1.8 : -1.6), s * Math.random() * 1.6, .6 + Math.random(), 3 + speed * .15, 1.0, .25, 1.9, .40, .33, .25, 0, .2, 1.2, 1, false); }
    if (sp > .25 && U.puddle) for (const s of [-1, 1]) { const w = U.puddle(x + s * .85, -1.7 - U.uBend.value.w); if (w > .6) for (let i = 0; i < 2; i++) { P.emit(1, x + s * (.95 + Math.random() * .35), .08 + Math.random() * .2, z - 1.7 + Math.random() * .9, s * (2.5 + Math.random() * 4.5), 2 + Math.random() * 2.6, 2 + speed * .12 * Math.random(), .32, .014, .007, .15, .17, .20, .3, -11, .4, 0, false); if (i === 0) P.emit(9, x + s * 1.15, .3, z - 1.4, s * (2 + Math.random() * 2), 1.4, 5 + speed * .2, .42, .25, 1.0, .40, .44, .50, .15, -3, 1, 1, false); } }
    // tyre spray on wet roads
    if (sp > .3 && U.uWet.value > .3) for (const s of [-1, 1]) if (Math.random() < U.uWet.value * .7) P.emit(9, x + s * .86, .18, z + 2.2, (Math.random() - .5) * 1.2 + s * .6, 1 + Math.random() * 1.1, 5 + speed * .2, .34, .18, .8, .34, .38, .44, .2, -2, 1, 1, false);
    const gl = this.tailM.userData.glow.value * .10; for (const s of [-1, 1]) { glows.add(x + s * .83, .97 + this.rig.position.y, z + 2.58, .95, 1.0, .05, .05, gl); }
    if (this.barA.userData.glow.value > 4) glows.add(x - .3, 1.92, z - .26, 1.0, 1, .6, .1, .30); if (this.barB.userData.glow.value > 4) glows.add(x + .3, 1.92, z - .26, 1.0, .2, .42, 1, .38);
    for (const s of [-1, 1]) if (this.boost > .1) glows.add(x + s * .50, .42, z + 3.0, 1.4, 1, .45, .12, this.boost * .8);
    this.blob.position.x = 0;
  }
}
