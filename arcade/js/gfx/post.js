// HDR post chain for med/high: MSAA scene -> bloom -> one grade pass
// (tone map, colour grade, radial boost blur, chromatic aberration, speed lines, flash).
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { U } from './core.js';

export const GRADE = {
  tDiffuse: { value: null }, uTime: { value: 0 }, uAsp: { value: 1 }, uExpo: { value: 1 }, uLift: { value: new THREE.Vector3() }, uGain: { value: new THREE.Vector3(1, 1, 1) }, uSat: { value: 1 },
  uBoost: { value: 0 }, uHit: { value: 0 }, uSlow: { value: 0 }, uFlash: { value: new THREE.Vector4(1, 1, 1, 0) }, uStorm: { value: 0 }, uCenter: { value: new THREE.Vector2(.5, .56) }, uNoise: U.uNoise, tAO: { value: null }, uAO: { value: 0 }, uSunS: { value: new THREE.Vector4(.5, .7, 0, 0) }, uShaft: { value: new THREE.Color(1, .8, .5) }, uHeat: { value: new THREE.Vector4(.5, .2, .1, 0) }, uSpeed: { value: 0 }, uTexel: { value: new THREE.Vector2(.001, .001) },
};
export class Post {
  constructor(renderer) {
    this.r = renderer; this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthBuffer: true }); this.bloom = new UnrealBloomPass(new THREE.Vector2(64, 64), .5, .5, 1.15);
    this.mat = new THREE.ShaderMaterial({ uniforms: GRADE, defines: { SAMPLES: 7, HI: 1 }, toneMapped: false, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }', fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse,uNoise,tAO; uniform float uAO,uSpeed; uniform vec4 uSunS,uHeat; uniform vec3 uShaft; uniform vec2 uTexel; uniform float uTime,uAsp,uExpo,uSat,uBoost,uHit,uSlow,uStorm; uniform vec3 uLift,uGain; uniform vec4 uFlash; uniform vec2 uCenter;
vec3 aces(vec3 c){ const mat3 A=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777); const mat3 B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); c*=uExpo/.6; c=A*c; vec3 a=c*(c+.0245786)-.000090537, b=c*(.983729*c+.4329510)+.238081; return clamp(B*(a/b),0.0,1.0); }
void main(){ vec2 d=vUv-uCenter; float r=length(d*vec2(uAsp>1.0?1.0:uAsp,uAsp>1.0?1.0/uAsp:1.0)*1.6); vec3 c;
  vec2 uv=vUv; vec2 hd=(vUv-uHeat.xy)*vec2(uAsp,1.0); float hz=uHeat.w*exp(-dot(hd,hd)/(uHeat.z*uHeat.z)); if(hz>.004){ vec2 w=texture2D(uNoise,vec2(vUv.x*2.2*uAsp,vUv.y*2.2-uTime*1.3)).rg-.5; uv+=w*hz*.022; }
  float bl=(uBoost*.045+uSpeed*.016)*smoothstep(.30,1.0,r)+uHit*.010; float ca=(uBoost*.0032+uHit*.011+uSlow*.003)*r+.0006*r;
  if(bl>.0005){ c=vec3(0.0); float w=0.0; float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453); for(int i=0;i<SAMPLES;i++){ float t=(float(i)+j)/float(SAMPLES); vec2 o=d*bl*t; float k=1.0-t*.55; c.r+=texture2D(tDiffuse,uv-o+d*ca).r*k; c.g+=texture2D(tDiffuse,uv-o).g*k; c.b+=texture2D(tDiffuse,uv-o-d*ca).b*k; w+=k; } c/=w; }
  else { c=vec3(texture2D(tDiffuse,uv+d*ca).r, texture2D(tDiffuse,uv).g, texture2D(tDiffuse,uv-d*ca).b); }
  #ifdef HI
  if(uAO>0.0){ float o=0.0; for(int i=0;i<4;i++){ vec2 q=vec2(float(i&1)-.5,float(i>>1)-.5)*uTexel*2.0; o+=texture2D(tAO,uv+q).r; } c*=mix(1.0,o*.25,uAO); }
  if(uSunS.z>.01){ vec2 dl=(uSunS.xy-uv)*.055; float j=fract(sin(dot(gl_FragCoord.xy,vec2(41.3,289.1)))*43758.5); vec2 p=uv+dl*j; float sh=0.0,k=1.0; for(int i=0;i<14;i++){ vec3 t=texture2D(tDiffuse,clamp(p,0.0,1.0)).rgb; sh+=smoothstep(.75,2.2,dot(t,vec3(.3,.5,.2)))*k*step(p.y,1.0); k*=.93; p+=dl; } c+=uShaft*sh*.030*uSunS.z*smoothstep(1.1,.0,length((uv-uSunS.xy)*vec2(uAsp,1.0))); }
  #endif
  // speed lines
  if(uBoost>.01){ float a=atan(d.y,d.x*uAsp)*9.0; float n=texture2D(uNoise,vec2(a*.19,uTime*.55)).b*texture2D(uNoise,vec2(a*.053+.3,uTime*.9)).r; float l=smoothstep(.40,.62,n)*smoothstep(.42,1.15,r); c+=vec3(.55,.75,1.25)*l*uBoost*.55; }
  c=aces(c); float lum=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(lum),c,uSat*(1.0-uSlow*.55)); c=c*uGain+uLift*(1.0-c); c=mix(c,c*c*(3.0-2.0*c),.22); c=mix(c,c*vec3(.72,.92,1.25),uSlow*.6);
  float v=smoothstep(1.35,.35,r); c*=mix(.52,1.0,v); c+=vec3(.75,.02,.02)*uHit*smoothstep(.35,1.1,r)*.65; c=mix(c,uFlash.rgb,uFlash.a);
  if(bad3(c)) c=vec3(0.0); c=mix(c*12.92,1.055*pow(max(c,vec3(0.0)),vec3(1.0/2.4))-.055,step(.0031308,c)); c+=(fract(sin(dot(gl_FragCoord.xy+uTime,vec2(12.9898,78.233)))*43758.5453)-.5)*.018; gl_FragColor=vec4(c,1.0); }` });
    this.q = new FullScreenQuad(this.mat); this.ao = null;
    // copy of the scene with every NaN or infinite pixel replaced by its healthy neighbours; bloom and grade only ever see this
    this.clean = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.cleanMat = new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null } }, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.0,1.0); }', fragmentShader: `uniform sampler2D tDiffuse;
void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec3 c=texelFetch(tDiffuse,p,0).rgb;
  if(bad3(c)){ vec3 s=vec3(0.0); float n=0.0; ivec2 m=textureSize(tDiffuse,0)-1; for(int i=0;i<8;i++){ ivec2 o=ivec2(i<3?-1:i<5?0:1, i<3?i-1:i<5?(i-3)*2-1:i-6)*2; vec3 t=texelFetch(tDiffuse,clamp(p+o,ivec2(0),m),0).rgb; if(!bad3(t)){ s+=t; n+=1.0; } } c=n>0.0?s/n:vec3(0.02); }
  gl_FragColor=vec4(clamp(c,0.0,60.0),1.0); }` }); this.cq = new FullScreenQuad(this.cleanMat);
    this.aoMat = new THREE.ShaderMaterial({ uniforms: { tDepth: { value: null }, uProj: { value: new THREE.Vector4() }, uRes: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }', fragmentShader: `varying vec2 vUv; uniform sampler2D tDepth; uniform vec4 uProj; uniform vec2 uRes;
float lin(float d){ return uProj.x*uProj.y/(uProj.y-d*(uProj.y-uProj.x)); } vec3 pos(vec2 u){ float z=lin(texture2D(tDepth,u).r); return vec3((u*2.0-1.0)*uProj.zw*z,-z); }
void main(){ vec3 p=pos(vUv); float z=-p.z; if(z>70.0){ gl_FragColor=vec4(1.0); return; } vec2 e=1.0/uRes; vec3 a=pos(vUv+vec2(e.x,0.0))-p,a2=p-pos(vUv-vec2(e.x,0.0)),b=pos(vUv+vec2(0.0,e.y))-p,b2=p-pos(vUv-vec2(0.0,e.y)); vec3 dx=abs(a.z)<abs(a2.z)?a:a2, dy=abs(b.z)<abs(b2.z)?b:b2; vec3 n=normalize(cross(dx,dy)); float ph=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283; float R=.85, sr=min(R/(z*uProj.w*2.0),.09); float o=0.0; for(int i=0;i<9;i++){ float t=(float(i)+.6)/9.0, an=ph+float(i)*2.4; vec2 u=vUv+vec2(cos(an)*uProj.w/uProj.z,sin(an))*sr*t; vec3 v=pos(u)-p; float l=dot(v,v); o+=max(dot(v,n)/sqrt(l+.0004)-.12,0.0)*smoothstep(R*R*1.6,0.0,l); } gl_FragColor=vec4(vec3(clamp(1.0-o/9.0*2.1,0.0,1.0)),1.0); }` }); this.aq = new FullScreenQuad(this.aoMat);
  }
  size(w, h, hi) { this.rt.samples = hi ? 4 : 2; this.rt.dispose(); if (this.rt.depthTexture) { this.rt.depthTexture.dispose(); this.rt.depthTexture = null; } this.rt.setSize(w, h); this.clean.setSize(w, h);
    if (hi) { this.rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); const aw = Math.max(2, w >> 1), ah = Math.max(2, h >> 1); if (!this.ao) this.ao = new THREE.WebGLRenderTarget(aw, ah, { depthBuffer: false }); else this.ao.setSize(aw, ah); GRADE.uTexel.value.set(1 / aw, 1 / ah); } this.hi = hi; if (hi) this.mat.defines.HI = 1; else delete this.mat.defines.HI; this.bloom.setSize(w * (hi ? 1 : .6), h * (hi ? 1 : .6)); this.mat.defines.SAMPLES = hi ? 9 : 6; this.mat.needsUpdate = true; }
  render(scene, cam) { const r = this.r; r.setRenderTarget(this.rt); r.clear(); r.render(scene, cam);
    if (this.hi && this.rt.depthTexture) { const t = Math.tan(cam.fov * Math.PI / 360) / cam.zoom, u = this.aoMat.uniforms; u.tDepth.value = this.rt.depthTexture; u.uProj.value.set(cam.near, cam.far, t * cam.aspect, t); u.uRes.value.set(this.ao.width, this.ao.height); r.setRenderTarget(this.ao); this.aq.render(r); GRADE.tAO.value = this.ao.texture; GRADE.uAO.value = .75; }
    this.cleanMat.uniforms.tDiffuse.value = this.rt.texture; r.setRenderTarget(this.clean); this.cq.render(r); this.bloom.render(r, null, this.clean, 0, false); GRADE.tDiffuse.value = this.clean.texture; r.setRenderTarget(null); this.q.render(r); }
}
