// Bill Layne Insurance — Home Inventory AI v2
// Clean, zero-build ES module app backed by IndexedDB + same-origin Cloudflare Pages Functions.

import {
  AI_TIPS,
  CONDITIONS,
  DEFAULT_COLLECTIONS,
  DEFAULT_ROOMS,
  ICONS,
  NC_SUBLIMITS,
  classifySubLimit,
  getRoomTip,
  getSubLimitMeta
} from './constants.js?v=20270101';
import {
  blobToDataUrl,
  deleteMediaBlob,
  exportVaultJson,
  extractVideoKeyframes,
  getMediaBlob,
  importVaultJson,
  loadState,
  processImageFile,
  putMediaBlob,
  saveState,
  uid
} from './db.js';
import {
  analyzeRoomMedia,
  checkCapabilities,
  lookupNcProperty,
  reevaluateItem,
  submitToAgency
} from './api.js';
import {
  computeSummary,
  downloadCsv,
  downloadPdfReport,
  generatePdfBase64
} from './pdf.js';

const root = document.getElementById('root');

// App Runtime State
let state = null;
let step = 1; // 1 = Info, 2 = Rooms, 3 = Report
let roomTab = 'rooms'; // 'rooms' | 'collections'
let activeRoomId = null;
let activeCollectionId = null;
let captureMode = 'photos'; // 'photos' | 'video' | 'receipt' | 'voice'
let editingItemId = null;
let editDraft = null;
let highlightItemId = null;
let dropdownOpen = false;
let busyMessage = null;
let busyTipIdx = 0;
let busyTimer = null;
let capInfo = {
  mode: 'checking',
  capabilities: {
    photo: true,
    video: false,
    voice: true,
    receipt: false,
    boundingBoxes: false,
    incrementalMerge: true,
    groundedPricing: false
  }
};
let propertyMatches = [];
let propertyBusy = false;
let propertyError = '';
let pendingVideoFile = null;
let pendingVideoUrl = '';
let voiceTranscript = '';
let isRecordingVoice = false;
let speechRec = null;
let mediaRecorder = null;
let recordedAudioChunks = [];
let recordedAudioBlob = null;
let modal = null; // { type: 'custom' | 'bbox' | 'send' | 'sent', ... }
let photoUrls = new Map(); // photoId -> objectURL
let toasts = [];

const esc = s => String(s ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const money = n => '$' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const moneyShort = n => '$' + Math.round(Number(n) || 0).toLocaleString('en-US');
const itemLine = it => (Number(it.estimatedValue) || 0) * Math.max(1, Number(it.quantity) || 1);
const groupTotal = g => (g.inventory || []).reduce((s, it) => s + itemLine(it), 0);
const itemCountLabel = n => `${n} ${n === 1 ? 'item' : 'items'}`;
const photoCountLabel = n => `${n} ${n === 1 ? 'photo' : 'photos'}`;

function activeRoom() {
  return state.rooms.find(r => r.id === activeRoomId) || null;
}

function activeCollection() {
  return state.collections.find(c => c.id === activeCollectionId) || null;
}

function showToast(message, tone = 'info') {
  const id = uid();
  toasts.push({ id, message, tone });
  renderToasts();
  setTimeout(() => {
    toasts = toasts.filter(t => t.id !== id);
    renderToasts();
  }, 4200);
}

function renderToasts() {
  let wrap = document.getElementById('hi-toast-wrap');
  if (!wrap) {
    wrap = document.createElement('div');
    wrap.id = 'hi-toast-wrap';
    wrap.className = 'hi-toast-wrap';
    wrap.setAttribute('aria-live', 'polite');
    document.body.appendChild(wrap);
  }
  wrap.innerHTML = toasts.map(t =>
    `<div class="hi-toast ${t.tone === 'error' ? 'hi-toast--error' : (t.tone === 'success' ? 'hi-toast--success' : '')}">${esc(t.message)}</div>`
  ).join('');
}

function setBusy(msg) {
  busyMessage = msg;
  clearInterval(busyTimer);
  busyTimer = null;
  if (msg) {
    busyTipIdx = 0;
    busyTimer = setInterval(() => {
      busyTipIdx = (busyTipIdx + 1) % AI_TIPS.length;
      const tipEl = document.getElementById('hi-overlay-tip');
      if (tipEl) tipEl.textContent = AI_TIPS[busyTipIdx];
    }, 3000);
  }
  renderOverlay();
}

function renderOverlay() {
  let el = document.getElementById('hi-overlay');
  if (!busyMessage) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement('div');
    el.id = 'hi-overlay';
    el.className = 'hi-overlay';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  el.innerHTML = `
    <div class="hi-overlay-panel">
      <div class="hi-spinner" aria-hidden="true"></div>
      <h2 style="margin:0;font-size:1.25rem;color:#001d42">${esc(busyMessage)}</h2>
      <p id="hi-overlay-tip" style="margin:0.65rem 0 0;color:#475569;font-size:0.92rem;line-height:1.45">${esc(AI_TIPS[busyTipIdx])}</p>
      <div class="hi-progress-bar" aria-hidden="true"><span></span></div>
    </div>`;
}

async function ensurePhotoUrl(photoId) {
  if (photoUrls.has(photoId)) return photoUrls.get(photoId);
  try {
    const blob = await getMediaBlob(photoId);
    if (!blob) return null;
    const url = URL.createObjectURL(blob);
    photoUrls.set(photoId, url);
    return url;
  } catch {
    return null;
  }
}

async function persist() {
  await saveState(state);
}

function scrollAppTop() {
  const anchor = document.getElementById('inventory-app');
  if (!anchor) return;
  const top = Math.max(0, anchor.getBoundingClientRect().top + window.scrollY - 12);
  window.scrollTo({ top, behavior: 'smooth' });
}

/* ---------- HTML Renderers ---------- */

function renderStepper() {
  const steps = [
    { n: 1, title: 'Your Info' },
    { n: 2, title: 'Add Rooms' },
    { n: 3, title: 'Report' }
  ];
  return `
    <nav class="hi-stepper" aria-label="Inventory progress">
      ${steps.map((s, idx) => {
        const st = step > s.n ? 'done' : (step === s.n ? 'active' : 'upcoming');
        return `
          <button type="button" class="hi-step-btn" data-action="go-step" data-step="${s.n}" data-state="${st}" aria-current="${step === s.n ? 'step' : 'false'}">
            <span class="hi-step-circle">${st === 'done' ? ICONS.check : s.n}</span>
            <span class="hi-step-label">${esc(s.title)}</span>
          </button>
          ${idx < steps.length - 1 ? `<span class="hi-step-line" data-done="${step > s.n ? 'true' : 'false'}" aria-hidden="true"></span>` : ''}
        `;
      }).join('')}
    </nav>`;
}

function renderCapBar() {
  const isGemini = capInfo.mode === 'gemini';
  return `
    <div class="hi-cap-bar">
      <div class="hi-cap-pills">
        <span class="hi-badge hi-badge--green">${ICONS.check.replace('<svg ', '<svg width="12" height="12" ')} Photo AI</span>
        <span class="hi-badge ${isGemini ? 'hi-badge--green' : 'hi-badge--navy'}">Video ${isGemini ? 'Native Audio+Video' : 'Keyframe Mode'}</span>
        <span class="hi-badge hi-badge--green">Voice Entry</span>
        <span class="hi-badge ${isGemini ? 'hi-badge--green' : 'hi-badge--slate'}">Receipt OCR ${isGemini ? 'Ready' : 'Needs Key'}</span>
        <span class="hi-badge hi-badge--navy">IndexedDB Photo Vault</span>
      </div>
      <span>${isGemini ? 'Gemini 2.5 Flash Active' : (capInfo.mode === 'legacy' ? 'Standard Photo AI + Local Vault' : 'Offline-Ready Local Vault')}</span>
    </div>`;
}

function renderStep1() {
  const info = state.customerInfo;
  const canContinue = String(info.name || '').trim().length > 0;
  const meta = info.propertyMeta;
  return `
    <section class="hi-card">
      <div class="hi-card-header">
        <h2>Welcome to Your Home Check-up</h2>
        <p>Document what you own room by room using photos, video walkthroughs, voice notes, or receipts. Values are estimated as <strong>brand-new Replacement Cost (RCV)</strong> for North Carolina homeowners insurance.</p>
      </div>

      <div class="hi-form-grid">
        <div class="hi-field">
          <label class="hi-label" for="hi-name">Your Name</label>
          <input id="hi-name" class="hi-input" type="text" autocomplete="name" placeholder="e.g., Jane Smith" value="${esc(info.name)}" data-bind="name">
        </div>

        <div class="hi-field">
          <label class="hi-label" for="hi-address">Property Address <span>(optional)</span></label>
          <div class="hi-input-row">
            <input id="hi-address" class="hi-input" type="text" autocomplete="street-address" placeholder="e.g., 1283 N Bridge St, Elkin, NC" value="${esc(info.address)}" data-bind="address">
            <button type="button" class="hi-btn hi-btn--secondary" data-action="lookup-property" ${propertyBusy ? 'disabled' : ''}>
              ${ICONS.search} <span>${propertyBusy ? 'Checking...' : 'Lookup'}</span>
            </button>
          </div>
          ${propertyError ? `<span class="hi-hint" style="color:var(--bli-danger)">${esc(propertyError)}</span>` : ''}
          ${propertyMatches.length ? `
            <div class="hi-prop-results">
              ${propertyMatches.map((m, i) => `
                <button type="button" class="hi-prop-option" data-action="pick-property" data-index="${i}">
                  <strong>${esc(m.address)}</strong>
                  <span>${esc([m.county ? m.county + ' County' : '', m.heatedArea ? m.heatedArea.toLocaleString() + ' sq ft' : '', m.yearBuilt ? 'Built ' + m.yearBuilt : ''].filter(Boolean).join(' • '))}</span>
                </button>
              `).join('')}
            </div>` : ''}
          ${meta ? `<span class="hi-hint" style="color:var(--bli-success-dark)">Matched: ${esc(meta.county || 'NC')} County${meta.heatedArea ? ' • ' + meta.heatedArea.toLocaleString() + ' sq ft' : ''}${meta.yearBuilt ? ' • Built ' + meta.yearBuilt : ''}</span>` : ''}
        </div>

        <div class="hi-field">
          <label class="hi-label" for="hi-cov-c">Current Personal Property Limit (Cov. C) <span>(optional)</span></label>
          <input id="hi-cov-c" class="hi-input tabular-nums" type="number" min="0" step="1000" placeholder="e.g., 150000" value="${info.currentCoverageC > 0 ? esc(info.currentCoverageC) : ''}" data-bind="currentCoverageC">
          <span class="hi-hint">Used on your final report to check for a Coverage C shortfall.</span>
        </div>

        <div class="hi-field">
          <label class="hi-label" for="hi-cov-a">Or Dwelling Limit (Cov. A) <span>(auto-estimates Cov. C at 50%)</span></label>
          <input id="hi-cov-a" class="hi-input tabular-nums" type="number" min="0" step="5000" placeholder="e.g., 300000" value="${info.dwellingCoverageA > 0 ? esc(info.dwellingCoverageA) : ''}" data-bind="dwellingCoverageA">
          <span class="hi-hint">Standard NC HO-3 policies typically set Coverage C at 50%–70% of Dwelling.</span>
        </div>
      </div>

      <div class="hi-callout hi-callout--gold">
        ${ICONS.bulb}
        <div><strong>Agent's Note:</strong> Don't worry about capturing every spoon on day one. Capture the big stuff first — furniture, electronics, appliances, tools, and jewelry — and we'll add a 20% buffer for everyday essentials.</div>
      </div>

      <div class="hi-step1-actions">
        <button type="button" class="hi-btn hi-btn--primary hi-btn--lg" data-action="start-inventory" ${canContinue ? '' : 'disabled'}>
          Let's Start Inventory
        </button>
        <label class="hi-btn hi-btn--secondary" style="cursor:pointer">
          ${ICONS.upload} Restore Backup (.json)
          <input type="file" accept=".json,application/json" data-action="import-backup" hidden>
        </label>
      </div>

      <div class="hi-trust-line">
        ${ICONS.lock}
        <span>Your photos and inventory stay inside your device's IndexedDB vault. We never store, share, or sell your home photos.</span>
      </div>
    </section>`;
}

function renderRoomSelection() {
  const roomsByName = new Map(state.rooms.map(r => [r.name, r]));
  const colsByName = new Map(state.collections.map(c => [c.name, c]));
  const customRooms = state.rooms.filter(r => !DEFAULT_ROOMS.some(d => d.name === r.name));
  const customCols = state.collections.filter(c => !DEFAULT_COLLECTIONS.some(d => d.name === c.name));
  const hasAny = state.rooms.length > 0 || state.collections.length > 0;
  const totalSoFar = computeSummary(state).itemizedTotal;

  const tileHtml = (name, iconKey, existing, actionType) => {
    const count = existing ? (existing.inventory || []).length : 0;
    const pCount = existing ? (existing.photoIds || []).length : 0;
    const total = existing ? groupTotal(existing) : 0;
    return `
      <button type="button" class="hi-tile" data-active="${existing ? 'true' : 'false'}" data-action="${actionType}" data-name="${esc(name)}">
        <span class="hi-tile-icon">${ICONS[iconKey] || ICONS.tag}</span>
        <span class="hi-tile-name">${esc(name)}</span>
        ${existing ? `
          <span class="hi-tile-meta">${itemCountLabel(count)}${actionType === 'open-room' && pCount ? ' • ' + photoCountLabel(pCount) : ''}</span>
          ${total > 0 ? `<span class="hi-tile-value tabular-nums">${moneyShort(total)}</span>` : ''}
        ` : `<span class="hi-tile-meta">Tap to add</span>`}
      </button>`;
  };

  return `
    <section class="hi-card">
      <div class="hi-tabs" role="tablist" aria-label="Inventory category">
        <button type="button" class="hi-tab" role="tab" aria-selected="${roomTab === 'rooms'}" data-action="set-room-tab" data-tab="rooms">Inventory by Room</button>
        <button type="button" class="hi-tab" role="tab" aria-selected="${roomTab === 'collections'}" data-action="set-room-tab" data-tab="collections">Specialty Collections</button>
      </div>

      ${roomTab === 'rooms' ? `
        <div class="hi-card-header" style="margin-bottom:1rem;padding-bottom:0.9rem">
          <h2>Select or Add a Room</h2>
          <p>Tap any room to snap photos, record a video walkthrough, scan a receipt, or dictate items.</p>
        </div>
        <div class="hi-tile-grid">
          ${DEFAULT_ROOMS.map(d => tileHtml(d.name, d.icon, roomsByName.get(d.name), 'open-room')).join('')}
          ${customRooms.map(r => tileHtml(r.name, 'tag', r, 'open-room')).join('')}
          <button type="button" class="hi-tile hi-tile--custom" data-action="open-custom-modal" data-kind="Room">
            <span class="hi-tile-icon">${ICONS.plus}</span>
            <span class="hi-tile-name">Custom Room</span>
            <span class="hi-tile-meta">Shed, Patio, Loft...</span>
          </button>
        </div>
      ` : `
        <div class="hi-card-header" style="margin-bottom:1rem;padding-bottom:0.9rem">
          <h2>Specialty Collections</h2>
          <p>Group high-value categories that often exceed standard NC HO-3 sub-limits (jewelry, firearms, silverware, fine art).</p>
        </div>
        <div class="hi-tile-grid">
          ${DEFAULT_COLLECTIONS.map(d => tileHtml(d.name, d.icon, colsByName.get(d.name), 'open-collection')).join('')}
          ${customCols.map(c => tileHtml(c.name, 'tag', c, 'open-collection')).join('')}
          <button type="button" class="hi-tile hi-tile--custom" data-action="open-custom-modal" data-kind="Collection">
            <span class="hi-tile-icon">${ICONS.plus}</span>
            <span class="hi-tile-name">Custom Collection</span>
            <span class="hi-tile-meta">Coins, Cameras...</span>
          </button>
        </div>
      `}

      <div class="hi-footer-bar">
        <button type="button" class="hi-btn hi-btn--ghost" data-action="go-step" data-step="1">${ICONS.back} Back to Info</button>
        ${hasAny ? `
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.85rem">
            <span style="font-size:0.92rem;color:var(--bli-slate)">Running RCV Total: <strong class="tabular-nums" style="color:var(--bli-navy)">${money(totalSoFar)}</strong></span>
            <button type="button" class="hi-btn hi-btn--success hi-btn--lg" data-action="go-step" data-step="3">Generate Coverage Report</button>
          </div>` : ''}
      </div>
    </section>`;
}

function renderCapturePanel(room) {
  const modeTab = (id, icon, label) => `
    <button type="button" class="hi-mode-tab" role="tab" aria-selected="${captureMode === id}" data-action="set-capture-mode" data-mode="${id}">
      ${icon}<span>${label}</span>
    </button>`;

  const photoIds = room.photoIds || [];
  const pinCounts = photoIds.map((_, idx) => (room.inventory || []).filter(it => it.photoIndex === idx && Array.isArray(it.box2d)).length);
  const canAnalyzePhotos = photoIds.length > 0 && room.status !== 'processing';

  let body = '';
  if (captureMode === 'photos') {
    body = `
      <div class="hi-upload-row">
        <label class="hi-file-label hi-file-label--primary">
          ${ICONS.camera} Take Photo
          <input type="file" accept="image/*,image/heic,image/heif,.heic,.heif" capture="environment" data-action="add-photos" hidden>
        </label>
        <label class="hi-file-label hi-file-label--secondary">
          ${ICONS.upload} Upload from Gallery
          <input type="file" accept="image/*,image/heic,image/heif,.heic,.heif" multiple data-action="add-photos" hidden>
        </label>
      </div>

      <div class="hi-dropzone" id="hi-dropzone" data-drag="false">
        Or drag &amp; drop photos of <strong>${esc(room.name)}</strong> here (JPG, PNG, WebP, or iPhone HEIC).
      </div>

      ${photoIds.length > 0 ? `
        <div class="hi-photo-grid" id="hi-photo-grid">
          ${photoIds.map((pid, idx) => `
            <div class="hi-photo-thumb">
              <img data-photo-id="${esc(pid)}" data-action="open-bbox" data-photo-index="${idx}" alt="${esc(room.name)} photo ${idx + 1}" src="">
              <span class="hi-photo-idx">${idx + 1}</span>
              ${pinCounts[idx] > 0 ? `<button type="button" class="hi-photo-pins" data-action="open-bbox" data-photo-index="${idx}">${pinCounts[idx]} pinned</button>` : ''}
              <button type="button" class="hi-photo-remove" data-action="remove-photo" data-photo-index="${idx}" aria-label="Remove photo ${idx + 1}">&times;</button>
            </div>`).join('')}
        </div>
        <button type="button" class="hi-btn hi-btn--success hi-btn--lg hi-btn--full" data-action="analyze-photos" ${canAnalyzePhotos ? '' : 'disabled'}>
          ${ICONS.spark} ${room.inventory.length > 0 ? 'Analyze &amp; Merge With AI (Keeps Your Edits)' : 'Create Item List With AI'}
        </button>
      ` : ''}
    `;
  } else if (captureMode === 'video') {
    body = `
      <p class="hi-hint" style="margin:0 0 0.85rem;font-size:0.92rem">Record or upload a <strong>15–30 second slow pan video</strong> of this room while naming brands, ages, or prices out loud. ${capInfo.capabilities.video ? 'Gemini native video+audio analysis is active!' : 'Running in keyframe mode — snapshots are pulled from your video and analyzed automatically.'}</p>
      <div class="hi-upload-row">
        <label class="hi-file-label hi-file-label--primary">
          ${ICONS.video} Record Walkthrough
          <input type="file" accept="video/*" capture="environment" data-action="pick-video" hidden>
        </label>
        <label class="hi-file-label hi-file-label--secondary">
          ${ICONS.upload} Upload Video Clip
          <input type="file" accept="video/mp4,video/webm,video/quicktime,video/*" data-action="pick-video" hidden>
        </label>
      </div>
      ${pendingVideoFile ? `
        <video class="hi-video-preview" src="${esc(pendingVideoUrl)}" controls playsinline></video>
        <p class="hi-hint" style="margin:0 0 0.75rem">Ready: <strong>${esc(pendingVideoFile.name)}</strong> (${(pendingVideoFile.size / (1024 * 1024)).toFixed(1)} MB)</p>
        <button type="button" class="hi-btn hi-btn--success hi-btn--lg hi-btn--full" data-action="analyze-video">
          ${ICONS.spark} Analyze Video Walkthrough &amp; Merge
        </button>
      ` : ''}
    `;
  } else if (captureMode === 'receipt') {
    body = `
      <p class="hi-hint" style="margin:0 0 0.85rem;font-size:0.92rem">Snap a <strong>retail receipt, appraisal, TV/appliance model plate, or serial sticker</strong> to auto-extract brand, model, serial #, purchase year, and exact replacement price.</p>
      ${!capInfo.capabilities.receipt ? `<div class="hi-callout hi-callout--blue" style="margin:0 0 0.85rem">${ICONS.bulb}<div>Receipt &amp; serial-tag OCR activates automatically once <code>GEMINI_API_KEY</code> is added to Cloudflare Pages settings. You can still attach photos under the Photos tab.</div></div>` : ''}
      <div class="hi-upload-row">
        <label class="hi-file-label hi-file-label--primary">
          ${ICONS.camera} Scan Receipt / Tag
          <input type="file" accept="image/*,image/heic,image/heif,.heic,.heif" capture="environment" data-action="analyze-receipt" hidden>
        </label>
        <label class="hi-file-label hi-file-label--secondary">
          ${ICONS.upload} Upload Receipt Image
          <input type="file" accept="image/*,image/heic,image/heif,.heic,.heif" data-action="analyze-receipt" hidden>
        </label>
      </div>
    `;
  } else {
    const hasSpeech = Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
    body = `
      <p class="hi-hint" style="margin:0 0 0.85rem;font-size:0.92rem">Speak naturally — great for closets, garages, and attics. Example: <em>"25 dress shirts, 10 pairs of shoes, DeWalt 20V drill set $299, leather recliner $1,100."</em></p>
      <div class="hi-voice-controls">
        ${hasSpeech ? `
          <button type="button" class="hi-btn ${isRecordingVoice ? 'hi-btn--recording' : 'hi-btn--primary'}" data-action="toggle-speech">
            ${ICONS.mic} ${isRecordingVoice ? 'Stop Listening' : 'Start Live Dictation'}
          </button>` : ''}
        <button type="button" class="hi-btn hi-btn--secondary" data-action="toggle-audio-record">
          ${ICONS.mic} ${mediaRecorder && mediaRecorder.state === 'recording' ? 'Stop Audio Clip' : 'Record Audio Clip'}
        </button>
      </div>
      <textarea id="hi-voice-text" class="hi-textarea" rows="4" placeholder="Type or dictate items separated by commas or 'and'..." data-bind="voiceTranscript">${esc(voiceTranscript)}</textarea>
      <div style="margin-top:0.75rem;display:flex;flex-wrap:wrap;gap:0.65rem">
        <button type="button" class="hi-btn hi-btn--success hi-btn--lg" style="flex:1" data-action="analyze-voice">
          ${ICONS.spark} Convert Voice Note Into Items
        </button>
      </div>
    `;
  }

  return `
    <div class="hi-subcard">
      <h3 style="margin:0 0 0.75rem;font-size:1.1rem;color:var(--bli-navy-dark)">Step 1: Add Proof for ${esc(room.name)}</h3>
      <div class="hi-mode-tabs" role="tablist" aria-label="Capture method">
        ${modeTab('photos', ICONS.camera, 'Photos')}
        ${modeTab('video', ICONS.video, 'Video')}
        ${modeTab('receipt', ICONS.receipt, 'Receipt / Tag')}
        ${modeTab('voice', ICONS.mic, 'Voice Note')}
      </div>
      ${body}
      <div class="hi-trust-line" style="margin-top:0.85rem">
        ${ICONS.lock}
        <span>Photos stay on your device. AI analyzes them only when you tap Analyze — we never store or share your photos.</span>
      </div>
    </div>`;
}

function renderEditPanel(groupId, isCollection) {
  if (!editDraft) return '';
  return `
    <div class="hi-edit-panel" id="hi-edit-panel">
      <div style="font-weight:800;color:var(--bli-navy-dark);margin-bottom:0.65rem">Edit Item</div>
      <div class="hi-edit-grid">
        <div class="hi-field hi-field--full">
          <label class="hi-label" for="ed-name">Item Name</label>
          <input id="ed-name" class="hi-input" type="text" value="${esc(editDraft.name)}" data-edit="name">
        </div>
        <div class="hi-field">
          <label class="hi-label" for="ed-brand">Brand</label>
          <input id="ed-brand" class="hi-input" type="text" value="${esc(editDraft.brand)}" data-edit="brand">
        </div>
        <div class="hi-field">
          <label class="hi-label" for="ed-model">Model</label>
          <input id="ed-model" class="hi-input" type="text" value="${esc(editDraft.model)}" data-edit="model">
        </div>
        <div class="hi-field">
          <label class="hi-label" for="ed-serial">Serial #</label>
          <input id="ed-serial" class="hi-input" type="text" value="${esc(editDraft.serialNumber)}" data-edit="serialNumber">
        </div>
        <div class="hi-field">
          <label class="hi-label" for="ed-year">Year</label>
          <input id="ed-year" class="hi-input" type="text" inputmode="numeric" placeholder="e.g., 2024" value="${esc(editDraft.purchaseYear)}" data-edit="purchaseYear">
        </div>
        <div class="hi-field">
          <label class="hi-label" for="ed-cond">Condition</label>
          <select id="ed-cond" class="hi-select" data-edit="condition">
            ${CONDITIONS.map(c => `<option value="${esc(c)}" ${editDraft.condition === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
          </select>
        </div>
        <div class="hi-field">
          <label class="hi-label" for="ed-qty">Qty</label>
          <input id="ed-qty" class="hi-input tabular-nums" type="number" min="1" max="999" value="${esc(editDraft.quantity)}" data-edit="quantity">
        </div>
        <div class="hi-field">
          <label class="hi-label" for="ed-val">Unit RCV ($)</label>
          <div class="hi-input-row">
            <input id="ed-val" class="hi-input tabular-nums" type="number" min="0" step="0.01" value="${esc(editDraft.estimatedValue)}" data-edit="estimatedValue">
            <button type="button" class="hi-icon-btn hi-icon-btn--accent" data-action="verify-price" title="Verify current retail replacement price with AI" aria-label="Verify retail price with AI">
              ${ICONS.spark}
            </button>
          </div>
        </div>
        <div class="hi-field" style="grid-column:span 2">
          <label class="hi-label" for="ed-sub">NC HO-3 Sub-Limit Category</label>
          <select id="ed-sub" class="hi-select" data-edit="subLimitCategory">
            ${NC_SUBLIMITS.map(s => `<option value="${esc(s.id)}" ${editDraft.subLimitCategory === s.id ? 'selected' : ''}>${esc(s.label)}${s.cap ? ' (' + s.capLabel + ')' : ''}</option>`).join('')}
          </select>
        </div>
        <div class="hi-field hi-field--full">
          <label class="hi-label" for="ed-notes">Notes</label>
          <textarea id="ed-notes" class="hi-textarea" rows="2" data-edit="notes">${esc(editDraft.notes)}</textarea>
        </div>
      </div>
      ${editDraft.retailSource ? `<p class="hi-hint" style="margin:0.5rem 0 0">Retail ref: ${esc(editDraft.retailSource)}</p>` : ''}
      <div class="hi-edit-actions">
        <button type="button" class="hi-btn hi-btn--success" data-action="save-edit" data-group-id="${esc(groupId)}" data-is-collection="${isCollection}">Save Item</button>
        <button type="button" class="hi-btn hi-btn--ghost" data-action="cancel-edit">Cancel</button>
      </div>
    </div>`;
}

function renderItemList(group, isCollection) {
  const items = group.inventory || [];
  const total = groupTotal(group);
  return `
    <div class="hi-subcard hi-subcard--white">
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.75rem">
        <h3 style="margin:0;font-size:1.1rem;color:var(--bli-navy-dark)">${isCollection ? 'Collection Items' : 'Step 2: Itemized List'}</h3>
        <button type="button" class="hi-btn hi-btn--secondary hi-btn--sm" data-action="add-item" data-group-id="${esc(group.id)}" data-is-collection="${isCollection}">
          ${ICONS.plus} Add Item Manually
        </button>
      </div>

      ${group.lastMergeSummary ? `
        <div class="hi-callout hi-callout--green" style="margin-top:0.85rem">
          ${ICONS.check}
          <div>${esc(group.lastMergeSummary)}</div>
        </div>` : ''}

      <div class="hi-room-total-bar">
        <strong>${esc(group.name)} Subtotal (${itemCountLabel(items.length)})</strong>
        <span class="hi-big-num tabular-nums">${money(total)}</span>
      </div>

      ${editingItemId ? renderEditPanel(group.id, isCollection) : ''}

      ${items.length === 0 ? `
        <p style="text-align:center;color:var(--bli-muted);padding:1.5rem 0.5rem;margin:0">
          No items yet. Use Photos, Video, Receipt/Tag, or Voice above — or tap <strong>Add Item Manually</strong>.
        </p>
      ` : `
        <div class="hi-table-wrap">
          <table class="hi-table">
            <thead>
              <tr>
                <th style="width:4%">#</th>
                <th style="width:32%">Item &amp; Specs</th>
                <th style="width:10%">Cond.</th>
                <th style="width:7%">Qty</th>
                <th style="width:13%">Total RCV</th>
                <th style="width:22%">Notes &amp; Category</th>
                <th style="width:12%;text-align:right">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${items.map((it, idx) => {
                const specs = [it.brand, it.model, it.serialNumber ? `SN: ${it.serialNumber}` : '', it.purchaseYear ? `(${it.purchaseYear})` : ''].filter(Boolean).join(' • ');
                const sub = getSubLimitMeta(it.subLimitCategory);
                return `
                  <tr data-item-id="${esc(it.id)}" data-highlight="${highlightItemId === it.id ? 'true' : 'false'}">
                    <td class="tabular-nums" style="color:var(--bli-subtle);font-weight:700">${idx + 1}</td>
                    <td>
                      <div class="hi-item-name">${esc(it.name)}</div>
                      ${specs ? `<div class="hi-item-meta">${esc(specs)}</div>` : ''}
                      ${it.valuationRationale ? `<div class="hi-item-rationale">${esc(it.valuationRationale)}</div>` : ''}
                      <div class="hi-item-badges">
                        ${sub.id !== 'none' ? `<span class="hi-badge hi-badge--gold">${esc(sub.shortLabel)}</span>` : ''}
                        ${!isCollection && it.photoIndex !== null && it.photoIndex !== undefined && Array.isArray(it.box2d) ? `<button type="button" class="hi-pin-link" data-action="open-bbox" data-photo-index="${it.photoIndex}" data-item-id="${esc(it.id)}">Photo #${it.photoIndex + 1}</button>` : ''}
                      </div>
                    </td>
                    <td>${esc(it.condition || 'Good')}</td>
                    <td class="tabular-nums">${Math.max(1, Number(it.quantity) || 1)}</td>
                    <td class="tabular-nums">
                      <strong>${money(itemLine(it))}</strong>
                      ${(Number(it.quantity) || 1) > 1 ? `<div class="hi-item-meta">${money(it.estimatedValue)} ea</div>` : ''}
                    </td>
                    <td style="font-size:0.84rem;color:var(--bli-slate)">
                      ${esc(it.notes || '-')}
                      ${it.retailSource ? `<div class="hi-item-rationale">Source: ${esc(it.retailSource)}</div>` : ''}
                    </td>
                    <td style="text-align:right;white-space:nowrap">
                      <button type="button" class="hi-icon-btn" data-action="edit-item" data-group-id="${esc(group.id)}" data-item-id="${esc(it.id)}" data-is-collection="${isCollection}" aria-label="Edit item: ${esc(it.name)}">${ICONS.edit}</button>
                      <button type="button" class="hi-icon-btn hi-icon-btn--danger" data-action="delete-item" data-group-id="${esc(group.id)}" data-item-id="${esc(it.id)}" data-is-collection="${isCollection}" aria-label="Delete item: ${esc(it.name)}">${ICONS.trash}</button>
                    </td>
                  </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>

        <div class="hi-mobile-items">
          ${items.map((it, idx) => {
            const specs = [it.brand, it.model, it.serialNumber ? `SN: ${it.serialNumber}` : ''].filter(Boolean).join(' • ');
            const sub = getSubLimitMeta(it.subLimitCategory);
            return `
              <div class="hi-item-card" data-highlight="${highlightItemId === it.id ? 'true' : 'false'}">
                <div class="hi-item-card-top">
                  <div>
                    <div class="hi-item-name">#${idx + 1} ${esc(it.name)}</div>
                    ${specs ? `<div class="hi-item-meta">${esc(specs)}</div>` : ''}
                    <div class="hi-item-badges">
                      <span class="hi-badge hi-badge--slate">${esc(it.condition || 'Good')}</span>
                      ${sub.id !== 'none' ? `<span class="hi-badge hi-badge--gold">${esc(sub.shortLabel)}</span>` : ''}
                      ${!isCollection && it.photoIndex !== null && it.photoIndex !== undefined && Array.isArray(it.box2d) ? `<button type="button" class="hi-pin-link" data-action="open-bbox" data-photo-index="${it.photoIndex}" data-item-id="${esc(it.id)}">Photo #${it.photoIndex + 1}</button>` : ''}
                    </div>
                  </div>
                  <div class="tabular-nums" style="text-align:right">
                    <strong style="color:var(--bli-navy);font-size:1.05rem">${money(itemLine(it))}</strong>
                    ${(Number(it.quantity) || 1) > 1 ? `<div class="hi-item-meta">${money(it.estimatedValue)} ea</div>` : ''}
                  </div>
                </div>
                ${it.notes ? `<div class="hi-item-meta" style="margin-top:0.45rem">${esc(it.notes)}</div>` : ''}
                ${it.valuationRationale ? `<div class="hi-item-rationale">${esc(it.valuationRationale)}</div>` : ''}
                <div class="hi-item-card-bottom">
                  <span style="font-size:0.86rem;color:var(--bli-muted);font-weight:600">Qty: ${Math.max(1, Number(it.quantity) || 1)}</span>
                  <div style="display:flex;gap:0.45rem">
                    <button type="button" class="hi-icon-btn" data-action="edit-item" data-group-id="${esc(group.id)}" data-item-id="${esc(it.id)}" data-is-collection="${isCollection}" aria-label="Edit item: ${esc(it.name)}">${ICONS.edit}</button>
                    <button type="button" class="hi-icon-btn hi-icon-btn--danger" data-action="delete-item" data-group-id="${esc(group.id)}" data-item-id="${esc(it.id)}" data-is-collection="${isCollection}" aria-label="Delete item: ${esc(it.name)}">${ICONS.trash}</button>
                  </div>
                </div>
              </div>`;
          }).join('')}
        </div>
      `}

      <div class="hi-footer-bar">
        <button type="button" class="hi-btn hi-btn--secondary" data-action="back-to-rooms">${ICONS.back} Back to All Rooms</button>
        <button type="button" class="hi-btn hi-btn--success hi-btn--lg" data-action="go-step" data-step="3">Generate Coverage Report</button>
      </div>
    </div>`;
}

function renderRoomWorkspace(room) {
  return `
    <section class="hi-card">
      <div class="hi-room-banner">
        <div>
          <h2>${esc(room.name)}</h2>
          <p>${itemCountLabel((room.inventory || []).length)} • ${photoCountLabel((room.photoIds || []).length)}</p>
        </div>
        <div class="hi-room-banner-actions">
          <button type="button" class="hi-btn hi-btn--secondary hi-btn--sm" data-action="back-to-rooms">${ICONS.back} Rooms</button>
          <button type="button" class="hi-btn hi-btn--banner-delete" data-action="delete-room" data-room-id="${esc(room.id)}">${ICONS.trash} Delete Room</button>
        </div>
      </div>

      <div class="hi-callout hi-callout--gold" style="margin-top:0">
        ${ICONS.bulb}
        <div><strong>Photo Tip:</strong> ${esc(getRoomTip(room.name))}</div>
      </div>

      ${renderCapturePanel(room)}
      ${renderItemList(room, false)}
    </section>`;
}

function renderCollectionWorkspace(col) {
  return `
    <section class="hi-card">
      <div class="hi-room-banner">
        <div>
          <h2>${esc(col.name)}</h2>
          <p>Specialty Collection • ${itemCountLabel((col.inventory || []).length)}</p>
        </div>
        <div class="hi-room-banner-actions">
          <button type="button" class="hi-btn hi-btn--secondary hi-btn--sm" data-action="back-to-rooms">${ICONS.back} Back</button>
          <button type="button" class="hi-btn hi-btn--banner-delete" data-action="delete-collection" data-collection-id="${esc(col.id)}">${ICONS.trash} Delete Collection</button>
        </div>
      </div>
      ${renderItemList(col, true)}
    </section>`;
}

function renderReport() {
  const sum = computeSummary(state);
  const dateText = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const gap = sum.currentCoverageC > 0 ? sum.suggestedLimit - sum.currentCoverageC : 0;
  const pct = sum.currentCoverageC > 0
    ? Math.min(100, Math.round((sum.suggestedLimit / Math.max(sum.currentCoverageC, sum.suggestedLimit, 1)) * 100))
    : 0;
  const fillPct = sum.currentCoverageC > 0
    ? Math.min(100, Math.round((sum.currentCoverageC / Math.max(sum.suggestedLimit, 1)) * 100))
    : 0;

  return `
    <section class="hi-card">
      <div class="hi-report-head">
        <div>
          <h2 style="margin:0;color:var(--bli-navy-dark);font-size:clamp(1.5rem,2.6vw,2rem)">Coverage Report</h2>
          <p style="margin:0.25rem 0 0;color:var(--bli-muted)">Brand-new Replacement Cost Value (RCV) planning summary.</p>
        </div>
        <div class="hi-report-actions">
          <button type="button" class="hi-btn hi-btn--secondary" data-action="open-send-modal">${ICONS.mail} Send to Agency</button>
          <button type="button" class="hi-btn hi-btn--primary" data-action="toggle-export-menu" aria-expanded="${dropdownOpen}">
            ${ICONS.download} Export / Save
          </button>
          ${dropdownOpen ? `
            <div class="hi-dropdown-menu" role="menu">
              <button type="button" class="hi-dropdown-item" data-action="download-pdf-detailed">
                <strong>Download Detailed Photo PDF</strong>
                <span>All photos with numbered pins + RCV rationale</span>
              </button>
              <button type="button" class="hi-dropdown-item" data-action="download-pdf-summary">
                <strong>Download Summary PDF</strong>
                <span>Condensed overview + NC HO-3 sub-limits</span>
              </button>
              <button type="button" class="hi-dropdown-item" data-action="download-csv">
                <strong>Export to Excel (CSV)</strong>
                <span>All items, brands, models, serials &amp; RCV</span>
              </button>
              <button type="button" class="hi-dropdown-item" data-action="export-backup">
                <strong>Save Portable Backup (.json)</strong>
                <span>Includes photos — reload anytime next year</span>
              </button>
            </div>` : ''}
        </div>
      </div>

      <div class="hi-report-meta">
        <span><strong>Prepared by:</strong> Bill Layne Insurance</span>
        <span><strong>Date:</strong> ${esc(dateText)}</span>
        <span><strong>Client:</strong> ${esc(state.customerInfo.name || 'Not Provided')}</span>
        <span><strong>Property:</strong> ${esc(state.customerInfo.address || 'Not Provided')}</span>
      </div>

      <div class="hi-summary-hero">
        <div class="hi-summary-hero-label">Estimated Contents Starting Point (Coverage C)</div>
        <div class="hi-summary-hero-total tabular-nums">${moneyShort(sum.suggestedLimit)}</div>
        <div class="hi-summary-hero-breakdown">
          <div class="hi-sum-line"><span>Itemized Inventory (RCV)</span><span class="tabular-nums"><strong>${money(sum.itemizedTotal)}</strong></span></div>
          <div class="hi-sum-line hi-sum-line--gold"><span>+ 20% Buffer (Unlisted Everyday Essentials)</span><span class="tabular-nums">${money(sum.bufferAmount)}</span></div>
        </div>
      </div>

      ${sum.currentCoverageC > 0 ? `
        <div class="hi-gap-card" data-status="${gap > 0 ? 'gap' : 'ok'}">
          <div class="hi-gap-head">
            <strong style="font-size:1.05rem;color:${gap > 0 ? 'var(--bli-danger)' : 'var(--bli-success-dark)'}">
              ${gap > 0 ? `Estimated Coverage C Shortfall: ${moneyShort(gap)}` : 'Your Current Coverage C Looks Solid'}
            </strong>
            <span class="hi-badge ${gap > 0 ? 'hi-badge--red' : 'hi-badge--green'}">${gap > 0 ? 'Review Recommended' : 'Meets Estimate'}</span>
          </div>
          <div class="hi-gap-track" aria-hidden="true">
            <div class="hi-gap-fill" style="width:${Math.max(8, gap > 0 ? fillPct : 100)}%"></div>
          </div>
          <div class="hi-gap-legend tabular-nums">
            <span>Current Cov. C: <strong>${moneyShort(sum.currentCoverageC)}</strong></span>
            <span>Suggested Cov. C: <strong>${moneyShort(sum.suggestedLimit)}</strong></span>
          </div>
          ${pct ? `<span class="sr-only">${pct}% estimate ratio</span>` : ''}
        </div>` : `
        <div class="hi-callout hi-callout--blue">
          ${ICONS.bulb}
          <div>Want a Coverage C gap check? <button type="button" data-action="go-step" data-step="1" style="border:0;background:transparent;color:var(--bli-blue);font-weight:700;text-decoration:underline;padding:0">Add your current Coverage C or Dwelling limit</button> to compare automatically.</div>
        </div>`}

      ${sum.subLimits.length > 0 ? `
        <div class="hi-sublimit-card">
          <h3>${ICONS.alert.replace('<svg ', '<svg width="18" height="18" style="vertical-align:-3px;margin-right:4px" ')} NC HO-3 Special Sub-Limits Flagged</h3>
          <p>Standard North Carolina homeowners policies cap payouts on certain categories regardless of your total Coverage C limit. Consider scheduling these items separately with Bill Layne Insurance.</p>
          <div class="hi-sublimit-list">
            ${sum.subLimits.map(s => `
              <div class="hi-sublimit-row">
                <div><strong>${esc(s.label)}</strong> <span style="color:var(--bli-muted)">(${itemCountLabel(s.count)} • ${esc(s.capLabel)})</span></div>
                <div class="tabular-nums" style="font-weight:800;color:${s.overage > 0 ? 'var(--bli-danger)' : 'var(--bli-ink)'}">
                  ${money(s.totalValue)} ${s.overage > 0 ? `<span class="hi-badge hi-badge--red">Over by ${moneyShort(s.overage)}</span>` : ''}
                </div>
              </div>`).join('')}
          </div>
        </div>` : ''}

      <div class="hi-subcard hi-subcard--white">
        <h3 style="margin:0;font-size:1.1rem;color:var(--bli-navy-dark)">Room-by-Room Breakdown</h3>
        <div class="hi-breakdown-list">
          ${state.rooms.map(r => `
            <button type="button" class="hi-breakdown-row" data-action="open-room-by-id" data-room-id="${esc(r.id)}">
              <div><strong>${esc(r.name)}</strong> <span style="font-size:0.84rem;color:var(--bli-subtle);margin-left:0.4rem">${itemCountLabel((r.inventory || []).length)}</span></div>
              <strong class="tabular-nums" style="color:var(--bli-navy)">${money(groupTotal(r))}</strong>
            </button>`).join('')}
          ${state.collections.map(c => `
            <button type="button" class="hi-breakdown-row hi-breakdown-row--collection" data-action="open-collection-by-id" data-collection-id="${esc(c.id)}">
              <div><strong>${esc(c.name)}</strong> <span style="font-size:0.84rem;color:var(--bli-gold-deep);margin-left:0.4rem">Collection • ${itemCountLabel((c.inventory || []).length)}</span></div>
              <strong class="tabular-nums" style="color:#78350f">${money(groupTotal(c))}</strong>
            </button>`).join('')}
        </div>
      </div>

      <div class="hi-callout hi-callout--blue">
        ${ICONS.lock}
        <div><strong>Planning Estimate Only:</strong> AI values are estimates based on brand-new US retail replacement pricing (RCV). Save your PDF + backup file somewhere safe outside your home (iCloud, Google Drive, or email it to our office).</div>
      </div>

      <div class="hi-footer-bar">
        <button type="button" class="hi-btn hi-btn--secondary" data-action="go-step" data-step="2">${ICONS.back} Go Back &amp; Add Items</button>
        <button type="button" class="hi-btn hi-btn--primary" data-action="download-pdf-detailed">${ICONS.download} Download Detailed PDF</button>
      </div>
    </section>`;
}

function renderModal() {
  let host = document.getElementById('hi-modal-host');
  if (!modal) {
    if (host) host.remove();
    return;
  }
  if (!host) {
    host = document.createElement('div');
    host.id = 'hi-modal-host';
    document.body.appendChild(host);
  }

  if (modal.type === 'custom') {
    host.innerHTML = `
      <div class="hi-modal-backdrop" data-action="close-modal-bg">
        <div class="hi-modal" role="dialog" aria-modal="true" aria-labelledby="hi-custom-title">
          <div class="hi-modal-head">
            <h3 id="hi-custom-title">Add Custom ${esc(modal.kind)}</h3>
            <button type="button" class="hi-icon-btn" data-action="close-modal" aria-label="Close dialog">${ICONS.close}</button>
          </div>
          <form id="hi-custom-form">
            <label class="hi-label" for="hi-custom-name">${esc(modal.kind)} Name</label>
            <input id="hi-custom-name" class="hi-input" type="text" placeholder="e.g., ${modal.kind === 'Room' ? 'Detached Workshop' : 'Vintage Watches'}" style="margin-top:0.4rem" required autofocus>
            <div class="hi-edit-actions" style="justify-content:flex-end">
              <button type="button" class="hi-btn hi-btn--ghost" data-action="close-modal">Cancel</button>
              <button type="submit" class="hi-btn hi-btn--primary">Add ${esc(modal.kind)}</button>
            </div>
          </form>
        </div>
      </div>`;
    setTimeout(() => document.getElementById('hi-custom-name')?.focus(), 20);
  } else if (modal.type === 'bbox') {
    const room = activeRoom();
    const pid = room?.photoIds?.[modal.photoIndex];
    const url = pid ? (photoUrls.get(pid) || '') : '';
    const pins = (room?.inventory || [])
      .map((it, idx) => ({ it, num: idx + 1 }))
      .filter(p => p.it.photoIndex === modal.photoIndex && Array.isArray(p.it.box2d));

    host.innerHTML = `
      <div class="hi-modal-backdrop" data-action="close-modal-bg">
        <div class="hi-modal hi-modal--wide" role="dialog" aria-modal="true" aria-labelledby="hi-bbox-title">
          <div class="hi-modal-head">
            <h3 id="hi-bbox-title">${esc(room?.name || 'Room')} — Photo #${modal.photoIndex + 1}</h3>
            <button type="button" class="hi-icon-btn" data-action="close-modal" aria-label="Close photo viewer">${ICONS.close}</button>
          </div>
          <div class="hi-bbox-stage">
            <div class="hi-bbox-layer">
              <img src="${esc(url)}" alt="Room photo ${modal.photoIndex + 1}">
              ${pins.map(({ it, num }) => {
                const [ymin, xmin, ymax, xmax] = it.box2d;
                return `<button type="button" class="hi-bbox" data-selected="${modal.focusItemId === it.id ? 'true' : 'false'}" data-action="bbox-pick-item" data-item-id="${esc(it.id)}"
                  style="top:${ymin / 10}%;left:${xmin / 10}%;width:${(xmax - xmin) / 10}%;height:${(ymax - ymin) / 10}%"
                  aria-label="Highlight item ${num}: ${esc(it.name)}">
                  <span class="hi-bbox-tag">#${num} ${esc(it.name)}</span>
                </button>`;
              }).join('')}
            </div>
          </div>
          <p class="hi-hint" style="margin:0.65rem 0 0">${pins.length > 0 ? 'Tap any boxed item to jump right to it in your inventory list.' : 'No bounding-box pins on this photo yet. Run AI photo analysis with Gemini 2.5 Flash to auto-tag items.'}</p>
        </div>
      </div>`;
  } else if (modal.type === 'send') {
    const sum = computeSummary(state);
    host.innerHTML = `
      <div class="hi-modal-backdrop" data-action="close-modal-bg">
        <div class="hi-modal" role="dialog" aria-modal="true" aria-labelledby="hi-send-title">
          <div class="hi-modal-head">
            <h3 id="hi-send-title">Send to Bill Layne Insurance</h3>
            <button type="button" class="hi-icon-btn" data-action="close-modal" aria-label="Close dialog">${ICONS.close}</button>
          </div>
          <p style="margin:0 0 1rem;color:var(--bli-muted);font-size:0.94rem;line-height:1.45">We'll securely attach your Summary PDF (suggested Coverage C: <strong>${moneyShort(sum.suggestedLimit)}</strong>) for a free policy checkup — no obligation.</p>
          <form id="hi-send-form" class="hi-form-grid" style="grid-template-columns:1fr">
            <div class="hi-field">
              <label class="hi-label" for="send-name">Your Name</label>
              <input id="send-name" class="hi-input" type="text" required value="${esc(state.customerInfo.name)}">
            </div>
            <div class="hi-field">
              <label class="hi-label" for="send-phone">Phone Number</label>
              <input id="send-phone" class="hi-input" type="tel" placeholder="(336) 555-0199">
            </div>
            <div class="hi-field">
              <label class="hi-label" for="send-email">Email Address</label>
              <input id="send-email" class="hi-input" type="email" placeholder="you@example.com">
            </div>
            <div class="hi-field">
              <label class="hi-label" for="send-notes">Notes / Questions <span>(optional)</span></label>
              <textarea id="send-notes" class="hi-textarea" rows="2" placeholder="Current carrier, renewal date, or jewelry/firearms to review..."></textarea>
            </div>
            <div class="hi-edit-actions" style="justify-content:flex-end">
              <button type="button" class="hi-btn hi-btn--ghost" data-action="close-modal">Cancel</button>
              <button type="submit" class="hi-btn hi-btn--primary">${ICONS.mail} Send Summary PDF</button>
            </div>
          </form>
        </div>
      </div>`;
  } else if (modal.type === 'sent') {
    host.innerHTML = `
      <div class="hi-modal-backdrop" data-action="close-modal-bg">
        <div class="hi-modal" role="dialog" aria-modal="true" aria-labelledby="hi-sent-title">
          <div class="hi-modal-head">
            <h3 id="hi-sent-title">Sent to Bill Layne Insurance!</h3>
            <button type="button" class="hi-icon-btn" data-action="close-modal" aria-label="Close dialog">${ICONS.close}</button>
          </div>
          <div class="hi-callout hi-callout--green" style="margin-top:0">
            ${ICONS.check}
            <div>Reference <strong>${esc(modal.ref)}</strong> has been delivered${modal.attached ? ' with your PDF attached' : ''}. Our team in Elkin, NC will reach out shortly.</div>
          </div>
          <div class="hi-edit-actions" style="justify-content:flex-end">
            <button type="button" class="hi-btn hi-btn--primary" data-action="close-modal">Done</button>
          </div>
        </div>
      </div>`;
  }
}

async function hydrateThumbnails() {
  const imgs = root.querySelectorAll('img[data-photo-id]');
  for (const img of imgs) {
    const pid = img.getAttribute('data-photo-id');
    const url = await ensurePhotoUrl(pid);
    if (url && img.isConnected) img.src = url;
  }
}

function bindDropzone() {
  const dz = document.getElementById('hi-dropzone');
  if (!dz) return;
  dz.addEventListener('dragover', e => { e.preventDefault(); dz.setAttribute('data-drag', 'true'); });
  dz.addEventListener('dragleave', () => dz.setAttribute('data-drag', 'false'));
  dz.addEventListener('drop', e => {
    e.preventDefault();
    dz.setAttribute('data-drag', 'false');
    if (e.dataTransfer?.files?.length) handleAddPhotos(e.dataTransfer.files);
  });
}

function render() {
  if (!state || !root) return;
  let mainHtml = '';
  if (step === 1) {
    mainHtml = renderStep1();
  } else if (step === 2) {
    const r = activeRoom();
    const c = activeCollection();
    if (r) mainHtml = renderRoomWorkspace(r);
    else if (c) mainHtml = renderCollectionWorkspace(c);
    else mainHtml = renderRoomSelection();
  } else {
    mainHtml = renderReport();
  }

  root.innerHTML = `<div class="hi-container">${renderStepper()}${renderCapBar()}${mainHtml}</div>`;
  bindDropzone();
  hydrateThumbnails();
  renderModal();
}

/* ---------- Actions ---------- */

async function handleAddPhotos(fileList) {
  const room = activeRoom();
  if (!room || !fileList?.length) return;
  setBusy('Saving photos to your private device vault...');
  let added = 0;
  for (const file of Array.from(fileList)) {
    try {
      const processed = await processImageFile(file);
      const pid = uid();
      await putMediaBlob(pid, processed);
      room.photoIds.push(pid);
      added += 1;
    } catch (err) {
      showToast(err.message || 'Could not process photo.', 'error');
    }
  }
  await persist();
  setBusy(null);
  if (added > 0) showToast(`Added ${photoCountLabel(added)} to ${room.name}.`, 'success');
  render();
}

async function handleAnalyzePhotos() {
  const room = activeRoom();
  if (!room || !room.photoIds.length) return;
  const ids = room.photoIds.slice(0, 8);
  setBusy(`Analyzing ${photoCountLabel(ids.length)} in ${room.name}...`);
  try {
    const images = [];
    for (const pid of ids) {
      const blob = await getMediaBlob(pid);
      if (blob) images.push(await blobToDataUrl(blob));
    }
    const res = await analyzeRoomMedia({
      mode: 'photos',
      roomName: room.name,
      images,
      existingItems: room.inventory || []
    });
    room.inventory = res.items || room.inventory;
    room.status = 'done';
    room.lastMergeSummary = `AI complete: added ${res.addedCount || 0} new, updated ${res.updatedCount || 0}, preserved ${res.preservedCount || 0} existing items.`;
    await persist();
    showToast(`Updated ${room.name} (${res.addedCount || 0} new items).`, 'success');
  } catch (err) {
    room.status = 'error';
    showToast(err.message || 'Could not analyze photos right now.', 'error');
  } finally {
    setBusy(null);
    render();
  }
}

async function handleAnalyzeVideo() {
  const room = activeRoom();
  if (!room || !pendingVideoFile) return;
  try {
    if (capInfo.capabilities.video && pendingVideoFile.size <= 15 * 1024 * 1024) {
      setBusy('Watching & listening to your room walkthrough...');
      const dataUrl = await blobToDataUrl(pendingVideoFile);
      const res = await analyzeRoomMedia({
        mode: 'video',
        roomName: room.name,
        media: { mimeType: pendingVideoFile.type || 'video/mp4', data: dataUrl },
        existingItems: room.inventory || []
      });
      room.inventory = res.items || room.inventory;
      room.lastMergeSummary = `Video analyzed: added ${res.addedCount || 0} new, updated ${res.updatedCount || 0}, preserved ${res.preservedCount || 0} items.`;
      showToast('Video walkthrough itemized!', 'success');
    } else {
      setBusy('Extracting key frames from your video walkthrough...');
      const frames = await extractVideoKeyframes(pendingVideoFile, 5);
      const images = [];
      for (const blob of frames) {
        const pid = uid();
        await putMediaBlob(pid, blob);
        room.photoIds.push(pid);
        images.push(await blobToDataUrl(blob));
      }
      setBusy(`Analyzing ${frames.length} video snapshots in ${room.name}...`);
      const res = await analyzeRoomMedia({
        mode: 'photos',
        roomName: room.name,
        images,
        existingItems: room.inventory || []
      });
      room.inventory = res.items || room.inventory;
      room.lastMergeSummary = `Video keyframe scan: added ${res.addedCount || 0} new items and saved ${frames.length} snapshots.`;
      showToast('Video frames analyzed & saved!', 'success');
    }
    pendingVideoFile = null;
    if (pendingVideoUrl) { URL.revokeObjectURL(pendingVideoUrl); pendingVideoUrl = ''; }
    await persist();
  } catch (err) {
    showToast(err.message || 'Could not analyze video walkthrough.', 'error');
  } finally {
    setBusy(null);
    render();
  }
}

async function handleAnalyzeReceipt(file) {
  const room = activeRoom();
  if (!room || !file) return;
  setBusy('Reading receipt / serial tag details...');
  try {
    const processed = await processImageFile(file);
    const dataUrl = await blobToDataUrl(processed);
    const res = await analyzeRoomMedia({
      mode: 'receipt',
      roomName: room.name,
      image: dataUrl,
      existingItems: room.inventory || []
    });
    const pid = uid();
    await putMediaBlob(pid, processed);
    room.photoIds.push(pid);
    room.inventory = res.items || room.inventory;
    room.lastMergeSummary = `Receipt/tag read: added ${res.addedCount || 0} new, enriched ${res.updatedCount || 0} existing items.`;
    await persist();
    showToast('Receipt/tag added to your inventory!', 'success');
  } catch (err) {
    showToast(err.message || 'Receipt OCR unavailable right now.', 'error');
  } finally {
    setBusy(null);
    render();
  }
}

async function handleAnalyzeVoice() {
  const room = activeRoom();
  if (!room) return;
  if (!voiceTranscript.trim() && !recordedAudioBlob) {
    showToast('Speak or type a few items first.', 'error');
    return;
  }
  setBusy('Converting your voice note into itemized entries...');
  try {
    const payload = {
      mode: 'voice',
      roomName: room.name,
      existingItems: room.inventory || []
    };
    if (recordedAudioBlob && capInfo.capabilities.voice && capInfo.mode === 'gemini') {
      payload.media = { mimeType: recordedAudioBlob.type || 'audio/webm', data: await blobToDataUrl(recordedAudioBlob) };
    } else {
      payload.transcript = voiceTranscript.trim();
    }
    const res = await analyzeRoomMedia(payload);
    room.inventory = res.items || room.inventory;
    room.lastMergeSummary = res.notice
      ? `Added ${res.addedCount || 0} items from voice note. ${res.notice}`
      : `Voice note merged: added ${res.addedCount || 0} new, updated ${res.updatedCount || 0} existing items.`;
    voiceTranscript = '';
    recordedAudioBlob = null;
    await persist();
    showToast('Voice items added!', 'success');
  } catch (err) {
    showToast(err.message || 'Could not parse voice note.', 'error');
  } finally {
    setBusy(null);
    render();
  }
}

function toggleSpeech() {
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Rec) return;
  if (isRecordingVoice && speechRec) {
    speechRec.stop();
    isRecordingVoice = false;
    render();
    return;
  }
  speechRec = new Rec();
  speechRec.lang = 'en-US';
  speechRec.continuous = true;
  speechRec.interimResults = false;
  speechRec.onresult = e => {
    for (let i = e.resultIndex; i < e.results.length; i++) {
      if (e.results[i].isFinal) {
        voiceTranscript = [voiceTranscript.trim(), e.results[i][0].transcript.trim()].filter(Boolean).join(', ');
      }
    }
    const el = document.getElementById('hi-voice-text');
    if (el) el.value = voiceTranscript;
  };
  speechRec.onend = () => { isRecordingVoice = false; render(); };
  speechRec.onerror = () => { isRecordingVoice = false; showToast('Microphone permission denied or unavailable.', 'error'); render(); };
  isRecordingVoice = true;
  speechRec.start();
  render();
}

async function toggleAudioRecord() {
  if (mediaRecorder && mediaRecorder.state === 'recording') {
    mediaRecorder.stop();
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    recordedAudioChunks = [];
    mediaRecorder = new MediaRecorder(stream);
    mediaRecorder.ondataavailable = e => { if (e.data.size) recordedAudioChunks.push(e.data); };
    mediaRecorder.onstop = () => {
      recordedAudioBlob = new Blob(recordedAudioChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
      stream.getTracks().forEach(t => t.stop());
      showToast('Audio clip recorded! Tap Convert Voice Note Into Items.', 'success');
      render();
    };
    mediaRecorder.start();
    render();
  } catch {
    showToast('Could not access microphone.', 'error');
  }
}

/* ---------- Event Delegation ---------- */

document.addEventListener('click', async e => {
  const btn = e.target.closest('[data-action]');
  if (!btn) {
    if (dropdownOpen && !e.target.closest('.hi-report-actions')) {
      dropdownOpen = false;
      render();
    }
    return;
  }
  const act = btn.getAttribute('data-action');

  if (act === 'close-modal' || (act === 'close-modal-bg' && e.target === btn)) {
    modal = null;
    renderModal();
    return;
  }

  if (act === 'go-step') {
    const next = Number(btn.getAttribute('data-step'));
    if (next >= 1 && next <= 3) {
      step = next;
      if (next !== 2) { activeRoomId = null; activeCollectionId = null; }
      editingItemId = null;
      editDraft = null;
      dropdownOpen = false;
      render();
      scrollAppTop();
    }
    return;
  }

  if (act === 'start-inventory') {
    step = 2;
    await persist();
    render();
    scrollAppTop();
    return;
  }

  if (act === 'lookup-property') {
    const addr = String(state.customerInfo.address || '').trim();
    if (addr.length < 8) {
      propertyError = 'Enter a full NC street address first.';
      render();
      return;
    }
    propertyBusy = true;
    propertyError = '';
    propertyMatches = [];
    render();
    try {
      propertyMatches = await lookupNcProperty(addr);
      if (!propertyMatches.length) propertyError = 'No matching NC county tax record found.';
    } catch (err) {
      propertyError = err.message;
    } finally {
      propertyBusy = false;
      render();
    }
    return;
  }

  if (act === 'pick-property') {
    const m = propertyMatches[Number(btn.getAttribute('data-index'))];
    if (m) {
      state.customerInfo.address = m.address;
      state.customerInfo.propertyMeta = { county: m.county, heatedArea: m.heatedArea, yearBuilt: m.yearBuilt };
      propertyMatches = [];
      await persist();
      showToast('Property details matched!', 'success');
      render();
    }
    return;
  }

  if (act === 'set-room-tab') {
    roomTab = btn.getAttribute('data-tab');
    render();
    return;
  }

  if (act === 'open-room') {
    const name = btn.getAttribute('data-name');
    let r = state.rooms.find(x => x.name === name);
    if (!r) {
      r = { id: uid(), name, photoIds: [], inventory: [], status: 'idle', lastMergeSummary: null };
      state.rooms.push(r);
      await persist();
    }
    activeCollectionId = null;
    activeRoomId = r.id;
    captureMode = 'photos';
    editingItemId = null;
    editDraft = null;
    render();
    scrollAppTop();
    return;
  }

  if (act === 'open-room-by-id') {
    activeCollectionId = null;
    activeRoomId = btn.getAttribute('data-room-id');
    step = 2;
    render();
    scrollAppTop();
    return;
  }

  if (act === 'open-collection') {
    const name = btn.getAttribute('data-name');
    let c = state.collections.find(x => x.name === name);
    if (!c) {
      c = { id: uid(), name, inventory: [] };
      state.collections.push(c);
      await persist();
    }
    activeRoomId = null;
    activeCollectionId = c.id;
    editingItemId = null;
    editDraft = null;
    render();
    scrollAppTop();
    return;
  }

  if (act === 'open-collection-by-id') {
    activeRoomId = null;
    activeCollectionId = btn.getAttribute('data-collection-id');
    step = 2;
    render();
    scrollAppTop();
    return;
  }

  if (act === 'open-custom-modal') {
    modal = { type: 'custom', kind: btn.getAttribute('data-kind') };
    renderModal();
    return;
  }

  if (act === 'back-to-rooms') {
    activeRoomId = null;
    activeCollectionId = null;
    editingItemId = null;
    editDraft = null;
    highlightItemId = null;
    render();
    scrollAppTop();
    return;
  }

  if (act === 'delete-room') {
    const id = btn.getAttribute('data-room-id');
    const r = state.rooms.find(x => x.id === id);
    if (r && confirm(`Delete "${r.name}" and all its photos and items?`)) {
      for (const pid of r.photoIds || []) await deleteMediaBlob(pid);
      state.rooms = state.rooms.filter(x => x.id !== id);
      activeRoomId = null;
      await persist();
      render();
    }
    return;
  }

  if (act === 'delete-collection') {
    const id = btn.getAttribute('data-collection-id');
    const c = state.collections.find(x => x.id === id);
    if (c && confirm(`Delete collection "${c.name}" and all its items?`)) {
      state.collections = state.collections.filter(x => x.id !== id);
      activeCollectionId = null;
      await persist();
      render();
    }
    return;
  }

  if (act === 'set-capture-mode') {
    captureMode = btn.getAttribute('data-mode');
    render();
    return;
  }

  if (act === 'remove-photo') {
    const room = activeRoom();
    const idx = Number(btn.getAttribute('data-photo-index'));
    if (room && room.photoIds[idx]) {
      const pid = room.photoIds.splice(idx, 1)[0];
      await deleteMediaBlob(pid);
      photoUrls.delete(pid);
      await persist();
      render();
    }
    return;
  }

  if (act === 'open-bbox') {
    const idx = Number(btn.getAttribute('data-photo-index'));
    const focusItemId = btn.getAttribute('data-item-id') || null;
    const room = activeRoom();
    if (room?.photoIds?.[idx]) {
      await ensurePhotoUrl(room.photoIds[idx]);
      modal = { type: 'bbox', photoIndex: idx, focusItemId };
      renderModal();
    }
    return;
  }

  if (act === 'bbox-pick-item') {
    highlightItemId = btn.getAttribute('data-item-id');
    modal = null;
    render();
    const row = root.querySelector(`[data-item-id="${CSS.escape(highlightItemId)}"]`);
    row?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }

  if (act === 'analyze-photos') { handleAnalyzePhotos(); return; }
  if (act === 'analyze-video') { handleAnalyzeVideo(); return; }
  if (act === 'analyze-voice') { handleAnalyzeVoice(); return; }
  if (act === 'toggle-speech') { toggleSpeech(); return; }
  if (act === 'toggle-audio-record') { toggleAudioRecord(); return; }

  if (act === 'add-item') {
    const gid = btn.getAttribute('data-group-id');
    const isCol = btn.getAttribute('data-is-collection') === 'true';
    const g = (isCol ? state.collections : state.rooms).find(x => x.id === gid);
    if (!g) return;
    const it = {
      id: uid(),
      name: '',
      brand: '',
      model: '',
      serialNumber: '',
      purchaseYear: '',
      condition: 'Good',
      quantity: 1,
      estimatedValue: 0,
      subLimitCategory: isCol ? 'fine_art_collectibles' : 'none',
      isSpecialty: isCol,
      notes: '',
      valuationRationale: 'Manually added item.',
      retailSource: '',
      photoIndex: null,
      box2d: null,
      source: 'manual',
      manualEdited: true
    };
    g.inventory.push(it);
    editingItemId = it.id;
    editDraft = { ...it };
    await persist();
    render();
    setTimeout(() => document.getElementById('ed-name')?.focus(), 20);
    return;
  }

  if (act === 'edit-item') {
    const gid = btn.getAttribute('data-group-id');
    const iid = btn.getAttribute('data-item-id');
    const isCol = btn.getAttribute('data-is-collection') === 'true';
    const g = (isCol ? state.collections : state.rooms).find(x => x.id === gid);
    const it = g?.inventory?.find(x => x.id === iid);
    if (!it) return;
    editingItemId = it.id;
    editDraft = { ...it };
    render();
    setTimeout(() => document.getElementById('ed-name')?.focus(), 20);
    return;
  }

  if (act === 'cancel-edit') {
    const r = activeRoom() || activeCollection();
    if (r && editingItemId) {
      const it = r.inventory.find(x => x.id === editingItemId);
      if (it && !it.name && it.estimatedValue === 0) {
        r.inventory = r.inventory.filter(x => x.id !== editingItemId);
        await persist();
      }
    }
    editingItemId = null;
    editDraft = null;
    render();
    return;
  }

  if (act === 'save-edit') {
    const gid = btn.getAttribute('data-group-id');
    const isCol = btn.getAttribute('data-is-collection') === 'true';
    const g = (isCol ? state.collections : state.rooms).find(x => x.id === gid);
    if (!g || !editDraft) return;
    const autoSub = editDraft.subLimitCategory && editDraft.subLimitCategory !== 'none'
      ? editDraft.subLimitCategory
      : classifySubLimit(editDraft);
    const updated = {
      ...editDraft,
      name: String(editDraft.name || 'Unnamed Item').trim(),
      quantity: Math.max(1, Math.round(Number(editDraft.quantity) || 1)),
      estimatedValue: Math.max(0, Math.round((Number(editDraft.estimatedValue) || 0) * 100) / 100),
      subLimitCategory: autoSub,
      isSpecialty: autoSub !== 'none',
      manualEdited: true
    };
    g.inventory = g.inventory.map(x => x.id === updated.id ? updated : x);
    editingItemId = null;
    editDraft = null;
    await persist();
    showToast('Item saved.', 'success');
    render();
    return;
  }

  if (act === 'verify-price') {
    if (!editDraft?.name?.trim()) {
      showToast('Enter an item name before checking retail price.', 'error');
      return;
    }
    setBusy('Checking current brand-new US retail price...');
    try {
      const res = await reevaluateItem(editDraft);
      editDraft.estimatedValue = res.estimatedValue;
      editDraft.valuationRationale = res.valuationRationale;
      editDraft.retailSource = res.retailSource || '';
      if (res.subLimitCategory && res.subLimitCategory !== 'none' && editDraft.subLimitCategory === 'none') {
        editDraft.subLimitCategory = res.subLimitCategory;
        editDraft.isSpecialty = true;
      }
      showToast(res.grounded ? 'Price verified with live retail search!' : 'RCV estimate updated!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(null);
      render();
    }
    return;
  }

  if (act === 'delete-item') {
    const gid = btn.getAttribute('data-group-id');
    const iid = btn.getAttribute('data-item-id');
    const isCol = btn.getAttribute('data-is-collection') === 'true';
    const g = (isCol ? state.collections : state.rooms).find(x => x.id === gid);
    if (!g) return;
    if (confirm('Delete this item?')) {
      g.inventory = g.inventory.filter(x => x.id !== iid);
      if (editingItemId === iid) { editingItemId = null; editDraft = null; }
      await persist();
      render();
    }
    return;
  }

  if (act === 'toggle-export-menu') {
    dropdownOpen = !dropdownOpen;
    render();
    return;
  }

  if (act === 'download-pdf-detailed' || act === 'download-pdf-summary') {
    dropdownOpen = false;
    setBusy('Building your Bill Layne Insurance PDF...');
    try {
      await downloadPdfReport(state, { detailed: act === 'download-pdf-detailed' });
      showToast('PDF downloaded!', 'success');
    } catch (err) {
      showToast(err.message || 'Could not generate PDF.', 'error');
    } finally {
      setBusy(null);
      render();
    }
    return;
  }

  if (act === 'download-csv') {
    dropdownOpen = false;
    downloadCsv(state);
    showToast('Excel CSV downloaded!', 'success');
    render();
    return;
  }

  if (act === 'export-backup') {
    dropdownOpen = false;
    setBusy('Packaging your inventory + photos backup...');
    try {
      await exportVaultJson(state);
      showToast('Backup saved!', 'success');
    } catch (err) {
      showToast('Could not export backup.', 'error');
    } finally {
      setBusy(null);
      render();
    }
    return;
  }

  if (act === 'open-send-modal') {
    dropdownOpen = false;
    modal = { type: 'send' };
    renderModal();
  }
});

document.addEventListener('change', async e => {
  const el = e.target;
  const act = el.getAttribute('data-action');
  if (act === 'add-photos') {
    await handleAddPhotos(el.files);
    el.value = '';
  } else if (act === 'pick-video' && el.files?.[0]) {
    if (pendingVideoUrl) URL.revokeObjectURL(pendingVideoUrl);
    pendingVideoFile = el.files[0];
    pendingVideoUrl = URL.createObjectURL(pendingVideoFile);
    render();
  } else if (act === 'analyze-receipt' && el.files?.[0]) {
    await handleAnalyzeReceipt(el.files[0]);
    el.value = '';
  } else if (act === 'import-backup' && el.files?.[0]) {
    setBusy('Restoring your saved backup...');
    try {
      state = await importVaultJson(el.files[0]);
      photoUrls.forEach(u => URL.revokeObjectURL(u));
      photoUrls.clear();
      showToast('Backup restored with photos!', 'success');
      step = state.rooms.length ? 2 : 1;
    } catch (err) {
      showToast(err.message || 'Invalid backup file.', 'error');
    } finally {
      setBusy(null);
      render();
    }
  }
});

document.addEventListener('input', e => {
  const el = e.target;
  const bind = el.getAttribute('data-bind');
  if (bind) {
    if (bind === 'voiceTranscript') {
      voiceTranscript = el.value;
    } else if (bind === 'currentCoverageC') {
      state.customerInfo.currentCoverageC = Math.max(0, Number(el.value) || 0);
      saveState(state);
    } else if (bind === 'dwellingCoverageA') {
      const a = Math.max(0, Number(el.value) || 0);
      state.customerInfo.dwellingCoverageA = a;
      if (a > 0) {
        state.customerInfo.currentCoverageC = Math.round(a * 0.5);
        const cEl = document.getElementById('hi-cov-c');
        if (cEl) cEl.value = state.customerInfo.currentCoverageC;
      }
      saveState(state);
    } else {
      state.customerInfo[bind] = el.value;
      if (bind === 'name') {
        const startBtn = root.querySelector('[data-action="start-inventory"]');
        if (startBtn) startBtn.disabled = !el.value.trim();
      }
      saveState(state);
    }
    return;
  }

  const editKey = el.getAttribute('data-edit');
  if (editKey && editDraft) {
    editDraft[editKey] = editKey === 'quantity' || editKey === 'estimatedValue'
      ? Number(el.value) || 0
      : el.value;
  }
});

document.addEventListener('submit', async e => {
  if (e.target.id === 'hi-custom-form') {
    e.preventDefault();
    const val = document.getElementById('hi-custom-name')?.value?.trim();
    if (!val || !modal) return;
    if (modal.kind === 'Room') {
      const r = { id: uid(), name: val, photoIds: [], inventory: [], status: 'idle', lastMergeSummary: null };
      state.rooms.push(r);
      activeRoomId = r.id;
      activeCollectionId = null;
    } else {
      const c = { id: uid(), name: val, inventory: [] };
      state.collections.push(c);
      activeCollectionId = c.id;
      activeRoomId = null;
    }
    modal = null;
    await persist();
    render();
  } else if (e.target.id === 'hi-send-form') {
    e.preventDefault();
    const name = document.getElementById('send-name')?.value?.trim() || '';
    const phone = document.getElementById('send-phone')?.value?.trim() || '';
    const email = document.getElementById('send-email')?.value?.trim() || '';
    const notes = document.getElementById('send-notes')?.value?.trim() || '';
    if (!name || (!phone && !email)) {
      showToast('Please enter your name and either a phone number or email.', 'error');
      return;
    }
    modal = null;
    renderModal();
    setBusy('Preparing & sending your inventory summary...');
    try {
      const sum = computeSummary(state);
      let pdf = null;
      try {
        const b64 = await generatePdfBase64(state, { detailed: false });
        pdf = { name: `bill-layne-inventory-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'client'}.pdf`, base64: b64 };
      } catch { /* send breakdown even if PDF lib CDN blocked */ }

      const out = await submitToAgency({
        name,
        phone,
        email,
        address: state.customerInfo.address || '',
        notes,
        itemizedTotal: sum.itemizedTotal,
        bufferAmount: sum.bufferAmount,
        suggestedLimit: sum.suggestedLimit,
        currentCoverageC: sum.currentCoverageC,
        rooms: [
          ...state.rooms.map(r => ({ name: r.name, itemCount: (r.inventory || []).length, totalValue: groupTotal(r) })),
          ...state.collections.map(c => ({ name: `${c.name} (Collection)`, itemCount: (c.inventory || []).length, totalValue: groupTotal(c) }))
        ],
        subLimits: sum.subLimits,
        pdf
      });
      modal = { type: 'sent', ref: out.ref, attached: out.attached };
    } catch (err) {
      if (err.status === 503) {
        const sum = computeSummary(state);
        const subj = encodeURIComponent(`Home Inventory Review - ${name}`);
        const body = encodeURIComponent(`Hello Bill Layne Insurance,\n\nPlease review my home inventory for ${state.customerInfo.address || 'my home'}.\nSuggested Coverage C (RCV): ${money(sum.suggestedLimit)} (Itemized ${money(sum.itemizedTotal)} + 20% Buffer ${money(sum.bufferAmount)}).\n\nPhone: ${phone}\nEmail: ${email}\n${notes ? 'Notes: ' + notes : ''}`);
        window.location.href = `mailto:Save@BillLayneInsurance.com?subject=${subj}&body=${body}`;
        showToast('Opening your email app (direct send unavailable in preview).');
      } else {
        showToast(err.message || 'Could not send right now.', 'error');
      }
    } finally {
      setBusy(null);
      render();
    }
  }
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (modal) { modal = null; renderModal(); }
    if (dropdownOpen) { dropdownOpen = false; render(); }
  }
});

/* ---------- Boot ---------- */
async function boot() {
  state = await loadState();
  render();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === '127.0.0.1' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
  capInfo = await checkCapabilities();
  render();
}

boot();
