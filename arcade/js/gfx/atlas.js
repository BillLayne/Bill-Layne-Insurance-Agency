// All signage, storefronts, decals and icons are painted into one canvas atlas
// (plus a half-size emissive twin for lit windows and glowing signs).
import * as THREE from 'three';
import { STORY } from '../story.js';
import { rng, setAtlas } from './core.js';

const S = 2048;
export const COVERAGE = {
  collision: '#ff7f3f', comprehensive: '#4fd2ff', umuim: '#b58cff', liability: '#ffd23f', roadside: '#4fe08a', rental: '#ff86c3',
};
const ICONS = {};
for (const k of Object.keys(COVERAGE)) {
  const c = STORY && STORY.coverages && STORY.coverages[k];
  if (c && c.color) COVERAGE[k] = c.color;
  ICONS[k] = (c && c.icon) || 'M32 2l25 8v20c0 16-11 26-25 32C18 56 7 46 7 30V10z';
}
const SHIELD = 'M32 3C24 9 15 11 6 11v20c0 16 11 25 26 31 15-6 26-15 26-31V11C49 11 40 9 32 3z';
const F = (px, w = 900) => `${w} ${px}px "Arial Black","Helvetica Neue",Arial,sans-serif`;

export function makeAtlas(aniso = 4) {
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ev = document.createElement('canvas'); ev.width = ev.height = S / 2;
  const g = cv.getContext('2d'), e = ev.getContext('2d');
  g.fillStyle = '#888'; g.fillRect(0, 0, S, S); e.fillStyle = '#000'; e.fillRect(0, 0, S, S); e.scale(.5, .5);
  const kv = document.createElement('canvas'); kv.width = kv.height = S / 2; const k2 = kv.getContext('2d'); k2.fillStyle = '#000'; k2.fillRect(0, 0, S, S); k2.scale(.5, .5); k2.fillStyle = '#fff'; // glass mask
  const R = {};
  const reg = (name, x, y, w, h, pad = 1) => { R[name] = [(x + pad) / S, 1 - (y + h - pad) / S, (x + w - pad) / S, 1 - (y + pad) / S]; };
  const r = rng(11);

  // ---- storefronts, 512 x 512, covering a 10 m x 10 m front
  const fronts = [
    { n: 'f0', brick: '#2b3157', mortar: '#3b4270', trim: '#ffd966', glow: '#ffd9a0', frame: '#10143c', cols: 4, arch: false },
    { n: 'f1', brick: '#9c4a35', mortar: '#b98a74', trim: '#f1e4cf', glow: '#ffc27a', frame: '#2f4a3b', cols: 4, arch: true },
    { n: 'f2', brick: '#c9a27a', mortar: '#dcc3a4', trim: '#7a3b2d', glow: '#ffe0a8', frame: '#6b2a22', cols: 5, arch: false },
    { n: 'f3', brick: '#7a3228', mortar: '#a06a58', trim: '#e6d3b0', glow: '#ffb765', frame: '#20303f', cols: 3, arch: true },
    { n: 'f4', brick: '#5f7f86', mortar: '#7b99a0', trim: '#f4efe2', glow: '#ffe7ba', frame: '#24424a', cols: 4, arch: false },
    { n: 'f5', brick: '#b0563c', mortar: '#cc9279', trim: '#fff2d8', glow: '#ffcf8a', frame: '#1f2a52', cols: 5, arch: true },
  ];
  fronts.forEach((f, i) => {
    const X = (i % 4) * 512, Y = (i / 4 | 0) * 512;
    g.save(); g.beginPath(); g.rect(X, Y, 512, 512); g.clip(); g.translate(X, Y);
    e.save(); e.beginPath(); e.rect(X, Y, 512, 512); e.clip(); e.translate(X, Y);
    g.fillStyle = f.mortar; g.fillRect(0, 0, 512, 512);
    const bh = 9, bw = 21;
    for (let y = 0, k = 0; y < 512; y += bh, k++) for (let x = -(k % 2) * bw / 2; x < 512; x += bw) {
      g.fillStyle = shade(f.brick, (r() - .5) * .28); g.fillRect(x + 1, y + 1, bw - 1.6, bh - 1.6);
    }
    const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, 'rgba(0,0,0,.28)'); gr.addColorStop(.15, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.3)');
    g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
    // upper windows
    const cw = 512 / f.cols;
    for (let c = 0; c < f.cols; c++) for (let row = 0; row < 2; row++) {
      const w = 54, h = row ? 78 : 78, x = cw * (c + .5) - w / 2, y = 48 + row * 118;
      const lit = r() < .30; k2.fillRect(X + x, Y + y, w, h);
      g.fillStyle = f.trim; roundTop(g, x - 7, y - 8, w + 14, h + 18, f.arch ? 30 : 2); g.fill();
      g.fillStyle = lit ? f.glow : '#1b2536'; roundTop(g, x, y, w, h, f.arch ? 26 : 1); g.fill();
      if (!lit) { const q = g.createLinearGradient(x, y, x + w, y + h); q.addColorStop(0, 'rgba(255,190,140,.75)'); q.addColorStop(.5, 'rgba(90,90,140,.3)'); q.addColorStop(1, 'rgba(10,14,30,.2)'); g.fillStyle = q; roundTop(g, x, y, w, h, f.arch ? 26 : 1); g.fill(); }
      else { e.fillStyle = shade(f.glow, -.25); roundTop(e, x, y, w, h, f.arch ? 26 : 1); e.fill(); g.fillStyle = 'rgba(120,60,20,.35)'; g.fillRect(x, y + h * .6, w * .3, h * .4); g.fillRect(x + w * .7, y + h * .5, w * .3, h * .5); e.fillStyle = 'rgba(0,0,0,.5)'; e.fillRect(x, y + h * .5, w * .25, h * .5); e.fillRect(x + w * .75, y + h * .5, w * .25, h * .5); }
      g.fillStyle = f.frame; g.fillRect(x + w / 2 - 2, y, 4, h); g.fillRect(x, y + h / 2 - 2, w, 4); e.fillStyle = '#000'; e.fillRect(x + w / 2 - 2, y, 4, h); e.fillRect(x, y + h / 2 - 2, w, 4);
      g.fillStyle = f.trim; g.fillRect(x - 10, y + h, w + 20, 9); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x - 10, y + h + 9, w + 20, 4);
    }
    // shop floor
    const y0 = 318; g.fillStyle = f.frame; g.fillRect(0, y0, 512, 194); g.fillStyle = f.trim; g.fillRect(0, y0 - 6, 512, 7);
    const bay = (x, w, door) => {
      const y1 = y0 + 40, h1 = door ? 154 : 122; const q = g.createLinearGradient(0, y1, 0, y1 + h1); q.addColorStop(0, '#fff0cc'); q.addColorStop(.35, f.glow); q.addColorStop(1, shade(f.glow, -.45));
      g.fillStyle = q; g.fillRect(x, y1, w, h1); k2.fillRect(X + x, Y + y1, w, h1);
      const q2 = e.createLinearGradient(0, y1, 0, y1 + h1); q2.addColorStop(0, shade(f.glow, .1)); q2.addColorStop(.5, shade(f.glow, -.35)); q2.addColorStop(1, shade(f.glow, -.7)); e.fillStyle = q2; e.fillRect(x, y1, w, h1);
      for (let k = 0; k < (door ? 0 : 6); k++) { const hh = 14 + r() * 44, ww = 10 + r() * 20, xx = x + 6 + r() * (w - ww - 12); g.fillStyle = `rgba(${60 + r() * 90 | 0},${40 + r() * 50 | 0},30,.8)`; g.fillRect(xx, y1 + h1 - hh, ww, hh); e.fillStyle = 'rgba(0,0,0,.7)'; e.fillRect(xx, y1 + h1 - hh, ww, hh); }
      g.strokeStyle = f.trim; g.lineWidth = 5; g.strokeRect(x, y1, w, h1);
      g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.moveTo(x + w * .1, y1); g.lineTo(x + w * .35, y1); g.lineTo(x + w * .12, y1 + h1); g.lineTo(x, y1 + h1); g.lineTo(x, y1 + h1 * .4); g.fill();
      if (door) { g.fillStyle = f.trim; g.fillRect(x + w - 14, y1 + 76, 6, 22); }
    };
    bay(22, 178, false); bay(216, 80, true); bay(312, 178, false);
    g.restore(); e.restore(); reg(f.n, X, Y, 512, 512, 2);
  });
  // f6: theatre marquee-ish front, f7: barn/winery lit wall
  // ---- signs 512 x 128
  const sign = (name, i, bg, fg, text, sub, glow = .6, border) => {
    const X = (i % 4) * 512, Y = 1024 + (i / 4 | 0) * 128;
    for (const [c, k] of [[g, 1], [e, glow]]) {
      c.save(); c.beginPath(); c.rect(X, Y, 512, 128); c.clip(); c.translate(X, Y);
      c.fillStyle = k === 1 ? bg : '#000'; c.fillRect(0, 0, 512, 128);
      c.globalAlpha = k; if (border !== null) { c.strokeStyle = border || fg; c.lineWidth = 7; c.strokeRect(8, 8, 496, 112); }
      c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
      fit(c, text, 256, sub ? 52 : 68, 410, sub ? 58 : 72); if (sub) { c.fillStyle = border || fg; fit(c, sub, 256, 97, 440, 26); }
      c.restore();
    }
    reg(name, X, Y, 512, 128);
  };
  sign('sAgency', 0, '#0d1138', '#ffffff', 'BILL LAYNE INSURANCE', 'YOUR NEIGHBOR. YOUR AGENT.', .85, '#ffd966');
  sign('sDiner', 1, '#8d1f24', '#fff3d6', 'DINER', null, .7);
  sign('sBooks', 2, '#23453a', '#f3e3b5', 'BOOKS', null, .35);
  sign('sHardware', 3, '#e2b13c', '#3a1d10', 'HARDWARE', null, .3);
  sign('sCoffee', 4, '#3c2418', '#ffd9a0', 'COFFEE', null, .6);
  sign('sBakery', 5, '#f0e2cf', '#a23b52', 'BAKERY', null, .4);
  sign('sElkin', 6, '#14184d', '#ffffff', 'WELCOME TO ELKIN', 'YADKIN VALLEY, NORTH CAROLINA', .7, '#ffd966');
  sign('sYadkin', 7, '#4b2146', '#ffe9b8', 'YADKIN VALLEY', 'WINE COUNTRY', .55, '#ffd966');
  sign('sOverlook', 8, '#4a3018', '#ffe7ae', 'SCENIC OVERLOOK', 'BLUE RIDGE', .3, '#ffe7ae');
  sign('sTail', 9, '#11164a', '#ffffff', 'BILL LAYNE', 'INSURANCE', .55, null);
  sign('sLapsed', 10, '#a8461f', '#1b0d08', 'LAPSED', null, 0, null);
  // plate, hazard stripes, tread
  { const X = 1536, Y = 1024 + 256; g.fillStyle = '#f7f3e4'; g.fillRect(X, Y, 256, 128); g.strokeStyle = '#14184d'; g.lineWidth = 8; g.strokeRect(X + 6, Y + 6, 244, 116); g.fillStyle = '#14184d'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, 'SHIELD 1', X + 128, Y + 74, 220, 62); fit(g, 'NORTH CAROLINA', X + 128, Y + 26, 180, 20); e.fillStyle = '#222'; e.fillRect(X, Y, 256, 128); reg('plate', X, Y, 256, 128); }
  { const X = 1792, Y = 1024 + 256; g.save(); g.beginPath(); g.rect(X, Y, 256, 128); g.clip(); g.fillStyle = '#ffc928'; g.fillRect(X, Y, 256, 128); g.fillStyle = '#17171c'; for (let i = -2; i < 6; i++) { g.beginPath(); g.moveTo(X + i * 64, Y + 128); g.lineTo(X + i * 64 + 32, Y + 128); g.lineTo(X + i * 64 + 128 + 32, Y); g.lineTo(X + i * 64 + 128, Y); g.fill(); } g.restore(); reg('stripes', X, Y, 256, 128); }
  // ---- icons 256 x 256
  const cell = (name, i, fn, glow = .55) => {
    const X = (i % 8) * 256, Y = 1536 + (i / 8 | 0) * 256;
    for (const [c, k] of [[g, 0], [e, 1]]) { c.save(); c.beginPath(); c.rect(X, Y, 256, 256); c.clip(); c.translate(X, Y); if (k) { c.fillStyle = '#000'; c.fillRect(0, 0, 256, 256); c.globalAlpha = glow; } fn(c, k); c.restore(); }
    reg(name, X, Y, 256, 256, 2);
  };
  Object.keys(COVERAGE).forEach((k, i) => cell(k, i, (c, em) => {
    const col = COVERAGE[k]; const q = c.createRadialGradient(128, 100, 10, 128, 128, 150); q.addColorStop(0, shade(col, -.18)); q.addColorStop(1, shade(col, -.62));
    c.fillStyle = q; c.fillRect(0, 0, 256, 256);
    c.translate(128 - 80, 128 - 80); c.scale(2.5, 2.5); const p = new Path2D(ICONS[k]);
    c.lineJoin = 'round'; c.strokeStyle = shade(col, -.85); c.lineWidth = 5; if (!em) c.stroke(p); c.fillStyle = '#ffffff'; c.fill(p, 'evenodd');
  }, .6));
  const emblem = (c, em, bg) => {
    if (bg) { c.fillStyle = bg; c.fillRect(0, 0, 256, 256); }
    c.save(); c.translate(128 - 118, 128 - 120); c.scale(3.7, 3.7); const p = new Path2D(SHIELD); c.lineJoin = 'round';
    const q = c.createLinearGradient(0, 0, 64, 64); q.addColorStop(0, '#fff0b0'); q.addColorStop(.45, '#ffcf4a'); q.addColorStop(1, '#b97a10'); c.fillStyle = q; c.fill(p);
    c.translate(32, 32); c.scale(.8, .8); c.translate(-32, -32); c.fillStyle = '#10154a'; c.fill(p); c.restore();
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = F(94); c.fillText('BL', 128, 122);
    c.fillStyle = '#ffd966'; c.fillRect(84, 172, 88, 9);
  };
  cell('emblem', 6, (c, em) => emblem(c, em, '#11164a'), .5);
  cell('coin', 7, (c, em) => {
    const q = c.createRadialGradient(100, 80, 10, 128, 128, 170); q.addColorStop(0, '#ffe99a'); q.addColorStop(.6, '#ffc02e'); q.addColorStop(1, '#a8650a'); c.fillStyle = q; c.fillRect(0, 0, 256, 256);
    c.strokeStyle = '#8a5206'; c.lineWidth = 8; c.beginPath(); c.arc(128, 128, 104, 0, 7); c.stroke();
    // policy document with a check
    c.fillStyle = '#fffdf2'; c.strokeStyle = '#14184d'; c.lineWidth = 9; c.lineJoin = 'round'; c.beginPath(); c.moveTo(78, 52); c.lineTo(150, 52); c.lineTo(182, 84); c.lineTo(182, 204); c.lineTo(78, 204); c.closePath(); c.fill(); c.stroke();
    c.strokeStyle = '#517ddd'; c.lineWidth = 9; c.beginPath(); c.moveTo(96, 92); c.lineTo(142, 92); c.moveTo(96, 114); c.lineTo(164, 114); c.stroke();
    c.strokeStyle = '#14184d'; c.lineWidth = 17; c.beginPath(); c.moveTo(98, 158); c.lineTo(122, 182); c.lineTo(164, 134); c.stroke();
  }, .5);
  cell('home', 8, (c) => { c.fillStyle = '#0c5a37'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(128, 34); c.lineTo(226, 122); c.lineTo(196, 122); c.lineTo(196, 214); c.lineTo(60, 214); c.lineTo(60, 122); c.lineTo(30, 122); c.fill(); c.fillStyle = '#0c5a37'; c.save(); c.translate(128, 176); c.scale(2.7, 2.7); c.beginPath(); c.moveTo(0, 12); c.bezierCurveTo(-22, -4, -10, -20, 0, -9); c.bezierCurveTo(10, -20, 22, -4, 0, 12); c.fill(); c.restore(); }, .8);
  cell('warn', 9, (c) => { c.fillStyle = '#1a1020'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#ffdf3a'; c.beginPath(); c.moveTo(128, 24); c.lineTo(238, 222); c.lineTo(18, 222); c.fill(); c.fillStyle = '#1a1020'; c.beginPath(); c.moveTo(142, 66); c.lineTo(94, 150); c.lineTo(124, 150); c.lineTo(112, 206); c.lineTo(166, 126); c.lineTo(134, 126); c.fill(); }, .9);
  cell('rust', 10, (c) => { c.fillStyle = '#8b3f20'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 420; i++) { c.fillStyle = [`rgba(60,24,12,.35)`, `rgba(190,96,40,.35)`, `rgba(120,130,140,.22)`][r() * 3 | 0]; c.beginPath(); c.ellipse(r() * 256, r() * 256, 3 + r() * 20, 2 + r() * 9, r() * 3, 0, 7); c.fill(); } }, 0);
  cell('noplate', 11, (c) => { c.fillStyle = '#d9d2be'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#7a1010'; c.textAlign = 'center'; c.textBaseline = 'middle'; fit(c, 'NO POLICY', 128, 128, 220, 90); }, .15);
  cell('grille', 12, (c) => { c.fillStyle = '#0a0a0c'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#5c6068'; for (let i = 0; i < 9; i++) c.fillRect(0, 10 + i * 28, 256, 8); }, 0);
  cell('awnR', 13, (c) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#f6ecd9' : '#b3262b'; c.fillRect(i * 32, 0, 32, 256); } }, .06);
  cell('awnG', 14, (c) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#f6ecd9' : '#2f6b4f'; c.fillRect(i * 32, 0, 32, 256); } }, .06);
  g.fillStyle = '#fff'; g.fillRect(1792, 1792, 256, 256); e.fillStyle = '#000'; e.fillRect(1792, 1792, 256, 256);
  reg('white', 1888, 1888, 64, 64, 8);
  // f6/f7 region (1024..2048, 512..1024): barn planks and stone
  { const X = 1024, Y = 512; for (let i = 0; i < 16; i++) { g.fillStyle = shade('#8e2a22', (r() - .5) * .3); g.fillRect(X + i * 32, Y, 32, 512); g.fillStyle = 'rgba(20,5,5,.5)'; g.fillRect(X + i * 32, Y, 2, 512); } for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(40,10,8,${r() * .25})`; g.fillRect(X + r() * 512, Y + r() * 512, 3, 20 + r() * 90); } e.fillStyle = '#000'; e.fillRect(X, Y, 512, 512); reg('planks', X, Y, 512, 512, 2); }
  { const X = 1536, Y = 512; g.fillStyle = '#4c4a4a'; g.fillRect(X, Y, 512, 512); g.save(); g.beginPath(); g.rect(X, Y, 512, 512); g.clip(); for (let i = 0; i < 420; i++) { const w = 26 + r() * 46, h = 16 + r() * 24; g.fillStyle = shade(['#8c8578', '#a59a85', '#77736e', '#968b7c'][r() * 4 | 0], (r() - .5) * .25); rr(g, X + r() * 540 - 20, Y + r() * 540 - 20, w, h, 7); g.fill(); g.strokeStyle = 'rgba(25,22,20,.7)'; g.lineWidth = 3; g.stroke(); } g.restore(); e.fillStyle = '#000'; e.fillRect(X, Y, 512, 512); reg('stone', X, Y, 512, 512, 2); }

  // relief + glass map (R height from painted luminance, G glass)
  const sv = document.createElement('canvas'); sv.width = sv.height = S / 2; const sx = sv.getContext('2d'); sx.drawImage(cv, 0, 0, S / 2, S / 2); const si = sx.getImageData(0, 0, S / 2, S / 2), sd = si.data, kd = k2.getImageData(0, 0, S / 2, S / 2).data;
  for (let i = 0; i < sd.length; i += 4) { const row = (i / 4 / (S / 2)) | 0, l = (sd[i] * .3 + sd[i + 1] * .59 + sd[i + 2] * .11) / 255, relief = row < S / 4; sd[i] = relief ? (row < S / 8 * 2 && l > .56 ? 150 : 60 + l * 190) : 128; sd[i + 1] = kd[i]; sd[i + 2] = 0; sd[i + 3] = 255; } sx.putImageData(si, 0, 0);
  const surf = new THREE.CanvasTexture(sv); surf.anisotropy = aniso;
  const mk = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; };
  setAtlas(R);
  return { map: mk(cv), emissive: mk(ev), surf, rects: R };
}
function fit(c, t, x, y, w, px) { c.font = F(px); const m = c.measureText(t).width; if (m > w) c.font = F(px * w / m); c.fillText(t, x, y); }
function shade(hex, a) { const n = parseInt(hex.slice(1), 16), f = (v) => Math.max(0, Math.min(255, a < 0 ? v * (1 + a) : v + (255 - v) * a)) | 0; return `rgb(${f(n >> 16)},${f(n >> 8 & 255)},${f(n & 255)})`; }
function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function roundTop(c, x, y, w, h, r) { r = Math.min(r, w / 2); c.beginPath(); c.moveTo(x, y + h); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r); c.lineTo(x + w, y + h); c.closePath(); }
