// STORM SHIELD: CAROLINA - front end, HUD, dialog, report. All DOM, no 3D.
//
// screen(name, data) data shapes (every field optional):
//   title:    { best, unlocked:['elkin',..] | count 1..3, endless:bool, quality }
//   pause:    { quality }
//   loading:  { progress:0..1, label }
//   stageclear | gameover | ending  (Coverage Report):
//     { score, best, rank?, stageId, mode:'story'|'endless', time, maxCombo, rescues, kills,
//       blocked:{coverageKey:n}, exposed:{coverageKey:n}, hasNext }
//     blocked for liability / roadside / rental = times used.
// hud(): health 0..1; claim, boost, progress, boss.hp 0..1; shield {type, t[, max]} t = 0..1 or seconds.
// Full notes: NOTES-story.md
import { STORY } from './story.js';
import { audio } from './audio.js';

const COV = STORY.coverages, KEYS = Object.keys(COV), IDS = STORY.stages.map((s) => s.id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, Number(v) || 0));
const fmt = (n) => Math.round(Number(n) || 0).toLocaleString('en-US');
const clock = (s) => `${Math.floor((s || 0) / 60)}:${String(Math.floor((s || 0) % 60)).padStart(2, '0')}`;
const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

// ---------- drawn icons ----------
const I = {
  pause: '<path d="M7 5h4v14H7zM14 5h4v14h-4z"/>', play: '<path d="M7 4l13 8-13 8z"/>',
  sound: '<path d="M3 9h4l6-5v16l-6-5H3z"/><path d="M16 8.5c2 2 2 5 0 7M18.5 5.5c4 4 4 9 0 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  mute: '<path d="M3 9h4l6-5v16l-6-5H3z"/><path d="M16 9l6 6M22 9l-6 6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  full: '<path d="M3 3h7v3H6v4H3zM14 3h7v7h-3V6h-4zM3 14h3v4h4v3H3zM18 14h3v7h-7v-3h4z"/>',
  eye: '<path d="M12 5C6 5 2.500 9 1 12c1.500 3 5 7 11 7s9.500-4 11-7c-1.500-3-5-7-11-7zm0 3a4 4 0 1 1-.1 0z" fill-rule="evenodd"/>',
  gear: '<path d="M4 6h9v3H4zM17 6h3v3h-3zM13.5 4.5h3v6h-3zM4 15h3v3H4zM11 15h9v3h-9zM7.5 13.5h3v6h-3z"/>',
  lock: '<path d="M7 10V8a5 5 0 0 1 10 0v2h2v11H5V10zm3 0h4V8a2 2 0 0 0-4 0z"/>',
  flame: '<path d="M13 1c1 5-6 8-6 14 0 4 2.5 7 5.5 8 4-1 6.5-4 6.5-8 0-3-1.5-5-3-7-.5 2-1 3-2 3 1-4 1-7-1-10z"/>',
  phone: '<path d="M6 2l4 1 1 5-2.5 2c1 2.5 3 4.5 5.5 5.5l2-2.5 5 1 1 4c0 2-2 4-4 4C9 22 2 15 2 6c0-2 2-4 4-4z"/>',
  text: '<path d="M3 4h18v13H11l-5 4v-4H3zm4 5v2h10V9zm0 4v1.5h7V13z" fill-rule="evenodd"/>',
  globe: '<path d="M12 2a10 10 0 1 0 .1 0zM4.3 11c.4-2.7 2-5 4.2-6.2C7.7 6.5 7.2 8.6 7.1 11zm0 2h2.8c.1 2.4.6 4.5 1.4 6.2A8 8 0 0 1 4.3 13zM9.1 11c.2-3.8 1.6-6.8 2.9-7 1.3.2 2.7 3.2 2.9 7zm0 2h5.8c-.2 3.8-1.6 6.8-2.9 7-1.3-.2-2.7-3.2-2.9-7zm10.6-2h-2.8c-.1-2.4-.6-4.5-1.4-6.2A8 8 0 0 1 19.7 11zm0 2a8 8 0 0 1-4.2 6.2c.8-1.7 1.3-3.8 1.4-6.2z" fill-rule="evenodd"/>',
  bolt: '<path d="M14 1L4 13h6l-3 10L19 10h-7z"/>', back: '<path d="M14 4v5h7v6h-7v5L3 12z"/>',
  truck: '<path d="M1 6h12v11H1zM14 9h5l4 5v3h-9z"/><circle cx="6" cy="18" r="2.8" stroke="#0a0d33"/><circle cx="18" cy="18" r="2.8" stroke="#0a0d33"/>'
};
const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${I[n]}</svg>`;
const cov = (k, cls = '') => `<svg class="cov ${cls}" viewBox="0 0 64 64" aria-hidden="true" style="--c:${COV[k].color}"><path d="${COV[k].icon}" fill-rule="evenodd"/></svg>`;

// ---------- radio portraits (drawn, 100x100) ----------
const eyes = (a, b, y, r = 4.5, c = '#14184d') => `<g class="blink"><circle cx="${a}" cy="${y}" r="${r}" fill="${c}"/><circle cx="${b}" cy="${y}" r="${r}" fill="${c}"/><circle cx="${a + 1.6}" cy="${y - 1.6}" r="1.5" fill="#fff"/><circle cx="${b + 1.6}" cy="${y - 1.6}" r="1.5" fill="#fff"/></g>`;
const FACE = {
  dottie: `<rect width="100" height="100" fill="#3b63c4"/><path d="M0 0h100L0 74z" fill="#517ddd"/>
    <path d="M8 100c2-20 18-26 42-26s40 6 42 26z" fill="#ffd966"/><path d="M38 72h24v10L50 92 38 82z" fill="#f0b58f"/><path d="M36 78l14 14-10 8-12-18zM64 78L50 92l10 8 12-18z" fill="#fff3cc"/>
    <path d="M50 2C24 0 16 22 19 42c-5 14 0 28 11 32l40 0c11-4 16-18 11-32C84 22 76 0 50 2z" fill="#c9502e"/><path d="M28 16c10-10 32-12 46 0M24 27c14-9 38-9 52 0" fill="none" stroke="#e8794c" stroke-width="4" stroke-linecap="round"/>
    <path d="M28 44c0-13 10-17 22-17s22 4 22 17c0 20-9 35-22 35S28 64 28 44z" fill="#ffd0ab"/><path d="M28 43c2-13 14-15 22-13 10-3 20 1 22 13-6-6-12-8-20-7-10-1-18 1-24 7z" fill="#c9502e"/>
    ${eyes(40, 60, 51)}<path d="M26 44c8-2 17-1 21 4v6c-2 5-15 6-18-1zM74 44c-8-2-17-1-21 4v6c2 5 15 6 18-1z" fill="#fff" fill-opacity=".28" stroke="#14184d" stroke-width="2.8" stroke-linejoin="round"/><path d="M47 49h6" stroke="#14184d" stroke-width="2.8"/>
    <circle cx="35" cy="62" r="4" fill="#ff9d86" opacity=".7"/><circle cx="65" cy="62" r="4" fill="#ff9d86" opacity=".7"/>
    <g class="talk"><path d="M41 65c5 3 13 3 18 0-1 7-5 10-9 10s-8-3-9-10z" fill="#9c1f38"/><path d="M43 66c4 2 10 2 14 0l-1 3H44z" fill="#fff"/></g>
    <path d="M22 50C18 12 82 12 78 50" fill="none" stroke="#14184d" stroke-width="4.5"/><rect x="15" y="44" width="11" height="19" rx="5" fill="#14184d"/><rect x="74" y="44" width="11" height="19" rx="5" fill="#14184d"/><path d="M20 62c2 12 9 15 18 14" fill="none" stroke="#14184d" stroke-width="3"/><circle cx="39" cy="76" r="4" fill="#14184d"/>`,
  runner: `<rect width="100" height="100" fill="#14184d"/><path d="M0 100L100 20v80z" fill="#22307e"/>
    <path d="M6 100c4-18 20-22 44-22s40 4 44 22z" fill="#517ddd"/><path d="M42 78h16v22H42z" fill="#ffd966"/>
    <path d="M50 8c28 0 38 18 38 40 0 20-8 36-20 38H32C20 84 12 68 12 48 12 26 22 8 50 8z" fill="#f3f7ff"/><path d="M50 8c28 0 38 18 38 40 0 20-8 36-20 38H50z" fill="#c4d4f2"/>
    <path d="M42 8h16v24H42z" fill="#ffd966"/><path d="M36 9l4-1v24h-4zM60 8l4 1v23h-4z" fill="#14184d"/>
    <path d="M16 38c10-9 58-9 68 0 2 12-1 23-6 28-12 6-44 6-56 0-5-5-8-16-6-28z" fill="#0a0d33"/><path d="M20 40c10-7 50-7 60 0 1 10-1 18-5 22-10 5-40 5-50 0-4-4-6-12-5-22z" fill="#ff9a55"/><path d="M20 40c10-7 50-7 60 0l-1 8c-14-7-44-3-58 4z" fill="#ffd966"/><path d="M28 38l12-2-10 26-6-3z" fill="#fff" opacity=".75"/>
    <g class="talk"><path d="M38 75h24M41 80h18" stroke="#14184d" stroke-width="3" stroke-linecap="round"/></g>`,
  lapse: `<rect width="100" height="100" fill="#3a1140"/><path d="M0 0h100v44L0 90z" fill="#5c1a4f"/>
    <path d="M14 86C0 84-2 66 10 60 4 44 20 34 32 40c4-12 32-12 38 0 14-6 28 6 22 20 12 6 8 24-6 26-14 12-58 12-72 0z" fill="#8d93bd"/><path d="M14 86c-6-1-10-5-11-10 20 10 72 10 94-2-1 6-5 11-11 12-14 12-58 12-72 0z" fill="#5b5f92"/>
    <path d="M28 4h44l-3 32H31z" fill="#0a0d33"/><path d="M30 26h40l-1 9H31z" fill="#ff5f7a"/><path d="M16 34h68v7H16z" fill="#0a0d33"/>
    <g class="blink"><path d="M27 50l19 8c-2 7-17 6-19-8z" fill="#fff36b"/><path d="M73 50l-19 8c2 7 17 6 19-8z" fill="#fff36b"/><circle cx="38" cy="58" r="2.6" fill="#0a0d33"/><circle cx="62" cy="58" r="2.6" fill="#0a0d33"/></g>
    <path d="M22 46l26 8M78 46l-26 8" stroke="#0a0d33" stroke-width="5" stroke-linecap="round"/><circle cx="63" cy="57" r="11" fill="none" stroke="#ffd966" stroke-width="2.6"/><path d="M73 62l6 20" stroke="#ffd966" stroke-width="2"/>
    <g class="talk"><path d="M36 77c8 5 20 5 28 0-2 11-26 11-28 0z" fill="#0a0d33"/></g><path d="M50 70c-6-5-14 4-22 2-6-1-8-6-5-10-8 2-8 15 4 17 10 1 16-6 23-6s13 7 23 6c12-2 12-15 4-17 3 4 1 9-5 10-8 2-16-7-22-2z" fill="#0a0d33"/>`,
  neighbor: `<rect width="100" height="100" fill="#2f9c68"/><path d="M0 100L100 30v70z" fill="#46b87e"/>
    <path d="M10 100c2-20 16-25 40-25s38 5 40 25z" fill="#e5533d"/><path d="M30 78l6 22M70 78l-6 22M12 92h76" stroke="#a92f22" stroke-width="4"/><path d="M40 70h20v12c-5 6-15 6-20 0z" fill="#9b623f"/>
    <path d="M27 44c0-14 10-19 23-19s23 5 23 19c0 20-10 35-23 35S27 64 27 44z" fill="#b87a52"/><path d="M25 37c0-18 12-26 26-26s25 8 25 24c10 0 17 3 18 8-22-6-46-6-69-1z" fill="#ffd966"/><path d="M50 17l9 3v7c0 5-4 8-9 10-5-2-9-5-9-10v-7z" fill="#14184d"/>
    ${eyes(40, 60, 51)}<path d="M34 44l10-1M56 43l10 1" stroke="#4d2c18" stroke-width="3" stroke-linecap="round"/><path d="M47 58c1 3 5 3 6 0" fill="none" stroke="#8a5535" stroke-width="2.5"/><g class="talk"><path d="M38 64c7 3 17 3 24 0-1 8-7 11-12 11s-11-3-12-11z" fill="#fff"/></g>`,
  golem: `<rect width="100" height="100" fill="#205a92"/><path d="M0 0h100L0 80z" fill="#3380bd"/><path d="M6 100l6-26 16-10h44l16 10 6 26z" fill="#8ed8f5"/>
    <path d="M22 26l18-16h24l17 18 5 26-14 26H28L14 52z" fill="#c9f1ff"/><path d="M64 10l17 18 5 26-14 26H52l12-30z" fill="#7fc4e8"/><path d="M40 10l-6 22-20 20 8-26zM34 32l30-22" fill="#f4fdff"/>
    <g class="blink"><path d="M28 42l18 7-3 8-14-4zM72 42l-18 7 3 8 14-4z" fill="#0f2f63"/><circle cx="37" cy="51" r="3" fill="#ffd966"/><circle cx="63" cy="51" r="3" fill="#ffd966"/></g><g class="talk"><path d="M30 64h40l-6 10-5-5-5 6-5-6-5 6-5-6-4 5z" fill="#0f2f63"/></g>`,
  hitrun: `<rect width="100" height="100" fill="#5a2410"/><path d="M0 100L100 0v100z" fill="#7d3416"/><path d="M20 20h60l10 28v36H10V48z" fill="#e2571f"/><path d="M26 25h48l7 20H19z" fill="#1b1f55"/><path d="M30 28h16l-6 14H25z" fill="#7fc4ff" opacity=".6"/>
    <path d="M18 34l22 9M82 34l-22 9" stroke="#0a0d33" stroke-width="6" stroke-linecap="round"/><g class="blink"><circle cx="24" cy="57" r="8" fill="#fff3a0"/><path d="M69 50l14 5-4 11-12-4z" fill="#33251c"/><path d="M70 52l9 8M80 53l-8 8" stroke="#fff3a0" stroke-width="2"/></g>
    <g class="talk"><path d="M33 52h34v17H33z" fill="#0a0d33"/><path d="M35 54h6l-3 7zM44 54h6l-3 7zM53 54h6l-3 7zM39 68l3-6 3 6zM49 68l3-6 3 6zM58 68l3-6 3 6z" fill="#e9eef8"/></g><path d="M6 74h88v12H6z" fill="#a9b2c8"/><path d="M34 73h30v13H34z" fill="#fff" transform="rotate(-6 49 80)"/><path d="M38 80h22" stroke="#e2571f" stroke-width="4" transform="rotate(-6 49 80)"/><path d="M4 86h24v14H4zM72 86h24v14H72z" fill="#1a1a22"/>`
};
const ALIAS = { dispatch: 'dottie', dispatcher: 'dottie', player: 'runner', baron: 'lapse', villain: 'lapse', twister: 'lapse', hail_golem: 'golem', neighbour: 'neighbor' };
const whoId = (w) => { const k = String(w || 'dottie').toLowerCase(); return STORY.cast[k] ? k : ALIAS[k] || 'dottie'; };
const portrait = (w) => `<svg class="face" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${FACE[whoId(w)]}</svg>`;

// ---------- stage art ----------
const ridge = '<path d="M0 74c30-8 50-6 70-16 12-6 16-15 22-17l2-12c3-4 18-4 21 0l2 12c12 4 16 14 28 18 30 9 60 6 95 14v47H0z"';
const ART = {
  elkin: `<rect width="240" height="120" fill="url(#gSky)"/><circle cx="170" cy="78" r="24" fill="#fff0b8"/><path d="M0 84c60-14 170-14 240 0v36H0z" fill="#4a2f6c"/>
    <path d="M0 58h34v44H0zM38 48h30v54H38zM72 62h26v40H72zM168 54h30v48h-30zM202 62h38v40h-38z" fill="#1b1c58"/><path d="M6 66h8v9H6zM20 66h8v9h-8zM44 56h7v9h-7zM56 56h7v9h-7zM44 72h7v9h-7zM78 70h6v8h-6zM174 62h7v9h-7zM186 62h7v9h-7zM208 70h8v8h-8zM224 70h8v8h-8z" fill="#ffd966"/><path d="M36 48l17-12 17 12z" fill="#0d1038"/><path d="M128 92l64 28H84z" fill="#0d1038"/><path d="M130 97l4 6h-6zM130 107l6 13h-11z" fill="#ffd966"/>`,
  valley: `<rect width="240" height="120" fill="#0c1245"/><circle cx="60" cy="30" r="16" fill="#e8f0ff"/><circle cx="67" cy="26" r="14" fill="#0c1245"/><path d="M120 16l1 3 3 1-3 1-1 3-1-3-3-1 3-1zM176 26l1 3 3 1-3 1-1 3-1-3-3-1 3-1zM206 12l1 2 2 1-2 1-1 2-1-2-2-1 2-1z" fill="#cfe6ff"/><path d="M0 66c40-16 90-12 130-4s80 0 110-10v68H0z" fill="#1c2a70"/><path d="M0 78c70-10 170-10 240 0v42H0z" fill="#17215c"/>
    <g stroke="#6d4bc0" stroke-width="5" stroke-dasharray="5 4"><path d="M100 80L0 100M106 84L20 120M150 80l90 20M144 84l76 36"/></g><path d="M125 80l52 40H70z" fill="#070a2c"/><path d="M118 100l-18 20h40l-14-20z" fill="#ffe9a8" opacity=".8"/><path d="M200 44l-6 14M216 50l-6 14M30 50l-6 14M150 44l-6 14M96 40l-6 14" stroke="#7fc4ff" stroke-width="1.5"/>`,
  ridge: `<rect width="240" height="120" fill="#2a2350"/><path d="M0 0h240v34c-20 14-50 2-70 10-24 10-40-6-66 0-30 8-70 6-104-6z" fill="#12143f"/>${ridge} fill="#3f5a8f"/><path d="M0 92c80-16 160-12 240-2v30H0z" fill="#1b2560"/><path d="M194 34l-20 30h12l-8 24 28-34h-13l10-20z" fill="#ffd966"/><path d="M128 88c40 6 40 14-4 18-30 4-30 10-10 14H70c-16-10 0-20 34-24 26-3 26-5 18-8z" fill="#070a2c"/>`,
  endless: `<rect width="240" height="120" fill="#14184d"/><path d="M0 0l110 60L0 120zM240 0L130 60l110 60z" fill="#22307e"/><path d="M86 38c-32 0-32 44 0 44 24 0 44-44 68-44 32 0 32 44 0 44-24 0-44-44-68-44z" fill="none" stroke="#070a2c" stroke-width="22"/><path d="M86 38c-32 0-32 44 0 44 24 0 44-44 68-44 32 0 32 44 0 44-24 0-44-44-68-44z" fill="none" stroke="#517ddd" stroke-width="16"/><path d="M86 38c-32 0-32 44 0 44 24 0 44-44 68-44 32 0 32 44 0 44-24 0-44-44-68-44z" fill="none" stroke="#ffd966" stroke-width="2.5" stroke-dasharray="9 8"/>`
};
const art = (k) => `<svg class="art" viewBox="0 0 240 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${ART[k]}</svg>`;

// ---------- how to play drawings ----------
const HOW_TOUCH = `<svg viewBox="-22 0 344 190" role="img" aria-label="Drag anywhere to steer. Boost is bottom left, Claim Blast is bottom right.">
  <rect x="86" y="4" width="128" height="182" rx="16" fill="#070a2c" stroke="#7fc4ff" stroke-width="3"/><path d="M94 60h112v110H94z" fill="#1c2a70"/><path d="M94 18h112v44H94z" fill="#7a4a8c"/><path d="M142 62h16l44 108H98z" fill="#0d1038"/><path d="M148 70h4l1 10h-6zM146 90h8l2 14h-12z" fill="#ffd966"/>
  <path d="M136 122h28l4 14v12h-36v-12z" fill="#517ddd"/><path d="M139 125h22l2 8h-26z" fill="#cfe6ff"/><path d="M132 146h8v6h-8zM160 146h8v6h-8z" fill="#ff5f7a"/>
  <circle cx="107" cy="158" r="11" fill="#517ddd" stroke="#fff" stroke-width="2"/><circle cx="193" cy="158" r="11" fill="#ffd966" stroke="#fff" stroke-width="2"/>
  <path d="M116 104h68M122 98l-7 6 7 6M178 98l7 6-7 6" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M146 116c-3-14 1-18 4-18s6 4 5 12c8 0 16 3 15 12-1 10-6 16-14 17-9 0-14-8-18-16 1-4 5-4 8-1z" fill="#ffd0ab" stroke="#0a0d33" stroke-width="2"/>
  <g class="svgt"><path d="M96 158H74M204 158h22M188 104h38" stroke="#7fc4ff" stroke-width="2"/><text x="70" y="154" text-anchor="end">Boost</text><text x="70" y="170" text-anchor="end" class="s">go faster</text><text x="230" y="154">Claim Blast</text><text x="230" y="170" class="s">clears road</text><text x="230" y="101">Drag to</text><text x="230" y="117">steer</text></g></svg>`;
const key = (x, y, w, t, c = '') => `<g class="key ${c}"><rect x="${x}" y="${y + 4}" width="${w}" height="34" rx="6" fill="#070a2c"/><rect x="${x}" y="${y}" width="${w}" height="34" rx="6"/><text x="${x + w / 2}" y="${y + 23}" text-anchor="middle">${t}</text></g>`;
const arr = (x, y, r) => `<path d="M${x} ${y - 7}l8 12h-16z" transform="rotate(${r} ${x} ${y})" fill="#14184d"/>`;
const HOW_KEYS = `<svg viewBox="-6 6 342 186" role="img" aria-label="A and D or arrow keys steer. Shift boosts. E is Claim Blast. P pauses.">
  ${key(8, 14, 36, 'A')}${key(48, 14, 36, 'D')}${key(104, 14, 36, '')}${key(144, 14, 36, '')}${arr(122, 31, -90)}${arr(162, 31, 90)}<text x="94" y="36" text-anchor="middle" class="svgt s">or</text>
  <g class="svgt"><text x="196" y="29">Steer</text><text x="196" y="44" class="s">or drag the mouse</text><text x="196" y="83">Boost</text><text x="66" y="83" ></text><text x="196" y="125">Claim Blast</text><text x="196" y="140" class="s">when the ring is full</text><text x="196" y="176">Pause</text></g>
  ${key(84, 60, 96, 'Shift')}${key(144, 106, 36, 'E', 'gold')}${key(144, 150, 36, 'P')}</svg>`;

const btn = (act, label, cls = '', ic = '') => `<button type="button" class="btn ${cls}" data-act="${act}">${ic ? icon(ic) : ''}<span>${label}</span></button>`;
const tool = (act, ic, label) => `<button type="button" class="tool" data-act="${act}" aria-label="${label}">${icon(ic)}</button>`;

export function createUI(root = document.getElementById('ui') || document.body, handlers = {}) {
  const H = (n, ...a) => { try { return handlers[n]?.(...a); } catch (e) { console.error(e); } };
  const loading = document.getElementById('loading'), lockup = document.getElementById('lockup')?.outerHTML.replace(' id="lockup"', '') || `<h1>${esc(STORY.title)}</h1>`;
  const R = STORY.report, logo = '<img class="logo" src="img/logo.png" width="640" height="202" alt="Bill Layne Insurance" draggable="false">';
  root.classList.add('ui');
  root.innerHTML = `
  <div class="hud" aria-hidden="true">
    <div class="vitals"><div class="score"><b data-h="score">0</b><small data-h="best"></small></div>
      <div class="health"><div class="hb"><i class="ghost"></i><i class="fill"></i></div><span class="spare" title="Rental truck ready">${icon('truck')}</span></div></div>
    <div class="prog"><i class="pf"></i>${[0.25, 0.5, 0.75].map((x) => `<u style="left:${x * 100}%"></u>`).join('')}<span class="pt">${icon('truck')}</span><span class="pe">${icon('bolt')}</span></div>
    <div class="boss"><div class="bn"><span></span></div><div class="bb"><i class="ghost"></i><i class="fill"></i></div></div>
    <div class="chip"><span class="ci"><svg class="ring" viewBox="0 0 100 100"><circle cx="50" cy="50" r="45"/><circle class="rv" cx="50" cy="50" r="45" pathLength="100"/></svg><span class="cg"></span></span><span class="cn"></span></div>
    <div class="combo"><b><small>x</small><span>1</span></b><em></em></div>
    <div class="lane"></div>
  </div>
  <div class="vig" aria-hidden="true"></div>
  <div class="pops" aria-hidden="true"></div>
  <div class="ban" role="status"><div><b></b><span></span></div></div>
  <div class="pads">
    <button type="button" id="btn-pause" aria-label="Pause"><span>${icon('pause')}</span></button>
    <button type="button" id="btn-boost" aria-label="Boost"><span class="lvl"><i></i></span><span class="face-b">${icon('flame')}<em>Boost</em></span><kbd>Shift</kbd></button>
    <button type="button" id="btn-claim" aria-label="Claim Blast"><svg class="ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="45"/><circle class="rv" cx="50" cy="50" r="45" pathLength="100"/></svg><span class="face-b">${icon('bolt')}<em>Claim</em></span><kbd>E</kbd></button>
  </div>
  <div class="bars" aria-hidden="true"><i></i><i></i></div>
  <div class="dlg" role="dialog" aria-label="Radio call"><div class="call"><div class="pic"></div><div class="say"><h2></h2><p aria-live="polite"></p></div><span class="nx">${icon('play')}</span></div><button type="button" class="skip" data-act="skip">Skip</button></div>

  <section class="scr s-title" aria-label="Title">
    <div class="tools"><button type="button" class="sc-race" data-sc="board">NC Top 10</button>${tool('full', 'full', 'Full screen')}${tool('quality', 'gear', 'Graphics quality')}${tool('comfort', 'eye', 'Comfort settings')}${tool('mute', 'sound', 'Mute sound')}</div>
    <div class="t-top">${lockup}</div>
    <div class="t-menu">${btn('start', 'Start', 'gold big', 'play')}<div class="row">${btn('stages', 'Choose stage')}${btn('howto', 'How to play')}</div></div>
    <footer class="t-foot">${logo}<p><span class="t-best"></span>${esc(R.disclaimer)}</p></footer>
  </section>
  <section class="scr s-stages panel" aria-label="Choose a stage"><header><h2>Choose your road</h2>${btn('back', 'Back', 'small', 'back')}</header><div class="cards"></div></section>
  <section class="scr s-howto panel" aria-label="How to play"><header><h2>How to play</h2>${btn('back', 'Back', 'small', 'back')}</header>
    <div class="scroll"><div class="how"><figure>${HOW_TOUCH}<figcaption>On a phone</figcaption></figure><figure>${HOW_KEYS}<figcaption>On a computer</figcaption></figure></div>
    <p class="lead">Your truck fires by itself. Dodge or blast hazards, drive through neighbors' rings, and grab coverages:</p>
    <ul class="covs">${KEYS.map((k) => `<li>${cov(k, 'tile')}<div><b>${esc(COV[k].name)}</b><span>${esc(COV[k].effect)}</span></div></li>`).join('')}</ul></div></section>
  <section class="scr s-comfort panel" aria-label="Comfort settings"><header><h2>Comfort</h2>${btn('back', 'Back', 'small', 'back')}</header><div class="scroll">
    <button type="button" class="sw" role="switch" data-act="reduce" data-key="shake"><span><b>Reduce shake</b><small>Keeps the camera steady on hits and explosions.</small></span><i></i></button>
    <button type="button" class="sw" role="switch" data-act="reduce" data-key="flash"><span><b>Reduce flashes</b><small>Softens lightning, blasts and warning lights.</small></span><i></i></button></div></section>
  <section class="scr s-pause" aria-label="Paused"><div class="box"><h2>Paused</h2><p class="tip"></p>${btn('resume', 'Resume', 'gold big', 'play')}<div class="row">${btn('restart', 'Restart')}${btn('howto', 'How to play')}</div>${btn('quit', 'Quit to title')}
    <div class="tools">${tool('full', 'full', 'Full screen')}${tool('quality', 'gear', 'Graphics quality')}${tool('comfort', 'eye', 'Comfort settings')}${tool('mute', 'sound', 'Mute sound')}</div></div></section>
  <section class="scr s-report panel" aria-label="Coverage Report"></section>
  <div class="note" role="status"></div>`;

  const $ = (s, el = root) => el.querySelector(s), $$ = (s, el = root) => [...el.querySelectorAll(s)];
  const el = {
    score: $('[data-h=score]'), best: $('[data-h=best]'), health: $('.health'), hf: $('.health .fill'), hg: $('.health .ghost'), spare: $('.spare'),
    pf: $('.pf'), pt: $('.pt'), prog: $('.prog'), boss: $('.boss'), bn: $('.bn span'), bf: $('.boss .fill'), bg: $('.boss .ghost'),
    chip: $('.chip'), chipG: $('.cg'), chipN: $('.cn'), chipR: $('.chip .rv'), combo: $('.combo'), cm: $('.combo b span'), cc: $('.combo em'),
    claim: $('#btn-claim'), claimR: $('#btn-claim .rv'), claimT: $('#btn-claim em'), boost: $('#btn-boost'), lvl: $('.lvl i'),
    lane: $('.lane'), vig: $('.vig'), pops: $('.pops'), ban: $('.ban'), banI: $('.ban > div'), banT: $('.ban b'), banS: $('.ban span'),
    dlg: $('.dlg'), pic: $('.pic'), dn: $('.dlg h2'), dt: $('.dlg p'), report: $('.s-report'), cards: $('.cards'), note: $('.note'), tip: $('.tip')
  };
  let cur = 'loading', view = null, shownAt = 0, bestV = 0, titleData = {}, quality = 'high', repData = null;
  const MENUS = { title: '.s-title', stages: '.s-stages', howto: '.s-howto', comfort: '.s-comfort', pause: '.s-pause', report: '.s-report' };

  // ---------- views ----------
  function show(name, focusSel) {
    view = name; shownAt = performance.now();
    for (const [k, s] of Object.entries(MENUS)) $(s).classList.toggle('on', k === name);
    if (name) { const f = $(`${MENUS[name]} ${focusSel || '.btn.gold, .card:not([disabled])'}`) || $(`${MENUS[name]} .btn`); f?.focus({ preventScroll: true }); }
    else if (root.contains(document.activeElement)) document.activeElement.blur();
  }
  const unlocked = () => { const u = titleData.unlocked; const n = Array.isArray(u) ? u : IDS.slice(0, Math.max(1, Number(u) || 1)); return new Set(['elkin', ...n]); };
  function buildCards() {
    const u = unlocked(), end = titleData.endless ?? u.has('endless');
    const cd = (id, title, sub, open) => `<button type="button" class="card" data-act="stage" data-stage="${id}" ${open ? '' : 'disabled'}>${art(id)}<span class="cx"><b>${esc(title)}</b><small>${esc(sub)}</small></span>${open ? '' : `<span class="lk">${icon('lock')}</span>`}</button>`;
    el.cards.innerHTML = STORY.stages.map((s, i) => cd(s.id, s.name, u.has(s.id) ? `Boss: ${s.bossName}` : `Beat ${STORY.stages[i - 1]?.name} to open`, u.has(s.id))).join('') + cd('endless', 'Endless storm', end ? 'How long can you last?' : 'Beat all three stages to open', !!end);
  }

  function screen(name, data = {}) {
    data = data || {}; const was = cur;
    if (name === 'loading') { cur = name; if (loading) { loading.hidden = false; loading.classList.remove('out'); const f = document.getElementById('l-fill'); if (f && data.progress != null) f.style.transform = `scaleX(${clamp(data.progress)})`; const m = document.getElementById('l-msg'); if (m && data.label) m.textContent = data.label; } return; }
    if (loading && !loading.hidden) { loading.classList.add('out'); setTimeout(() => { loading.hidden = true; }, 450); }
    cur = name; root.dataset.screen = name; api.current = name;
    if (data.quality) quality = data.quality;
    if (data.best != null) best(data.best);
    if (name !== 'play' && name !== 'pause') { warning(false); clearLane(); hideBanner(); }
    closeDialog(); // open dialogs after switching screens
    if (name === 'play' && was !== 'pause') resetHud();
    if (name === 'title') { titleData = data; $('.t-best').textContent = bestV ? `Best score ${fmt(bestV)}. ` : ''; show('title'); }
    else if (name === 'howto') { howFrom = null; show('howto', '.btn'); }
    else if (name === 'pause') { el.tip.textContent = STORY.tips[Math.floor(Math.random() * STORY.tips.length)]; show('pause'); }
    else if (R.heads[name]) { buildReport(name, data); show('report', '.acts .btn.gold'); $('.scroll', el.report).scrollTop = 0; }
    else show(null);
    syncTools();
  }
  let howFrom = 'title';

  // ---------- Coverage Report ----------
  const rankOf = (s) => STORY.ranks.reduce((a, r) => (s >= r.min ? r : a), STORY.ranks[0]).name;
  function buildReport(kind, d) {
    repData = { ...d, kind }; const b = d.blocked || {}, x = d.exposed || {}, sc = Number(d.score) || 0;
    const used = KEYS.filter((k) => b[k] || x[k]), total = KEYS.reduce((n, k) => n + (b[k] || 0), 0);
    const row = (k) => { const t = R.rows[k], c = COV[k]; return `<li style="--c:${c.color}">${cov(k, 'tile')}<div class="ln"><b>${esc(c.name)}</b><p>${esc(t.line)}</p></div><div class="ct">${b[k] ? `<span class="ok"><b>${b[k]}</b>${esc(t.b)}</span>` : ''}${x[k] ? `<span class="no"><b>${x[k]}</b>${esc(t.e)}</span>` : ''}</div></li>`; };
    const next = kind === 'stageclear' && d.hasNext !== false, isBest = sc > 0 && sc >= (d.best ?? bestV);
    const stage = STORY.stages.find((s) => s.id === d.stageId);
    const st = [[clock(d.time), 'time', d.time], [`x${d.maxCombo || 0}`, 'combo', d.maxCombo], [d.rescues || 0, 'rescued', d.rescues != null], [d.kills || 0, 'cleared', d.kills != null]].filter((s) => s[2]);
    el.report.innerHTML = `<div class="scroll"><div class="rep ${kind}">
      <div class="rl"><h2>${esc(R.heads[kind])}</h2><p class="sub">${esc(kind === 'stageclear' && stage ? `${stage.name}. ${R.subs[kind]}` : R.subs[kind])}</p>
        <div class="tally"><div class="big"><b data-n>${calm() ? fmt(sc) : 0}</b><small>${isBest ? 'New best score' : `Best ${fmt(Math.max(bestV, d.best || 0))}`}</small></div><div class="stamp"><small>Rank</small><b>${esc(d.rank || rankOf(sc))}</b></div></div>
        ${st.length ? `<ul class="stats">${st.map((s) => `<li><b>${esc(s[0])}</b>${esc(s[1])}</li>`).join('')}</ul>` : ''}<div class="sc-pair"><button data-sc="board">NC Top 10</button><button data-sc="share">Share my score</button></div><p class="sc-local">Your score stays off the public board unless you enter it.</p></div>
      <div class="rr"><h3>${esc(R.title)}</h3><ul class="rows">${used.length ? used.map(row).join('') : `<li class="none"><p>${esc(R.clean)}</p></li>`}</ul>
        <p class="hedge">${total ? '' : used.length ? 'Every hit here had a coverage that could have helped. ' : ''}${esc(R.hedge)}</p></div>
      <div class="cta"><p>${esc(R.ctaLead)}</p><h3>${esc(R.cta)}</h3>
        <div class="links"><a href="${R.call.href}" target="_blank" rel="noopener" data-tap="call">${icon('phone')}<span><small>Call</small>${R.call.label}</span></a><a href="${R.text.href}" target="_blank" rel="noopener" data-tap="text">${icon('text')}<span><small>Text</small>${R.text.label}</span></a><a class="w" href="${R.web.href}" target="_blank" rel="noopener" data-tap="website">${icon('globe')}<span>${R.web.label}</span></a></div>
        <div class="sig">${logo}<p>${esc(STORY.tagline)}<br>${esc(R.address)}</p></div><p class="fine">${esc(R.disclaimer)}</p></div>
    </div></div><button type="button" class="peek" data-act="cta">${esc(R.cta)}</button><div class="acts">${btn('menu', 'Title')}${next ? btn('restart', 'Replay') : ''}${next ? btn('next', 'Next stage', 'gold', 'play') : btn('restart', kind === 'gameover' ? 'Try again' : 'Play again', 'gold', 'play')}</div>`;
    // short link down to the contact card, only while the card is out of sight
    const pk = $('.peek', el.report);
    try { new IntersectionObserver((x) => pk.classList.toggle('on', x[0].intersectionRatio < 0.2), { root: $('.scroll', el.report), threshold: [0, 0.2, 0.5] }).observe($('.cta', el.report)); } catch { /* optional */ }
    const n = $('[data-n]', el.report); if (calm()) return;
    const t0 = performance.now(), dur = 900;
    const f = (t) => { if (!n.isConnected) return; const p = clamp((t - t0) / dur); n.textContent = fmt(sc * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(f); };
    requestAnimationFrame(f); setTimeout(() => { n.textContent = fmt(sc); }, dur + 400);
  }

  // ---------- actions ----------
  function syncTools() {
    $$('[data-act=mute]').forEach((b) => { b.innerHTML = icon(audio.muted ? 'mute' : 'sound'); b.setAttribute('aria-label', audio.muted ? 'Turn sound on' : 'Mute sound'); b.setAttribute('aria-pressed', String(audio.muted)); });
    $$('[data-act=quality]').forEach((b) => { b.dataset.q = { low: 'Low', med: 'Med', high: 'High' }[quality]; b.setAttribute('aria-label', `Graphics quality: ${b.dataset.q}`); });
  }
  let noteT = 0; const note = (t) => { el.note.textContent = t; el.note.classList.add('on'); clearTimeout(noteT); noteT = setTimeout(() => el.note.classList.remove('on'), 1500); };
  const fsOK = () => document.fullscreenEnabled || document.webkitFullscreenEnabled;
  if (!fsOK()) root.classList.add('nofs');
  function fullscreen() {
    const d = document, e = d.documentElement, refuse = () => { root.classList.add('nofs'); note('Full screen is not available here'); };
    try { const p = d.fullscreenElement || d.webkitFullscreenElement ? (d.exitFullscreen || d.webkitExitFullscreen).call(d) : (e.requestFullscreen || e.webkitRequestFullscreen).call(e); p?.catch?.(refuse); } catch { refuse(); }
  }
  const ACT = {
    start: () => { const u = unlocked(); H('onStart', 'story', IDS.filter((i) => u.has(i))[0]); },
    stages: () => { buildCards(); show('stages'); },
    stage: (b) => { const s = b.dataset.stage; s === 'endless' ? H('onStart', 'endless', 'elkin') : H('onStart', 'story', s); },
    howto: () => { howFrom = view; show('howto', '.btn'); }, back: () => goBack(),
    comfort: () => { howFrom = view; show('comfort', '.sw'); },
    reduce: (b) => { reduceSt[b.dataset.key] = !reduceSt[b.dataset.key]; reduce(reduceSt); H('onReduce', { ...reduceSt }); },
    resume: () => H('onResume'), restart: () => H('onRestart'), quit: () => H('onQuit'), menu: () => H('onQuit'),
    next: () => { if (handlers.onNext) return H('onNext'); H('onStart', 'story', IDS[IDS.indexOf(repData?.stageId) + 1] || IDS[0]); },
    skip: () => { if (dlg) finishDialog(); else H('onSkip'); },
    mute: () => { audio.setMuted(!audio.muted); syncTools(); note(audio.muted ? 'Sound off' : 'Sound on'); H('onMute', audio.muted); },
    quality: () => { quality = { high: 'low', low: 'med', med: 'high' }[quality] || 'high'; syncTools(); note(`Graphics: ${{ low: 'low, smoothest', med: 'medium', high: 'high' }[quality]}`); H('onQuality', quality); },
    full: fullscreen,
    cta: () => $('.cta', el.report).scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' })
  };
  const reduceSt = { shake: false, flash: false };
  function reduce(r) { Object.assign(reduceSt, r); $$('.sw').forEach((b) => b.setAttribute('aria-checked', String(!!reduceSt[b.dataset.key]))); root.classList.toggle('lowflash', !!reduceSt.flash); }
  function goBack() { if ((view === 'howto' || view === 'comfort') && howFrom && howFrom !== 'howto') show(howFrom); else if (cur === 'howto') H('onQuit'); else show(cur === 'pause' ? 'pause' : 'title'); }
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
    // a finger still mashing Boost must not dismiss the report
    if (view === 'report' && performance.now() - shownAt < 450) return;
    // a press that opened this screen (Pause) must not also click the button that appears under it
    if (e.detail && downAt < shownAt) return;
    audio.init(); audio.sfx('ui'); ACT[b.dataset.act]?.(b);
  });
  const wake = () => audio.init(); let downAt = 0;
  addEventListener('pointerdown', () => { downAt = performance.now(); root.classList.remove('kb'); wake(); }, { capture: true, passive: true }); addEventListener('touchend', wake, { capture: true, passive: true });

  // keyboard: arrows move between controls, Enter activates, Escape goes back, dialog keys
  addEventListener('keydown', (e) => {
    if (document.querySelector('#scores[open]')) return;
    wake(); root.classList.add('kb'); const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (dlg) {
      if (e.key === 'Escape') { stop(); finishDialog(); } else if (e.key === 'Enter' || e.key === ' ') { stop(); if (!e.repeat) advance(); }
      return;
    }
    if (!view) { if ((e.key === 'Enter' || e.key === ' ') && document.activeElement?.closest?.('.pads')) document.activeElement.blur(); return; }
    if (e.key === 'Enter') { if (e.repeat) return stop(); if (!root.contains(document.activeElement)) { stop(); $(`${MENUS[view]} .btn.gold`)?.click(); } else e.stopImmediatePropagation(); return; }
    if (e.key === 'Escape' && (view === 'stages' || view === 'comfort' || (view === 'howto' && cur !== 'howto'))) { stop(); return goBack(); }
    const dir = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (dir) {
      const items = $$(`${MENUS[view]} button:not([disabled]), ${MENUS[view]} a`).filter((n) => n.offsetParent), i = items.indexOf(document.activeElement);
      const sc = $(`${MENUS[view]} .scroll`); if (view === 'howto' && sc) { stop(); sc.scrollBy({ top: dir * 90 }); return; }
      stop(); items[(i + dir + items.length) % items.length]?.focus();
    }
  }, true);

  // no text selection, callouts, pinch or double-tap zoom over the game
  document.addEventListener('contextmenu', (e) => { if (!e.target.closest?.('a, #scores')) e.preventDefault(); });
  document.addEventListener('selectstart', (e) => { if (!e.target.closest?.('#scores')) e.preventDefault(); });
  document.addEventListener('touchmove', (e) => { if (e.touches.length === 1 && e.target.closest?.('#game, .pads button') && e.cancelable) e.preventDefault(); }, { passive: false });

  // ---------- HUD ----------
  let c = {}; let shMax = 1, shType = null, comboPunch = null;
  const set = (k, v) => (c[k] === v ? false : ((c[k] = v), true));
  const kick = (n, frames, ms) => { if (calm() || !n.animate) return null; return n.animate(frames, { duration: ms, easing: 'cubic-bezier(.2,1.6,.4,1)' }); };
  function resetHud() { c = {}; shType = null; hud({ score: 0, combo: 0, mult: 1, health: 100, claim: 0, boost: 1, progress: 0, lives: 0, boss: null, shield: null }); }
  function hud(s) {
    if (s.score !== undefined && set('sc', Math.round(s.score))) { el.score.textContent = fmt(c.sc); if (c.sc > bestV && bestV > 0 && set('nb', true)) { el.best.textContent = 'New best'; el.best.classList.add('hot'); } }
    if (s.health !== undefined && set('hp', Math.round(clamp(s.health, 0, 100)))) { const p = `scaleX(${c.hp / 100})`; el.hf.style.transform = p; el.hg.style.transform = p; const low = c.hp <= 30; if (set('low', low)) el.health.classList.toggle('low', low); }
    if (s.lives !== undefined && set('lv', s.lives > 0)) el.spare.classList.toggle('on', c.lv);
    if (s.progress !== undefined && set('pg', Math.round(clamp(s.progress) * 200))) { el.pf.style.transform = `scaleX(${c.pg / 200})`; el.pt.style.left = `${c.pg / 2}%`; }
    if (s.claim !== undefined && set('cl', Math.round(clamp(s.claim) * 100))) { el.claimR.style.strokeDashoffset = 100 - c.cl; if (set('clr', c.cl >= 100)) { el.claim.classList.toggle('ready', c.clr); el.claimT.textContent = c.clr ? 'Blast!' : 'Claim'; if (c.clr) kick(el.claim, [{ transform: 'scale(1)' }, { transform: 'scale(1.22)' }, { transform: 'scale(1)' }], 420); } }
    if (s.boost !== undefined && set('bo', Math.round(clamp(s.boost) * 50))) { el.lvl.style.transform = `scaleY(${c.bo / 50})`; if (set('boe', c.bo < 6)) el.boost.classList.toggle('empty', c.boe); }
    if (s.mult !== undefined || s.combo !== undefined) {
      const m = Math.round((s.mult ?? c.mu ?? 1) * 10) / 10, n = s.combo ?? c.co ?? 0, old = c.mu || 1;
      if (set('con', m > 1)) el.combo.classList.toggle('on', c.con);
      if (set('mu', m)) { el.cm.textContent = m; el.combo.dataset.t = m >= 8 ? 3 : m >= 5 ? 2 : m >= 3 ? 1 : 0; if (m > old) { comboPunch?.cancel(); comboPunch = kick(el.combo.firstElementChild, [{ transform: 'scale(1.75) rotate(-9deg)' }, { transform: 'scale(1) rotate(0)' }], 340); } }
      if (set('co', n)) el.cc.textContent = n > 1 ? `${n} combo` : '';
    }
    if (s.boss !== undefined) {
      if (set('bs', !!s.boss)) { el.boss.classList.toggle('on', c.bs); el.prog.classList.toggle('dim', c.bs); }
      if (s.boss) { if (set('bn', s.boss.name)) el.bn.textContent = s.boss.name; const max = s.boss.max || 1; if (set('bh', Math.round(clamp(s.boss.hp / max) * 200))) { const p = `scaleX(${c.bh / 200})`; el.bf.style.transform = p; el.bg.style.transform = p; } }
    }
    if (s.shield !== undefined) {
      const t = s.shield?.type && COV[s.shield.type] ? s.shield.type : null;
      if (t !== shType) { shType = t; shMax = 1; el.chip.classList.toggle('on', !!t); if (t) { el.chip.style.setProperty('--c', COV[t].color); el.chipG.innerHTML = cov(t); el.chipN.textContent = COV[t].name; kick(el.chip, [{ transform: 'scale(1.3)' }, { transform: 'scale(1)' }], 260); } }
      if (t) { const v = Number(s.shield.t) || 0; if (s.shield.max) shMax = s.shield.max; else if (v > shMax) shMax = v; const f = clamp(v / shMax); if (set('sh', Math.round(f * 100))) { el.chipR.style.strokeDashoffset = 100 - c.sh; if (set('shl', f < 0.25)) el.chip.classList.toggle('low', c.shl); } }
    }
  }
  function best(v) { bestV = Number(v) || 0; el.best.textContent = bestV ? `Best ${fmt(bestV)}` : ''; el.best.classList.remove('hot'); c.nb = false; }

  // ---------- radio lane: one message at a time, coverage toasts win ----------
  let laneT = 0, laneAt = 0, laneKind = null, laneNext = null;
  const msg = (on) => { el.lane.classList.toggle('on', on); el.lane.parentElement.classList.toggle('msg', on); };
  function clearLane() { clearTimeout(laneT); laneNext = null; laneKind = null; msg(false); }
  function lane(kind, html, ms) {
    const now = performance.now(), left = laneKind ? (laneKind === 'toast' ? 1500 : 850) - (now - laneAt) : 0;
    if (left > 0 && !(kind === 'toast' && laneKind === 'bark')) { if (!(laneNext?.kind === 'toast' && kind === 'bark')) laneNext = { kind, html, ms }; clearTimeout(laneT); laneT = setTimeout(flush, left); return; }
    laneKind = kind; laneAt = now; el.lane.innerHTML = html; msg(true);
    if (!calm()) el.lane.firstElementChild.animate?.([{ transform: 'translateY(-14px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 190, easing: 'cubic-bezier(.2,1.4,.4,1)' });
    clearTimeout(laneT); laneT = setTimeout(flush, ms);
  }
  function flush() { const n = laneNext; laneNext = null; laneKind = null; if (n) lane(n.kind, n.html, n.ms); else msg(false); }
  function bark(text, who = 'dottie') { if (!text) return; const w = whoId(who), p = STORY.cast[w]; lane('bark', `<div class="bark" style="--c:${p.color}">${portrait(w)}<p>${esc(text)}</p></div>`, Math.max(1900, 900 + String(text).length * 50)); }
  function toast(k) { const v = COV[k]; if (!v) return; lane('toast', `<div class="toast" style="--c:${v.color}">${cov(k, 'tile')}<p><b>${esc(v.name)}</b> ${esc(v.effect)}</p></div>`, 2600); }

  // ---------- popups (pooled) ----------
  const pool = Array.from({ length: 20 }, () => { const d = document.createElement('div'); d.className = 'pop'; el.pops.appendChild(d); return { d, a: null }; }); let pi = 0, pX = 0, pY = 0, pT = 0, pN = 0;
  function popup(text, x, y, kind = 'score') {
    const p = pool[pi = (pi + 1) % pool.length]; p.a?.cancel(); p.d.textContent = text; p.d.className = `pop k-${kind}`;
    // popups that land together fan out instead of piling up
    const now = performance.now(); if (now - pT < 260 && Math.abs(x - pX) < 70 && Math.abs(y - pY) < 34) pN = (pN + 1) % 5; else { pN = 0; pX = x; pY = y; } pT = now;
    const off = pN ? (pN % 2 ? 1 : -1) * Math.ceil(pN / 2) : 0;
    const W = innerWidth, X = clamp(x + off * 46, 40, W - 40), Y = clamp(y - Math.abs(off) * 24, 60, innerHeight - 30), r = (pi % 5 - 2) * 3, at = (dy, s) => `translate(${X}px,${Y + dy}px) translate(-50%,-50%) rotate(${r}deg) scale(${s})`;
    p.a = p.d.animate?.(calm() ? [{ transform: at(0, 1), opacity: 1 }, { transform: at(0, 1), opacity: 0 }] : [{ transform: at(0, 0.4), opacity: 0 }, { transform: at(-14, 1.3), opacity: 1, offset: 0.16 }, { transform: at(-24, 1), opacity: 1, offset: 0.32 }, { transform: at(-66, 0.95), opacity: 0 }], { duration: kind === 'crit' ? 1000 : 760, easing: 'ease-out', fill: 'both' });
  }

  // ---------- banner slam ----------
  let banA = null, banT = 0;
  function hideBanner() { clearTimeout(banT); banA?.cancel(); el.ban.classList.remove('on'); }
  function banner(text, sub = '', kind = '') { // kind: stage | boss | warn | bad | good | blast | hint | tip
    hideBanner(); el.banT.textContent = text; el.banS.textContent = sub || ''; el.ban.dataset.k = kind || (/warning|boss/i.test(text) ? 'bad' : ''); el.banT.style.setProperty('--n', (String(text).length > 14 ? Math.ceil(String(text).length * 0.62) + 1 : Math.max(8, String(text).length)));
    el.ban.classList.add('on'); const small = kind === 'hint' || kind === 'tip', D = kind === 'hint' ? 3200 : small ? 1400 : 1900;
    banA = el.banI.animate?.(calm() || small ? [{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }] : [{ transform: 'translateX(-110%) scaleY(.3)' }, { transform: 'translateX(3%) scaleY(1.08)', offset: 0.13, easing: 'ease-out' }, { transform: 'translateX(0) scaleY(1)', offset: 0.2 }, { transform: 'translateX(-1.5%) scaleY(1)', offset: 0.84, easing: 'ease-in' }, { transform: 'translateX(112%) scaleY(.3)' }], { duration: D, fill: 'both' });
    banT = setTimeout(() => el.ban.classList.remove('on'), D);
  }
  const warning = (on) => { if (set('wr', !!on)) el.vig.classList.toggle('on', !!on); };

  // ---------- dialog ----------
  let dlg = null;
  function closeDialog() { if (!dlg) return; clearTimeout(dlg.t); dlg = null; api.dialogActive = false; root.classList.remove('talking'); el.dlg.classList.remove('on', 'typing'); }
  function finishDialog() { const d = dlg; if (!d) return; closeDialog(); try { d.done?.(); } catch (e) { console.error(e); } }
  function dialog(lines, onDone) {
    closeDialog(); lines = (lines || []).filter((l) => l && l.line); if (!lines.length) { onDone?.(); return () => {}; }
    clearLane(); const me = dlg = { lines, i: -1, done: onDone, t: 0, full: false }; api.dialogActive = true; root.classList.add('talking'); el.dlg.classList.add('on'); nextLine();
    return () => { if (dlg === me) closeDialog(); };
  }
  function nextLine() {
    const d = dlg; d.i++; if (d.i >= d.lines.length) return finishDialog();
    const l = d.lines[d.i], w = whoId(l.who), p = STORY.cast[w];
    el.dlg.style.setProperty('--c', p.color); el.dlg.classList.toggle('foe', ['lapse', 'golem', 'hitrun'].includes(w)); if (d.w !== w) { el.pic.innerHTML = portrait(w); kick(el.pic, [{ transform: 'translateX(-24px) rotate(-8deg)' }, { transform: 'none' }], 240); } d.w = w; el.dn.textContent = p.name;
    // full text laid out at once; the unread part is only invisible, so nothing reflows
    el.dt.innerHTML = `<span></span><span class="un" >${esc(l.line)}</span>`; d.full = false; const [a, b] = el.dt.children; let n = 0; el.dlg.classList.add('typing');
    const type = () => { if (dlg !== d) return; n = Math.min(l.line.length, n + 2); a.textContent = l.line.slice(0, n); b.textContent = l.line.slice(n); if (n < l.line.length) d.t = setTimeout(type, 32); else full(d); };
    calm() ? (n = l.line.length, type()) : type();
  }
  function full(d) { clearTimeout(d.t); d.full = true; el.dlg.classList.remove('typing'); const l = d.lines[d.i].line; el.dt.children[0].textContent = l; el.dt.children[1].textContent = ''; d.t = setTimeout(() => { if (dlg === d) nextLine(); }, 1500 + l.length * 42); }
  function advance() { if (!dlg) return; audio.sfx('ui', { vol: 0.5 }); if (!dlg.full) full(dlg); else { clearTimeout(dlg.t); nextLine(); } }
  el.dlg.addEventListener('pointerup', (e) => { if (!e.target.closest('.skip')) advance(); });

  const api = { current: 'loading', dialogActive: false, screen, hud, dialog, bark, toast, popup, banner, warning, best, reduce };
  resetHud(); syncTools();
  return api;
}
export default createUI;
