// STORM SHIELD: CAROLINA - all sound is synthesised here. No samples.
// `audio` is the game-facing singleton; `Engine` takes any BaseAudioContext so
// tools/test_story_audio.py can render the same code offline.

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = (n) => {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(n);
  return NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12;
};
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const rnd = (a, b) => a + Math.random() * (b - a);

const QUAL = { '': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 10], m7: [0, 3, 10], maj7: [0, 4, 11], sus2: [0, 2, 7], sus4: [0, 5, 7], dim: [0, 3, 6], add9: [0, 4, 14], m9: [0, 3, 14] };
function chord(name) {
  const m = /^([A-G][#b]?)(.*)$/.exec(name);
  const root = midi(m[1] + '3');
  return { root, notes: QUAL[m[2]].map((i) => root + i) };
}
// "D5:4 r:2 E5:2" -> events on a 16th grid, one string per bar
function parseLine(bar) {
  const out = []; let s = 0;
  if (bar) for (const tok of bar.trim().split(/\s+/)) {
    const [n, d] = tok.split(':'); const dur = Number(d);
    if (n !== 'r') out.push({ s, m: midi(n), dur });
    s += dur;
  }
  return out;
}
const pat = (s) => [...s.replace(/\s/g, '')];

// ---------- songs (all original) ----------
const SONGS = {
  title: {
    bpm: 108, gain: 0.95, leadType: 'saw', arpType: 'square', arp: 'up8', pad: 1.0, echo: 0.34,
    chords: ['Bm', 'G', 'D', 'A', 'Bm', 'G', 'Em', 'F#',  'G', 'A', 'Bm', 'D', 'G', 'Em', 'F#sus4', 'F#'],
    lead: ['F#4:6 B4:6 C#5:4', 'D5:10 C#5:2 B4:4', 'A4:12 D5:4', 'C#5:8 E5:8',
           'F#5:6 E5:6 D5:4', 'B4:12 G4:4', 'E5:6 D5:6 B4:4', 'A#4:12 r:4',
           'B4:4 D5:4 G5:8', 'E5:6 C#5:6 A4:4', 'F#5:12 D5:4', 'A5:8 F#5:8',
           'G5:6 F#5:6 D5:4', 'E5:8 G5:8', 'F#5:16', 'A#4:4 C#5:4 F#5:8'],
    kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', bass: 'x.xxx.xxx.xxx.xx', intro: 2
  },
  elkin: {
    bpm: 136, gain: 0.9, leadType: 'saw', arpType: 'banjo', arp: 'roll', pad: 0.7, echo: 0.22,
    chords: ['G', 'G', 'C', 'D', 'G', 'Em', 'C', 'D',  'Em', 'C', 'G', 'D', 'Em', 'C', 'Am', 'D',  'C', 'D', 'G', 'Em', 'C', 'D', 'G', 'G'],
    lead: ['', '', '', '', 'B4:2 D5:2 G5:4 F#5:2 D5:4 B4:2', 'G4:2 B4:2 E5:6 D5:2 B4:4', 'C5:4 E5:4 G5:4 E5:4', 'D5:6 A4:2 D5:8',
           'G5:4 F#5:2 E5:4 B4:2 E5:4', 'G5:4 E5:2 C5:4 E5:2 G5:4', 'D5:4 B4:2 D5:4 G5:2 B5:4', 'A5:6 F#5:2 D5:8',
           'E5:2 G5:2 B5:4 A5:2 G5:4 E5:2', 'C5:2 E5:2 G5:4 E5:4 C5:4', 'A4:2 C5:2 E5:4 A5:4 G5:4', 'F#5:4 A5:4 D5:8',
           'E5:3 G5:3 C5:2 E5:4 G5:4', 'F#5:3 A5:3 D5:2 F#5:4 A5:4', 'B5:6 A5:2 G5:4 D5:4', 'E5:6 G5:2 B4:8',
           'C5:3 E5:3 G5:2 A5:4 G5:4', 'A5:3 F#5:3 D5:2 E5:4 F#5:4', 'G5:12 D5:4', 'G5:4 r:12'],
    kick: 'x...x...x...x.x.', snare: '....x.......x..x', hat: 'x.xxx.xxx.xxx.xx', bass: 'x.x.x.xxx.x.x.xx'
  },
  valley: {
    bpm: 118, gain: 0.92, leadType: 'soft', arpType: 'glass', arp: 'wave', pad: 1.15, echo: 0.42,
    chords: ['Am9', 'Am9', 'Fmaj7', 'Fmaj7', 'Dm7', 'Dm7', 'Em7', 'G',  'Am9', 'C', 'G', 'D', 'Fmaj7', 'C', 'Em7', 'Em7'],
    lead: ['', 'r:8 E5:4 D5:2 C5:2', 'A4:12 C5:4', 'E5:8 r:8', 'F5:6 E5:2 D5:4 A4:4', 'D5:12 r:4', 'G5:6 E5:2 B4:8', 'D5:8 B4:8',
           'E5:3 A5:5 G5:4 E5:4', 'G5:6 E5:2 C5:8', 'D5:3 G5:5 F#5:4 D5:4', 'A5:12 F#5:4', 'E5:6 C5:2 A4:8', 'G4:4 C5:4 E5:8', 'D5:6 B4:2 G4:8', 'E4:4 G4:4 B4:8'],
    kick: 'x.....x.x.....x.', snare: '....x.......x...', hat: 'x.x.x.x.x.xxx.x.', bass: 'x..x..x.x..x..xx'
  },
  ridge: {
    bpm: 152, gain: 0.86, leadType: 'saw', arpType: 'square', arp: 'down16', pad: 0.8, echo: 0.2,
    chords: ['Em', 'Em', 'C', 'D', 'Em', 'Em', 'G', 'F#dim',  'Am', 'C', 'Em', 'B', 'Am', 'C', 'B', 'B',  'C', 'D', 'Em', 'G', 'C', 'D', 'B', 'B'],
    lead: ['E4:2 r:1 E4:2 r:1 G4:2 A4:4 B4:4', 'E5:6 D5:2 B4:8', 'C5:4 B4:2 G4:2 E4:4 G4:4', 'F#4:4 A4:4 D5:8',
           'E4:2 r:1 E4:2 r:1 G4:2 A4:4 B4:4', 'G5:6 F#5:2 E5:8', 'D5:4 B4:4 G4:4 D5:4', 'C5:4 A4:4 F#4:8',
           'A4:3 C5:3 E5:2 A5:8', 'G5:4 E5:4 C5:4 G4:4', 'B4:3 E5:3 G5:2 B5:8', 'A5:4 F#5:4 D#5:8',
           'C5:3 E5:3 A5:2 C6:4 B5:4', 'G5:4 E5:4 C5:8', 'F#5:4 D#5:4 B4:4 F#5:4', 'B5:12 r:4',
           'E5:2 G5:2 C6:4 B5:4 G5:4', 'A5:2 F#5:2 D5:4 A5:8', 'B5:6 G5:2 E5:8', 'D5:4 G5:4 B5:8',
           'C6:4 B5:2 G5:2 E5:4 G5:4', 'D6:6 A5:2 F#5:8', 'B5:4 A5:4 F#5:4 D#5:4', 'B4:8 D#5:4 F#5:4'],
    kick: 'x...x...x...x...', snare: '....x..x....x.xx', hat: 'xxxxxxxxxxxxxxxx', bass: 'xxxxxxxxxxxxxxxx'
  },
  boss: {
    bpm: 160, gain: 0.86, leadType: 'grit', arpType: 'square', arp: 'pulse', pad: 0.75, echo: 0.16,
    chords: ['Cm', 'Cm', 'Db', 'Cm', 'Cm', 'Cm', 'Ab', 'G',  'Fm', 'Cm', 'Db', 'G', 'Fm', 'Ab', 'G', 'G'],
    lead: ['C4:2 C4:1 r:1 Eb4:2 C4:2 F#4:4 F4:2 Eb4:2', 'C4:2 C4:1 r:1 Eb4:2 G4:2 C5:8', 'Db5:4 Ab4:4 F4:4 Db4:4', 'C4:2 C4:1 r:1 Eb4:2 C4:2 Bb3:4 B3:4',
           'C4:2 C4:1 r:1 Eb4:2 C4:2 F#4:4 F4:2 Eb4:2', 'G4:4 C5:4 Eb5:8', 'C5:3 Ab4:3 Eb4:2 Ab4:8', 'B4:4 D5:4 G5:8',
           'F5:3 C5:3 Ab4:2 F5:4 G5:4', 'Eb5:3 C5:3 G4:2 Eb5:8', 'F5:3 Db5:3 Ab4:2 Db5:8', 'D5:4 B4:4 G4:8',
           'Ab5:4 G5:2 F5:2 C5:8', 'Eb5:4 C5:4 Ab4:8', 'G4:2 Ab4:2 G4:2 F#4:2 G4:8', 'G5:4 F5:4 D5:4 B4:4'],
    kick: 'x..xx.x.x..xx.x.', snare: '....x.......x...', hat: 'x.xxx.xxx.xxx.xx', bass: 'x.xxx.x.xxx.x.xx'
  },
  victory: {
    bpm: 128, gain: 0.95, leadType: 'saw', arpType: 'banjo', arp: 'roll', pad: 1, echo: 0.3,
    chords: ['C', 'G', 'Am', 'F', 'C', 'G', 'F', 'G'],
    lead: ['G4:2 C5:2 E5:4 G5:8', 'D5:2 G5:2 B5:4 A5:4 G5:4', 'E5:3 A5:3 C6:2 B5:4 A5:4', 'G5:4 F5:4 C5:8',
           'E5:2 G5:2 C6:4 B5:4 G5:4', 'D6:6 B5:2 G5:8', 'A5:4 C6:4 F5:8', 'G5:4 A5:4 B5:8'],
    kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', bass: 'x..xx..xx..xx.x.'
  },
  gameover: {
    bpm: 76, gain: 0.9, leadType: 'soft', arpType: 'glass', arp: 'up8', pad: 1.2, echo: 0.45,
    chords: ['Dm', 'Bb', 'F', 'C', 'Gm', 'Dm', 'Asus4', 'A'],
    lead: ['A4:6 F4:2 D5:8', 'D5:4 C5:4 Bb4:8', 'A4:6 C5:2 F5:8', 'E5:4 D5:4 C5:8', 'Bb4:6 D5:2 G5:8', 'F5:4 E5:4 D5:8', 'D5:8 E5:8', 'C#5:12 r:4'],
    kick: 'x.........x.....', snare: '........x.......', hat: '....x.......x...', bass: 'x.....x.x.......'
  }
};
for (const s of Object.values(SONGS)) {
  s.C = s.chords.map(chord); s.L = s.chords.map((_, i) => parseLine(s.lead[i]));
  for (const k of ['kick', 'snare', 'hat', 'bass']) s[k] = pat(s[k]).map((c) => c === 'x');
  s.step = 60 / s.bpm / 4;
}
export const TRACKS = Object.keys(SONGS);

// 3-finger banjo roll: chord-tone indexes, 9 = high drone string
const ROLL = [0, 1, 2, 9, 1, 2, 0, 9, 1, 2, 9, 0, 2, 1, 2, 9];
const ARPS = {
  up8:    (i) => (i % 2 ? null : [0, 1, 2, 3, 4, 3, 2, 1][(i / 2) % 8]),
  wave:   (i) => [0, null, 2, null, 4, 3, null, 1, 2, null, 5, null, 3, 4, null, 2][i],
  down16: (i) => [5, 4, 3, 2, 4, 3, 2, 1, 5, 4, 3, 2, 1, 2, 3, 4][i],
  pulse:  (i) => [0, null, 0, 3, null, 0, 3, null, 0, null, 0, 4, null, 3, 1, null][i]
};
const arpNote = (c, idx) => c.notes[idx % 3] + 12 * Math.floor(idx / 3) + 12;

export class Engine {
  constructor(ctx) {
    this.ctx = ctx; this.track = null; this.buses = []; this.last = {}; this.voices = 0;
    const g = (v, to) => { const n = ctx.createGain(); n.gain.value = v; n.connect(to); return n; };
    // master: glue compressor -> limiter -> out
    this.limit = ctx.createDynamicsCompressor();
    Object.assign(this.limit, {}); this._comp(this.limit, -5, 0, 20, 0.002, 0.09);
    this.trim = g(0.8, ctx.destination); this.limit.connect(this.trim);
    this.comp = ctx.createDynamicsCompressor(); this._comp(this.comp, -16, 10, 3, 0.006, 0.18); this.comp.connect(this.limit);
    this.master = g(1, this.comp);
    this.musicDuck = g(1, this.master); this.music = g(0.5, this.musicDuck);
    // three buses under the master: music, sfx, and engine/road (engine, tires, weather)
    this.fx = g(0.78, this.master); this.road = g(0.8, this.master); this.heat = 1;
    // shared noise + plucked string tables
    this.noise = this._noise(1.5); this.pluck = this._pluck(hz(67));
    // short stereo-ish space for sfx tails
    const d = ctx.createDelay(0.5); d.delayTime.value = 0.13; const fb = g(0.32, d); const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 2200; d.connect(lp); lp.connect(fb); this.space = g(0.25, d); lp.connect(g(0.7, this.fx));
  }
  _comp(c, th, kn, ra, at, re) { c.threshold.value = th; c.knee.value = kn; c.ratio.value = ra; c.attack.value = at; c.release.value = re; }
  _noise(sec) {
    const b = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * sec), this.ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  // Karplus-Strong string, rendered once, repitched with playbackRate
  _pluck(f) {
    const sr = this.ctx.sampleRate, n = Math.floor(sr * 0.9), b = this.ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
    const p = Math.round(sr / f), ring = new Float32Array(p); let prev = 0;
    for (let i = 0; i < p; i++) { const w = Math.random() * 2 - 1; ring[i] = 0.65 * w + 0.35 * prev; prev = w; }
    let mean = 0; for (const x of ring) mean += x / p; for (let i = 0; i < p; i++) ring[i] -= mean; // no DC thump
    let peak = 0;
    for (let i = 0; i < n; i++) { const a = ring[i % p], c = ring[(i + 1) % p]; d[i] = a; ring[i % p] = (0.52 * a + 0.48 * c) * 0.991; peak = Math.max(peak, Math.abs(a)); }
    for (let i = 0; i < n; i++) d[i] = (d[i] / peak) * Math.min(1, (n - i) / (sr * 0.08)) * Math.min(1, i / 24);
    this.pluckHz = sr / p; return b;
  }

  // ---- voices ----
  osc(out, type, f, t, dur, vol, { a = 0.004, r = 0.06, det = 0, to, cut, cutTo, q = 1, vib } = {}) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type;
    o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(Math.max(12, to), t + dur);
    o.detune.value = det;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a);
    g.gain.setTargetAtTime(vol * 0.6, t + a, Math.max(0.03, dur * 0.5));
    g.gain.setTargetAtTime(0, t + Math.max(a, dur - r), r / 3);
    let n = o;
    if (cut) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = q; fl.frequency.setValueAtTime(cut, t); if (cutTo) fl.frequency.exponentialRampToValueAtTime(cutTo, t + dur); n.connect(fl); n = fl; }
    if (vib && dur > 0.25) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 5.6; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(vib, t + Math.min(dur, 0.45)); l.connect(lg); lg.connect(o.detune); l.start(t); l.stop(t + dur + r * 2); }
    n.connect(g); g.connect(out); o.start(t); o.stop(t + dur + r * 2.5);
    this.voices++; o.onended = () => { this.voices--; g.disconnect(); };
  }
  nz(out, t, dur, vol, { type = 'bandpass', f = 1000, to, q = 0.8, a = 0.002, curve = 0.3 } = {}) {
    const c = this.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t);
    if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.setTargetAtTime(0, t + a, dur * curve);
    s.connect(fl); fl.connect(g); g.connect(out); s.start(t, Math.random() * 1.2); s.stop(t + dur * (curve * 6) + 0.05);
    this.voices++; s.onended = () => { this.voices--; g.disconnect(); };
  }
  pl(out, m, t, vol) {
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = this.pluck; s.playbackRate.value = hz(m) / this.pluckHz;
    g.gain.value = vol; s.connect(g); g.connect(out); s.start(t); this.voices++; s.onended = () => { this.voices--; g.disconnect(); };
  }

  // ---- music ----
  _bus(song) {
    const c = this.ctx, out = c.createGain(), pump = c.createGain(), echo = c.createDelay(1), fb = c.createGain(), eg = c.createGain(), lp = c.createBiquadFilter();
    out.gain.value = song.gain * this._layers().out; pump.connect(out); out.connect(this.music);
    // layers that open up with the action: pump-side arp and drum-side backbeat
    const arp = c.createGain(), beat = c.createGain(), lay = this._layers(); arp.gain.value = lay.arp; beat.gain.value = lay.beat; arp.connect(pump); beat.connect(out);
    echo.delayTime.value = song.step * 3; fb.gain.value = 0.36; lp.type = 'lowpass'; lp.frequency.value = 2600; eg.gain.value = song.echo;
    eg.connect(echo); echo.connect(lp); lp.connect(fb); fb.connect(echo); lp.connect(pump);
    return { out, pump, echo: eg, fb, arp, beat };
  }
  // Stage and boss tracks follow the action (0 calm .. 1 final phase); menus always play in full.
  _layers() { const h = ['elkin', 'valley', 'ridge', 'boss'].includes(this.track) ? this.heat : 1; return { arp: 0.3 + 0.7 * Math.min(1, h / 0.55), beat: 0.22 + 0.78 * Math.min(1, h / 0.5), out: 0.74 + 0.26 * Math.min(1, h / 0.6) }; }
  setHeat(h) {
    if (Math.abs(h - this.heat) < 0.02 || !this.bus) { if (!this.bus) this.heat = h; return; } this.heat = h;
    const l = this._layers(), t = this.ctx.currentTime; this.bus.arp.gain.setTargetAtTime(l.arp, t, 0.4); this.bus.beat.gain.setTargetAtTime(l.beat, t, 0.4); this.bus.out.gain.setTargetAtTime(this.song.gain * l.out, t, 0.5);
  }
  play(id, t = this.ctx.currentTime + 0.06) {
    if (id === this.track) return;
    const now = this.ctx.currentTime;
    if (this.bus) { const b = this.bus; b.out.gain.cancelScheduledValues(now); b.out.gain.setTargetAtTime(0, now, 0.09); b.dead = now + 0.8; this.buses.push(b); }
    this.bus = null; this.track = SONGS[id] ? id : null;
    if (!this.track) return;
    this.song = SONGS[id]; this.bus = this._bus(this.song); this.pos = 0; this.next = Math.max(t, now + 0.03);
  }
  // lookahead scheduler: call often, schedules every step that starts before `until`
  tick(until) {
    const now = this.ctx.currentTime;
    this.buses = this.buses.filter((b) => { if (b.dead < now) { b.fb.disconnect(); b.out.disconnect(); return false; } return true; });
    if (!this.track) return;
    // fell behind (stalled tab or slow frame): skip, never machine-gun
    while (this.next < now - 0.01) { this.next += this.song.step; this.pos++; }
    while (this.next < until) { this._step(this.pos, this.next); this.next += this.song.step; this.pos++; }
  }
  _step(p, t) {
    const S = this.song, b = this.bus, bars = S.C.length, bar = Math.floor(p / 16), i = p % 16, cb = bar % bars, c = S.C[cb], loop = Math.floor(bar / bars), dt = S.step;
    const light = S.intro && loop === 0 && bar < S.intro, fill = cb % 8 === 7;
    // drums
    if (!light && S.kick[i]) {
      this.osc(b.out, 'sine', 150, t, 0.2, 0.85, { a: 0.002, to: 44, r: 0.05 }); this.nz(b.out, t, 0.02, 0.25, { type: 'highpass', f: 2500 });
      b.pump.gain.cancelScheduledValues(t); b.pump.gain.setTargetAtTime(0.42, t, 0.006); b.pump.gain.setTargetAtTime(1, t + 0.05, 0.075);
    }
    if (!light && (S.snare[i] || (fill && i > 11 && S !== SONGS.gameover))) {
      const v = S.snare[i] ? 0.5 : 0.24 + (i - 11) * 0.06;
      this.nz(b.beat, t, 0.17, v, { type: 'bandpass', f: 1900, q: 0.5 }); this.osc(b.beat, 'triangle', 235, t, 0.09, v * 0.6, { a: 0.001, to: 150 });
    }
    if (!light && this.heat > 0.85 && this.track !== 'title' && this.track !== 'victory' && this.track !== 'gameover') this.nz(b.beat, t, 0.022, i % 2 ? 0.1 : 0.06, { type: 'highpass', f: 9200 }); // final-phase drive
    if (S.hat[i] && !light) this.nz(b.beat, t, i % 4 === 2 ? 0.09 : 0.032, i % 4 === 2 ? 0.17 : 0.09, { type: 'highpass', f: 7800 });
    if (!light && i === 0 && cb % 8 === 0) this.nz(b.out, t, 1.1, 0.22, { type: 'highpass', f: 5200, to: 3500 });
    // bass, octave jumps on the off beats
    if (S.bass[i]) {
      const root = c.root - 12, oct = i % 4 === 3 || i === 14 ? 12 : 0, m = (root < 36 ? root + 12 : root) - (root >= 46 ? 12 : 0) + oct;
      this.osc(b.pump, 'sawtooth', hz(m), t, dt * 0.95, 0.34, { cut: 1500, cutTo: 240, q: 5, r: 0.03 });
      this.osc(b.pump, 'square', hz(m - (m > 47 ? 12 : 0)), t, dt * 0.95, 0.13, { cut: 420, r: 0.03 });
    }
    // pad, one chord per bar, voiced close to C4
    if (i === 0) for (let k = 0; k < 3; k++) {
      let m = c.notes[k]; while (m < 55) m += 12; while (m > 69) m -= 12;
      this.osc(b.pump, 'sawtooth', hz(m), t, dt * 15.6, 0.062 * S.pad, { a: 0.09, r: 0.25, det: k % 2 ? 9 : -9, cut: 900, cutTo: 2100, q: 0.7 });
    }
    // arp
    if (S.arp === 'roll') {
      const r = ROLL[i], m = r === 9 ? 79 : c.notes[r] + 12, high = m > 78 ? m - 12 : m;
      this.pl(b.arp, r === 9 ? (c.notes.some((x) => (x - 79) % 12 === 0) ? 79 : c.notes[0] + 24 > 82 ? c.notes[0] + 12 : c.notes[0] + 24) : high, t + (i % 2) * dt * 0.07, i % 4 === 0 ? 0.44 : 0.3);
    } else {
      const a = ARPS[S.arp](i);
      if (a !== null) {
        const f = hz(arpNote(c, a)), v = i % 4 === 0 ? 0.085 : 0.06;
        if (S.arpType === 'glass') { this.osc(b.arp, 'triangle', f, t, 0.2, v * 1.7, { r: 0.12 }); this.osc(b.echo, 'sine', f * 2, t, 0.14, v, { r: 0.08 }); }
        else { this.osc(b.arp, 'square', f, t, dt * 0.8, v, { cut: 2600, cutTo: 900, q: 3 }); if (i % 4 === 0) this.osc(b.echo, 'square', f, t, dt * 0.8, v, { cut: 1800 }); }
      }
    }
    // lead
    for (const n of S.L[cb]) if (n.s === i) {
      const f = hz(n.m), d = n.dur * dt * 0.94;
      if (S.leadType === 'soft') { this.osc(b.pump, 'triangle', f, t, d, 0.2, { a: 0.025, r: 0.12, vib: 10 }); this.osc(b.pump, 'sawtooth', f, t, d, 0.05, { a: 0.03, r: 0.12, cut: 1500, det: 7 }); this.osc(b.echo, 'triangle', f, t, d * 0.7, 0.18, { a: 0.02 }); }
      else {
        const grit = S.leadType === 'grit';
        this.osc(b.pump, 'sawtooth', f, t, d, 0.12, { a: 0.008, r: 0.07, det: -8, cut: grit ? 2400 : 3800, cutTo: grit ? 1200 : 2200, q: grit ? 5 : 1.5, vib: 12 });
        this.osc(b.pump, grit ? 'square' : 'sawtooth', grit ? f / 2 : f, t, d, 0.1, { a: 0.008, r: 0.07, det: 8, cut: 3000, vib: 12 });
        this.osc(b.echo, 'sawtooth', f, t, d * 0.6, 0.09, { cut: 2200 });
      }
    }
  }
  duck(amt = 0.5, sec = 0.35, t = this.ctx.currentTime) {
    const g = this.musicDuck.gain; g.cancelScheduledValues(t); g.setTargetAtTime(1 - amt, t, 0.012); g.setTargetAtTime(1, t + sec * 0.4, sec * 0.45);
  }

  // ---- sfx ----
  sfx(name, { pan = 0, vol = 1, t = this.ctx.currentTime } = {}) {
    const gap = { fire: 0.055, hit: 0.045, ui: 0.05, warning: 0.35, combo: 0.06, pickup: 0.03, nearMiss: 0.1 }[name] ?? 0.05;
    if (this.last[name] !== undefined && t - this.last[name] < gap) return;
    if (this.voices > 90 && (name === 'fire' || name === 'hit')) return;
    const f = SFX[name]; if (!f) return; this.last[name] = t;
    const o = this.ctx.createGain(); o.gain.value = vol; let head = o;
    if (this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); o.connect(p); head = p; }
    head.connect(this.fx); if (name !== 'fire' && name !== 'ui') head.connect(this.space);
    f(this, o, t, rnd(0.94, 1.06));
  }
}

const SFX = {
  fire(e, o, t, v) { e.osc(o, 'square', 980 * v, t, 0.08, 0.13, { to: 210, a: 0.001, cut: 4200, r: 0.02 }); e.osc(o, 'sine', 320 * v, t, 0.07, 0.2, { to: 80, a: 0.001, r: 0.02 }); e.nz(o, t, 0.03, 0.09, { type: 'highpass', f: 4000 }); },
  hit(e, o, t, v) { e.nz(o, t, 0.09, 0.8, { f: 2400 * v, to: 700 }); e.osc(o, 'square', 300 * v, t, 0.08, 0.34, { to: 110, a: 0.001, cut: 1800 }); },
  explosion(e, o, t, v) { e.duck(0.35, 0.3, t); e.nz(o, t, 0.42, 0.85, { type: 'lowpass', f: 3200 * v, to: 180, q: 0.6 }); e.osc(o, 'sine', 130 * v, t, 0.36, 0.8, { to: 34, a: 0.002 }); e.nz(o, t, 0.05, 0.4, { type: 'highpass', f: 3000 }); e.nz(o, t + 0.06, 0.3, 0.15, { f: 5200, to: 1600, q: 2 }); },
  bigExplosion(e, o, t, v) { e.duck(0.7, 0.9, t); e.nz(o, t, 1.1, 1, { type: 'lowpass', f: 4200, to: 90, q: 0.5 }); e.osc(o, 'sine', 110 * v, t, 0.9, 1, { to: 24, a: 0.002 }); e.osc(o, 'sawtooth', 70, t, 0.5, 0.4, { to: 28, cut: 500 }); for (let i = 0; i < 4; i++) e.nz(o, t + 0.12 + i * 0.11 + rnd(0, 0.05), 0.22, 0.4, { f: rnd(500, 2400), to: 200 }); },
  pickup(e, o, t, v) { [988, 1319].forEach((f, i) => { e.osc(o, 'square', f * (v > 1 ? 1.1225 : 1), t + i * 0.055, 0.09 + i * 0.09, 0.12, { a: 0.001, cut: 5000 }); e.osc(o, 'sine', f * 2, t + i * 0.055, 0.12, 0.08); }); },
  powerup(e, o, t) { e.duck(0.3, 0.4, t); [392, 523, 659, 784, 1047, 1319].forEach((f, i) => { e.osc(o, 'sawtooth', f, t + i * 0.05, 0.16, 0.13, { cut: 4500, cutTo: 1500 }); e.osc(o, 'square', f * 1.005, t + i * 0.05, 0.12, 0.07); }); e.osc(o, 'triangle', 1568, t + 0.3, 0.45, 0.16, { r: 0.25, vib: 20 }); },
  shield(e, o, t, v) { e.duck(0.3, 0.25, t); [880, 1320, 1873, 2637].forEach((f, i) => e.osc(o, 'sine', f * v, t, 0.5 - i * 0.08, 0.17 - i * 0.03, { a: 0.001, r: 0.25 })); e.nz(o, t, 0.14, 0.35, { f: 3600, to: 900 }); e.osc(o, 'sine', 210, t, 0.2, 0.5, { to: 70 }); },
  nearMiss(e, o, t, v) { e.nz(o, t, 0.24, 0.55, { f: 500 * v, to: 3600, q: 2.2, a: 0.09 }); e.osc(o, 'sawtooth', 330 * v, t, 0.24, 0.09, { to: 170, cut: 1200, a: 0.05 }); },
  boost(e, o, t) { e.nz(o, t, 0.7, 0.5, { f: 300, to: 4200, q: 1.2, a: 0.08 }); e.osc(o, 'sawtooth', 75, t, 0.6, 0.3, { to: 300, cut: 700, cutTo: 3000, a: 0.03, q: 4 }); e.osc(o, 'sine', 140, t, 0.2, 0.6, { to: 45 }); },
  thunder(e, o, t, v) { e.duck(0.45, 1, t); e.nz(o, t, 0.06, 0.9, { type: 'highpass', f: 1800 }); e.nz(o, t + 0.03, 1.5, 0.85, { type: 'lowpass', f: 900 * v, to: 70, q: 0.4 }); e.nz(o, t + 0.35, 1.2, 0.5, { type: 'lowpass', f: 300, to: 60 }); e.osc(o, 'sine', 60, t, 0.9, 0.6, { to: 26 }); },
  claimBlast(e, o, t) { e.duck(0.8, 1.3, t); e.osc(o, 'sawtooth', 110, t, 0.24, 0.3, { to: 1400, cut: 900, cutTo: 6000, a: 0.05 }); const u = t + 0.22; e.nz(o, u, 1.2, 1, { type: 'lowpass', f: 7000, to: 120, q: 0.6 }); e.osc(o, 'sine', 180, u, 1, 1, { to: 26, a: 0.002 }); [262, 392, 523, 784].forEach((f) => e.osc(o, 'sawtooth', f, u, 0.9, 0.12, { cut: 5000, cutTo: 400, r: 0.4, det: rnd(-9, 9) })); },
  hurt(e, o, t, v) { e.duck(0.5, 0.45, t); e.nz(o, t, 0.2, 0.8, { f: 1400 * v, to: 240, q: 0.6 }); e.osc(o, 'sawtooth', 240 * v, t, 0.26, 0.4, { to: 55, cut: 1600, cutTo: 300, a: 0.002 }); e.osc(o, 'square', 97, t, 0.16, 0.25, { to: 60 }); },
  combo(e, o, t, v) { e.combo = t - (e.comboT ?? -9) < 2.5 ? Math.min(12, (e.combo || 0) + 1) : 0; e.comboT = t; const f = hz(76 + [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28][e.combo]); e.osc(o, 'square', f, t, 0.08, 0.13, { a: 0.001, cut: 5000 }); e.osc(o, 'triangle', f * 1.5, t + 0.045, 0.12, 0.15); },
  rescue(e, o, t) { e.duck(0.35, 0.5, t); [0, 4, 7, 12, 16].forEach((n, i) => { e.pl(o, 67 + n, t + i * 0.06, 0.6); e.osc(o, 'triangle', hz(79 + n), t + i * 0.06, 0.18, 0.11); }); },
  ui(e, o, t, v) { e.osc(o, 'square', 660 * v, t, 0.035, 0.13, { a: 0.001, cut: 3500 }); e.osc(o, 'square', 990 * v, t + 0.035, 0.06, 0.13, { a: 0.001, cut: 3500 }); },
  warning(e, o, t) { [0, 0.17].forEach((d) => { e.osc(o, 'square', 740, t + d, 0.1, 0.15, { cut: 2600 }); e.osc(o, 'square', 554, t + d, 0.1, 0.13, { cut: 2600 }); }); },
  win(e, o, t) { e.duck(0.8, 1.8, t); [[0, 60, 64, 67], [0.16, 60, 64, 67], [0.32, 60, 64, 67], [0.48, 65, 69, 72], [0.8, 67, 71, 74], [1.12, 72, 76, 79]].forEach(([d, ...n], k) => n.forEach((m) => e.osc(o, 'sawtooth', hz(m), t + d, k === 5 ? 0.95 : k > 2 ? 0.28 : 0.12, 0.15, { cut: 4200, cutTo: 1600, r: k === 5 ? 0.35 : 0.05 }))); e.nz(o, t + 1.12, 1, 0.28, { type: 'highpass', f: 5000 }); },
  lose(e, o, t) { e.duck(0.8, 1.6, t); [67, 63, 60, 54].forEach((m, i) => { e.osc(o, 'sawtooth', hz(m), t + i * 0.24, i === 3 ? 0.9 : 0.22, 0.2, { cut: 1600, cutTo: 500, vib: i === 3 ? 45 : 0, r: i === 3 ? 0.3 : 0.06 }); e.osc(o, 'triangle', hz(m - 12), t + i * 0.24, i === 3 ? 0.9 : 0.22, 0.25); }); }
};
export const SFX_NAMES = Object.keys(SFX);

// ---------- game-facing singleton ----------
let eng = null, wanted = null, timer = 0, eOsc = null, tire = null, amb = null;
const store = { get() { try { return localStorage.getItem('ssc.muted') === '1'; } catch { return false; } }, set(b) { try { localStorage.setItem('ssc.muted', b ? '1' : '0'); } catch { /* private mode */ } } };

export const audio = {
  muted: store.get(),
  get ready() { return !!eng; },
  /** Call from a tap or key press. Safe to call repeatedly; also resumes after an iOS interruption. */
  init() {
    try {
      if (!eng) {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        eng = new Engine(new AC({ latencyHint: 'interactive' }));
        eng.master.gain.value = this.muted ? 0 : 1;
        timer = setInterval(() => { try { if (eng.ctx.state === 'running') eng.tick(eng.ctx.currentTime + 0.22); } catch { /* keep the game alive */ } }, 40);
        document.addEventListener('visibilitychange', () => { try { document.hidden ? eng.ctx.suspend() : eng.ctx.resume(); } catch { /* ignore */ } });
        if (wanted) eng.play(wanted);
      }
      if (eng.ctx.state !== 'running' && !document.hidden) eng.ctx.resume()?.catch?.(() => {});
    } catch { eng = null; clearInterval(timer); }
  },
  setMuted(b) {
    this.muted = !!b; store.set(this.muted);
    if (eng) eng.master.gain.setTargetAtTime(this.muted ? 0 : 1, eng.ctx.currentTime, 0.02);
  },
  music(id) { wanted = id || null; try { eng?.play(wanted); } catch { /* ignore */ } },
  sfx(name, opts) { if (!eng || this.muted || eng.ctx.state !== 'running') return; try { eng.sfx(name, opts); } catch { /* ignore */ } },
  duck(a, s) { eng?.duck(a, s); },
  /** 0 calm road, 1 final boss phase: fades the backbeat and arpeggio layers in and out. */
  intensity(h = 0) { try { eng?.setHeat(h); } catch { /* ignore */ } },
  /** Per-frame. Revs climb through four gears, then drop: speed reads by ear. Kept under the music. */
  engine(speed = 0, boost = 0) {
    if (!eng || eng.ctx.state !== 'running') return;
    const c = eng.ctx, t = c.currentTime;
    if (!eOsc) {
      const a = c.createOscillator(), b = c.createOscillator(), s = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), n = c.createBufferSource(), nf = c.createBiquadFilter(), ng = c.createGain();
      a.type = 'sawtooth'; b.type = 'square'; s.type = 'sine'; b.detune.value = 11; f.type = 'lowpass'; f.Q.value = 2; g.gain.value = 0;
      n.buffer = eng.noise; n.loop = true; nf.type = 'bandpass'; nf.Q.value = 0.7; ng.gain.value = 0; n.connect(nf); nf.connect(ng); ng.connect(g); // intake and exhaust grit
      a.connect(f); b.connect(f); s.connect(f); f.connect(g); g.connect(eng.road); a.start(); b.start(); s.start(); n.start(); eOsc = { a, b, s, f, g, nf, ng, at: 0, gear: 0 };
    }
    if (t - eOsc.at < 0.04) return; eOsc.at = t;
    const x = Math.min(3.999, Math.max(0, speed) * 4); // hysteresis keeps it from hunting between gears
    if (x > eOsc.gear + 1.04) eOsc.gear++; else if (x < eOsc.gear - 0.08) eOsc.gear = Math.max(0, eOsc.gear - 1);
    const rev = 0.52 + 0.48 * Math.min(1.1, Math.max(0, x - eOsc.gear)), hzE = (40 + eOsc.gear * 7) * (0.7 + rev * 0.75) + boost * 24;
    eOsc.a.frequency.setTargetAtTime(hzE, t, 0.05); eOsc.b.frequency.setTargetAtTime(hzE * 0.5, t, 0.05); eOsc.s.frequency.setTargetAtTime(hzE * 0.25 + 18, t, 0.05);
    eOsc.nf.frequency.setTargetAtTime(260 + rev * 500 + boost * 900, t, 0.06); eOsc.ng.gain.setTargetAtTime(0.35 + boost * 1.1, t, 0.08);
    eOsc.f.frequency.setTargetAtTime(170 + rev * 280 + boost * 700, t, 0.07); eOsc.g.gain.setTargetAtTime(0.055 + speed * 0.03 + boost * 0.04, t, 0.08);
  },
  stopEngine() { if (!eng) return; if (eOsc) { eOsc.g.gain.setTargetAtTime(0, eng.ctx.currentTime, 0.06); eOsc.at = eng.ctx.currentTime; } this.skid(0); },
  /** Per-frame. amount 0..1 of tire slip; wet roads hiss instead of screech. */
  skid(amount = 0, wet = 0) {
    if (!eng || eng.ctx.state !== 'running') return; const c = eng.ctx, t = c.currentTime;
    if (!tire) {
      if (amount < 0.02) return;
      const n = c.createBufferSource(), hi = c.createBiquadFilter(), hi2 = c.createBiquadFilter(), body = c.createBiquadFilter(), g = c.createGain(), gb = c.createGain(), mix = c.createGain();
      n.buffer = eng.noise; n.loop = true; hi.type = hi2.type = 'bandpass'; hi.Q.value = 14; hi2.Q.value = 11; body.type = 'bandpass'; body.frequency.value = 2400; body.Q.value = 0.5; g.gain.value = gb.gain.value = 0; mix.gain.value = 1;
      n.connect(hi); n.connect(hi2); hi.connect(g); hi2.connect(g); n.connect(body); body.connect(gb); g.connect(mix); gb.connect(mix); mix.connect(eng.road); n.start(); tire = { hi, hi2, g, gb, at: 0 };
    }
    if (amount > 0 && t - tire.at < 0.03) return; tire.at = t;
    const f = 880 + amount * 420 + Math.sin(t * 31) * 26; tire.hi.frequency.setTargetAtTime(f, t, 0.03); tire.hi2.frequency.setTargetAtTime(f * 1.52, t, 0.03);
    tire.g.gain.setTargetAtTime(amount * (1 - wet * 0.85) * 0.85, t, 0.035); tire.gb.gain.setTargetAtTime(amount * (0.06 + wet * 0.16), t, 0.04);
  },
  /** Per-frame. level 0..1, w = {rain:[start,end], wind:[start,end], wet}, speed 0..1, progress 0..1. */
  ambience(level, w, speed = 0, p = 0) {
    if (!eng || eng.ctx.state !== 'running' || !w) return; const c = eng.ctx, t = c.currentTime;
    if (!amb) {
      const mk = (type, f, q) => { const n = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); n.buffer = eng.noise; n.loop = true; n.playbackRate.value = rnd(0.9, 1.1); fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; n.connect(fl); fl.connect(g); g.connect(eng.road); n.start(0, rnd(0, 1)); return { fl, g }; };
      amb = { rain: mk('highpass', 3800, 0.3), wind: mk('bandpass', 380, 1.4), hiss: mk('bandpass', 5200, 0.6), at: 0 };
    }
    if (t - amb.at < 0.1) return; amb.at = t; const k = Math.min(1, Math.max(0, p)), mixv = (r) => r[0] + (r[1] - r[0]) * k, gust = 0.7 + 0.3 * Math.sin(t * 0.7) * Math.sin(t * 0.31 + 1);
    amb.rain.g.gain.setTargetAtTime(mixv(w.rain) * 0.085 * level, t, 0.3);
    amb.wind.g.gain.setTargetAtTime((mixv(w.wind) * 0.3 * gust + speed * 0.05) * level, t, 0.3); amb.wind.fl.frequency.setTargetAtTime(260 + 260 * gust + speed * 260, t, 0.4);
    amb.hiss.g.gain.setTargetAtTime(w.wet * speed * 0.055 * level, t, 0.2); // spray off a wet road
  }
};
export default audio;
