// Storm Shield: Carolina - boot, main loop, input, screens, saves, debug hooks.
import * as THREE from 'three';
import { createGfx } from './gfx.js';
import { createUI } from './ui.js';
import { audio } from './audio.js';
import { STORY } from './story.js';
import { Game } from './game.js';
import { TICK, STAGE_ORDER, clamp } from './game/config.js';
import { Bot } from './game/bot.js';

export async function boot() {
  const canvas = document.getElementById('game');
  const coarse = matchMedia('(pointer: coarse)').matches, noHover = matchMedia('(hover: none)').matches, phone = coarse && Math.min(screen.width, screen.height) < 900;

  // ---------- saves (private mode and sandboxed frames may refuse storage) ----------
  const KEY = 'ssc.save.v1';
  const save = { best: 0, unlocked: 1, endless: false, quality: null, reduce: null };
  try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* start fresh */ }
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* fine, just not remembered */ } };

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; if (!save.reduce) save.reduce = { shake: calm, flash: calm };
  let quality = save.quality || (phone ? 'med' : 'high');
  const gfx = createGfx(canvas, { quality });

  // ---------- screens ----------
  let mode = 'title'; // title | cutscene | play | paused | report
  let device = coarse || noHover ? 'touch' : 'keys';
  let current = { mode: 'story', stage: 'elkin' }, carryStart = null, nextCarry = null, atBossRetry = false, skipDialogs = false, bot = null, runId = 0;
  const titleData = () => ({ best: save.best, unlocked: STAGE_ORDER.slice(0, save.unlocked), endless: save.endless, quality });

  const ui = createUI(document.getElementById('ui'), {
    onStart: (m, s) => { carryStart = null; startStage(m, s); },
    onNext: () => { const i = STAGE_ORDER.indexOf(current.stage) + 1; carryStart = STAGE_ORDER[i] ? nextCarry : null; startStage('story', STAGE_ORDER[i] || 'elkin'); },
    onResume: resume,
    onRestart: () => {
      if (current.finished) { carryStart = null; return startStage('story', 'elkin'); }
      if (atBossRetry && current.mode === 'story') return beginPlay({ atBoss: true });
      beginPlay({});
    },
    onQuit: toTitle, onSkip: () => {}, onMute: () => {},
    onReduce: (r) => { save.reduce = { shake: !!r.shake, flash: !!r.flash }; store(); applyReduce(); },
    onQuality: (q) => { quality = q; save.quality = q; store(); gfx.setQuality(q); auto.on = false; }
  });

  const HINTS = {
    touch: { steer: ['DRAG TO STEER', ''], shoot: ['LINE UP SHOTS', 'Auto-fire is on'], grab: ['GRAB COVERAGE', 'Blue stops hail'] },
    keys: { steer: ['STEER', 'Arrows, A/D or mouse drag'], shoot: ['LINE UP SHOTS', 'Auto-fire is on'], grab: ['GRAB COVERAGE', 'Blue stops hail'] }
  };
  const game = new Game({
    gfx, ui, audio, STORY, makeVec: () => new THREE.Vector3(),
    hooks: {
      hint: (id) => { const h = HINTS[device][id]; if (h) ui.banner(h[0], h[1], 'hint'); },
      boss: bossIntro, clear: stageClear, over: gameOver
    }
  });

  function applyReduce() { game.reduce = save.reduce; gfx.setReduce?.({ shake: save.reduce.shake ? 0.2 : 1, flash: save.reduce.flash ? 0.15 : 1 }); /* strengths */ ui.reduce(save.reduce); }
  applyReduce();
  const talk = (lines, done) => { const id = runId; const go = () => { if (id === runId) done(); }; if (skipDialogs) { go(); return; } ui.dialog(lines, go); };
  const stageOf = (id) => STORY.stages.find((s) => s.id === id) || STORY.stages[0];

  function toTitle() {
    runId++; mode = 'title'; game.clear(); game.phase = 'idle'; game.W = 26; game.px = game.ppx = game.target = 0; game.vx = 0; game.shield = null; game.boostE = 0; game.inv = 0; game.mult = 1; game.clock.reset(); game.simScale = 1; game.skid = 0; atBossRetry = false; current.finished = false;
    gfx.slowmoTint(0); gfx.setStage(STAGE_ORDER[0]); gfx.setStorm(0.05); gfx.player.setDamage(0); gfx.cinematic('title'); audio.stopEngine(); audio.music('title'); ui.screen('title', titleData());
  }
  function startStage(m, s) {
    runId++; current = { mode: m, stage: s, finished: false }; atBossRetry = false;
    game.clear(); game.phase = 'idle'; game.W = 30; game.clock.reset(); game.simScale = 1; gfx.slowmoTint(0); gfx.player.setDamage(0); gfx.setStage(s); audio.music(s);
    if (m === 'endless') return beginPlay({});
    mode = 'cutscene'; gfx.cinematic('intro'); ui.screen('cutscene'); talk(stageOf(s).intro, () => beginPlay({}));
  }
  function beginPlay({ atBoss = false }) {
    runId++; clearInput(); const s = current.stage;
    const carry = atBoss ? { ...(carryStart || { rental: 0, claim: 0.25, time: 0 }), score: game.scoreAtBoss, claim: 0.5 } : carryStart;
    if (game.stageId !== s || current.mode === 'endless') gfx.setStage(s);
    game.begin(current.mode, s, { carry, atBoss, seed: debugSeed });
    mode = 'play'; gfx.cinematic('play'); ui.screen('play'); audio.music(s);
    if (!atBoss) { const st = stageOf(s); ui.banner(current.mode === 'endless' ? 'ROUND 1' : st.name, current.mode === 'endless' ? st.name : st.place, 'stage'); }
  }
  function bossIntro() {
    const st = stageOf(game.stageId), retry = atBossRetry; atBossRetry = true;
    const go = () => { mode = 'play'; ui.screen('play'); gfx.cinematic('play'); game.startBoss(); ui.banner(st.bossName, '', 'boss'); };
    audio.music('boss');
    if (retry || current.mode === 'endless' || skipDialogs) return go();
    mode = 'cutscene'; gfx.cinematic('boss'); ui.screen('cutscene'); clearInput(); talk(st.bossIntro, go);
  }
  function record(st) { const best = st.score > save.best; if (best) save.best = Math.round(st.score); store(); return save.best; }
  function stageClear() {
    const st = game.stats, i = STAGE_ORDER.indexOf(current.stage), last = i === 2; st.best = record(st); st.hasNext = !last;
    save.unlocked = Math.max(save.unlocked, Math.min(3, i + 2)); if (last) save.endless = true; store();
    nextCarry = { score: game.score, rental: game.rentals, claim: Math.max(0.25, game.claim), time: 0 }; atBossRetry = false;
    game.phase = 'idle'; mode = 'cutscene'; audio.music('victory'); audio.sfx('win'); audio.stopEngine(); gfx.cinematic('victory'); ui.screen('cutscene');
    const s = stageOf(current.stage);
    talk(last ? s.outro.concat(STORY.ending) : s.outro, () => { mode = 'report'; if (last) { current.finished = true; ui.screen('ending', st); } else ui.screen('stageclear', st); });
  }
  function gameOver() {
    const st = game.stats; st.best = record(st); mode = 'report'; audio.stopEngine(); audio.music('gameover'); audio.sfx('lose'); ui.screen('gameover', st);
  }
  function pause() { if (mode !== 'play') return; mode = 'paused'; clearInput(); audio.stopEngine(); audio.skid(0); ui.screen('pause', { quality }); }
  function resume() { if (mode !== 'paused') return; clearInput(); mode = 'play'; ui.screen('play'); last = 0; }

  // ---------- input ----------
  const inp = game.input, keys = new Set(), touches = []; // touches: steering fingers, newest last
  let boostHeld = 0, padAxis = 0, padBoost = false;
  function clearInput() { keys.clear(); touches.length = 0; boostHeld = 0; inp.axis = 0; inp.dragDx = 0; inp.dragging = false; inp.boost = false; inp.claim = false; document.getElementById('btn-boost')?.classList.remove('held'); }
  // Full road width takes about 60% of a phone's width of thumb travel.
  const metresPerPx = (type) => (type === 'mouse' ? 12 / clamp(innerWidth * 0.42, 260, 620) : 12 / clamp(Math.min(innerWidth, innerHeight) * 0.6, 190, 330));
  const BLOCK = 'button,a,input,.dlg,.scr';
  addEventListener('pointerdown', (e) => {
    device = e.pointerType === 'mouse' ? 'keys' : 'touch';
    if (mode !== 'play' || (e.target.closest && e.target.closest(BLOCK)) || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const i = touches.findIndex((t) => t.id === e.pointerId); if (i >= 0) touches.splice(i, 1);
    touches.push({ id: e.pointerId, x: e.clientX }); inp.dragging = true; game.target = game.px;
  });
  addEventListener('pointermove', (e) => {
    let i = touches.findIndex((t) => t.id === e.pointerId);
    if (i < 0) { // a thumb that stayed down through a cutscene or a retry picks the wheel back up
      if (mode !== 'play' || !(e.buttons & 1) || (e.target.closest && e.target.closest(BLOCK))) return;
      i = touches.push({ id: e.pointerId, x: e.clientX }) - 1; inp.dragging = true; game.target = game.px; return;
    }
    const t = touches[i], dx = e.clientX - t.x; t.x = e.clientX;
    if (e.pointerType === 'mouse' && !(e.buttons & 1)) { drop(e); return; }
    if (i === touches.length - 1 && mode === 'play') inp.dragDx += dx * metresPerPx(e.pointerType);
  }, { passive: true });
  const drop = (e) => { const i = touches.findIndex((t) => t.id === e.pointerId); if (i >= 0) touches.splice(i, 1); inp.dragging = touches.length > 0; };
  addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
  const hold = (id, down, up) => {
    const b = document.getElementById(id); if (!b) return; const ids = new Set();
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); ids.add(e.pointerId); try { b.setPointerCapture(e.pointerId); } catch { /* ok */ } down(); });
    const end = (e) => { if (ids.delete(e.pointerId) && !ids.size && up) up(); };
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, end);
  };
  hold('btn-boost', () => { boostHeld = 1; }, () => { boostHeld = 0; });
  hold('btn-claim', () => { if (mode === 'play') inp.claim = true; });
  hold('btn-pause', pause);
  canvas.style.touchAction = 'none';

  const LEFT = ['ArrowLeft', 'KeyA'], RIGHT = ['ArrowRight', 'KeyD'], BOOST = ['ShiftLeft', 'ShiftRight', 'ArrowUp', 'KeyW'];
  addEventListener('keydown', (e) => {
    if (ui.dialogActive) return;
    if (e.code === 'Escape' || e.code === 'KeyP') { if (e.repeat) return; if (mode === 'play') pause(); else if (mode === 'paused') resume(); return; }
    if (mode !== 'play') return;
    device = 'keys';
    if (/^Arrow|Space/.test(e.code)) e.preventDefault();
    if (!e.repeat && (e.code === 'KeyE' || e.code === 'Enter')) inp.claim = true;
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => { keys.delete(e.code); });
  const any = (list) => list.some((k) => keys.has(k));

  let padPrev = 0;
  function pollPad() {
    padAxis = 0; padBoost = false; let pads; try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch { return; }
    for (const p of pads) {
      if (!p || !p.connected) continue; const b = (i) => p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > 0.4);
      const ax = p.axes[0] || 0, a = Math.abs(ax) < 0.14 ? 0 : Math.sign(ax) * Math.pow((Math.abs(ax) - 0.14) / 0.86, 1.25);
      padAxis = b(14) ? -1 : b(15) ? 1 : a; padBoost = b(0) || b(7) || b(5);
      const bits = (b(1) || b(2) ? 1 : 0) | (b(9) ? 2 : 0) | (b(0) ? 4 : 0) | (b(12) || p.axes[1] < -0.6 ? 8 : 0) | (b(13) || p.axes[1] > 0.6 ? 16 : 0), hit = bits & ~padPrev; padPrev = bits;
      if (hit & 2) { if (mode === 'play') pause(); else resume(); }
      if (mode === 'play') { if (hit & 1) inp.claim = true; }
      else if (ui.dialogActive) { if (hit & 4) dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); }
      else { if (hit & 4) document.activeElement?.click?.(); if (hit & 24) dispatchEvent(new KeyboardEvent('keydown', { key: hit & 8 ? 'ArrowUp' : 'ArrowDown' })); }
      break;
    }
  }
  function readInput() {
    pollPad(); const k = (any(RIGHT) ? 1 : 0) - (any(LEFT) ? 1 : 0);
    inp.axis = k || padAxis; inp.boost = !!(boostHeld || padBoost || any(BOOST));
  }

  // ---------- lifecycle ----------
  addEventListener('blur', () => { keys.clear(); pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  const resize = () => gfx.resize(innerWidth, innerHeight);
  addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 250)); resize();
  let lost = false;
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; pause(); setTimeout(() => { if (lost && window.__bootFail) window.__bootFail('webgl', 'context lost'); }, 6000); });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; last = 0; gfx.setQuality(quality); resize(); });

  // ---------- adaptive quality ----------
  // gfx.auto watches real frame times after warm-up: it trims resolution first, then steps the tier
  // down and tells us through onQuality. A quality the player picked by hand is left alone.
  const auto = { set on(v) { gfx.auto = v; } };
  auto.on = !save.quality; gfx.onQuality = (q) => { quality = q; };

  // ---------- weather sound per stage: rain and wind at the start and end of the road ----------
  const WET = { elkin: 0, valley: 1, ridge: 0.7 };
  const AMB = { elkin: { rain: [0, 0.12], wind: [0.12, 0.35], wet: 0 }, valley: { rain: [0.35, 0.7], wind: [0.2, 0.4], wet: 1 }, ridge: { rain: [0.45, 0.8], wind: [0.55, 1], wet: 0.7 } };

  // ---------- loop ----------
  let last = 0, acc = 0, autorun = true, debugSeed;
  function tick() {
    if (bot && mode === 'play') bot.drive(game, TICK);
    game.update(TICK);
    if (mode === 'title' || (mode === 'cutscene' && game.phase === 'idle') || mode === 'report') { game.px *= 0.98; game.vx = 0; game.boostE *= 0.95; }
  }
  function frame(t) {
    requestAnimationFrame(frame);
    if (!autorun || lost) { last = t; return; }
    const real = last ? (t - last) / 1000 : TICK; last = t;
    const dt = Math.min(real, 0.1), paused = mode === 'paused';
    if (!bot) readInput();
    if (!paused) { acc += dt; let n = 0; while (acc >= TICK && n++ < 7) { acc -= TICK; tick(); } if (acc > TICK) acc = 0; }
    view(dt, paused);
  }
  function view(dt, paused) {
    game.present(clamp(acc / TICK, 0, 1), dt, paused);
    if (mode === 'play') { game.hud(); audio.engine(clamp((game.W - 25) / 65, 0, 1), game.boostE); audio.skid(game.skid * (paused ? 0 : 1), WET[game.stageId] || 0); audio.intensity(game.heat); }
    audio.ambience(mode === 'paused' || mode === 'report' ? 0.35 : 1, AMB[mode === 'title' ? 'elkin' : game.stageId || current.stage], game.phase === 'idle' ? 0.25 : clamp(game.W / 75, 0, 1), game.cfg ? game.progress || 0 : 0);
    gfx.render(); if (mode === 'title' && checks < 6 && ++checkN % 45 === 0) selfCheck();
  }
  // The title picture is never dark. If a phone or PC shows large dead areas, step down to simpler graphics by itself.
  let checks = 0, checkN = 0;
  function selfCheck() {
    checks++; let k = 0; try { k = gfx.blackShare(); } catch { return; }
    if (gfx.shaderFails) gfx.safeMode();
    if (k > 0.22) { gfx.safeMode(); if (quality !== 'low') { quality = quality === 'high' ? 'med' : 'low'; gfx.setQuality(quality); ui.screen('title', titleData()); } }
  }

  // ---------- debug hooks (tests and curious folks) ----------
  window.__game = {
    state: () => ({ screen: mode, ui: ui.current, phase: game.phase, stage: game.stageId || current.stage, mode: current.mode, score: Math.round(game.score || 0), health: game.health, px: game.px, vx: game.vx, W: game.W, dist: game.dist, progress: game.course ? game.progress : 0,
      claim: game.claim, boost: game.boostMeter, boosting: game.boosting, combo: game.combo, mult: game.mult, shield: game.shield, rentals: game.rentals, ents: game.ents.length, bolts: game.bolts.length, loop: game.loop, quality, hits: game.hits,
      boss: game.boss ? { hp: game.boss.hp, max: game.boss.max, phase: game.boss.phase, state: game.boss.state, attack: game.boss.name, x: game.boss.x, z: game.boss.z } : null, blocked: { ...game.blocked }, exposed: { ...game.exposed } }),
    start(m = 'story', s = 'elkin') { runId++; current = { mode: m, stage: s, finished: false }; carryStart = null; atBossRetry = false; gfx.setStage(s); beginPlay({}); },
    step(dt = TICK, n = 1) { for (let i = 0; i < n; i++) { if (!bot) readInput(); if (mode !== 'paused') { let k = Math.max(1, Math.round(dt / TICK)); while (k--) tick(); } acc = TICK; game.present(1, dt, mode === 'paused'); } acc = 0; if (mode === 'play') game.hud(); gfx.render(); return this.state(); },
    bot(on = true, skill = 0.75) { bot = on ? new Bot(skill) : null; clearInput(); }, god(on = true) { game.godMode = on; },
    warp(p) { if (!game.course) return; const c = game.course; game.dist = game.pdist = game.segStart + (c.length - game.segStart) * p; for (const e of game.ents) e.dead = true; while (c.head < c.queue.length && c.queue[c.head].d < game.dist + 60) c.head++; },
    boss() { this.warp(1); }, autorun(b = true) { autorun = b; last = 0; }, seed(s) { debugSeed = s; }, dialogs(b) { skipDialogs = !b; },
    pause, resume, game, gfx, ui, audio, save
  };

  if (gfx.prewarm) { try { await gfx.prewarm(); } catch (e) { console.warn('prewarm', e); } }
  toTitle();
  requestAnimationFrame(frame);
  gfx.idleWarm?.(() => mode !== 'play' && autorun && !lost); // other roads, bosses and the low tier, between the action
}
