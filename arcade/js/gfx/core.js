// Core graphics plumbing: world curvature, shared uniforms, the vertex-material
// "uber" shader, a tiny modelling toolkit (Builder) and tileable noise.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const LOOP = 240; // scenery repeats every 240 m
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------------ shared uniforms
// Plain {x,y,z,w} objects on purpose: three clones Vector4 uniforms per material but
// passes plain objects by reference, so one write here reaches every shader.
export const BEND = { x: 0, y: 0, z: 0, w: 0 };   // x: turn, y: hill, z: s-curve, w: scroll (0..LOOP)
export const WORLD = { x: 24, y: 0, z: 0, w: 0 }; // x: scenery kept behind camera, y: time, z: wind, w: night

export const U = {
  uBend: { value: BEND },
  uWorld: { value: WORLD },
  uNoise: { value: null },
  uAtlasE: { value: null },
  uAtlasN: { value: null },
  uEmit: { value: 1 },
  uHead: { value: new THREE.Vector4(0, 0, 1, 0) },        // truck x, yaw, lamp height, intensity
  uHeadCol: { value: new THREE.Color(1.0, 0.86, 0.62) },
  uPL0: { value: new THREE.Vector4(0, 2, 0, 0.0) },       // explosion light (logic space), w = 1/radius^2
  uPL0C: { value: new THREE.Color(0, 0, 0) },
  uPL1: { value: new THREE.Vector4(0, 2, 0, 0.0) },
  uPL1C: { value: new THREE.Color(0, 0, 0) },
  uSunDir: { value: new THREE.Vector3(0, 0.3, -1) },
  uFogSun: { value: new THREE.Color(1, 0.7, 0.4) },
  uFogCol: { value: new THREE.Color(0.5, 0.5, 0.5) },
  uFogDen: { value: 0.008 },
  uRim: { value: new THREE.Color(0.3, 0.3, 0.4) },
  uWet: { value: 0.2 },
  uKeyC: { value: new THREE.Color(1, 1, 1) }, uKeyD: { value: new THREE.Vector3(0, 1, 0) }, uNear: { value: 0 },
  uBolt: { value: 0 },                                      // lightning flash 0..1
};

// ------------------------------------------------------------------ curvature patch
// Real GPUs return NaN for pow(negative, 2.0) and normalize(zero), and their compilers may drop isnan() checks.
// So: square with SQ, never store a zero normal, and test the exponent bits (FIN) to catch anything left over.
const SQ = '\n#define sq(x) ((x)*(x))\n';
export const FIN = /* glsl */`
bool badF(float x){ return (floatBitsToUint(x) & 0x7f800000u) == 0x7f800000u; }
bool bad3(vec3 c){ return badF(c.r) || badF(c.g) || badF(c.b); }
`;
export const BEND_PARS = SQ + /* glsl */`
uniform vec4 uBend;
uniform vec4 uWorld;
vec3 bendPos(vec3 p){
  float d = max(-p.z, 0.0);
  float d2 = d*d;
  p.x += uBend.x*d2 + uBend.z*d2*d;
  p.y += uBend.y*d2;
  return p;
}`;

export function bendPoint(v) { // same maths on the CPU for toScreen()
  const d = Math.max(-v.z, 0), d2 = d * d;
  v.x += BEND.x * d2 + BEND.z * d2 * d;
  v.y += BEND.y * d2;
  return v;
}

const PROJECT = /* glsl */`
vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
  mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
vec4 wFlat = modelMatrix * mvPosition;
#ifdef SCROLL
  float iz_ = instanceMatrix[3].z;
  wFlat.z += mod( iz_ + uBend.w, ${LOOP}.0 ) - ${LOOP}.0 + uWorld.x - iz_;
#endif
#ifndef NO_BEND
  mvPosition = viewMatrix * vec4( bendPos( wFlat.xyz ), 1.0 );
#else
  mvPosition = viewMatrix * wFlat;
#endif
gl_Position = projectionMatrix * mvPosition;
`;
let patched = false;
export function patchThree() {
  if (patched) return;
  patched = true;
  const C = THREE.ShaderChunk;
  C.project_vertex = PROJECT;
  C.colorspace_pars_fragment = SQ + FIN + C.colorspace_pars_fragment; // reaches every fragment shader
  C.beginnormal_vertex += '\nif(!(dot(objectNormal,objectNormal) > 1e-6)) objectNormal = vec3(0.0,1.0,0.0);\n';
  C.clipping_planes_pars_vertex += BEND_PARS;
  C.worldpos_vertex = `
#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
  vec4 worldPosition = wFlat; // shadows live in straight logic space, so they always line up
#endif`;
  for (const k of Object.keys(THREE.ShaderLib)) {
    const s = THREE.ShaderLib[k];
    if (!s.uniforms) continue;
    s.uniforms.uBend = U.uBend;
    s.uniforms.uWorld = U.uWorld;
  }
  // The shadow pass renders in logic space.
  for (const k of ['depth', 'distanceRGBA']) THREE.ShaderLib[k].vertexShader = '#define NO_BEND\n' + THREE.ShaderLib[k].vertexShader;
}

// GLSL shared by custom shaders ------------------------------------------------------
export const FOG_PARS = /* glsl */`
uniform vec3 uFogCol, uFogSun, uSunDir; uniform float uFogDen, uBolt;
vec3 applyFog(vec3 c, vec3 wp, vec3 cam){
  vec3 d = wp - cam; float l = length(d); d /= max(l, 0.001);
  float hf = mix(1.12,.62,smoothstep(0.0,26.0,wp.y)); float f = 1.0 - exp(-uFogDen*uFogDen*l*l*hf);
  float s = pow(max(dot(d, normalize(vec3(uSunDir.x, max(uSunDir.y*.5,0.02), uSunDir.z))), 0.0), 9.0);
  vec3 fc = mix(uFogCol, uFogSun, s*.85) * (1.0 + uBolt*1.2);
  return mix(c, fc, f);
}`;

export const LIGHT_PARS = /* glsl */`
uniform vec4 uHead, uPL0, uPL1; uniform vec3 uHeadCol, uPL0C, uPL1C;
vec3 headBeam(vec3 p){
  float d = -p.z - 2.0;
  float c = p.x - uHead.x - uHead.y*d;
  float w = 0.9 + d*0.13;
  float a = (c-0.75)/w, b = (c+0.75)/w;
  float l = exp(-a*a*1.6) + exp(-b*b*1.6);
  float v = p.y/(1.4 + d*0.09); 
  return uHeadCol * (l * smoothstep(0.0, 5.0, d) * exp(-d*0.026) * exp(-v*v) * uHead.w);
}
vec3 pointGlow(vec3 p, vec3 n){
  vec3 a = uPL0.xyz - p, b = uPL1.xyz - p;
  float da = dot(a,a), db = dot(b,b);
  return uPL0C * (max(dot(n, a/sqrt(da+.01)),0.0)*.8+.2) / (1.0 + da*uPL0.w)
       + uPL1C * (max(dot(n, b/sqrt(db+.01)),0.0)*.8+.2) / (1.0 + db*uPL1.w);
}`;

// ------------------------------------------------------------------ uber material
// One PBR program: colour, roughness, metalness, emission and tint mask live in vertices,
// so each model is a single draw call. Optional instancing, wind/limb animation and scroll.
export const ALL_MATS = [];
export function uber(opts = {}) {
  const { physical = false, instanced = false, anim = false, scroll = false, map = null, side = THREE.FrontSide, custom = null, key = '', ...rest } = opts;
  const P = { map, side, roughness: 1, metalness: 1, ...rest };
  const m = physical ? new THREE.MeshPhysicalMaterial(P) : new THREE.MeshStandardMaterial(P);
  m.fog = false;
  m.defines = m.defines || {};
  if (scroll) m.defines.SCROLL = 1;
  if (instanced) m.defines.UINST = 1;
  if (anim) m.defines.UANIM = 1;
  if (scroll && map && key !== 'leaf') m.defines.SURF = 1;
  m.userData.flash = { value: 0 };
  m.userData.glow = { value: 1 };
  m.userData.extra = custom ? custom.uniforms || {} : {};
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, m.userData.extra, { uFlash: m.userData.flash, uGlowK: m.userData.glow });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec3 aCol; attribute vec4 aMat;
varying vec3 vCol; varying vec4 vMat; varying vec3 vWp; varying vec3 vWn; varying vec4 vFx;
#ifdef UANIM
attribute vec4 aAnim;
#endif
#ifdef UINST
attribute vec3 iTint; attribute vec4 iFx;
#endif
${custom && custom.vpars || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vCol = aCol; vMat = aMat; vFx = vec4(0.0);
#ifdef UINST
  vFx = iFx; vCol = mix(aCol, aCol*iTint, aMat.w);
  #ifdef UANIM
    #ifdef SCROLL
    transformed += aAnim.xyz * sin(iFx.y + aAnim.w + uWorld.y*2.3) * (.5 + uWorld.z);
    #else
    transformed += aAnim.xyz * sin(iFx.y + aAnim.w);
    #endif
  #endif
#endif
${custom && custom.vert || ''}`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
vWp = wFlat.xyz;
vWn = normalize((vec4(normalize(vNormal),0.0)*viewMatrix).xyz);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vCol; varying vec4 vMat; varying vec3 vWp; varying vec3 vWn; varying vec4 vFx;
uniform vec4 uBend, uWorld;
uniform sampler2D uAtlasE, uNoise, uAtlasN; uniform float uEmit, uFlash, uGlowK; uniform vec3 uRim;
${FOG_PARS}
${LIGHT_PARS}
${custom && custom.fpars || ''}`)
      .replace('#include <color_fragment>', `
vec3 baseCol = vCol;
float emitK = vMat.z * (1.0 + vFx.z*2.5);
diffuseColor.rgb *= baseCol * (1.0 - .45*vFx.w);
#if defined(USE_MAP) && !defined(LEAF)
totalEmissiveRadiance += texture2D(uAtlasE, vMapUv).rgb * uEmit;
#endif
totalEmissiveRadiance += diffuseColor.rgb * emitK * uGlowK;
#ifdef SCROLL
{ vec2 q = vec2(vWp.x + vWp.y*.7, vWp.z - uBend.w + vWp.y*.31) / 30.0;
  diffuseColor.rgb *= .72 + .56*texture2D(uNoise, q).g * (.7+.6*texture2D(uNoise, q*5.0).r);
  #if defined(UANIM) && !defined(LEAF)
  if(vMat.w > .5){ // leaf clusters: dappled light and dark gaps
    float lf = texture2D(uNoise, q*23.0).g*.5 + texture2D(uNoise, q.yx*9.0).r*.6; diffuseColor.rgb *= mix(.42, 1.45, smoothstep(.30,.74,lf)); }
  #endif
}
#endif
${custom && custom.color || ''}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = vMat.x;
#ifdef SURF
vec2 sfm = texture2D(uAtlasN, vMapUv).rg; float glassM = sfm.g; roughnessFactor = mix(clamp(roughnessFactor + (sfm.r-.5)*-.25, .3, 1.0), .06, glassM); diffuseColor.rgb *= 1.0 - .55*glassM;
// baked contact shade where walls and posts meet the ground
if(vMat.z < .1) diffuseColor.rgb *= mix(.52, 1.0, smoothstep(0.0, 1.5, vWp.y + .15));
#endif`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = vMat.y; ${custom && custom.surf || ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
#if defined(SCROLL) && defined(UANIM) && !defined(LEAF)
if(vMat.w > .5){ vec2 q = vec2(vWp.x + vWp.y*.7, vWp.z - uBend.w + vWp.y*.31)*.42; vec3 lp = vec3(texture2D(uNoise,q).rg, texture2D(uNoise,q*1.9+.3).r)-.5; normal = normalize(normal + lp*1.5); }
#endif
${custom && custom.norm || ''}`)
      .replace('#include <clearcoat_normal_fragment_begin>', `
#ifdef SURF
{ vec2 gq = vec2(vWp.x + vWp.y*.83, vWp.z - uBend.w + vWp.y*.59)/7.5; float fade = 1.0/(1.0+dot(vViewPosition,vViewPosition)*.0016);
  float h = texture2D(uAtlasN, vMapUv).r*.030 + texture2D(uNoise, gq).b*.007*step(.6,vMat.x)*fade + (texture2D(uNoise, gq*.42).g*.16+texture2D(uNoise, gq*1.9).r*.05)*step(.91,vMat.x)*step(vMat.x,.925)*fade; // last term: rock, brick returns and earth
  float rk = step(.93,vMat.x)*step(vMat.x,.94); if(rk > .5){ vec3 rp = vec3(vWp.xy, vWp.z - uBend.w); vec3 w3 = pow(abs(normalize(vWn)), vec3(3.0)); w3 /= w3.x+w3.y+w3.z;
    vec4 ra = texture2D(uNoise, rp.zy/7.5)*w3.x + texture2D(uNoise, rp.xz/7.5)*w3.y + texture2D(uNoise, rp.xy/7.5)*w3.z; vec4 rb = texture2D(uNoise, rp.zy/2.4+.37)*w3.x + texture2D(uNoise, rp.xz/2.4+.37)*w3.y + texture2D(uNoise, rp.xy/2.4+.37)*w3.z;
    float ck = smoothstep(0.0,.16,ra.a), ck2 = smoothstep(0.0,.12,rb.a); h = (ra.r*.34 + ck*.035 + rb.g*.12)*.9; diffuseColor.rgb *= (.84+.16*ck)*(.95+.05*ck2)*(.58+.85*rb.g); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.050,.066,.028), smoothstep(.55,.72,ra.g)*smoothstep(.2,.8,vWn.y)*.7); /* lichen and moss */ }
  vec3 sX = dFdx(-vViewPosition), sY = dFdy(-vViewPosition), r1 = cross(sY, normal), r2 = cross(normal, sX); float det = dot(sX, r1); vec2 dh = vec2(dFdx(h), dFdy(h)); vec3 gd = sign(det)*(dh.x*r1 + dh.y*r2); vec3 bn = abs(det)*normal - gd; if(dot(bn,bn) > 1e-14) normal = normalize(mix(normal, normalize(bn), .8)); }
#endif
#include <clearcoat_normal_fragment_begin>`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{
  vec3 wn = normalize(vWn);
  float facing = clamp(wn.z*.75 + .4 , 0.0, 1.0);
  reflectedLight.directDiffuse += diffuseColor.rgb * (headBeam(vWp)*facing*.55 + pointGlow(vWp, wn));
  float rim = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 3.0);
  #ifndef NO_RIM
  reflectedLight.directDiffuse += uRim * rim * (.35 + .65*max(wn.y,0.0))
  #ifdef SCROLL
  * .28
  #endif
  ;
  #endif
}`)
      .replace('#include <opaque_fragment>', `
float flashK = max(uFlash, vFx.x);
outgoingLight = mix(outgoingLight, vec3(1.9,1.75,1.5), clamp(flashK,0.0,1.0)*.85);
${custom && custom.out || ''}
#ifdef CLEARFOG
outgoingLight = mix(outgoingLight, applyFog(outgoingLight, vWp, cameraPosition), .4); // bosses must read through weather
#else
outgoingLight = applyFog(outgoingLight, vWp, cameraPosition);
#endif
if(bad3(outgoingLight)) outgoingLight = min(diffuseColor.rgb*.4, vec3(1.0)); if(bad3(outgoingLight)) outgoingLight = vec3(.02); // one bad texel would smear through bloom
outgoingLight = min(outgoingLight, vec3(40.0));
#include <opaque_fragment>`);
  };
  m.userData.envK = m.envMapIntensity; ALL_MATS.push(m);
  const ck = `u${+physical}${+instanced}${+anim}${+scroll}${+!!map}${side}${key}`;
  m.customProgramCacheKey = () => ck;
  return m;
}
export function foliage(map, scroll = true) {
  const m = uber({ instanced: true, scroll, anim: true, map, side: THREE.DoubleSide, key: 'leaf', custom: { uniforms: { uKeyC: U.uKeyC, uKeyD: U.uKeyD },
    fpars: 'uniform vec3 uKeyC, uKeyD;',
    color: `{ vec2 ts = vMapUv*1024.0; float lod = .5*log2(max(max(dot(dFdx(ts),dFdx(ts)),dot(dFdy(ts),dFdy(ts))),1.0)); float al = diffuseColor.a*(1.0+lod*.30);
      if(vMat.w > .5 || emitK < -.5){ if(al < .42) discard; } emitK = max(emitK,0.0); diffuseColor.a = 1.0; }`,
    norm: 'normal = normalize(vNormal);',
    out: `if(vMat.w > .5){ vec3 V=normalize(cameraPosition-vWp); float bk=pow(max(dot(-V,uKeyD),0.0),3.0); float wrap=max(dot(normalize(vWn),-uKeyD)*.5+.5,0.0);
      outgoingLight += diffuseColor.rgb*vec3(1.25,1.10,.55)*uKeyC*(bk*.55+wrap*.10); }` } });
  m.defines.NO_RIM = 1; m.defines.LEAF = 1; return m;
}
export function foliageDepth(map) { const m = scrollDepth(); m.map = map; m.alphaTest = .42; return m; }
export function scrollDepth() {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.defines = { SCROLL: 1 };
  return m;
}

// ------------------------------------------------------------------ modelling toolkit
const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
let ATLAS = { white: [0.99, 0.99, 0.995, 0.995] };
export const setAtlas = (a) => { ATLAS = a; };

export class Builder {
  constructor() { this.parts = []; this.stack = []; this.m = new THREE.Matrix4(); }
  push(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
    this.stack.push(this.m.clone());
    this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s)));
    return this;
  }
  pop() { this.m = this.stack.pop(); return this; }
  // o: c colour, r rough, m metal, e emission, t tint mask, uv atlas name, x y z rx ry rz sx sy sz, fn deform, an anim, cf per-vertex colour, flat
  add(g, o = {}) {
    if (o.fn) { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const r = o.fn(P.getX(i), P.getY(i), P.getZ(i)); if (r) P.setXYZ(i, r[0], r[1], r[2]); } g.computeVertexNormals(); if (g.index === null && !o.flat) smoothNormals(g); }
    if (o.flat) { if (g.index) g = g.toNonIndexed(); g.computeVertexNormals(); }
    _q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0));
    _m.compose(_p.set(o.x || 0, o.y || 0, o.z || 0), _q, _s.set(o.sx ?? o.s ?? 1, o.sy ?? o.s ?? 1, o.sz ?? o.s ?? 1)).premultiply(this.m);
    g.applyMatrix4(_m);
    if (_m.determinant() < 0) flip(g);
    if (o.inv) { flip(g); const N = g.attributes.normal; for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); }
    const n = g.attributes.position.count, P = g.attributes.position;
    if (o.nf) for (let i = 0; i < n; i++) { const q = o.nf(P.getX(i), P.getY(i), P.getZ(i)), l = Math.hypot(q[0], q[1], q[2]) || 1; g.attributes.normal.setXYZ(i, q[0] / l, q[1] / l, q[2] / l); }
    const col = new Float32Array(n * 3), mat = new Float32Array(n * 4), an = new Float32Array(n * 4), uv = new Float32Array(n * 2);
    _c.set(o.c ?? 0xffffff);
    const R = o.rect || (o.uv ? ATLAS[o.uv] : null), W = ATLAS.white, wu = (W[0] + W[2]) / 2, wv = (W[1] + W[3]) / 2;
    if (o.uv && !R) throw new Error('atlas ' + o.uv);
    for (let i = 0; i < n; i++) {
      if (o.cf) { const cc = o.cf(P.getX(i), P.getY(i), P.getZ(i), i); _c.set(cc); }
      col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b;
      mat[i * 4] = o.r ?? 0.7; mat[i * 4 + 1] = o.m ?? 0; mat[i * 4 + 2] = o.e ?? 0; mat[i * 4 + 3] = o.t ?? 0;
      if (o.an) { const a = o.an(P.getX(i), P.getY(i), P.getZ(i)); if (a) an.set(a, i * 4); }
      if (R) { uv[i * 2] = lerp(R[0], R[2], g.attributes.uv.getX(i)); uv[i * 2 + 1] = lerp(R[1], R[3], g.attributes.uv.getY(i)); }
      else { uv[i * 2] = wu; uv[i * 2 + 1] = wv; }
    }
    this.parts.push({ p: P.array, n: g.attributes.normal.array, i: g.index ? g.index.array : null, col, mat, an, uv, count: n });
    return this;
  }
  box(w, h, d, o = {}) {
    const b = o.b ?? 0.04;
    const g = b > 0 ? new RoundedBoxGeometry(w, h, d, o.seg ?? 1, Math.min(b, w / 2.01, h / 2.01, d / 2.01)) : new THREE.BoxGeometry(w, h, d, o.nx || 1, o.ny || 1, o.nz || 1);
    return this.add(g, o);
  }
  cyl(rt, rb, h, seg = 12, o = {}) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg, o.hs || 1, !!o.open), o); }
  cone(r, h, seg = 10, o = {}) { return this.add(new THREE.ConeGeometry(r, h, seg, o.hs || 1, !!o.open), o); }
  sph(r, ws = 12, hs = 8, o = {}) { return this.add(new THREE.SphereGeometry(r, ws, hs, 0, Math.PI * 2, 0, o.th ?? Math.PI), o); }
  ico(r, d = 0, o = {}) { return this.add(new THREE.IcosahedronGeometry(r, d), o); }
  dod(r, d = 0, o = {}) { return this.add(new THREE.DodecahedronGeometry(r, d), o); }
  tor(r, t, rs = 8, ts = 20, o = {}) { return this.add(new THREE.TorusGeometry(r, t, rs, ts, o.arc ?? Math.PI * 2), o); }
  quad(w, h, o = {}) { return this.add(new THREE.PlaneGeometry(w, h, o.nx || 1, o.ny || 1), o); }
  lathe(pts, seg = 16, o = {}) { return this.add(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg), o); }
  // side profile (z,y) points extruded along x, centred
  prof(pts, w, o = {}) {
    const s = new THREE.Shape(); pts.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])));
    if (o.holes) for (const h of o.holes) { const hp = new THREE.Path(); hp.absarc(h[0], h[1], h[2], 0, Math.PI * 2, true); s.holes.push(hp); }
    const b = o.b ?? 0.05;
    const g = new THREE.ExtrudeGeometry(s, { depth: w - b * 2, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: o.bs ?? 2, curveSegments: o.cs ?? 10, steps: o.steps || 1 });
    g.translate(0, 0, -(w - b * 2) / 2); g.rotateY(-Math.PI / 2); // shape x -> world z, extrude -> x
    if (o.smooth !== false) smoothNormals(g, 0.75);
    return this.add(g, o);
  }
  // sweep a tube through points
  tube(pts, r, o = {}) { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), o.ts || 12, r, o.rs || 6, false), o); }
  mirrorX(fn) { fn(1); fn(-1); return this; }
  build() {
    let nv = 0, ni = 0;
    for (const p of this.parts) { nv += p.count; ni += p.i ? p.i.length : p.count; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 3), M = new Float32Array(nv * 4), A = new Float32Array(nv * 4), T = new Float32Array(nv * 2);
    const I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let v = 0, k = 0;
    for (const p of this.parts) {
      P.set(p.p, v * 3); N.set(p.n, v * 3); C.set(p.col, v * 3); M.set(p.mat, v * 4); A.set(p.an, v * 4); T.set(p.uv, v * 2);
      if (p.i) for (let j = 0; j < p.i.length; j++) I[k++] = p.i[j] + v; else for (let j = 0; j < p.count; j++) I[k++] = v + j;
      v += p.count;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    g.setAttribute('aCol', new THREE.BufferAttribute(C, 3)); g.setAttribute('aMat', new THREE.BufferAttribute(M, 4));
    g.setAttribute('aAnim', new THREE.BufferAttribute(A, 4)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2));
    g.setIndex(new THREE.BufferAttribute(I, 1)); fixNormals(N, I);
    g.computeBoundingSphere();
    this.parts = [];
    return g;
  }
}
// collapsed triangles leave zero-length normals behind: borrow one from a neighbour, or point up
function fixNormals(N, I) {
  const zero = (i) => !(N[i * 3] ** 2 + N[i * 3 + 1] ** 2 + N[i * 3 + 2] ** 2 > .01);
  for (let pass = 0; pass < 3; pass++) for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = I[t + k]; if (!zero(a)) continue; const b = I[t + (k + 1) % 3], c = I[t + (k + 2) % 3], s = !zero(b) ? b : !zero(c) ? c : -1;
    if (s >= 0) for (let j = 0; j < 3; j++) N[a * 3 + j] = N[s * 3 + j];
  }
  for (let i = 0; i < N.length / 3; i++) if (zero(i)) { N[i * 3] = 0; N[i * 3 + 1] = 1; N[i * 3 + 2] = 0; }
}
function flip(g) {
  if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 2]; a[i + 2] = t; } } 
  else for (const k of Object.keys(g.attributes)) { const A = g.attributes[k], s = A.itemSize, a = A.array; for (let i = 0; i < A.count; i += 3) for (let j = 0; j < s; j++) { const t = a[i * s + j]; a[i * s + j] = a[(i + 2) * s + j]; a[(i + 2) * s + j] = t; } }
}
// average normals of coincident vertices when they are within a crease angle
export function smoothNormals(g, cosLimit = 0.5) {
  const P = g.attributes.position, N = g.attributes.normal, map = new Map(), out = new Float32Array(N.array.length);
  const key = i => `${Math.round(P.getX(i) * 500)},${Math.round(P.getY(i) * 500)},${Math.round(P.getZ(i) * 500)}`;
  for (let i = 0; i < P.count; i++) { const k = key(i); let l = map.get(k); if (!l) map.set(k, l = []); l.push(i); }
  for (const l of map.values()) for (const i of l) {
    let x = 0, y = 0, z = 0; const ax = N.getX(i), ay = N.getY(i), az = N.getZ(i);
    for (const j of l) { const bx = N.getX(j), by = N.getY(j), bz = N.getZ(j); if (ax * bx + ay * by + az * bz >= cosLimit) { x += bx; y += by; z += bz; } }
    const L = Math.hypot(x, y, z) || 1; out[i * 3] = x / L; out[i * 3 + 1] = y / L; out[i * 3 + 2] = z / L;
  }
  N.array.set(out);
}

// ------------------------------------------------------------------ tileable noise RGBA: fbm, fbm2, grain, cells
export function makeNoise(size = 256) {
  const r = rng(7), d = new Uint8Array(size * size * 4);
  const lat = (n) => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = r(); return a; };
  const layer = (freqs, amps) => {
    const out = new Float32Array(size * size); let tot = 0;
    freqs.forEach((f, k) => {
      const L = lat(f); tot += amps[k];
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const u = x / size * f, v = y / size * f, xi = u | 0, yi = v | 0; let fx = u - xi, fy = v - yi;
        fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
        const a = L[yi * f + xi], b = L[yi * f + (xi + 1) % f], c = L[((yi + 1) % f) * f + xi], e = L[((yi + 1) % f) * f + (xi + 1) % f];
        out[y * size + x] += amps[k] * lerp(lerp(a, b, fx), lerp(c, e, fx), fy);
      }
    });
    for (let i = 0; i < out.length; i++) out[i] /= tot;
    return out;
  };
  const A = layer([4, 8, 16, 32, 64], [1, .55, .3, .16, .08]), B = layer([6, 12, 24, 48, 96], [1, .6, .36, .2, .12]), G = layer([128, 256], [.5, 1]);
  const pts = []; const cg = 12; for (let i = 0; i < cg * cg; i++) pts.push(r(), r());
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, u = x / size * cg, v = y / size * cg, xi = u | 0, yi = v | 0; let m1 = 9, m2 = 9;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const k = (((yi + oy + cg) % cg) * cg + (xi + ox + cg) % cg) * 2, dx = xi + ox + pts[k] - u, dy = yi + oy + pts[k + 1] - v, q = Math.hypot(dx, dy);
      if (q < m1) { m2 = m1; m1 = q; } else if (q < m2) m2 = q;
    }
    const s = (q) => clamp((q - .5) * 1.7 + .5) * 255;
    d[i * 4] = s(A[i]); d[i * 4 + 1] = s(B[i]); d[i * 4 + 2] = G[i] * 255; d[i * 4 + 3] = clamp((m2 - m1) * 1.6) * 255;
  }
  U.puddle = (x, s) => { const u = ((x / 60) % 1 + 1) % 1 * size | 0, v = ((s / 60) % 1 + 1) % 1 * size | 0, k = (v * size + u) * 4, w = U.uWet.value; return w < .2 ? 0 : clamp((d[k] / 255 * .72 + d[k + 1] / 255 * .36 - (.62 - .30 * w)) / (.18 + .06 * w)); };
  const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
