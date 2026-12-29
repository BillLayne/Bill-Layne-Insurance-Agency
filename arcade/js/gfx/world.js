// Sky dome, road, terrain and recycled roadside scenery for the three stages.
import * as THREE from 'three';
import { Builder, uber, foliage, foliageDepth, scrollDepth, U, BEND, WORLD, LOOP, rng, lerp, clamp, FOG_PARS, BEND_PARS } from './core.js';
import { broadleaf, conifer, bush, tuft, vineCards } from './foliage.js';

const C = (h) => new THREE.Color(h);
export const STAGES = {
  elkin: { // golden hour: blue zenith, cream horizon, warm raking sun
    top: C('#3d6ba8'), mid: C('#9fb6c8'), hor: C('#f6d9a6'), fog: C('#a59a88'), fogSun: C('#b89c74'), fogDen: 0.0043,
    sun: new THREE.Vector3(-0.30, 0.125, -1).normalize(), sunCol: C('#ffe3ae'), sunSize: 0.026, sunGlow: 0.85, stars: 0,
    cLit: C('#ffe6c4'), cDark: C('#8b93a6'), cover: 0.44, mtFar: C('#93a3b4'), mtNear: C('#3e5058'), knob: 0,
    key: C('#ffd3a0'), keyI: 3.3, keyDir: new THREE.Vector3(-0.80, 0.50, -0.46), hemiS: C('#9dbde6'), hemiG: C('#6b5f50'), hemiI: 1.0, fill: C('#dbe6f5'), fillI: 0.55, envI: 0.75,
    rim: C('#ffcf96'), rimI: 0.32, emit: 0.5, head: 0.30, wet: 0.30, grassA: C('#6b7040'), grassB: C('#8f8250'), rock: C('#7f776c'), shoulder: C('#8a8379'), expo: 0.92,
    hillL: [26, 60, 9], hillR: [26, 60, 9], grade: { lift: [0.004, 0.004, 0.006], gain: [1.02, 1.0, 0.965], sat: 1.0 }, amb: 0, rain: 0, bloom: 0.26, refl: ['#4a3327', 9.5, .5],
  },
  valley: { // moonlight: cool, near-neutral blacks; warm practicals carry the colour
    top: C('#04070f'), mid: C('#0f1c30'), hor: C('#2c3f58'), fog: C('#131d2b'), fogSun: C('#3c5270'), fogDen: 0.0072,
    sun: new THREE.Vector3(0.26, 0.30, -1).normalize(), sunCol: C('#e6ecf5'), sunSize: 0.026, sunGlow: 0.30, stars: 1,
    cLit: C('#6d8099'), cDark: C('#0b111c'), cover: 0.46, mtFar: C('#26374d'), mtNear: C('#0a111b'), knob: 0,
    key: C('#b4c8e6'), keyI: 1.55, keyDir: new THREE.Vector3(0.55, 0.75, -0.42), hemiS: C('#5f7696'), hemiG: C('#1c1f22'), hemiI: .75, fill: C('#90a4c2'), fillI: 0.5, envI: 1.0,
    rim: C('#9db8dc'), rimI: 0.45, emit: 1.35, head: 3.6, wet: 0.80, grassA: C('#3d4a2e'), grassB: C('#4d4c32'), rock: C('#4c4c50'), shoulder: C('#5c5953'), expo: 1.12,
    hillL: [40, 80, 16], hillR: [44, 80, 13], grade: { lift: [0.0, 0.002, 0.007], gain: [0.98, 1.0, 1.03], sat: .98 }, amb: 1, rain: 0.3, bloom: 0.34, refl: ['#0c1410', 3.4, .9],
  },
  ridge: { // storm: desaturated slate and green-grey, one pale break at the horizon
    top: C('#1c2427'), mid: C('#424e50'), hor: C('#8f9a97'), fog: C('#5f6a6b'), fogSun: C('#a8a294'), fogDen: 0.0082,
    sun: new THREE.Vector3(0.34, 0.05, -1).normalize(), sunCol: C('#e2d4b8'), sunSize: 0.0, sunGlow: 0.42, stars: 0,
    cLit: C('#8e9a9c'), cDark: C('#1c2225'), cover: 0.84, mtFar: C('#75807f'), mtNear: C('#25302f'), knob: 1,
    key: C('#cfdadd'), keyI: 1.8, keyDir: new THREE.Vector3(0.5, 0.75, -0.42), hemiS: C('#a3b0b4'), hemiG: C('#33352f'), hemiI: 1.15, fill: C('#bcc8cc'), fillI: 0.55, envI: 0.9,
    rim: C('#c2cfd2'), rimI: 0.38, emit: 1.3, head: 2.4, wet: 0.95, grassA: C('#454d33'), grassB: C('#66603f'), rock: C('#6f6d68'), shoulder: C('#6a665e'), expo: 1.05,
    hillL: [15, 26, 26], hillR: [11.5, 22, -30], grade: { lift: [0.002, 0.005, 0.005], gain: [0.99, 1.01, 1.0], sat: .92 }, amb: 2, rain: 0.75, bloom: 0.3, refl: ['#1c2620', 8, .15],
  },
};

// ------------------------------------------------------------------ sky
export const SKY_U = {
  sTop: { value: C('#000') }, sMid: { value: C('#000') }, sHor: { value: C('#000') }, sSunCol: { value: C('#000') }, sSun: { value: new THREE.Vector4(0, 0, 0, 0) }, // size, glow, stars, knob
  sLit: { value: C('#000') }, sDark: { value: C('#000') }, sMF: { value: C('#000') }, sMN: { value: C('#000') }, sCov: { value: 0 }, sStorm: { value: 0 }, sHead: { value: 0 }, sGround: { value: 0 },
};
const SKY_FRAG = /* glsl */`
varying vec3 vD; uniform vec4 uWorld; uniform sampler2D uNoise;
uniform vec3 sTop,sMid,sHor,sSunCol,sLit,sDark,sMF,sMN; uniform vec4 sSun; uniform float sCov,sStorm,sHead,sGround;
${FOG_PARS}
float ridge(float az, float f, float o){ return textureLod(uNoise, vec2(az*f/6.28318 + o, o*3.17),0.0).r; }
void main(){
  vec3 d = normalize(vD); float y = d.y; vec3 sd = uSunDir;
  float az = atan(d.x, -d.z); float el = y/max(length(d.xz),1e-3);
  float s = max(dot(d, sd), 0.0);
  float yy = max(y,0.0);
  vec3 c = mix(sHor, sMid, smoothstep(0.0,0.20,yy)); c = mix(c, sTop, smoothstep(0.10,0.62,yy));
  c = mix(c, c*vec3(.45,.5,.58), sStorm*.55);
  // stars
  if(sSun.z>0.01){ vec2 q = vec2(az*3.0, el*4.2)*14.0; vec2 id=floor(q), f=fract(q)-.5; float h=fract(sin(dot(id,vec2(127.1,311.7)))*43758.5); vec2 o=vec2(fract(h*71.3),fract(h*37.7))-.5;
    float st = smoothstep(.07,.0,length(f-o*.7))*step(.80,h)*(.55+.45*sin(uWorld.y*2.0+h*90.0)); c += st*sSun.z*vec3(.9,.95,1.2)*smoothstep(.02,.25,y)*1.4; }
  // sun or moon
  float ang = acos(clamp(s,-1.0,1.0));
  float glow = exp(-ang*4.5)*.75 + exp(-ang*16.0)*1.4;
  if(sSun.w>.5) glow *= exp(-yy*7.0);
  c += sSunCol*glow*sSun.y*(1.0-sStorm*.5);
  if(sSun.x>0.0){ float disc = smoothstep(sSun.x, sSun.x*.93, ang); vec3 dc = sSunCol*mix(5.0,2.4,sSun.z);
    if(sSun.z>.5){ vec2 mq = vec2(d.x-sd.x, d.y-sd.y)/sSun.x; dc *= .62+.55*texture2D(uNoise, mq*.09+.33).r; }
    c = mix(c, dc*(1.0-.75*sGround), disc*(1.0-sStorm*.55)); }
  // two cloud decks lit from the sun side
  float cf = smoothstep(0.015,0.14,y);
  if(cf>0.0){
    vec2 p = d.xz/(y+.13);
    vec2 w = vec2(uWorld.y*.006, uWorld.y*.0035) + vec2(sHead*.12,0.0);
    vec2 p1 = p*.052+w; float n = texture2D(uNoise,p1).r*.62 + texture2D(uNoise,p1*2.7+w).g*.28 + texture2D(uNoise,p1*7.1).r*.12;
    vec2 ls = normalize(sd.xz+vec2(1e-3))*.028; float n2 = texture2D(uNoise,p1+ls).r*.62 + texture2D(uNoise,(p1+ls)*2.7+w).g*.28 + .06;
    float cov = clamp(sCov + sStorm*.34,0.0,1.0);
    float a = smoothstep(1.0-cov-.10, 1.0-cov+.22, n);
    float lit = clamp((n-n2)*3.2+.45,0.0,1.0);
    vec3 cc = mix(sDark, sLit, lit) ; cc += sSunCol*pow(s,5.0+sSun.w*14.0)*(1.0-a*.75)*.85*sSun.y; cc = mix(cc, cc*vec3(.42,.47,.55), sStorm*.6);
    cc *= 1.0 + uBolt*(1.2+2.5*texture2D(uNoise,p1*.7+uWorld.y*.01).g);
    c = mix(c, cc, a*cf*.94);
    float n3 = texture2D(uNoise, p*vec2(.018,.06)+w*.6).g; c = mix(c, mix(sLit,sSunCol,.35), smoothstep(.52,.85,n3)*cf*.28*(1.0-sStorm)*(1.0-sSun.z*.6));
  }
  // layered Blue Ridge silhouettes, far to near, each with haze pooling at its foot
  vec3 hz = mix(uFogCol, uFogSun, pow(s,9.0)*.85);
  c = mix(c, hz, smoothstep(.13,0.0,y)*.72);
  float A = az - sHead*.35;
  for(int i=0;i<4;i++){ float fi=float(i); float fq = 2.0+fi*2.0;
    float h = .112 - fi*.020 + (ridge(A*(1.0+fi*.0), fq, .13+fi*.21)-.5)*(.085-fi*.008) + (ridge(A, fq*7.0, .4+fi*.1)-.5)*.010;
    if(i==2 && sSun.w>.5){ float ka = az - .19 + sHead*.06; // Pilot Mountain style knob: sloping shoulders, sheer pinnacle, wooded dome
      float slope = .10*exp(-pow(abs(ka-.015)*4.6,1.4)); float pin = smoothstep(.082,.040,abs(ka)+(texture2D(uNoise,vec2(el*4.0,.31)).r-.5)*.014); float dome = pin*(.034 + .036*sqrt(max(1.0-ka*ka/.0050,0.0)));
      float wood = (textureLod(uNoise,vec2(az*5.0,.7),0.0).g-.5)*.010; float base = .036+slope; float kh = base+dome+wood;
      float km = smoothstep(kh+.0014,kh-.0014,el); vec3 kc = mix(sMF,sMN,.80)*(.75+.5*textureLod(uNoise,vec2(az*6.0,el*9.0),0.0).g);
      float cliff = pin*smoothstep(base-.006,base+.004,el)*smoothstep(kh-.014,kh-.022,el+wood*1.6);
      float str = textureLod(uNoise,vec2(az*5.0,el*7.0),0.0).r*.7+textureLod(uNoise,vec2(az*14.0,el*4.0),0.0).g*.4; kc = mix(kc, mix(sMF,vec3(.46,.42,.36),.55)*(.30+1.0*str)*(.45+.45*smoothstep(-.05,.05,ka)), cliff*.6);
      kc = mix(kc, hz, .14+.45*smoothstep(.09,.0,el)); c = mix(c,kc*(1.0+uBolt*.8),km); }
    float m = smoothstep(h+.0014,h-.0014,el);
    vec3 mc = mix(sMF,sMN,fi/3.0); float tex = textureLod(uNoise, vec2(az*(1.5+fi), el*6.0),0.0).g; mc *= .82+.36*tex;
    mc = mix(mc, hz, (.62-fi*.13)*smoothstep(h, h-.075,el) + .20*(1.0-fi/3.0));
    c = mix(c, mc*(1.0+uBolt*.6), m);
  }
  c = mix(c, hz, smoothstep(.012,-.012,el));
  if(sSun.w>.5 && el<.05){ // overlook: forested ridges sinking into valley mist
    for(int i=0;i<4;i++){ float fi=float(i); float h=.012-fi*.075-fi*fi*.018+(ridge(A,5.0+fi*2.0,.27+fi*.17)-.5)*(.07+fi*.035); float m=smoothstep(h+.002,h-.002,el); vec3 mc=mix(sMF*.55,sMN*.75,fi/3.0)*(.6+.8*textureLod(uNoise,vec2(az*(7.0-fi),el*(9.0-fi)),0.0).g);
      float mist=smoothstep(h-.015,h-.085-fi*.03,el+(textureLod(uNoise,vec2(az*2.0+uWorld.y*.004,fi*.3+el),0.0).r-.5)*.06); c=mix(c,mix(mc,hz*.85,mist*.85+.10*(3.0-fi)/3.0),m); } }
  if(sGround>.5 && y<0.0) c = mix(hz, vec3(.05,.045,.05)+hz*.12, smoothstep(0.0,-.35,y));
  c *= 1.0 + uBolt*.35;
  if(bad3(c)) c = uFogCol; c = min(c, vec3(60.0)); // also feeds the reflection map, so it must stay finite
  gl_FragColor = vec4(c,1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export function makeSky(env = false) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: !env, fog: false,
    uniforms: { ...SKY_U, sGround: { value: env ? 1 : 0 }, uWorld: U.uWorld, uNoise: U.uNoise, uSunDir: U.uSunDir, uFogCol: U.uFogCol, uFogSun: U.uFogSun, uFogDen: U.uFogDen, uBolt: env ? { value: 0 } : U.uBolt },
    vertexShader: env ? 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }'
      : 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*vec4(mat3(viewMatrix)*position,1.0); gl_Position = p.xyww; gl_Position.z *= .99999; }',
    fragmentShader: SKY_FRAG,
  });
  const o = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 12), m);
  o.frustumCulled = false; o.renderOrder = 40;
  return o;
}

// ------------------------------------------------------------------ terrain profile (CPU + GPU twins)
export const TERR = { uHL: { value: new THREE.Vector3() }, uHR: { value: new THREE.Vector3() }, uGA: { value: C('#fff') }, uGB: { value: C('#fff') }, uRock: { value: C('#fff') }, uShould: { value: C('#fff') }, uTown: { value: 0 } };
const K = Math.PI * 2 / LOOP;
function groundY(st, x, s) {
  const ax = Math.abs(x), p = x < 0 ? st.hillL : st.hillR; let t = clamp((ax - p[0]) / p[1]); t = t * t * (3 - 2 * t);
  return t * p[2] * (1 + .32 * Math.sin(s * K * 3 + x * .05) + .18 * Math.sin(s * K * 7 - x * .09)) + .35 * Math.sin(s * K * 11 + x * .3) * clamp((ax - 14) / 12);
}
const TERR_GLSL = /* glsl */`
uniform vec3 uHL, uHR;
float gY(float x, float s){ float ax=abs(x); vec3 p = x<0.0?uHL:uHR; float t=smoothstep(p.x,p.x+p.y,ax);
 return t*p.z*(1.0+.32*sin(s*${K}*3.0+x*.05)+.18*sin(s*${K}*7.0-x*.09)) + .35*sin(s*${K}*11.0+x*.3)*clamp((ax-14.0)/12.0,0.0,1.0); }`;

function gridXZ(xs, z0, z1, nz) {
  const nx = xs.length, P = new Float32Array(nx * (nz + 1) * 3), I = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i < nx; i++) { const k = (j * nx + i) * 3; const t = j / nz; P[k] = xs[i]; P[k + 1] = 0; P[k + 2] = lerp(z0, z1, t); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; I.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(), n = nx * (nz + 1), N = new Float32Array(n * 3), Co = new Float32Array(n * 3).fill(1), M = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { N[i * 3 + 1] = 1; M[i * 4] = .9; }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aCol', new THREE.BufferAttribute(Co, 3)); g.setAttribute('aMat', new THREE.BufferAttribute(M, 4)); g.setIndex(I);
  return g;
}

export function makeRoad() {
  const g = gridXZ([-9.4, -5, 0, 5, 9.4], 130, -235, 74);
  const m = uber({
    key: 'road', custom: {
      uniforms: { uShould: TERR.uShould, uTown: TERR.uTown, uWet: U.uWet },
      fpars: `uniform vec3 uShould; uniform float uTown, uWet; float pud, rdS;
float ln(float x, float c, float w){ float f=fwidth(x)+.012; return smoothstep(w+f,w-f,abs(x-c)); }`,
      color: `{
  float s = vWp.z - uBend.w; rdS = s; float x = vWp.x; vec2 q = vec2(x, s)/60.0;
  vec4 n1 = texture2D(uNoise, q*vec2(1.0,1.0)), n2 = texture2D(uNoise, q*4.0), n3 = texture2D(uNoise, q*17.0);
  vec3 a = vec3(.050,.052,.060)*(.62+.5*n1.r+.35*n2.g) ; a *= .72+.56*n3.b;
  float track = exp(-sq((abs(abs(x)-3.45)-.95)*2.2)); a *= 1.0 - .22*track;          // polished wheel tracks
  vec2 cq = q*2.0 + (n2.rg-.5)*.055 + (n3.rg-.5)*.012; float cell = texture2D(uNoise, cq).a; float crk = smoothstep(.034,.004,cell)*smoothstep(.50,.62,n1.g+n2.g*.12); a = mix(a, vec3(.010), crk*.75); // weathered cracks
  float px = floor(x/3.45), pz = floor(s/12.0), ph = texture2D(uNoise, vec2(px,pz)*vec2(.31,.17)).r; vec2 pf = vec2(fract(x/3.45)-.5, fract(s/12.0)-.5); float pe = max(abs(pf.x)-.42, abs(pf.y)-.36); float inP = step(.70,ph)*smoothstep(.004,-.004,pe); a = mix(a, a*.62+vec3(.004), inP); a *= 1.0-.55*step(.70,ph)*smoothstep(.014,.0,abs(pe)); // utility patches with sealed edges
  a *= 1.0-.20*exp(-sq((abs(abs(x)-1.72))*1.5))*(.5+n2.g); // oil line mid-lane
  float near = 1.0/(1.0+dot(vViewPosition,vViewPosition)*.0035); float agg = texture2D(uNoise, vec2(x,s)/3.0).b; a *= 1.0 + (agg-.5)*1.5*near; // exposed aggregate
  float wear = smoothstep(.22,.55,n2.r*.6+n3.g*.5);
  float dash = step(fract(s/12.0), .42);
  float white = (ln(x,3.45,.075)+ln(x,-3.45,.075))*dash + ln(x,6.72,.085)+ln(x,-6.72,.085);
  float yel = ln(x,.17,.065)+ln(x,-.17,.065);
  a = mix(a, vec3(.78,.78,.74), clamp(white,0.0,1.0)*wear*.92); a = mix(a, vec3(.95,.52,.05), clamp(yel,0.0,1.0)*wear*.95);
  // crosswalk once every 120 m in town
  float cz = abs(mod(s+60.0,120.0)-60.0); float cw = uTown*step(cz,1.7)*step(fract(x*.62+.1),.52)*step(abs(x),6.4); a = mix(a, vec3(.72,.72,.68), cw*wear*.85);
  float sh = smoothstep(7.05,7.2,abs(x)); vec3 sc = uShould*(.35+.55*n2.g+.3*n3.b); a = mix(a, sc*.62, sh);
  // cat's-eye reflectors, caught by the headlights
  float ce = step(fract(s/12.0+.29),.018)*(ln(x,3.45,.09)+ln(x,-3.45,.09)); totalEmissiveRadiance += vec3(1.2,.9,.5)*ce*(headBeam(vWp).r*1.5+.05);
  pud = smoothstep(.62-.30*uWet,.80-.24*uWet, n1.r*.72+n1.g*.36)*smoothstep(.12,.4,uWet)*(1.0-sh*.6);
  a *= mix(1.0, .52, max(pud, uWet*.45));
  diffuseColor.rgb = a; }`,
      surf: 'roughnessFactor = mix(mix(.90,.44,uWet), .045, pud); roughnessFactor += (1.0-pud)*(texture2D(uNoise, vec2(vWp.x,rdS)/7.5).g-.5)*.22;',
      norm: `{ vec2 q = vec2(vWp.x, rdS)/7.5; vec4 a = texture2D(uNoise,q), b = texture2D(uNoise,q+vec2(.013,0.0)), c = texture2D(uNoise,q+vec2(0.0,.013));
  float nr = 1.0/(1.0+dot(vViewPosition,vViewPosition)*.003); vec2 fq=vec2(vWp.x,rdS)/3.0; float f0=texture2D(uNoise,fq).b; vec2 dn = vec2(a.b-b.b, a.b-c.b)*.08*(1.0-pud) + vec2(f0-texture2D(uNoise,fq+vec2(.004,0.0)).b, f0-texture2D(uNoise,fq+vec2(0.0,.004)).b)*.34*nr*(1.0-pud);
  float rn = uWorld.w; vec2 r1 = texture2D(uNoise, vec2(vWp.x,rdS)/5.0+uWorld.y*vec2(.13,.21)).rg-.5; dn += r1*.045*pud*(0.25+rn);
  normal = normalize((viewMatrix*vec4(normalize(vec3(dn.x,1.0,dn.y)),0.0)).xyz); }`,
      out: `{ vec3 vdir = normalize(vWp-cameraPosition); vec3 rf = reflect(vdir, normalize(vec3((texture2D(uNoise,vec2(vWp.x,rdS)/6.0).r-.5)*.10,1.0,0.0)));
  float sp = max(dot(rf, uSunDir),0.0); vec2 az = normalize(rf.xz), sz = normalize(uSunDir.xz); float col = pow(max(dot(az,sz),0.0), 220.0);
  vec3 hb = headBeam(vWp); outgoingLight += hb*(.028+min(diffuseColor.rgb,vec3(.22))*1.3)*(.55+.9*texture2D(uNoise,vec2(vWp.x,rdS)/5.0).b)*(1.0-pud*.45);
  outgoingLight += uFogSun*(pow(sp,60.0)*1.5 + col*.34*smoothstep(.5,.0,rf.y))*(.12+pud*.9)*uWet; }`,
    },
  });
  m.defines.NO_RIM = 1; const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.frustumCulled = false; o.renderOrder = -10; return o;
}
export function makeGround() {
  const xs = [9.2, 11, 13, 16, 20, 25, 31, 40, 52, 70, 95, 140], L = xs.map(x => -x).reverse();
  const m = uber({
    key: 'ground', custom: {
      uniforms: TERR,
      vpars: TERR_GLSL,
      vert: `{ float s = transformed.z - uBend.w; float x = transformed.x; transformed.y = gY(x,s) - .06; }`,
      fpars: `uniform vec3 uHL, uHR, uGA, uGB, uRock; uniform float uTown;`,
      color: `{ if(uHR.z<0.0 && vWp.y<-9.0) discard; /* past the overlook edge the misty valley in the sky shader takes over */ float s = vWp.z - uBend.w; vec2 q = vec2(vWp.x,s)/60.0; vec4 n1=texture2D(uNoise,q), n2=texture2D(uNoise,q*5.0), n3=texture2D(uNoise,q*19.0);
  vec3 c = mix(uGA,uGB,smoothstep(.3,.7,n1.g*.6+n2.r*.4)); c *= .45+.6*n2.g+.4*n3.b; 
  vec3 fd = normalize(cross(dFdx(vWp),dFdy(vWp))); float steep = smoothstep(.86,.62,abs(fd.y)); c = mix(c, uRock*(.4+.8*n2.r)*(.6+.6*texture2D(uNoise,vec2(s*.02,vWp.y*.12)).r), steep);
  c = mix(c, uRock*(.35+.9*n3.r), smoothstep(11.6,9.6,abs(vWp.x)+n2.g*1.5)*(1.0-uTown));
  diffuseColor.rgb = c*.62; }`,
      norm: `{ vec3 gn = normalize(cross(dFdx(vWp),dFdy(vWp))); if(gn.y<0.0) gn=-gn; normal = normalize((viewMatrix*vec4(gn,0.0)).xyz); }`,
      out: 'outgoingLight += headBeam(vWp)*diffuseColor.rgb*1.2;',
    },
  });
  m.defines.NO_RIM = 1; m.envMapIntensity = m.userData.envK = .35;
  const grp = new THREE.Group();
  for (const x of [L, xs]) { const o = new THREE.Mesh(gridXZ(x, 130, -235, 60), m); o.receiveShadow = true; o.frustumCulled = false; o.renderOrder = -9; grp.add(o); }
  return grp;
}

// ------------------------------------------------------------------ scenery models
const R0 = rng(5);
const shadeY = (lo, hi, y0, y1) => { const a = C(lo), b = C(hi), t = C('#000'); return (x, y) => t.copy(a).lerp(b, clamp((y - y0) / (y1 - y0))).getHex(); };


function building(front, awn, sign, o = {}) {
  const b = new Builder(), H = 10, w = 9.7, wall = o.wall || '#8a4635';
  b.box(w, H, 8, { b: 0, y: H / 2, z: -4.02, c: wall, r: .92 });
  b.quad(w, H, { y: H / 2, z: .01, uv: front, r: .72 });
  b.box(w + .5, .34, .7, { y: H + .05, z: .05, c: o.trim || '#e9dcc4', r: .7 }); b.box(w + .3, .5, .35, { y: H - .42, z: .08, c: o.trim || '#e9dcc4', r: .7 });
  for (let i = 0; i < 9; i++) b.box(.22, .34, .42, { b: 0, x: -w / 2 + .6 + i * (w - 1.2) / 8, y: H - .78, z: .14, c: o.trim || '#e9dcc4' });
  b.box(w + .1, .7, .4, { y: H + .5, z: -.2, c: wall, r: .9 });
  if (o.peak) b.box(3.4, 1.1, .4, { y: H + 1.1, z: -.1, c: wall }).box(3.8, .22, .6, { y: H + 1.72, z: -.05, c: o.trim || '#e9dcc4' });
  // sign board on brackets + goose-neck lamps
  b.box(5.6, 1.5, .16, { y: 4.62, z: .3, c: '#1a1a22', r: .5 }); b.quad(5.4, 1.34, { y: 4.62, z: .39, uv: sign, r: .5 });
  for (const x of [-1.8, 0, 1.8]) { b.cyl(.03, .03, .8, 5, { x, y: 5.62, z: .62, rx: 1.1, c: '#22252b', m: .6 }); b.cone(.2, .22, 8, { x, y: 5.52, z: .98, c: '#22252b', m: .5 }); b.sph(.1, 6, 4, { x, y: 5.42, z: .98, c: '#ffe2a8', e: 5 }); }
  // awning: sloped striped canopy with scalloped valance
  if (awn) { b.add(new THREE.PlaneGeometry(w - .5, 1.75, 1, 1), { y: 3.35, z: .72, rx: -1.02, uv: awn, r: .8 }); b.quad(w - .5, .42, { y: 2.72, z: 1.47, uv: awn, r: .8 }); b.box(w - .5, .06, .06, { b: 0, y: 2.93, z: 1.46, c: '#ddd' }); }
  if (o.peak && front === 'f0') for (const s of [-1, 1]) { b.box(.1, 2.5, 7.4, { x: s * (w / 2 + .06), y: 7.2, z: -4, c: '#ffd966', m: .7, r: .35 }); b.quad(7.1, 2.2, { x: s * (w / 2 + .13), y: 7.2, z: -4, ry: s * Math.PI / 2, uv: 'sAgency' }); }
  if (front !== 'f0') for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const lit = (i * 7 + front.charCodeAt(1)) % 3 === 0, y = 4.6 + (i / 3 | 0) * 2.7, z = -1.6 - (i % 3) * 2.3; b.box(.06, 1.7, 1.15, { b: 0, x: s * (w / 2 + .02), y, z, c: o.trim || '#e9dcc4' }); b.quad(.9, 1.45, { x: s * (w / 2 + .07), y, z, ry: s * Math.PI / 2, c: lit ? '#ffc878' : '#27324a', e: lit ? 1.6 : 0, r: .15, m: lit ? 0 : .5 }); }
  b.box(1.0, 1.6, 1.0, { x: 3, y: H + 1.2, z: -5, c: '#6d3a2c' }); b.box(1.6, .8, 1.4, { x: -2, y: H + .8, z: -4, c: '#8d949c', m: .5, r: .5 });
  return b.build();
}
function lampPost() {
  const b = new Builder(), c = '#1d2b2a';
  b.lathe([[.0, 0], [.24, 0], [.24, .14], [.15, .26], [.1, .6], [.065, .8], [.055, 3.7], [.1, 3.78], [.0, 3.8]], 10, { c, r: .45, m: .55 });
  b.lathe([[0, 3.78], [.13, 3.8], [.2, 4.0], [.17, 4.32], [.07, 4.5]], 10, { c: '#ffe0a0', e: 3.4, r: .4 }); b.cone(.24, .26, 10, { y: 4.56, c, m: .5 }); b.sph(.05, 6, 5, { y: 4.72, c: '#ffd966', m: .8, r: .3 });
  b.box(.85, .05, .05, { x: .44, y: 3.35, c, b: 0 }); b.quad(.62, 1.0, { x: .5, y: 2.78, uv: 'emblem', r: .8 }); b.quad(.62, 1.0, { x: .5, y: 2.78, ry: Math.PI, uv: 'emblem', r: .8 });
  b.sph(.32, 8, 6, { x: -.42, y: 3.02, c: '#3d6b35', sy: .7 }); for (let i = 0; i < 7; i++) b.ico(.09, 0, { x: -.42 + Math.cos(i * .9) * .26, y: 3.1 + (i % 3) * .06, z: Math.sin(i * .9) * .26, c: ['#ff5b8a', '#ffd24a', '#ff8a3a'][i % 3], e: .25 }); b.box(.44, .04, .04, { x: -.22, y: 3.3, c, b: 0 });
  return b.build();
}
function sidewalk() { const b = new Builder(); b.box(3.6, .24, 10, { b: .03, x: 0, y: .0, c: '#a89d90', r: .85 }); b.box(.28, .28, 10, { b: .03, x: -1.86, y: .02, c: '#c4b9aa', r: .8 }); for (let i = 0; i < 5; i++) b.box(3.3, .01, .05, { b: 0, y: .125, z: -4 + i * 2, c: '#5f564e' }); b.box(1.4, .02, 1.4, { b: 0, x: -.9, y: .125, z: 0, c: '#4a3a2c' }); return b.build(); }
function church() {
  const b = new Builder(), W = '#f3eee4';
  b.box(8, 6, 13, { b: 0, y: 3, z: -7, c: W });
  b.add(new THREE.CylinderGeometry(.01, 5.2, 3.6, 4, 1), { y: 7.8, z: -7, ry: Math.PI / 4, sz: 1.75, sx: 1.05, flat: true, c: '#4b4f5c' });
  b.box(3.4, 9.5, 3.4, { b: .05, y: 4.75, z: .3, c: W }); b.box(3.8, .35, 3.8, { y: 9.5, z: .3, c: '#fff' }); b.box(2.7, 2.6, 2.7, { b: .05, y: 10.9, z: .3, c: W });
  b.box(1.2, 1.7, 2.8, { b: 0, y: 11, z: .3, c: '#3a3d49' }); b.box(2.8, 1.7, 1.2, { b: 0, y: 11, z: .3, c: '#3a3d49' }); b.box(3.0, .3, 3.0, { y: 12.3, z: .3, c: '#fff' });
  b.cone(1.75, 7.5, 8, { y: 16.1, z: .3, c: '#565c70', r: .5, m: .3 }); b.box(.12, 1.5, .12, { y: 20.4, z: .3, c: '#ffd966', m: .9, r: .25, b: 0 }); b.box(.8, .12, .12, { y: 20.6, z: .3, c: '#ffd966', m: .9, r: .25, b: 0 });
  b.box(1.5, 2.8, .1, { b: 0, y: 1.6, z: 2.04, c: '#8d2d22' }); b.cyl(.95, .95, .12, 20, { y: 6, z: 2.05, rx: Math.PI / 2, c: '#ffb85c', e: 1.6 });
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) b.box(.1, 2.7, 1.0, { b: 0, x: s * 4.02, y: 3.2, z: -2.5 - i * 3, c: '#ffc878', e: 1.5 });
  for (const s of [-1, 1]) b.box(.9, 2.6, .1, { b: 0, x: s * 2.9, y: 3.2, z: -.46, c: '#ffc878', e: 1.5 });
  return b.build();
}
function gantry(sign, wood) {
  const b = new Builder(), c = wood ? '#5a3a22' : '#23305e';
  for (const s of [-1, 1]) { b.box(.7, 15.6, .7, { x: s * 9.7, y: 7.8, c, r: .6 }); b.box(1.2, 1.3, 1.2, { x: s * 9.7, y: .6, c: '#8a5a45', r: .9 }); b.sph(.36, 10, 8, { x: s * 9.7, y: 16, c: '#ffe0a0', e: 3.5 }); }
  b.push(0, 7.3, 0); b.box(20, .3, .3, { y: 7.7, c, r: .5 }); // sign underside sits at 12.6 m, above every camera
  b.box(20, .3, .3, { y: 5.6, c, r: .5 }); for (let i = 0; i < 9; i++) b.box(.12, 2.9, .12, { b: 0, x: -8 + i * 2, y: 6.65, rz: i % 2 ? .75 : -.75, c, r: .5 });
  b.box(11.6, 2.9, .3, { y: 6.75, z: .25, c: '#ffd966', m: .8, r: .35, b: .08 }); b.quad(11.2, 2.6, { y: 6.75, z: .42, uv: sign, r: .5 }); b.pop();
  return b.build();
}
function barn() {
  const b = new Builder(), p = [[-5, 0], [5, 0], [5, 4.6], [3.4, 7.2], [0, 8.6], [-3.4, 7.2], [-5, 4.6]];
  b.push(0, 0, 0, 0, Math.PI / 2, 0); b.prof(p, 13, { b: 0, smooth: false, c: '#86281f', r: .9 }); b.pop();
  b.quad(9.9, 4.6, { y: 2.3, z: 6.52, uv: 'planks', r: .9 });
  const roof = (x, y, l, a) => b.box(l, .22, 14, { b: .03, x, y, rz: a, c: '#5e6673', m: .55, r: .45 });
  roof(4.25, 6.0, 3.5, -1.02); roof(-4.25, 6.0, 3.5, 1.02); roof(1.75, 8.0, 3.9, -.39); roof(-1.75, 8.0, 3.9, .39);
  b.box(3.8, 3.8, .14, { b: 0, y: 1.9, z: 6.6, c: '#f3ead8' }); b.box(3.4, 3.4, .16, { b: 0, y: 1.8, z: 6.64, c: '#7a231b' }); for (const a of [.785, -.785]) b.box(4.6, .22, .06, { b: 0, y: 1.8, z: 6.75, rz: a, c: '#f3ead8' });
  b.box(1.5, 1.5, .1, { b: 0, y: 6.3, z: 6.6, c: '#ffcf7a', e: 2.6 }); b.box(.12, 1.6, .12, { b: 0, y: 6.3, z: 6.66, c: '#f3ead8' }); b.box(1.6, .12, .12, { b: 0, y: 6.3, z: 6.66, c: '#f3ead8' });
  b.cone(.35, .3, 8, { y: 4.6, z: 7, c: '#222' }); b.sph(.18, 8, 6, { y: 4.4, z: 7, c: '#ffe0a0', e: 6 });
  b.cyl(1.9, 1.9, 9.5, 16, { x: 8, y: 4.75, z: -2, c: '#aeb6c2', m: .6, r: .38 }); b.sph(1.95, 16, 6, { x: 8, y: 9.5, z: -2, th: Math.PI / 2, c: '#d3dae4', m: .7, r: .3 }); for (let i = 0; i < 5; i++) b.tor(1.92, .05, 5, 18, { x: 8, y: 1.2 + i * 1.9, z: -2, rx: Math.PI / 2, c: '#7d8592', m: .7 });
  return b.build();
}
function winery() {
  const b = new Builder();
  b.box(16, 5, 8, { b: 0, y: 2.5, c: '#8f8472' }); b.quad(16, 5, { y: 2.5, z: 4.02, uv: 'stone', r: .9 }); 
  b.prof([[-4.9, 0], [4.9, 0], [0, 3.6]], 17, { b: 0, smooth: false, y: 5, c: '#4a3531', r: .8 });
  b.cyl(2.2, 2.2, 9, 14, { x: -8, y: 4.5, z: 1.5, c: '#9a8f7c' }); b.cone(2.8, 3.4, 14, { x: -8, y: 10.7, z: 1.5, c: '#4a3531' });
  for (let i = 0; i < 5; i++) { b.box(1.5, 2.6, .1, { b: 0, x: -4.6 + i * 2.7, y: 2.2, z: 4.06, c: '#ffc56e', e: 2.4 }); b.box(.1, 2.6, .12, { b: 0, x: -4.6 + i * 2.7, y: 2.2, z: 4.1, c: '#2b1a12' }); b.cyl(.75, .75, .12, 14, { x: -4.6 + i * 2.7, y: 3.5, z: 4.05, rx: Math.PI / 2, c: '#ffc56e', e: 2.4 }); }
  b.box(5, 1.4, .15, { y: 6.2, z: 4.6, c: '#ffd966', m: .6 }); b.quad(4.8, 1.2, { y: 6.2, z: 4.7, uv: 'sYadkin' });
  return b.build();
}
function fence() { const b = new Builder(); for (let i = 0; i < 4; i++) b.box(.16, 1.35, .16, { b: 0, x: 0, y: .67, z: -4.5 + i * 3, c: '#d8d2c4', r: .9 }); for (const y of [.45, .8, 1.15]) b.box(.06, .14, 12, { b: 0, y, x: -.1, c: '#e8e2d4', r: .9 }); return b.build(); }
function stringPost() { // post + sagging bulb string to the next post, 12 m
  const b = new Builder(); b.cyl(.07, .09, 4.6, 6, { y: 2.3, c: '#4a3828' }); let px = null;
  for (let i = 0; i <= 12; i++) { const t = i / 12, y = 4.5 - 1.15 * 4 * t * (1 - t), z = -t * 12; if (i % 1 === 0 && i > 0 && i < 12) b.sph(.10, 5, 3, { y: y - .16, z, c: ['#ffd98a', '#ffc46a', '#fff0c8'][i % 3], e: 6 }); if (px) { const dz = z - px[1], dy = y - px[0], l = Math.hypot(dz, dy); b.box(.02, .02, l, { b: 0, y: (y + px[0]) / 2, z: (z + px[1]) / 2, rx: Math.atan2(-dy, dz) + Math.PI, c: '#222' }); } px = [y, z]; }
  return b.build();
}
function hay() { const b = new Builder(); b.cyl(.85, .85, 1.35, 18, { y: .85, rz: Math.PI / 2, c: '#c39a4a', r: 1 }); for (const s of [-1, 1]) for (const r of [.25, .5, .72]) b.tor(r, .025, 4, 16, { x: s * .69, y: .85, ry: Math.PI / 2, c: '#8b6a2c' }); return b.build(); }
function billboard(sign) { const b = new Builder(); for (const s of [-1, 1]) b.box(.3, 4.4, .3, { x: s * 2.7, y: 2.2, c: '#4a3220' }); b.box(7, 2.3, .25, { y: 3.9, c: '#6b4a2a' }); b.quad(6.7, 1.75, { y: 3.9, z: .14, uv: sign }); b.box(7.4, .22, .6, { y: 5.15, c: '#4a3220' }); for (const s of [-1, 1]) b.sph(.12, 6, 5, { x: s * 2, y: 5, z: .5, c: '#ffe3a8', e: 5 }); return b.build(); }
function guardrail() { const b = new Builder(); for (let i = 0; i < 5; i++) b.box(.16, 1.0, .2, { b: .02, z: -4.8 + i * 2.4, y: .45, x: .12, c: '#6a4a30', r: .9 }); for (const y of [.62, .82]) b.box(.09, .16, 12, { b: .04, y, c: '#aab4c0', m: .85, r: .32 }); b.box(.05, .08, 12, { b: 0, y: .72, x: .03, c: '#7d8792', m: .8, r: .4 }); for (let i = 0; i < 3; i++) b.box(.04, .12, .1, { b: 0, x: -.07, y: .72, z: -4 + i * 4, c: '#ffb020', e: 1.6 }); return b.build(); }
const ROCK = { r: .935 };
const rockFn = (w, sd) => (x, y, z) => { const n = Math.sin(x * 2.1 / w + sd) * Math.sin(y * 2.7 / w + sd * 1.7) * Math.sin(z * 2.3 / w + sd * .6), m = Math.abs(Math.sin(x * 5.3 / w + y * 6.1 / w + sd)) * .16 + Math.abs(Math.sin(y * 9 / w + z * 4.2 / w)) * .11, k = .92 + n * .30 + m; return [x * k, Math.round(y * k * 7 / w) * w / 7 * .35 + y * k * .65, z * k]; }; // bedded ledges
function rockWall(seed) { const b = new Builder(), r = rng(seed); for (let i = 0; i < 8; i++) { const w = 1.8 + r() * 2.0; b.ico(w, 2, { x: (r() - .5) * 2.2 - i * .30, y: w * .32 + (i / 8) * 5.4, z: -5.6 + (i * 5.3 % 11.2), ry: r() * 3, sy: 1.1, sz: 1.3, fn: rockFn(w, seed + i * 1.9), ...ROCK, cf: (x, y, z) => { const st = Math.sin(y * 3.1 + Math.sin(z * .7) * .8) * .5 + .5; return C('#56524c').lerp(C('#94897a'), clamp(st * .55 + y / 14 + (r() - .5) * .10)).getHex(); } }); } return b.build(); }
function boulder() { const b = new Builder(); b.ico(.9, 2, { y: .42, sy: .75, fn: rockFn(.9, 2), ...ROCK, c: '#7d776d' }); b.ico(.5, 1, { x: 1, y: .2, fn: rockFn(.5, 5), ...ROCK, c: '#6f6a61' }); return b.build(); }

// ------------------------------------------------------------------ scenery sets
export function makeScenery(stageId, st, atlas, glows, leafMap) {
  const grp = new THREE.Group(), r = rng(stageId.length * 97 + 3);
  const mats = { plain: uber({ instanced: true, scroll: true, map: atlas.map }), wind: foliage(leafMap) };
  const leafDepth = foliageDepth(leafMap);
  const depth = scrollDepth(); const meshes = [];
  // on med/low only the first share of each list is drawn: farthest vine rows and random trees go first
  const put = (geo, list, { cast = false, wind = false, far = false, mid = false, thin = 1 } = {}) => {
    const im = new THREE.InstancedMesh(geo, wind ? mats.wind : mats.plain, list.length), o = new THREE.Object3D(), T = new Float32Array(list.length * 3), X = new Float32Array(list.length * 4), c = new THREE.Color();
    list.forEach((q, i) => {
      o.position.set(q.x, q.y ?? groundY(st, q.x, q.z), q.z); o.rotation.set(0, q.ry || 0, 0); o.scale.set((q.s || 1) * (q.fx || 1), (q.s || 1) * (q.sy || 1), (q.s || 1) * (q.fx || 1)); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
      c.set(q.t ?? 0xffffff); T.set([c.r, c.g, c.b], i * 3); X.set([0, q.z * .7 + q.x, 0, 0], i * 4);
    });
    geo.setAttribute('iTint', new THREE.InstancedBufferAttribute(T, 3)); const fx = new THREE.InstancedBufferAttribute(X, 4); fx.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iFx', fx);
    im.userData.full = list.length; im.userData.thin = thin; im.frustumCulled = false; im.castShadow = cast; im.userData.cast = cast; im.userData.mid = mid; im.receiveShadow = !far; im.customDepthMaterial = wind ? leafDepth : depth; if (wind) im.userData.fx = fx;
    grp.add(im); meshes.push(im); return im;
  };
  const spread = (n, off = 0) => Array.from({ length: n }, (_, i) => (i + .5) * LOOP / n + off);
  const pick = (a) => a[r() * a.length | 0];
  const glow = (x, y, z, s, c, k = 1) => glows.push({ x, y, z, s, c: C(c), k });

  if (stageId === 'elkin') {
    const kinds = [building('f0', null, 'sAgency', { wall: '#2b3157', trim: '#ffd966', peak: 1 }), building('f1', 'awnG', 'sBooks', { wall: '#9c4a35' }), building('f2', 'awnR', 'sHardware', { wall: '#b08a63', trim: '#7a3b2d' }), building('f3', 'awnR', 'sDiner', { wall: '#6f2e25', peak: 1 }), building('f4', 'awnG', 'sCoffee', { wall: '#55737a' }), building('f5', 'awnR', 'sBakery', { wall: '#a04e36' })];
    const L = kinds.map(() => []); const order = [[0, 3, 1, 4, 2, 5, 1, 3, 4, 2, 5, 1], [2, 5, 1, 3, 4, 0, 5, 2, 1, 4, 3, 5]];
    for (const s of [-1, 1]) for (let i = 0; i < 24; i++) {
      if (s < 0 && i >= 9 && i <= 11) continue; if (s > 0 && i >= 18 && i <= 19) continue;
      const k = order[s < 0 ? 0 : 1][i % 12]; const real = k === 0 && !((s < 0 && i === 0) || (s > 0 && i === 5) || (s < 0 && i === 12)) ? 1 + (i % 5) : k;
      L[real].push({ x: s * 13, y: .1, z: i * 10 + 5, ry: -s * Math.PI / 2, sy: real === 0 ? 1 : .82 + ((i * 7) % 5) * .085 });
    }
    kinds.forEach((g, i) => L[i].length && put(g, L[i]));
    put(church(), [{ x: -21, z: 104, y: .1, ry: Math.PI / 2 - .35 }]);
    put(sidewalk(), [].concat(...[-1, 1].map(s => spread(24).map(z => ({ x: s * 11.1, y: .1, z, ry: s < 0 ? Math.PI : 0 })))));
    const lamps = [].concat(...[-1, 1].map(s => spread(10, s < 0 ? 0 : 12).map(z => ({ x: s * 9.75, y: .2, z: z % LOOP, ry: s < 0 ? 0 : Math.PI }))));
    put(lampPost(), lamps, { cast: true }); lamps.forEach(l => glow(l.x, 4.35, l.z, 2.6, '#ffb85a', .8));
    const fall = ['#c9822e', '#d9a23a', '#b5562a', '#8f9a3e', '#7d8f3a', '#cf9440'];
    const T = [broadleaf(3, { h: 5.6, spread: 1.7 }), broadleaf(8, { h: 6.3, spread: 1.9, clear: 2.4, cellName: 'b', size: 1.1 }), broadleaf(15, { h: 5.2, spread: 1.6, cards: 80 })], street = [[], [], []];
    for (const s of [-1, 1]) spread(16, s < 0 ? 4 : 11).forEach((z, i) => street[i % 3].push({ x: s * 10.5, y: .12, z: z % LOOP, ry: r() * 6, s: .92 + r() * .28, t: pick(fall) })); T.forEach((g, i) => put(g, street[i], { cast: true, wind: true, mid: true }));
    const big = broadleaf(21, { h: 10, spread: 3.6, cards: 130, trunk: .3, clear: 3, size: 1.9 }); put(big, Array.from({ length: 26 }, (_, i) => ({ x: (i % 2 ? 1 : -1) * (25 + r() * 22), z: r() * LOOP, ry: r() * 6, s: 1 + r() * .5, t: pick(fall) })).concat([{ x: -16, z: 91, y: 0, s: .8, t: '#c9822e' }, { x: -17, z: 119, y: 0, s: .85, t: '#b5562a' }, { x: 17, z: 184, y: 0, s: .8, t: '#cf9440' }, { x: 22, z: 195, y: 0, s: .9, t: '#8f9a3e' }]).reverse(), { wind: true, far: true, thin: .75 });
    put(gantry('sElkin'), [{ x: 0, y: 0, z: 60 }]); glow(-9.7, 16, 60, 2.4, '#ffb85a'); glow(9.7, 16, 60, 2.4, '#ffb85a');
    put(bush(2), Array.from({ length: 20 }, (_, i) => ({ x: -14 - r() * 6, y: .05, z: 92 + r() * 28, s: 1 + r(), t: '#7f8f45' })).concat(Array.from({ length: 10 }, () => ({ x: 14 + r() * 8, y: .05, z: 180 + r() * 18, s: 1 + r(), t: '#7f8f45' }))), { wind: true });
  } else if (stageId === 'valley') {
    const rows = []; for (let i = 0; i < 40; i++) for (let k = 0; k < 3; k++) rows.push({ x: 20 + k * 12.2, z: i * 6, ry: 0, s: 1.05, t: pick(['#8fae5c', '#7d9c50', '#a8a558']) });
    for (let k = 0; k < 7; k++) for (let i = 0; i < 20; i++) rows.push({ x: -14.5 - k * 4.2, z: i * 12, ry: Math.PI / 2, s: 1.05, t: pick(['#8fae5c', '#7d9c50', '#a8a558']) });
    const clear = (q) => !(q.x < 0 && q.z > 140 && q.z < 178) && !(q.x > 0 && q.z > 40 && q.z < 74); put(vineCards(4), rows.filter(clear).sort((a, b) => Math.abs(a.x) - Math.abs(b.x)), { wind: true, thin: .6 });
    put(barn(), [{ x: -23, z: 159, ry: .95 }]); glow(-17.2, 4.6, 154.8, 4, '#ffb85a', 1.1);
    put(winery(), [{ x: 24, z: 57, ry: -1.05 }]);
    put(fence(), spread(20).map(z => ({ x: -10.6, z })).concat(spread(20).map(z => ({ x: 10.6, z, ry: Math.PI }))));
    const sp = spread(20).map(z => ({ x: -9.9, z, y: 0 })).concat(spread(20).map(z => ({ x: 9.9, z, y: 0 }))); put(stringPost(), sp, { cast: false });
    sp.forEach(q => { for (const t of [.25, .5, .75]) glow(q.x, 4.3 - 4.6 * t * (1 - t), q.z - t * 12, 1.25, '#ffb45a', .55); });
    put(hay(), Array.from({ length: 12 }, () => ({ x: (r() < .5 ? -1 : 1) * (12.4 + r() * 1.5), z: r() * LOOP, ry: r() * 3 })), { cast: true });
    put(broadleaf(21, { h: 10, spread: 3.8, cards: 130, trunk: .3, clear: 2.8, size: 1.9 }), Array.from({ length: 30 }, (_, i) => ({ x: (i % 2 ? 1 : -1) * (46 + r() * 40), z: r() * LOOP, ry: r() * 6, s: 1.1 + r() * .8, t: pick(['#6f8a4a', '#5f7d46', '#87904c']) })).concat([{ x: -15.5, z: 172, s: .85, t: '#6f8a4a' }, { x: 16, z: 44, s: .8, t: '#6f8a4a' }, { x: 16.5, z: 71, s: .9, t: '#87904c' }]).reverse(), { wind: true, far: true, thin: .7 });
    put(tuft(5), Array.from({ length: 150 }, (_, i) => ({ x: (i % 2 ? 1 : -1) * (9.9 + r() * 2.6), z: r() * LOOP, ry: r() * 6, s: .7 + r() * .6, t: pick(['#7f8f4a', '#8f8a50', '#69803f']) })), { wind: true });
    put(billboard('sYadkin'), [{ x: 13.2, z: 118, ry: -.35, y: 0 }]); put(gantry('sYadkin', true), [{ x: 0, y: 0, z: 214 }]); glow(-9.7, 16, 214, 2.4, '#ffb85a'); glow(9.7, 16, 214, 2.4, '#ffb85a');
    put(billboard('sAgency'), [{ x: -13.4, z: 40, ry: .35, y: 0 }]);
  } else {
    const P = [conifer(2, { h: 8.5, w: 1.9 }), conifer(7, { h: 12, w: 2.3, rows: 13 }), conifer(12, { h: 6.5, w: 1.7, rows: 9 })], tints = ['#5d7a4c', '#4f6f48', '#6b8052', '#56704f'];
    const L = [[], [], []]; for (let i = 0; i < 80; i++) L[i % 2].push({ x: -(20 + r() * 42), z: r() * LOOP, ry: r() * 6, s: .85 + r() * .55, t: pick(tints) }); for (let i = 0; i < 40; i++) L[i % 3].push({ x: 13 + Math.pow(r(), 1.6) * 30, z: r() * LOOP, ry: r() * 6, s: .75 + r() * .5, t: pick(tints) }); for (let i = 0; i < 18; i++) L[2].push({ x: -(11.8 + r() * 2.2), z: r() * LOOP, ry: r() * 6, s: .65 + r() * .35, t: pick(tints), y: 0 });
    L.forEach(l => l.sort((a, b) => (a.ry * 97 % 1) - (b.ry * 97 % 1))); P.forEach((g, i) => put(g, L[i], { wind: true, cast: i === 2, mid: i === 2, thin: .8 }));
    put(broadleaf(33, { h: 6, spread: 1.9, cards: 70, cellName: 'b' }), Array.from({ length: 16 }, (_, i) => ({ x: i % 3 ? -(12.5 + r() * 6) : 12.5 + r() * 5, z: r() * LOOP, ry: r() * 6, s: .8 + r() * .4, t: pick(['#a8662e', '#b98a3a', '#7f8a44']) })), { wind: true });
    put(tuft(9), Array.from({ length: 150 }, (_, i) => ({ x: (i % 3 ? -1 : 1) * (9.9 + r() * 2.2), z: r() * LOOP, ry: r() * 6, s: .6 + r() * .6, t: pick(['#7d8048', '#8f8450', '#66783f']) })), { wind: true });
    const zs = spread(20).filter((z, i) => ![6, 7, 15].includes(i)); put(rockWall(3), zs.filter((_, i) => i % 2).map(z => ({ x: -15.2, z, y: -.3, s: 1.05 }))); put(rockWall(8), zs.filter((_, i) => !(i % 2)).map(z => ({ x: -15.6, z, y: -.3, s: 1.2 })));
    put(guardrail(), spread(20).map(z => ({ x: 9.6, y: 0, z })), { cast: true });
    put(boulder(), Array.from({ length: 26 }, (_, i) => ({ x: -(10.4 + r() * 2), y: 0, z: r() * LOOP, ry: r() * 6, s: .5 + r() * .7 })), { cast: true });
    put(bush(3), Array.from({ length: 44 }, (_, i) => ({ x: (i % 3 ? -1 : 1) * (10.6 + r() * 2), y: 0, z: r() * LOOP, s: .7 + r() * .8, t: pick(['#6f7f45', '#9a6a34', '#7f7a40']) })), { wind: true });
    put(billboard('sOverlook'), [{ x: -13, z: 78, ry: .5, y: 0 }]);
  }
  return { group: grp, meshes, mats };
}

export function applyStage(st, storm) {
  const s = SKY_U, d = (c, k) => c;
  s.sTop.value.copy(st.top); s.sMid.value.copy(st.mid); s.sHor.value.copy(st.hor); s.sSunCol.value.copy(st.sunCol); s.sSun.value.set(st.sunSize, st.sunGlow, st.stars, st.knob);
  s.sLit.value.copy(st.cLit); s.sDark.value.copy(st.cDark); s.sMF.value.copy(st.mtFar); s.sMN.value.copy(st.mtNear); s.sCov.value = st.cover;
  U.uSunDir.value.copy(st.sun); TERR.uHL.value.fromArray(st.hillL); TERR.uHR.value.fromArray(st.hillR); TERR.uGA.value.copy(st.grassA); TERR.uGB.value.copy(st.grassB); TERR.uRock.value.copy(st.rock); TERR.uShould.value.copy(st.shoulder);
}
