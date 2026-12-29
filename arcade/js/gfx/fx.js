// GPU-driven effects: one draw call for every particle, one for debris chunks,
// plus lightning, rain, ambient motes, light glows with wet-road reflections.
import * as THREE from 'three';
import { Builder, uber, U, BEND_PARS, FOG_PARS } from './core.js';

const V = `#define NB\n${BEND_PARS}\n`;
const NP = 1600, ST = 20, NC = 140;
const rnd = (a, b) => a + Math.random() * (b - a);
const col = new THREE.Color();
export const FXU = { uT: { value: 0 }, uDist: { value: 0 }, uAspect: { value: 1 }, uPx: { value: 0.001 } };

function quadGeo(attrs, count) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const k in attrs) g.setAttribute(k, attrs[k]); g.instanceCount = count; return g;
}

export class Particles {
  constructor() {
    this.a = new Float32Array(NP * ST); for (let i = 0; i < NP; i++) this.a[i * ST + 7] = 0.001, this.a[i * ST + 3] = -100;
    this.buf = new THREE.InstancedInterleavedBuffer(this.a, ST, 1); this.buf.setUsage(THREE.DynamicDrawUsage);
    const A = (o) => new THREE.InterleavedBufferAttribute(this.buf, 4, o);
    const g = quadGeo({ aP: A(0), aV: A(4), aC: A(8), aS: A(12), aE: A(16) }, NP);
    const m = new THREE.ShaderMaterial({
      uniforms: { ...FXU, uBend: U.uBend, uWorld: U.uWorld, uNoise: U.uNoise, uFogDen: U.uFogDen },
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: V + `attribute vec4 aP,aV,aC,aS,aE; uniform float uT,uDist,uFogDen; varying vec2 vUv; varying vec4 vC; varying vec4 vK; varying float vG;
void main(){ float t=uT-aP.w, k=t/aV.w; vUv=position.xy; vC=aC; if(k<0.0||k>1.0){ gl_Position=vec4(2.0,2.0,2.0,1.0); return; }
  float ty=aS.z; float dr=max(aE.y,.001); float e=(1.0-exp(-dr*t))/dr; vec3 p=aP.xyz+aV.xyz*e; p.y+=.5*aE.x*t*t; vec3 v=aV.xyz*exp(-dr*t); v.y+=aE.x*t;
  if(aE.z>=0.0) p.z+=uDist-aE.z;
  if(aE.x<-1.0 && ty<6.5 && ty>.5 && p.y<.06){ p.y=.06; }
  float s=mix(aS.x,aS.y, ty>3.5&&ty<4.5||ty>7.5&&ty<8.5 ? 1.0-pow(1.0-k,3.0) : 1.0-sq(1.0-k));
  vG=1.0; vec3 b=bendPos(p); vec4 mv;
  if(aE.z>=0.0&&(ty<.5||ty>4.5&&ty<5.5||ty>7.5&&ty<8.5)){ float nf=mix(.42,1.0,smoothstep(9.0,30.0,-(viewMatrix*vec4(b,1.0)).z)); s*=nf; vC.rgb*=nf; }
  float rot=aE.w+aS.w*t; mat2 R=mat2(cos(rot),sin(rot),-sin(rot),cos(rot));
  if(ty>3.5&&ty<4.5){ vec3 q=p+vec3(position.x*s,0.0,position.y*s); mv=viewMatrix*vec4(bendPos(q),1.0); }
  else if(ty>.5&&ty<1.5){ mv=viewMatrix*vec4(b,1.0); vec3 vv=mat3(viewMatrix)*v; vec2 ax=normalize(vv.xy+vec2(1e-4,0.0)); float L=length(vv.xy)*.035+s; vec2 pe=vec2(-ax.y,ax.x); mv.xy+=ax*position.x*L+pe*position.y*s*(1.0-k*.6); }
  else { mv=viewMatrix*vec4(b,1.0); vec2 q=position.xy; if(ty>6.5&&ty<7.5) q.y*=cos(t*9.0+aE.w); mv.xy+=R*q*s; }
  gl_Position=projectionMatrix*mv; if(ty<.5||ty>1.5&&ty<3.5||ty>4.5&&ty<5.5||ty>7.5){ // pull depth toward the camera and fade below ground: no hard cut at the road
    vec4 q2=projectionMatrix*vec4(mv.xy,min(mv.z+s*(ty>1.5&&ty<3.5?1.1:3.8),-.4),1.0); gl_Position.z=q2.z/q2.w*gl_Position.w; if(ty>1.5&&ty<3.5) vG=(p.y+(R*position.xy*s).y)/s; }
  vK=vec4(k,ty,exp(-uFogDen*uFogDen*mv.z*mv.z*.6),fract(aE.w*3.7+aP.w));
  if(ty>1.5&&ty<3.5&&aE.z>=0.0){ if(aP.z<-4.0) vK.z*=mix(.25,1.0,smoothstep(2.0,16.0,-p.z)); vK.z*=1.0-smoothstep(2.0,9.0,p.z); } }`,
      fragmentShader: `varying vec2 vUv; varying vec4 vC; varying vec4 vK; varying float vG; uniform sampler2D uNoise;
void main(){ float r=length(vUv), k=vK.x, ty=vK.y, a=0.0; vec3 c=vC.rgb; float add=vC.a;
  if(ty<.5){ a=sq(max(1.0-r,0.0))*(1.0-k); }
  else if(ty<1.5){ a=max(1.0-abs(vUv.y),0.0)*smoothstep(1.0,.2,abs(vUv.x))*(1.0-k*k); c=mix(c,vec3(3.0),a*.4*(1.0-k)); }
  else if(ty<2.5){ vec2 q=vUv*.17+vK.w; float n=texture2D(uNoise,q+vec2(0.0,-k*.12)).r*.65+texture2D(uNoise,q*3.1).g*.45; float d=1.0-r; float er=d*1.55+n*1.1-.75-k*1.05; a=smoothstep(0.0,.22,er);
    float h=clamp(er*1.3+(1.0-k)*.55-.12,0.0,1.0); vec3 f=mix(vec3(.10,.03,.015),vec3(1.7,.20,.02),smoothstep(.05,.35,h)); f=mix(f,vec3(3.4,1.25,.18),smoothstep(.35,.65,h)); f=mix(f,vec3(5.0,3.8,1.7),smoothstep(.7,1.0,h)); c=f*c; add=mix(.05,.75,h); a*=smoothstep(1.0,.75,k); }
  else if(ty<3.5){ vec2 q=vUv*.15+vK.w; float n=texture2D(uNoise,q).r*.6+texture2D(uNoise,q*2.7+k*.05).g*.5; float er=(1.0-r)*1.35+n-.72-k*.35; a=smoothstep(0.0,.45,er)*(1.0-k)*smoothstep(0.0,.08,k)*.72; c*=.55+.75*clamp(n+vUv.y*.35-.1,0.0,1.0); }
  else if(ty>9.5){ vec2 q=vUv*.13+vK.w+vec2(0.0,k*.03); float n=texture2D(uNoise,q).r*.62+texture2D(uNoise,q*2.3).g*.42; float er=(1.0-r*r)*1.1+(n-.5)*1.5-.35-k*.25; a=smoothstep(0.0,.85,er)*pow(1.0-k,1.4)*smoothstep(0.0,.10,k)*.34; c*=.62+.6*clamp(n+vUv.y*.4,0.0,1.1); }
  else if(ty>8.5){ vec2 q=vUv*.12+vK.w; float n=texture2D(uNoise,q).r; a=pow(max(1.0-r,0.0),1.5)*n*(1.0-k)*smoothstep(0.0,.15,k)*.55; }
  else if(ty<4.5||ty>7.5){ float w=.16*(1.0-k)+.015; float q=(r-(.93-w))/w; a=(q>0.0?exp(-q*q*5.0)*step(r,1.0):exp(q*2.4))*(1.0-k)*(1.0-k*.3); c*=1.0+max(0.0,1.0-abs(q))*1.5; a*=step(r,1.0); }
  else if(ty<5.5){ vec2 q=abs(vUv); float s=exp(-q.x*22.0)*max(1.0-q.y,0.0)+exp(-q.y*22.0)*max(1.0-q.x,0.0); s+=pow(max(1.0-r*1.6,0.0),3.0)*2.0; a=s*(1.0-k); }
  else if(ty<6.5){ float d=max(abs(vUv.x)*1.7+vUv.y*.6,-vUv.y); a=smoothstep(.62,.55,d)*(1.0-k*k); c*=.55+.8*step(0.0,vUv.x+vUv.y*.3); }
  else { a=step(abs(vUv.x),.55)*step(abs(vUv.y),.9)*smoothstep(1.0,.8,k); }
  a*=vK.z*smoothstep(-.32,.06,vG); if(a<.003) discard;
  gl_FragColor=vec4(c*a, a*(1.0-add));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 60; this.i = 0; this.lo = NP; this.hi = -1; this.scale = 1; this.buf.onUpload(() => { this.lo = NP; this.hi = -1; });
  }
  // type size0 size1 life, colour (r,g,b may exceed 1 for bloom), additive 0..1
  emit(ty, x, y, z, vx, vy, vz, life, s0, s1, r, g, b, add, grav = 0, drag = 0, spin = 0, follow = true) {
    const i = this.i, a = this.a; let o = i * ST;
    a[o++] = x; a[o++] = y; a[o++] = z; a[o++] = FXU.uT.value; a[o++] = vx; a[o++] = vy; a[o++] = vz; a[o++] = life; a[o++] = r; a[o++] = g; a[o++] = b; a[o++] = add; a[o++] = s0; a[o++] = s1; a[o++] = ty; a[o++] = spin; a[o++] = grav; a[o++] = drag; a[o++] = follow ? FXU.uDist.value : -1; a[o++] = Math.random() * 6.28;
    if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i; this.i = (i + 1) % NP;
  }
  flush() { if (this.hi < 0) return; this.buf.clearUpdateRanges(); this.buf.addUpdateRange(this.lo * ST, (this.hi - this.lo + 1) * ST); this.buf.needsUpdate = true; }
}

export class Chunks {
  constructor() {
    const b = new Builder(); b.dod(.5, 0, { flat: true, sx: 1.2, sy: .7, r: .5 }); const base = b.build(); const g = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const k in base.attributes) g.setAttribute(k, base.attributes[k]); g.instanceCount = NC;
    const mk = () => { const a = new THREE.InstancedBufferAttribute(new Float32Array(NC * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.A = mk(); this.B = mk(); this.C = mk(); this.D = mk(); for (let i = 0; i < NC; i++) { this.A.array[i * 4 + 3] = -100; this.B.array[i * 4 + 3] = .001; }
    g.setAttribute('cA', this.A); g.setAttribute('cB', this.B); g.setAttribute('cC', this.C); g.setAttribute('cD', this.D);
    const rot = 'mat3 rotA(vec3 a,float t){ a=normalize(a); float s=sin(t),c=cos(t),o=1.0-c; return mat3(o*a.x*a.x+c,o*a.x*a.y+a.z*s,o*a.z*a.x-a.y*s,o*a.x*a.y-a.z*s,o*a.y*a.y+c,o*a.y*a.z+a.x*s,o*a.z*a.x+a.y*s,o*a.y*a.z-a.x*s,o*a.z*a.z+c); }';
    const m = uber({ key: 'chunk', custom: { uniforms: FXU, vpars: `attribute vec4 cA,cB,cC,cD; uniform float uT,uDist; ${rot}`,
      vert: `{ float t=uT-cA.w,k=t/cB.w; float s=(k<0.0||k>1.0)?0.0:cC.w*(1.0-k*k*k); vec3 p=cA.xyz+cB.xyz*t; p.y-=11.0*t*t; float fl=.12; if(p.y<fl){ p.y=fl+abs(sin(t*9.0))*.5*exp(-t*2.5); } p.z+=uDist-cD.w;
        transformed = rotA(cC.xyz,t*9.0)*(transformed*s)+p; vCol=cD.rgb; if(cD.r>1.0){ vMat.z=2.5*(1.0-k); } }`, fpars: '' } });
    const old = m.onBeforeCompile; m.onBeforeCompile = (s) => { old(s); s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = rotA(cC.xyz,(uT-cA.w)*9.0)*objectNormal;'); };
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.i = 0; this.dirty = false;
  }
  emit(x, y, z, vx, vy, vz, life, size, r, g, b) {
    const o = this.i * 4; this.A.array.set([x, y, z, FXU.uT.value], o); this.B.array.set([vx, vy, vz, life], o); this.C.array[o] = Math.random() - .5; this.C.array[o + 1] = Math.random() - .5; this.C.array[o + 2] = Math.random() - .5 + .01; this.C.array[o + 3] = size; this.D.array[o] = r; this.D.array[o + 1] = g; this.D.array[o + 2] = b; this.D.array[o + 3] = FXU.uDist.value;
    this.i = (this.i + 1) % NC; this.dirty = true;
  }
  flush() { if (!this.dirty) return; this.dirty = false; this.A.needsUpdate = this.B.needsUpdate = this.C.needsUpdate = this.D.needsUpdate = true; }
}

// additive light glows; a second copy is mirrored into the wet road as long streaks
export class Glows {
  constructor(max, isStatic) {
    this.max = max; this.n = 0; const mk = () => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); if (!isStatic) a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.P = mk(); this.C = mk(); const g = quadGeo({ gP: this.P, gC: this.C }, 0); this.g = g; this.k = { value: 1 };
    const mat = (refl) => new THREE.ShaderMaterial({
      uniforms: { uBend: U.uBend, uWorld: U.uWorld, uWet: U.uWet, uK: this.k, uFogDen: U.uFogDen, uNoise: U.uNoise }, defines: { ...(isStatic ? { STAT: 1 } : {}), ...(refl ? { REFL: 1 } : {}) },
      transparent: !refl, depthWrite: false, depthTest: !refl, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: V + `attribute vec4 gP,gC; varying vec2 vUv; varying vec4 vC; uniform float uFogDen; varying vec3 vW;
void main(){ vUv=position.xy; vC=gC; vec3 p=gP.xyz; 
#ifdef STAT
 p.z=mod(p.z+uBend.w,240.0)-240.0+uWorld.x;
#endif
#ifdef REFL
 p.y=-p.y; vec4 mv=viewMatrix*vec4(bendPos(p),1.0); mv.x+=position.x*gP.w*.42; mv.y+=position.y*(gP.w*1.0+abs(p.y)*.75+.5);
 vW=p; if(p.z>4.0) mv.z=1.0;
#else
 vec4 mv=viewMatrix*vec4(bendPos(p),1.0); float s=gP.w*.5; mv.xy+=position.xy*s; mv.z+=.15;
#endif
 vC.a*=exp(-uFogDen*uFogDen*mv.z*mv.z*.8); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `varying vec2 vUv; varying vec4 vC; uniform float uK,uWet; varying vec3 vW; uniform sampler2D uNoise;
void main(){ float r=length(vUv); 
#ifdef REFL
 float n=texture2D(uNoise,vec2(gl_FragCoord.x*.0021,gl_FragCoord.y*.011)).g; float a=sq(max(1.0-abs(vUv.x+(n-.5)*.7),0.0))*pow(max(1.0-abs(vUv.y),0.0),1.4)*uWet*.42*(.35+n);
#else
 float a=pow(max(1.0-r,0.0),2.6)*.75+sq(max(1.0-r*3.2,0.0))*.9;
#endif
 gl_FragColor=vec4(vC.rgb*vC.a*a*uK,1.0);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}` });
    this.mesh = new THREE.Mesh(g, mat(false)); this.mesh.frustumCulled = false; this.mesh.renderOrder = 55;
    this.refl = new THREE.Mesh(g, mat(true)); this.refl.frustumCulled = false; this.refl.renderOrder = -8;
  }
  begin() { this.n = 0; }
  add(x, y, z, s, r, g, b, a = 1) { if (this.n >= this.max) return; const o = this.n++ * 4, P = this.P.array, C = this.C.array; P[o] = x; P[o + 1] = y; P[o + 2] = z; P[o + 3] = s; C[o] = r; C[o + 1] = g; C[o + 2] = b; C[o + 3] = a; }
  end() { this.g.instanceCount = this.n; this.mesh.visible = this.refl.visible = this.n > 0; this.P.needsUpdate = this.C.needsUpdate = true; }
}

// rain streaks (mode 0) and ambient motes (1 leaves, 2 fireflies, 3 wind-blown mist and leaves)
export class Weather {
  constructor(n) {
    const S = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) S[i] = Math.random();
    this.n = n; const g = quadGeo({ s4: new THREE.InstancedBufferAttribute(S, 4) }, 0); this.g = g;
    this.u = { uSpd: { value: 0 }, uAmt: { value: 0 }, uWind: { value: 0 }, uCam: { value: new THREE.Vector3() } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...FXU, ...this.u, uBend: U.uBend, uWorld: U.uWorld, uBolt: U.uBolt, uHead: U.uHead, uHeadCol: U.uHeadCol }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: V + `attribute vec4 s4; uniform float uT,uDist,uSpd,uAmt,uWind,uBolt; uniform vec3 uCam; varying vec2 vUv; varying float vA; varying float vL; uniform vec4 uHead;
void main(){ vUv=position.xy; vec3 bx=vec3(26.0,15.0,46.0); float vf=26.0+s4.w*10.0; vec3 p=vec3(s4.x*bx.x+uT*uWind*6.0, s4.y*bx.y-uT*vf, s4.z*bx.z+uDist);
  p=mod(p-vec3(uCam.x-bx.x*.5,0.0,0.0),bx)+vec3(uCam.x-bx.x*.5,0.0,uCam.z-bx.z); vec3 dir=normalize(vec3(uWind*6.0,-vf,uSpd*.9)); vec4 a=viewMatrix*vec4(bendPos(p),1.0); vec4 b=viewMatrix*vec4(bendPos(p-dir*(.55+uSpd*.012)),1.0);
  vec2 ax=normalize(b.xy/-b.z-a.xy/-a.z+1e-5); vec4 mv=mix(a,b,position.x*.5+.5); mv.xy+=vec2(-ax.y,ax.x)*position.y*(.006+.0009*abs(mv.z));
  gl_Position=projectionMatrix*mv; float hl=exp(-sq((p.x-uHead.x)/(1.6+max(-p.z,0.0)*.16)))*smoothstep(1.0,-4.0,p.z)*uHead.w; vL=hl; vA=(.13+hl*.10+uBolt*.4)*smoothstep(.4,2.5,-mv.z); }`,
      fragmentShader: `varying vec2 vUv; varying float vA; varying float vL; uniform vec3 uHeadCol; void main(){ float a=(1.0-abs(vUv.y))*smoothstep(1.0,.0,abs(vUv.x))*vA; gl_FragColor=vec4(mix(vec3(.75,.85,1.1),uHeadCol*1.3,clamp(vL*.5,0.0,1.0)),a);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 62;
  }
  set(amt, wind, speed, cam) { this.g.instanceCount = (this.n * amt) | 0; this.mesh.visible = amt > .02; this.u.uWind.value = wind; this.u.uSpd.value = speed; this.u.uCam.value.copy(cam); }
}
export class Motes {
  constructor(n) {
    const S = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) S[i] = Math.random(); const g = quadGeo({ s4: new THREE.InstancedBufferAttribute(S, 4) }, n);
    this.u = { uMode: { value: 0 }, uCam: { value: new THREE.Vector3() }, uWind: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...FXU, ...this.u, uBend: U.uBend, uWorld: U.uWorld }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: V + `attribute vec4 s4; uniform float uT,uDist,uMode,uWind; uniform vec3 uCam; varying vec2 vUv; varying vec4 vC;
void main(){ vUv=position.xy; vec3 bx=vec3(34.0,8.0,60.0); float fire=step(.5,uMode)*step(uMode,1.5);
 vec3 p=vec3(s4.x*bx.x+sin(uT*(.6+s4.w)+s4.y*40.0)*1.4+uT*(uWind*5.0), s4.y*bx.y-(fire>.5?0.0:uT*(.6+s4.w*.9)), s4.z*bx.z+uDist-uT*(1.0-fire)*2.0);
 if(fire>.5) p.y+=sin(uT*.9+s4.x*30.0)*.5; p=mod(p-vec3(uCam.x-bx.x*.5,0.0,0.0),bx)+vec3(uCam.x-bx.x*.5,.15,uCam.z-bx.z);
 vec4 mv=viewMatrix*vec4(bendPos(p),1.0); float s=fire>.5?.10:.075+s4.w*.05; float a=uT*(2.0+s4.w*4.0)+s4.x*9.0; vec2 q=position.xy; if(fire<.5){ q.x*=cos(a*1.3); q=mat2(cos(a),sin(a),-sin(a),cos(a))*q; } mv.xy+=q*s; gl_Position=projectionMatrix*mv;
 float bl=pow(.5+.5*sin(uT*(1.4+s4.w*2.0)+s4.z*50.0),3.0); vec3 leaf=mix(vec3(.9,.30,.06),vec3(1.0,.62,.12),s4.w); if(uMode>1.5) leaf*=.28; vC=fire>.5?vec4(vec3(2.2,2.6,.7)*bl,0.0):vec4(leaf,1.0); vC*=smoothstep(3.0,8.0,-mv.z); }`,
      fragmentShader: `varying vec2 vUv; varying vec4 vC; void main(){ float r=length(vUv); float a; if(vC.a<.01){ a=sq(max(1.0-r,0.0)); } else a=step(length(vUv*vec2(1.0,2.0)+vec2(0.0,vUv.x*.4)),.9); if(a<.01) discard; gl_FragColor=vec4(vC.rgb*a,vC.a*a);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 58;
  }
}

export class Lightning {
  constructor() {
    this.items = []; this.group = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const u = { uK: { value: 1 }, uDim: { value: 1 }, uSeed: { value: 0 }, uPos: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color(1.6, 1.9, 3.2) } };
      const g = new THREE.PlaneGeometry(2, 1, 1, 1); g.translate(0, .5, 0);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...u, uBend: U.uBend, uWorld: U.uWorld, uNoise: U.uNoise }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide,
        vertexShader: V + 'uniform vec3 uPos; varying vec2 vUv; varying float vN; void main(){ vUv=vec2(position.x,position.y); vec3 p=bendPos(uPos); vec4 mv=viewMatrix*vec4(p+vec3(0.0,position.y*46.0,0.0),1.0); vN=smoothstep(12.0,70.0,-(viewMatrix*vec4(p,1.0)).z); mv.x+=position.x*11.0; gl_Position=projectionMatrix*mv; }',
        fragmentShader: `varying vec2 vUv; varying float vN; uniform float uK,uSeed,uDim; uniform vec3 uCol; uniform sampler2D uNoise;
float path(float y,float s){ return ((texture2D(uNoise,vec2(s,y*.16)).r-.5)*1.5+(texture2D(uNoise,vec2(s+.3,y*.75)).g-.5)*.42+(texture2D(uNoise,vec2(s+.6,y*2.6)).r-.5)*.12)*smoothstep(0.0,.12,y); }
void main(){ float y=vUv.y; float base=path(y,uSeed); float th=mix(3.8,1.0,vN); float d=abs(vUv.x-base)*11.0*th; float f=1.0-uK; float core=smoothstep(.20,.03,d); float gl=exp(-d*2.2)*.38;
 float b1y=.62,b2y=.34; float br=0.0; if(y<b1y){ float x=path(b1y,uSeed)+(b1y-y)*1.15+path(b1y-y+.02,uSeed+.37)*.8; float q=abs(vUv.x-x)*11.0; br+=(smoothstep(.12,.02,q)+exp(-q*2.4)*.35)*smoothstep(.22,b1y,y); }
 if(y<b2y){ float x=path(b2y,uSeed)-(b2y-y)*1.5+path(b2y-y+.02,uSeed+.71)*.8; float q=abs(vUv.x-x)*11.0; br+=(smoothstep(.12,.02,q)+exp(-q*2.4)*.35)*smoothstep(.10,b2y,y); }
  vec3 c=(vec3(mix(1.25,4.0,vN))*core+uCol*(gl*mix(.22,1.6,vN)+br*mix(.10,1.2,vN)))*f*f*uDim*smoothstep(0.0,.02,y); gl_FragColor=vec4(c*smoothstep(1.0,.94,abs(vUv.x)),1.0);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}` }));
      m.frustumCulled = false; m.visible = false; m.renderOrder = 61; this.group.add(m); this.items.push({ m, u, t: 9, life: .5 });
    }
    this.i = 0;
  }
  strike(x, y, z, c, dim = 1) { const it = this.items[this.i = (this.i + 1) % 3]; it.t = 0; it.life = z > -60 ? .20 : .4; it.u.uDim.value = dim; it.u.uSeed.value = Math.random(); it.u.uPos.value.set(x, y, z); if (c) it.u.uCol.value.set(c).multiplyScalar(2.4); else it.u.uCol.value.setRGB(1.4, 1.8, 3.4); it.m.visible = true; }
  update(dt, dz) { for (const it of this.items) if (it.m.visible) { it.t += dt; it.u.uK.value = it.t / it.life; it.u.uPos.value.z += dz; if (it.t > it.life) it.m.visible = false; } }
}

// expanding dome used by the Claim Blast
export function makeDome() {
  const u = { uK: { value: 0 }, uCol: { value: new THREE.Color(1.0, .72, .22) } };
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { ...u, uBend: U.uBend, uWorld: U.uWorld }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: V + 'varying vec3 vN; varying vec3 vP; varying vec3 vV; void main(){ vP=position; vec4 w=modelMatrix*vec4(position,1.0); vN=position; vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*vec4(bendPos(w.xyz),1.0); }',
    fragmentShader: `varying vec3 vN; varying vec3 vP; varying vec3 vV; uniform float uK; uniform vec3 uCol;
float hex(vec2 p){ p.x*=1.1547; p.y+=mod(floor(p.x),2.0)*.5; p=abs(mod(p,1.0)-.5); return abs(max(p.x*1.5+p.y,p.y*2.0)-1.0); }
void main(){ float f=sq(1.0-abs(dot(normalize(vN),vV))); vec2 q=vec2(atan(vP.x,-vP.z)*7.0,vP.y*9.0); float h=smoothstep(.12,.0,hex(q)); float k=1.0-uK; gl_FragColor=vec4(uCol*(f*.16+h*.14+smoothstep(.10,0.0,vP.y)*.42)*k*k,1.0);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}` })); m.frustumCulled = false; m.visible = false; m.renderOrder = 59; m.userData = { u, t: 9 };
  return m;
}

// ------------------------------------------------------------------ recipes
const c3 = (h, k = 1) => { col.set(h); return [col.r * k, col.g * k, col.b * k]; };
export function makeRecipes(P, K, L, dome, api) {
  const burst = (n, fn) => { const m = Math.max(1, Math.round(n * P.scale)); for (let i = 0; i < m; i++) fn(i, m); };
  const sparks = (x, y, z, n, spd, c, size = .05, life = .6, grav = -14) => burst(n, () => { const a = rnd(0, 6.28), e = rnd(-.2, 1.2), s = spd * rnd(.35, 1), h = Math.cos(e); P.emit(1, x, y, z, Math.cos(a) * h * s, Math.sin(e) * s + 1, Math.sin(a) * h * s, life * rnd(.5, 1.1), size, size * .4, c[0], c[1], c[2], 1, grav, 1.2); });
  const boom = (x, y, z, s, big) => {
    P.emit(0, x, y, z, 0, 0, 0, .18, 3.4 * s, 5 * s, 1.25, .75, .28, 1); P.emit(5, x, y, z, 0, 0, 0, .2, 2.6 * s, 4.6 * s, 1.5, 1.0, .5, 1, 0, 0, 1);
    P.emit(4, x, .14, z, 0, 0, 0, .55, .5, 7.5 * s, 2.4, 1.1, .35, 1); if (big) { P.emit(8, x, y, z, 0, 0, 0, .5, .5, 9 * s, 2.0, 1.0, .4, 1); }
    burst(big ? 26 : 13, (i) => { const a = rnd(0, 6.28), v = rnd(1.5, 6.5) * s; P.emit(2, x + rnd(-.4, .4) * s, y + rnd(-.3, .5) * s, z + rnd(-.4, .4) * s, Math.cos(a) * v, rnd(.5, 6) * s, Math.sin(a) * v, rnd(.45, big ? 1.15 : .8), rnd(.5, .9) * s, rnd(1.6, 2.7) * s, 1, 1, 1, .6, 0, 2.6, rnd(-2, 2)); });
    burst(big ? 14 : 6, () => { const a = rnd(0, 6.28), v = rnd(1, 4) * s; P.emit(3, x, y + .3, z, Math.cos(a) * v, rnd(1.5, 4.5) * s, Math.sin(a) * v, rnd(1, 1.8), rnd(.8, 1.2) * s, rnd(2.4, 3.6) * s, .10, .09, .10, 0, .6, 1.8, rnd(-1, 1)); });
    sparks(x, y, z, big ? 46 : 20, 17 * s, [3.4, 1.7, .5], .055 * s, .8);
    api.light(x, y + 1, z, big ? [9, 4.2, 1.4] : [5, 2.3, .75], big ? .02 : .05, big ? .6 : .35);
  };
  const chunks = (x, y, z, n, c, size, spd) => burst(n, () => K.emit(x + rnd(-.5, .5), y + rnd(-.3, .6), z + rnd(-.5, .5), rnd(-1, 1) * spd, rnd(.5, 1.4) * spd, rnd(-1, .6) * spd, rnd(.7, 1.3), size * rnd(.4, 1.1), c[0] * rnd(.7, 1.1), c[1] * rnd(.7, 1.1), c[2] * rnd(.7, 1.1)));
  return {
    explosion: (x, y, z, o) => { const s = o.scale || 1; boom(x, y, z, s, false); chunks(x, y, z, 7, o.color ? c3(o.color) : [.09, .09, .11], .5 * s, 7); chunks(x, y, z, 3, [2.2, .7, .1], .3 * s, 8); },
    bigExplosion: (x, y, z, o) => { const s = (o.scale || 1) * 1.5; boom(x, y, z, s, true); boom(x + rnd(-2, 2), y + 1.4, z + rnd(-1, 1), s * .7, false); chunks(x, y, z, 16, o.color ? c3(o.color) : [.09, .09, .11], .8 * s, 10); chunks(x, y, z, 8, [2.4, .8, .1], .45 * s, 11); },
    spark: (x, y, z, o) => { const c = o.color ? c3(o.color, 3) : [3.2, 1.9, .6]; sparks(x, y, z, 9, 9, c, .04, .4); P.emit(0, x, y, z, 0, 0, 0, .12, .5, .9, c[0] * .7, c[1] * .7, c[2] * .7, 1); },
    hitIce: (x, y, z, o) => { const s = o.scale || 1; P.emit(5, x, y, z, 0, 0, 0, .2, 1.6 * s, 2.6 * s, 1.2, 2.0, 2.8, 1); P.emit(8, x, y, z, 0, 0, 0, .3, .2, 2.4 * s, .7, 1.5, 2.2, 1); burst(16, () => { const a = rnd(0, 6.28), v = rnd(2, 10); P.emit(6, x, y, z, Math.cos(a) * v, rnd(1, 9), Math.sin(a) * v, rnd(.4, .9), rnd(.12, .30) * s, .05, rnd(.6, 1.1), rnd(1.1, 1.6), rnd(1.6, 2.2), .55, -18, .8, rnd(-12, 12)); }); burst(4, () => P.emit(3, x, y, z, rnd(-2, 2), rnd(0, 2), rnd(-2, 2), .7, .5 * s, 1.7 * s, .7, .85, 1, .1, 0, 2)); chunks(x, y, z, 5, [.45, .72, .95], .34 * s, 6); api.light(x, y, z, [1.2, 2.6, 4.2], .08, .2); },
    hitWood: (x, y, z, o) => { const s = o.scale || 1; chunks(x, y, z, 9, [.20, .11, .05], .42 * s, 6.5); burst(6, () => P.emit(3, x, y, z, rnd(-3, 3), rnd(0, 3), rnd(-2, 2), .8, .5, 1.7, .30, .22, .14, 0, 0, 2)); burst(8, () => P.emit(7, x, y, z, rnd(-5, 5), rnd(2, 7), rnd(-4, 3), rnd(.8, 1.4), .13, .1, .16, .34, .08, 0, -9, 1.5, rnd(-8, 8))); },
    hitMetal: (x, y, z, o) => { sparks(x, y, z, 14, 13, [3.4, 2.3, 1.0], .045, .5); P.emit(5, x, y, z, 0, 0, 0, .14, 1.1, 1.9, 2.6, 1.9, 1, 1); chunks(x, y, z, 2, [.25, .27, .3], .25, 6); api.light(x, y, z, [4, 2.4, .9], .1, .15); },
    pickup: (x, y, z, o) => { const c = c3(o.color || '#ffd966', 2.2); P.emit(8, x, y, z, 0, 0, 0, .35, .3, 1.7, c[0], c[1], c[2], 1, 0, 0, 0, false); P.emit(0, x, y, z, 0, 0, 0, .25, 1.1, 1.7, c[0] * .35, c[1] * .6, c[2] * .6, 1, 0, 0, 0, false); burst(12, (i, n) => { const a = i / n * 6.28; P.emit(5, x, y, z, Math.cos(a) * 5, Math.sin(a) * 5 + 1.5, 1, rnd(.35, .7), .34, .1, c[0], c[1], c[2], 1, -3, 2.4, 2, false); }); },
    muzzle: (x, y, z, o) => { P.emit(5, x, y, z, 0, 0, -6, .07, .55, .95, 3, 2.1, .8, 1, 0, 0, 0, false); P.emit(0, x, y, z, 0, 0, 0, .07, .8, .5, 1.8, 1.1, .35, 1, 0, 0, 0, false); api.light(x, y, z, [1.0, .65, .22], .16, .07, 1); },
    shieldHit: (x, y, z, o) => { const c = c3(o.color || '#7fc4ff', 2.6); P.emit(8, x, y, z, 0, 0, 0, .45, .6, 4.2, c[0], c[1], c[2], 1, 0, 0, 0, false); P.emit(0, x, y, z, 0, 0, 0, .22, 3.4, 2, c[0] * .6, c[1] * .6, c[2] * .6, 1, 0, 0, 0, false); sparks(x, y, z, 22, 13, c, .05, .55, -6); api.light(x, y, z, [c[0] * 2, c[1] * 2, c[2] * 2], .05, .3); },
    claimBlast: (x, y, z, o) => { const fk = api.claim(); dome.userData.u.uCol.value.setRGB(1.0 * fk, .72 * fk, .22 * fk); dome.visible = true; dome.userData.t = 0; dome.position.set(x, 0, z); P.emit(4, x, .2, z, 0, 0, 0, 1.0, 2, 95, .6 * fk, .4 * fk, .12 * fk, 1, 0, 0, 0, false); P.emit(4, x, .25, z, 0, 0, 0, .8, 1, 60, .22 * fk, .36 * fk, .8 * fk, 1, 0, 0, 0, false); P.emit(0, x, 1.5, z, 0, 0, 0, .3, 2.5, 4, .35 * fk, .25 * fk, .10 * fk, 1, 0, 0, 0, false); burst(46, (i, n) => { const a = i / n * 6.28, v = rnd(24, 46); P.emit(1, x, 1.2, z, Math.cos(a) * v, rnd(2, 12), Math.sin(a) * v, rnd(.6, 1.1), .05, .03, 1.9 * fk, 1.25 * fk, .4 * fk, 1, -10, .9, 0, false); }); api.light(x, 3, z - 6, [.6 * fk, .4 * fk, .16 * fk], .02, .5); api.punch(.5 * fk); },
    nearMiss: (x, y, z, o) => { burst(9, () => P.emit(1, x + rnd(-.2, .2), y + rnd(-.5, .7), z + rnd(-1.5, 1), 0, 0, rnd(28, 46), rnd(.18, .34), .03, .02, 1.8, 2.2, 3, 1, 0, 0, 0, false)); P.emit(5, x, y, z, 0, 0, 0, .2, .9, 1.5, 1.8, 2.1, 2.8, 1, 0, 0, 0, false); },
    dust: (x, y, z, o) => burst(o.n || 5, () => P.emit(3, x + rnd(-.4, .4), y + .2, z, rnd(-2, 2), rnd(.4, 2), rnd(0, 3), rnd(.5, .9), .3, rnd(1, 1.7), .42, .38, .34, 0, 0, 2)),
    lightning: (x, y, z, o) => { L.strike(x, y, z, o.color); P.emit(4, x, .15, z, 0, 0, 0, .55, .5, 7.5, 1.2, 1.7, 3.2, 1); P.emit(0, x, 1, z, 0, 0, 0, .12, 2.6, 1.6, .7, .9, 1.5, 1); sparks(x, .4, z, 26, 14, [1.5, 2.2, 4], .055, .7); chunks(x, .2, z, 6, [.05, .05, .06], .45, 8); burst(5, () => P.emit(3, x, .3, z, rnd(-2, 2), rnd(1, 4), rnd(-2, 2), 1.2, .6, 2.6, .12, .12, .15, 0, 0, 1.6)); api.light(x, 3, z, [2.2, 3.0, 5.0], .03, .2); api.bolt(1); },
    heal: (x, y, z, o) => { const c = c3(o.color || '#4fe08a', 2); burst(18, () => { const a = rnd(0, 6.28); P.emit(5, x + Math.cos(a) * 1.5, .3, z + Math.sin(a) * 2, 0, rnd(2.5, 5), 0, rnd(.6, 1.1), rnd(.25, .5), .08, c[0], c[1], c[2], 1, 0, .6, 0, false); }); P.emit(4, x, .15, z, 0, 0, 0, .7, .4, 4, c[0], c[1], c[2], 1, 0, 0, 0, false); P.emit(0, x, 1.2, z, 0, 0, 0, .4, 3, 4, c[0] * .4, c[1] * .4, c[2] * .4, 1, 0, 0, 0, false); },
    confetti: (x, y, z, o) => { const cs = ['#ffd966', '#517ddd', '#ffffff', '#ff6b8a', '#4fe08a']; burst(o.n || 60, (i) => { const c = c3(cs[i % 5], .95); P.emit(7, x + rnd(-1, 1), y, z, rnd(-8, 8), rnd(7, 16), rnd(-6, 6), rnd(1.8, 3.2), .14, .14, c[0], c[1], c[2], .1, -8, 1.3, rnd(-6, 6), false); }); },
    ice: (x, y, z, o) => sparks(x, y, z, 6, 6, [1, 2, 3], .05, .4),
  };
}
