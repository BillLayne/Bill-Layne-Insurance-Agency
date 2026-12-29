// STORM SHIELD: CAROLINA graphics engine. See CONTRACT.md for the public interface
// and NOTES-gfx.md for origins, extras and tuning notes.
import * as THREE from 'three';
import { patchThree, U, BEND, WORLD, LOOP, ALL_MATS, bendPoint, makeNoise, clamp, damp, lerp } from './gfx/core.js';
import { makeAtlas } from './gfx/atlas.js';
import { makeLeafAtlas } from './gfx/foliage.js';
import { STAGES, SKY_U, makeSky, makeRoad, makeGround, makeScenery, applyStage } from './gfx/world.js';
import { FXU, Particles, Chunks, Glows, Weather, Motes, Lightning, makeDome, makeRecipes } from './gfx/fx.js';
import { Truck, REFL } from './gfx/truck.js';
import { Entities, KINDS } from './gfx/entities.js';
import { BOSSES } from './gfx/bosses.js';
import { Post, GRADE } from './gfx/post.js';

patchThree();
const TIERS = { low: { dpr: 1, shadow: 0, post: 0, rain: .45, parts: .5 }, med: { dpr: 1.5, shadow: 1024, post: 1, rain: .75, parts: .8 }, high: { dpr: 2, shadow: 2048, post: 2, rain: 1, parts: 1 } };
const NOOPT = {};

export function createGfx(canvas, { quality = 'high' } = {}) {
  if (!TIERS[quality]) quality = 'med';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality === 'low', powerPreference: 'high-performance', stencil: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.info.autoReset = false; renderer.setClearColor(0x000000, 1);
  let shaderFails = 0; renderer.debug.onShaderError = (gl, prog, vs, fs) => { shaderFails++; const log = [vs, fs].map(x => (gl.getShaderInfoLog(x) || '').slice(0, 300)).join(' | '); console.warn('shader', gl.getProgramInfoLog(prog), log); };
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, .3, 400);
  U.uNoise.value = makeNoise(256); const atlas = makeAtlas(Math.min(8, renderer.capabilities.getMaxAnisotropy())); U.uAtlasE.value = atlas.emissive; U.uAtlasN.value = atlas.surf; const leafMap = makeLeafAtlas(Math.min(4, renderer.capabilities.getMaxAnisotropy()));

  // lights: sun/moon key with shadow, soft camera-side fill, sky/ground hemisphere
  const key = new THREE.DirectionalLight(0xffffff, 2), fill = new THREE.DirectionalLight(0xffffff, .5), hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  key.target.position.set(0, 0, -17); fill.position.set(3, 7, 12); const sc = key.shadow.camera; sc.left = -30; sc.right = 30; sc.top = 24; sc.bottom = -24; sc.near = 1; sc.far = 110; key.shadow.bias = -.0006; key.shadow.normalBias = .05; key.castShadow = true; scene.add(key, key.target, fill, fill.target, hemi);

  const sky = makeSky(), road = makeRoad(), ground = makeGround(); scene.add(sky, road, ground);
  const envScene = new THREE.Scene(); envScene.add(makeSky(true)); const pmrem = new THREE.PMREMGenerator(renderer);
  const sceneryRoot = new THREE.Group(), dyn = new THREE.Group(); scene.add(sceneryRoot, dyn);
  const glows = new Glows(220, false); scene.add(glows.mesh, glows.refl);
  const parts = new Particles(), chunks = new Chunks(), bolts = new Lightning(), rain = new Weather(900), motes = new Motes(70), dome = makeDome(); scene.add(parts.mesh, chunks.mesh, bolts.group, rain.mesh, motes.mesh, dome);
  const ents = new Entities(atlas, dyn, leafMap), truck = new Truck(atlas); scene.add(truck.obj);
  const post = new Post(renderer);
  // vignette + flash for the direct (low) path
  const lowQ = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { uFlash: GRADE.uFlash, uHit: GRADE.uHit }, transparent: true, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v; void main(){ v=position.xy; gl_Position=vec4(position.xy,0.0,1.0); }', fragmentShader: 'varying vec2 v; uniform vec4 uFlash; uniform float uHit; void main(){ float r=length(v)*.72; float a=smoothstep(.55,1.15,r)*.42; vec3 c=vec3(.6,0.0,0.0)*uHit; a=max(a,uHit*smoothstep(.5,1.1,r)*.6); gl_FragColor=vec4(mix(c,uFlash.rgb,uFlash.a),max(a,uFlash.a)); }' })); lowQ.frustumCulled = false; lowQ.renderOrder = 99; scene.add(lowQ);

  // ---------------------------------------------------------------- state
  // Only the opening drive has a pixel budget. HUD, menus and gameplay stay full size.
  let titlePixels = 0;
  const sets = {}, bossPool = {}; let stage = null, stageId = null, storm = 0, stormT = 0, q = TIERS[quality], W = 2, H = 2, dprK = 1;
  let time = 0, speed = 0, dist = 0, steerCam = 0, boost = 0, slowT = 0, slow = 0, trauma = 0, flashA = 0, boltK = 0, hit = 0, punch = 0, trans = null, nextFar = 3, turnPh = Math.random() * 9;
  // Photosensitivity guard: every full-screen flash (flashScreen, lightning, hurt) passes through here.
  // At most one new flash per 0.36 s (< 3 per second), peak 20 %, gone in 0.12 s; softer still with prefers-reduced-motion.
  const rmq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false }; let rt = 0, lastFlash = -9, lastClaim = -9; const FLASH_MAX = .2, FLASH_FADE = .12;
  const reduce = { shake: 1, flash: 1 }; const calmK = () => (rmq.matches ? .3 : 1) * reduce.flash, shakeK = () => (rmq.matches ? .3 : 1) * reduce.shake;
  const mayFlash = () => { if (rt - lastFlash < (rmq.matches || reduce.flash < .5 ? 1 : .36)) return false; lastFlash = rt; return true; };
  const flashC = new THREE.Color(), activeBoss = { h: null };
  const lights = [{ t: 9, d: 1, c: [0, 0, 0] }, { t: 9, d: 1, c: [0, 0, 0] }]; let li = 0;
  const api = {
    light(x, y, z, c, fall, dur, slot) { const i = slot ?? 0; const L = lights[i], cur = 1 - L.t / L.d; if (slot === undefined && cur > .3 && L.c[0] * cur > c[0] * 1.5) return; L.t = 0; L.d = dur; L.c[0] = c[0]; L.c[1] = c[1]; L.c[2] = c[2]; (i ? U.uPL1 : U.uPL0).value.set(x, y, z, fall); },
    bolt(k) { if (mayFlash()) boltK = Math.min(k, 1) * .2 * calmK(); }, punch(k) { punch = Math.max(punch, k * reduce.shake); }, claim() { lastClaim = rt; return calmK(); },
  };
  const recipes = makeRecipes(parts, chunks, bolts, dome, api);

  function buildStage(id) {
    if (sets[id]) return sets[id]; const st = STAGES[id], list = [], s = makeScenery(id, st, atlas, list, leafMap);
    const g = new Glows(Math.max(1, list.length), true); g.begin(); for (const l of list) g.add(l.x, l.y, l.z, l.s, l.c.r, l.c.g, l.c.b, l.k); g.end(); s.group.add(g.mesh, g.refl); s.glows = g; for (const m of s.meshes) { m.castShadow = m.userData.cast && (quality === 'high' || m.userData.mid); m.count = Math.ceil(m.userData.full * (quality === 'high' ? 1 : m.userData.thin)); } s.group.visible = false; sceneryRoot.add(s.group); s.st = st;
    const prev = stage; applyStage(st); U.uFogCol.value.copy(st.fog); U.uFogSun.value.copy(st.fogSun); const sv = SKY_U.sStorm.value; SKY_U.sStorm.value = 0; s.env = pmrem.fromScene(envScene, 0, .1, 100).texture; SKY_U.sStorm.value = sv; if (prev) applyStage(prev);
    return sets[id] = s;
  }
  function setStage(id) {
    if (!STAGES[id]) id = 'elkin'; const s = buildStage(id); for (const k in sets) sets[k].group.visible = k === id; stage = STAGES[id]; stageId = id; gfx.stageId = id; applyStage(stage);
    U.uFogCol.value.copy(stage.fog); U.uFogSun.value.copy(stage.fogSun); key.color.copy(stage.key); key.position.copy(stage.keyDir).multiplyScalar(55).add(key.target.position); fill.color.copy(stage.fill); fill.intensity = stage.fillI; hemi.color.copy(stage.hemiS); hemi.groundColor.copy(stage.hemiG);
    scene.environment = s.env; for (const m of ALL_MATS) m.envMapIntensity = m.userData.envK * stage.envI; U.uRim.value.copy(stage.rim).multiplyScalar(stage.rimI);
    GRADE.uLift.value.fromArray(stage.grade.lift); GRADE.uGain.value.fromArray(stage.grade.gain); GRADE.uSat.value = stage.grade.sat; motes.u.uMode.value = stage.amb; motes.mesh.visible = true; world(0);
    REFL.uReflC.value.set(stage.refl[0]); REFL.uReflH.value.set(stage.refl[1], stage.refl[2], 0, 0); U.uKeyD.value.copy(stage.keyDir).normalize();
    s.glows.k.value = id === 'elkin' ? .55 : 1; s.mats.plain.userData.glow.value = s.mats.wind.userData.glow.value = id === 'elkin' ? .75 : 1.0; import_town(id);
  }
  const import_town = (id) => { road.material.userData.extra.uTown.value = id === 'elkin' ? 1 : 0; };
  // slowly varying weather and light terms
  function world(dt) {
    storm = damp(storm, stormT, 1.2, dt); const st = stage, s = storm; let f = st.fogDen * (1 + s * .28); if (trans) { const k = Math.sin(Math.PI * clamp(trans.t / trans.d)); f *= 1 + 16 * k * k; } U.uFogDen.value = f; SKY_U.sStorm.value = s;
    key.intensity = st.keyI * (1 - s * .35) + boltK * 2.5; hemi.intensity = st.hemiI * (1 - s * .12) + boltK * 1.6; U.uBolt.value = boltK; U.uKeyC.value.copy(st.key).multiplyScalar(key.intensity * .32); U.uWet.value = clamp(st.wet + s * .35); U.uHead.value.w = st.head + s * .8; U.uEmit.value = st.emit * (1 + s * .15); WORLD.z = .25 + s * .7; GRADE.uStorm.value = s; GRADE.uExpo.value = st.expo; renderer.toneMappingExposure = st.expo * (1.0);
  }

  // ---------------------------------------------------------------- camera
  const cam = { p: new THREE.Vector3(0, 5, 12), l: new THREE.Vector3(0, 1, -12), f: 60, mode: 'play', t: 9, fp: new THREE.Vector3(), fl: new THREE.Vector3(), ff: 60, x: 0, blend: 1, side: 1 }; const tp = new THREE.Vector3(), tl = new THREE.Vector3(); let tf = 60;
  function camTarget(mode, t, px) {
    const asp = W / H, po = clamp((1.25 - asp) / .75); // 1 = tall phone
    if (mode === 'title') { const a = Math.sin(t * .16) * .55 + 2.62, r = lerp(7.6, 11.5, po); tp.set(px + Math.sin(a) * r, 1.55 + Math.sin(t * .21) * .5, Math.cos(a) * r - .2); tl.set(px, lerp(1.35, 1.9, po), 0); tf = lerp(42, 50, po); return; }
    if (mode === 'intro') { const k = clamp(t / 4.2), e = k * k * (3 - 2 * k), a = cam.side * lerp(2.783, 0, e), r = lerp(6.5, lerp(9.6, 12.4, po), e); tp.set(px + Math.sin(a) * r, lerp(1.0, lerp(4.1, 8.2, po), e), Math.cos(a) * r); tl.set(px, lerp(1.2, 1.2, e), lerp(0, lerp(-13, -17, po), Math.pow(e, 4))); tf = lerp(48, lerp(58, 68, po), e); return; }
    if (mode === 'victory') { const a = Math.PI + Math.sin(t * .35 + .4) * .7, r = lerp(7, 10.5, po); tp.set(px + Math.sin(a) * r, 1.9 + Math.sin(t * .4) * .5, Math.cos(a) * r); tl.set(px, lerp(1.5, 1.9, po), 0); tf = lerp(46, 54, po); return; }
    const b = mode === 'boss' ? 1 : 0;
    tp.set(px * lerp(.72, .80, po), lerp(4.15, 8.2, po) - b * .5, lerp(9.4, 12.4, po) + b * .8); tl.set(px * lerp(.52, .66, po), lerp(1.25, .6, po) + b * lerp(2.2, 4.2, po), lerp(-13, -17, po)); tf = lerp(58, 68, po) + b * 2;
  }
  function updateCamera(dt, px) {
    cam.t += dt; cam.x = damp(cam.x, px, 7, dt); const free = cam.mode === 'title' || cam.mode === 'victory' || cam.mode === 'intro'; camTarget(cam.mode, cam.t, free ? px : cam.x); if (free) tp.x = clamp(tp.x, -7.4, 7.4); // stay between the kerbs
    if (cam.blend < 1) { cam.blend = Math.min(1, cam.blend + dt / 1.1); const k = cam.blend * cam.blend * (3 - 2 * cam.blend); tp.lerpVectors(cam.fp, tp, k); tl.lerpVectors(cam.fl, tl, k); tf = lerp(cam.ff, tf, k); }
    cam.p.copy(tp); cam.l.copy(tl); cam.f = tf; trauma = Math.max(0, trauma - dt * 1.5); const s = trauma * trauma, T = time; const rough = (free ? 0 : clamp(speed / 60) * .012 + boost * .02) * reduce.shake * (rmq.matches ? .3 : 1);
    const sx = (Math.sin(T * 41.3) + Math.sin(T * 27.1 + 2)) * .5 * s, sy = (Math.sin(T * 37.7 + 1) + Math.sin(T * 23.9)) * .5 * s; camera.position.set(tp.x + sx * .7, Math.max(.5, tp.y + sy * .6 + Math.sin(T * 19) * rough), tp.z - boost * (free ? 0 : .7) + sx * .3);
    camera.up.set(0, 1, 0); camera.lookAt(tl.x + sx * .8, tl.y + sy * .9, tl.z); steerCam = damp(steerCam, free ? 0 : truck.steer, 4, dt); camera.rotateZ(-steerCam * .035 + sx * .05); const fov = tf + (free ? 0 : boost * 11) - punch * 5; if (Math.abs(camera.fov - fov) > .01) { camera.fov = fov; camera.updateProjectionMatrix(); } camera.updateMatrixWorld();
  }

  // ---------------------------------------------------------------- public api
  const v = new THREE.Vector3(); let lastR = 0, slowN = 0, isPaused = false;
  const player = truck; // {obj, setSteer, setBoost, setShield, setDamage, muzzle}
  const gfx = {
    THREE, scene, camera, renderer, player, stageId: null, auto: true, kinds: Object.keys(KINDS), quality, onQuality: null,
    spawn(kind, opts = NOOPT) {
      if (BOSSES[kind]) { let b = bossPool[kind]; if (!b) { b = bossPool[kind] = new BOSSES[kind](atlas); for (const m of ALL_MATS) if (stage) m.envMapIntensity = m.userData.envK * stage.envI; } b.reset(); b.obj.position.set(opts.x || 0, opts.y || 0, opts.z ?? -160); dyn.add(b.obj); b._live = true; if (activeBoss.h && activeBoss.h !== b) gfx.release(activeBoss.h); activeBoss.h = b; return b; }
      return ents.spawn(kind, opts);
    },
    release(h) { if (!h) return; if (h.isBoss) { if (h._live) { dyn.remove(h.obj); h._live = false; if (activeBoss.h === h) activeBoss.h = null; } return; } ents.release(h); },
    fx(name, pos, opts = NOOPT) {
      const r = recipes[name]; if (!r) return; const x = pos.x, y = pos.y ?? 1, z = pos.z; r(x, y, z, opts); if (name === 'shieldHit') truck.hit(); if (name === 'muzzle') truck.recoil = 1;
      if (z > -60) { const near = clamp(1 - Math.abs(z) / 60); if (name === 'explosion') gfx.shake(.28 * near); else if (name === 'bigExplosion') gfx.shake(.75); else if (name === 'lightning') gfx.shake(.45 * near); else if (name === 'claimBlast') gfx.shake(.6); }
    },
    setStage, setStorm(k) { stormT = clamp(k); if (!stage) storm = stormT; },
    transition(id, seconds = 2) { trans = { id, t: 0, d: Math.max(.2, seconds), done: false }; buildStage(id); if (stage) applyStage(stage); },
    shake(a) { trauma = clamp(trauma + a * shakeK(), 0, 1.15); }, slowmoTint(k) { slowT = clamp(k); }, flashScreen(c, a = .5) { if (!mayFlash()) return; flashC.set(c ?? 0xffffff); flashA = Math.min(clamp(a), rt - lastClaim < .1 ? .045 : FLASH_MAX) * calmK(); } /* the blast dome already carries the light */, hurt(a = 1) { if (mayFlash()) hit = clamp(a) * .55 * calmK(); truck.kick(-1.6 * a); },
    // accessibility strengths 0..1 (1 = full effect, 0 = off); either key may be omitted
    setReduce({ shake, flash } = {}) { if (shake !== undefined) reduce.shake = clamp(+shake); if (flash !== undefined) reduce.flash = clamp(+flash); },
    cinematic(mode) { if (mode === cam.mode) return; cam.fp.copy(cam.p); cam.fl.copy(cam.l); cam.ff = cam.f; cam.blend = mode === 'intro' || mode === 'title' || cam.mode === 'title' ? 1 : 0; cam.mode = mode; cam.t = 0; cam.side = truck.obj.position.x > .5 ? -1 : 1; WORLD.x = mode === 'title' || mode === 'victory' || mode === 'intro' ? 118 : 24; },
    update(dt, s = NOOPT) {
      if (!stage) setStage('elkin'); dt = Math.min(dt, .1); const paused = isPaused = !!s.paused, d = paused ? 0 : dt; time += d; FXU.uT.value = time; WORLD.y = time % 3600; GRADE.uTime.value = time % 100;
      speed = paused ? 0 : s.speed || 0; const dz = speed * d; dist += dz; FXU.uDist.value = dist; BEND.w = dist % LOOP; boost = damp(boost, s.boost || 0, 6, d); const px = s.playerX ?? truck.obj.position.x;
      // road curvature drifts with distance
      const calm = cam.mode === 'boss' ? .35 : cam.mode === 'title' || cam.mode === 'victory' ? .25 : 1, D = dist * .0042 + turnPh, hills = stageId === 'ridge' ? 1.5 : stageId === 'valley' ? 1 : .55; const bx = (Math.sin(D) * .62 + Math.sin(D * 2.3 + 1) * .38) * (stageId === 'ridge' ? .00125 : .0010) * calm, by = (-.00022 + (Math.sin(D * 1.7) * .5 + Math.sin(D * .9 + 2) * .5) * .00034 * hills * calm); BEND.x = damp(BEND.x, bx, 1.2, d); BEND.y = damp(BEND.y, by, 1.2, d); SKY_U.sHead.value += BEND.x * dz * .9;
      rt += dt; boltK = Math.max(0, boltK - dt * .2 / FLASH_FADE); punch = damp(punch, 0, 5, d); slow = damp(slow, slowT, 8, dt); hit = Math.max(0, hit - dt * 2.4); flashA = Math.max(0, flashA - dt * FLASH_MAX / FLASH_FADE);
      if (trans) { trans.t += dt; if (!trans.done && trans.t >= trans.d * .5) { trans.done = true; setStage(trans.id); } if (trans.t >= trans.d) trans = null; } world(d);
      // distant lightning in heavy weather
      if (storm > .45 && !paused) { nextFar -= d; if (nextFar < 0) { nextFar = lerp(6, 1.8, storm) * (.5 + Math.random()); bolts.strike((Math.random() < .5 ? -1 : 1) * (28 + Math.random() * 70), 0, -120 - Math.random() * 50); api.bolt(.7); } }
      for (let i = 0; i < 2; i++) { const L = lights[i]; L.t += d; const k = clamp(1 - L.t / L.d), kk = k * k; (i ? U.uPL1C : U.uPL0C).value.setRGB(L.c[0] * kk, L.c[1] * kk, L.c[2] * kk); (i ? U.uPL1 : U.uPL0).value.z += dz; } 
      bolts.update(d, dz); if (dome.visible) { const u = dome.userData; u.t += d; const k = u.t / .85; dome.scale.setScalar(Math.max(.01, 2 + 88 * (1 - Math.pow(1 - clamp(k), 2)))); u.u.uK.value = clamp(k); if (k >= 1) dome.visible = false; }
      glows.begin(); if (d > 0) ents.update(d, parts, speed, true); if (d > 0) truck.update(d, speed, 0, parts, dist, q, glows); U.uHead.value.x = truck.obj.position.x; U.uHead.value.y = truck.steer * .14; if (activeBoss.h) activeBoss.h.update(d || .0001, parts, glows);
      updateCamera(dt, px); const ra = clamp(stage.rain + storm * .75) * q.rain; rain.set(ra, .15 + storm * .6, speed, camera.position); motes.u.uCam.value.copy(camera.position); motes.u.uWind.value = storm * .5; dirty = true;
    },
    render() {
      if (!stage) return; ents.sync(time, glows, stageId !== 'elkin'); glows.end(); if (dirty) { parts.flush(); chunks.flush(); dirty = false; }
      GRADE.uBoost.value = clamp(boost * .85 + punch * .8) * (rmq.matches ? .35 : lerp(.35, 1, reduce.shake)); GRADE.uSlow.value = slow; screenFx(); GRADE.uHit.value = hit; GRADE.uFlash.value.set(flashC.r, flashC.g, flashC.b, flashA); renderer.info.reset(); renderer.setRenderTarget(null);
      if (q.post) { lowQ.visible = false; post.bloom.strength = stage.bloom; post.render(scene, camera); } else { lowQ.visible = true; renderer.render(scene, camera); }
      if (gfx.auto && !titlePixels) watchSpeed();
    },
    preview(pixels, playQuality) {
      // Never apply a previous driving resolution probe to the menu, or vice versa.
      probe = null; forget(); lastR = 0;
      titlePixels = pixels;
      gfx.setQuality(pixels ? 'low' : playQuality);
    },
    trimPreview() {
      if (titlePixels <= 118000) return false;
      titlePixels = Math.max(118000, Math.floor(titlePixels * .64));
      sizeAll();
      return true;
    },
    resize(w, h) { W = Math.max(2, w); H = Math.max(2, h); sizeAll(); },
    setQuality(name) { if (!TIERS[name]) return; quality = gfx.quality = name; q = TIERS[name]; dprK = 1; parts.scale = q.parts; key.castShadow = !!q.shadow; if (q.shadow && key.shadow.mapSize.x !== q.shadow) { key.shadow.mapSize.set(q.shadow, q.shadow); if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; } } truck.blob.visible = true; for (const id in sets) sets[id].meshes.forEach(m => { m.castShadow = m.userData.cast && (name === 'high' || m.userData.mid); m.count = Math.ceil(m.userData.full * (name === 'high' ? 1 : m.userData.thin)); }); ents.setShadows(name === 'high'); truck.setDetail(name === 'high'); sizeAll(); },
    toScreen(p, out) { bendPoint(v.copy(p)).project(camera); const o = out || {}; o.x = (v.x * .5 + .5) * W; o.y = (-v.y * .5 + .5) * H; o.visible = v.z < 1 && v.z > -1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05; return o; },
    stats() { const r = renderer.info.render; return { calls: r.calls, tris: r.triangles, programs: renderer.info.programs.length, dpr: dprK }; },
    // Loading screen work: only what the title and the first road need, on the tier in use.
    async prewarm(onProgress = () => {}) {
      const step = async (p) => { onProgress(p); await new Promise(r => setTimeout(r, 0)); }, auto = gfx.auto; gfx.auto = false;
      setStage(stageId || 'elkin'); await step(.3); const list = [], kinds = [...Object.keys(KINDS), 'lightning_mark'];
      for (let i = 0; i < kinds.length; i++) { const k = kinds[i], h = ents.spawn(k.startsWith('debris') ? 'debris' : k, { variant: +k.slice(6) || 0 }); h.obj.position.set((i % 7 - 3) * 2, 1, -14 - i); list.push(h); } await step(.45);
      for (const k of ['explosion', 'claimBlast', 'lightning', 'confetti']) recipes[k](0, 1, -12, NOOPT); gfx.update(.016, { speed: 10, playerX: 0, boost: 1 }); truck.shield.visible = true; rain.mesh.visible = true; rain.g.instanceCount = 10;
      try { renderer.setRenderTarget(q.post ? post.rt : null); await Promise.race([renderer.compileAsync(scene, camera), new Promise(r => setTimeout(r, 9000))]); } catch (e) { /* compile lazily instead */ } await step(.85);
      // Compile the driving shaders above, but draw the warm-up at preview cost.
      // Do this under the loading screen, before the first visible title frame.
      gfx.preview(240000, quality);
      gfx.render(); list.forEach(h => ents.release(h)); for (let i = 0; i < parts.a.length; i += 20) parts.a[i + 3] = -100; parts.lo = 0; parts.hi = parts.a.length / 20 - 1; for (let i = 0; i < chunks.A.array.length; i += 4) chunks.A.array[i + 3] = -100; chunks.dirty = true; dome.visible = false; for (const it of bolts.items) it.m.visible = false; boltK = punch = trauma = flashA = 0; boost = 0; lights[0].t = lights[1].t = 9; dist = 0; gfx.auto = auto; lastR = 0; onProgress(1);
    },
    // Everything else (other roads, bosses, the low tier for an automatic step down) is built and compiled a few
    // materials at a time while allowed() is true: menus and cutscenes, never while driving.
    warm: { left: -1 },
    async idleWarm(allowed) {
      const wait = (ms) => new Promise(r => setTimeout(r, ms)), jobs = [], seen = new Set();
      const compile = async (objs, low) => {
        const cast = key.castShadow; let done; if (low) key.castShadow = false; renderer.setRenderTarget(low || !q.post ? null : post.rt);
        try { done = objs.map(o => renderer.compileAsync(o, camera, scene)); } finally { key.castShadow = cast; renderer.setRenderTarget(null); } await Promise.race([Promise.all(done), wait(4000)]);
      };
      const queue = (root, low) => { // one mesh per material, three materials to a job
        const pick = []; root.traverse(o => { if (!o.material || o === lowQ && !low) return; for (const m of [].concat(o.material)) { const id = m.uuid + (o.isInstancedMesh ? 'i' : '') + (low ? 'L' : ''); if (!seen.has(id)) { seen.add(id); pick.push({ traverse(f) { f(o); }, traverseVisible() {} }); break; } } });
        for (let i = 0; i < pick.length; i += 3) jobs.push(() => compile(pick.slice(i, i + 3), low));
      };
      const later = [];
      for (const id of Object.keys(STAGES)) if (!sets[id]) jobs.push(() => { queue(buildStage(id).group, false); });
      for (const k of Object.keys(BOSSES)) jobs.push(() => { const b = bossPool[k] || (bossPool[k] = new BOSSES[k](atlas)); for (const m of ALL_MATS) m.envMapIntensity = m.userData.envK * stage.envI; later.push(b.obj); queue(b.obj, false); });
      if (quality !== 'low') jobs.push(() => { queue(scene, true); for (const o of later) queue(o, true); });
      while (jobs.length) { gfx.warm.left = jobs.length; await wait(titlePixels ? 450 : 180); if (!allowed() || document.hidden) continue; try { await jobs.shift()(); } catch (e) { /* it will compile when first drawn */ } } gfx.warm.left = 0;
    },
    // Keep initial shader work behind the loader, bounded even on a lost context.
    async readyForTitle() {
      const gl = renderer.getContext();
      if (!renderer.capabilities.isWebGL2 || gl.isContextLost()) return;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) return;
      const limit = performance.now() + 1800;
      try {
        while (!gl.isContextLost() && performance.now() < limit &&
               gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED) {
          await new Promise(resolve => setTimeout(resolve, 16));
        }
      } finally { gl.deleteSync(sync); }
    },
    // On WebGL 2, poll the frame copy without blocking the animation thread.
    checkPicture(done) {
      const gl = renderer.getContext();
      if (!renderer.capabilities.isWebGL2) {
        // WebGL 1 has no pixel pack buffers. Only check the small preview.
        const n = 24;
        if (!probeC) { probeC = document.createElement('canvas'); probeC.width = probeC.height = n; }
        const c = probeC.getContext('2d', { willReadFrequently: true });
        if (c) { c.drawImage(canvas, 0, 0, n, n); done(blackFraction(c.getImageData(0, 0, n, n).data, n, n)); }
        return;
      }
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
      if (!w || !h || gl.isContextLost()) return;
      const buffer = gl.createBuffer();
      if (!buffer) return;
      let sync, tries = 0;
      const release = () => {
        if (sync) gl.deleteSync(sync);
        gl.deleteBuffer(buffer);
      };
      try {
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
        gl.bufferData(gl.PIXEL_PACK_BUFFER, w * h * 4, gl.STREAM_READ);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, 0);
        sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      } catch { release(); return; }
      finally { gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); }
      if (!sync) { release(); return; }
      function poll() {
        if (gl.isContextLost() || ++tries > 90) return release();
        const status = gl.clientWaitSync(sync, 0, 0);
        if (status === gl.TIMEOUT_EXPIRED) return requestAnimationFrame(poll);
        if (status === gl.WAIT_FAILED) return release();
        const bytes = new Uint8Array(w * h * 4);
        try {
          gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
          gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, bytes);
        } finally { gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); release(); }
        done(blackFraction(bytes, w, h));
      }
      requestAnimationFrame(poll);
    },
    get shaderFails() { return shaderFails; }, safeMode() { truck.safePaint(); },
    dispose() { renderer.dispose(); },
  };
  // Automatic quality. Only driving counts: loading, menus, cutscenes, a paused game or a hidden tab say nothing about speed.
  // 2.6 s of slow frames = one step: resolution twice, then the next tier. It never steps back up, so it cannot flap.
  let slowMs = 0, slowSum = 0, slowDev = 0, prevMs = 0, settle = 0, probe = null, probed = false;
  const forget = () => { slowMs = slowSum = slowDev = slowN = 0; };
  function watchSpeed() {
    const n = performance.now(), ms = n - lastR, first = !lastR; lastR = n;
    if (cam.mode !== 'play' || cam.t < 1.5 || isPaused || document.hidden || first || ms > 1000 || ms < 1) { forget(); if (probe) { dprK = probe.k; probe = null; sizeAll(); } return; }
    if (settle > 0) { settle -= ms; return; }
    if (probe) { // is this a screen capped at 30 frames (low power mode)? then fewer pixels change nothing, so keep the good picture
      probe.n++; probe.t += ms; if (probe.t < 600) return; const avg = probe.t / probe.n, p = probe; probe = null; dprK = p.k; forget(); probed = true; settle = 400;
      if (avg > p.avg * .92) { if (p.even && p.avg > 30 && p.avg < 37) { gfx.auto = false; sizeAll(); return; } return stepTier(); } dprK -= .14; sizeAll(); return;
    }
    if (ms > 24) { slowMs += Math.min(ms, 250); slowSum += ms; slowDev += prevMs ? Math.abs(ms - prevMs) : 0; slowN++; } else { slowMs = Math.max(0, slowMs - ms * 1.5); if (!slowMs) forget(); } prevMs = ms;
    if (slowMs < 2600 || slowN < 12) return;
    if (!probed) { probe = { k: dprK, avg: slowSum / slowN, even: slowDev / slowN < 4, n: 0, t: 0 }; dprK *= .5; settle = 250; sizeAll(); return; }
    const crawl = slowSum / slowN > 70; forget(); settle = 700; if (dprK > .73 && !(crawl && gfx.quality !== 'low')) { dprK -= .14; sizeAll(); } else stepTier();
  }
  function stepTier() { forget(); settle = 700; if (gfx.quality === 'low') { sizeAll(); return; } gfx.setQuality(gfx.quality === 'high' ? 'med' : 'low'); if (gfx.onQuality) gfx.onQuality(gfx.quality); }
  function blackFraction(bytes, w, h) {
    let black = 0;
    for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
      const i = 4 * (Math.floor((y + .5) * h / 24) * w + Math.floor((x + .5) * w / 24));
      if (bytes[i] + bytes[i + 1] + bytes[i + 2] < 9) black++;
    }
    return black / 576;
  }
  let probeC = null, dirty = false; const sv = new THREE.Vector3();
  function screenFx() { // sun shafts, boost heat haze and edge streak strength for the grade pass
    GRADE.uSpeed.value = cam.mode === 'play' || cam.mode === 'boss' ? clamp(speed / 55) * reduce.shake * (rmq.matches ? 0 : 1) : 0;
    sv.copy(U.uSunDir.value).multiplyScalar(200).add(camera.position); sv.project(camera); const on = sv.z < 1 && Math.abs(sv.x) < 1.35 && Math.abs(sv.y) < 1.5, S = GRADE.uSunS.value; S.set(sv.x * .5 + .5, sv.y * .5 + .5, on ? (stageId === 'elkin' ? 1 : stageId === 'ridge' ? .55 : .4) * (1 - storm * .5) : 0, 0); GRADE.uShaft.value.copy(stage.sunCol);
    const o = truck.obj.position; sv.set(o.x, .25, o.z + 5.2).project(camera); GRADE.uHeat.value.set(sv.x * .5 + .5, sv.y * .5 + .5, .085, clamp(boost) * (cam.mode === 'play' || cam.mode === 'boss' ? 1 : .4));
  }
  function sizeAll() {
    const d = titlePixels ? Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(titlePixels / (W * H)))
      : Math.max(.5, Math.min(window.devicePixelRatio || 1, q.dpr) * dprK);
    const pw = Math.round(W * d), ph = Math.round(H * d); renderer.setPixelRatio(1); renderer.setSize(pw, ph, false); camera.aspect = W / H; camera.updateProjectionMatrix(); GRADE.uAsp.value = W / H; if (q.post) post.size(pw, ph, q.post === 2); }
  gfx.setQuality(quality);
  return gfx;
}
