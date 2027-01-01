// IndexedDB Vault for photos & state, automatic migration from legacy localStorage,
// lazy on-demand HEIC decoding, client-side video keyframe extraction, and portable JSON backup/restore.

const DB_NAME = 'bli-home-inventory-v2';
const DB_VERSION = 1;
const META_KEY = 'bliHomeInventoryMetaV2';
const LEGACY_KEY = 'bliHomeInventoryState';
const HEIC_CDN = 'https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js';

let dbPromise = null;
let heicLoadPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('media')) db.createObjectStore('media');
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function idbOp(storeName, mode, fn) {
  return openDb().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const req = fn(store);
    tx.oncomplete = () => resolve(req ? req.result : undefined);
    tx.onerror = () => reject(tx.error);
  }));
}

export function uid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function putMediaBlob(id, blob) {
  return idbOp('media', 'readwrite', s => s.put(blob, id));
}

export function getMediaBlob(id) {
  return idbOp('media', 'readonly', s => s.get(id));
}

export function deleteMediaBlob(id) {
  return idbOp('media', 'readwrite', s => s.delete(id)).catch(() => {});
}

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('File read failed'));
    reader.readAsDataURL(blob);
  });
}

export function dataUrlToBlob(dataUrl) {
  const parts = String(dataUrl).split(',');
  const mime = (parts[0].match(/:(.*?);/) || [])[1] || 'image/jpeg';
  const binary = atob(parts[1] || '');
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

export function defaultState() {
  return {
    version: 2,
    customerInfo: {
      name: '',
      address: '',
      currentCoverageC: 0,
      dwellingCoverageA: 0,
      propertyMeta: null
    },
    rooms: [],
    collections: [],
    updatedAt: Date.now()
  };
}

export async function saveState(state) {
  const clean = {
    version: 2,
    customerInfo: state.customerInfo,
    rooms: state.rooms.map(r => ({
      id: r.id,
      name: r.name,
      photoIds: r.photoIds || [],
      inventory: r.inventory || [],
      status: r.status || 'idle',
      lastMergeSummary: r.lastMergeSummary || null
    })),
    collections: state.collections.map(c => ({
      id: c.id,
      name: c.name,
      inventory: c.inventory || []
    })),
    updatedAt: Date.now()
  };
  try {
    localStorage.setItem(META_KEY, JSON.stringify(clean));
  } catch { /* quota fallback handled by IndexedDB */ }
  try {
    await idbOp('meta', 'readwrite', s => s.put(clean, 'state'));
  } catch { /* non-fatal */ }
}

export async function loadState() {
  // 1. Prefer v2 IndexedDB state
  try {
    const idbState = await idbOp('meta', 'readonly', s => s.get('state'));
    if (idbState && Array.isArray(idbState.rooms)) return idbState;
  } catch { /* fall through */ }

  // 2. Fallback to v2 localStorage metadata
  try {
    const lsRaw = localStorage.getItem(META_KEY);
    if (lsRaw) {
      const parsed = JSON.parse(lsRaw);
      if (parsed && Array.isArray(parsed.rooms)) return parsed;
    }
  } catch { /* fall through */ }

  // 3. Migrate legacy v1 localStorage state (and move inline base64 images into IndexedDB!)
  try {
    const legacyRaw = localStorage.getItem(LEGACY_KEY);
    if (legacyRaw) {
      const old = JSON.parse(legacyRaw);
      const next = defaultState();
      if (old?.customerInfo) {
        next.customerInfo.name = old.customerInfo.name || '';
        next.customerInfo.address = old.customerInfo.address || '';
      }
      if (Array.isArray(old?.rooms)) {
        for (const r of old.rooms) {
          const photoIds = [];
          if (Array.isArray(r.images)) {
            for (const imgStr of r.images) {
              try {
                const url = String(imgStr).startsWith('data:') ? imgStr : `data:image/jpeg;base64,${imgStr}`;
                const blob = dataUrlToBlob(url);
                const pid = uid();
                await putMediaBlob(pid, blob);
                photoIds.push(pid);
              } catch { /* skip corrupt image */ }
            }
          }
          next.rooms.push({
            id: r.id || uid(),
            name: r.name || 'Room',
            photoIds,
            inventory: Array.isArray(r.inventory) ? r.inventory.map(it => ({
              id: it.id || uid(),
              name: it.name || 'Item',
              brand: it.brand || '',
              model: it.model || '',
              serialNumber: it.serialNumber || '',
              purchaseYear: it.purchaseYear || '',
              condition: it.condition || 'Good',
              quantity: Math.max(1, Number(it.quantity) || 1),
              estimatedValue: Number(it.estimatedValue) || 0,
              subLimitCategory: it.subLimitCategory || (it.isSpecialty ? 'fine_art_collectibles' : 'none'),
              isSpecialty: Boolean(it.isSpecialty),
              notes: it.notes || '',
              valuationRationale: it.valuationRationale || '',
              retailSource: it.retailSource || '',
              photoIndex: null,
              box2d: null,
              source: 'migrated',
              manualEdited: false
            })) : [],
            status: r.status || 'idle',
            lastMergeSummary: null
          });
        }
      }
      if (Array.isArray(old?.collections)) {
        for (const c of old.collections) {
          next.collections.push({
            id: c.id || uid(),
            name: c.name || 'Collection',
            inventory: Array.isArray(c.inventory) ? c.inventory.map(it => ({
              id: it.id || uid(),
              name: it.name || 'Item',
              brand: it.brand || '',
              model: it.model || '',
              serialNumber: it.serialNumber || '',
              purchaseYear: it.purchaseYear || '',
              condition: it.condition || 'Good',
              quantity: Math.max(1, Number(it.quantity) || 1),
              estimatedValue: Number(it.estimatedValue) || 0,
              subLimitCategory: it.subLimitCategory || 'fine_art_collectibles',
              isSpecialty: true,
              notes: it.notes || '',
              valuationRationale: it.valuationRationale || '',
              retailSource: it.retailSource || '',
              photoIndex: null,
              box2d: null,
              source: 'migrated',
              manualEdited: false
            })) : []
          });
        }
      }
      await saveState(next);
      return next;
    }
  } catch { /* ignore migration errors */ }

  return defaultState();
}

function loadHeic2Any() {
  if (window.heic2any) return Promise.resolve(window.heic2any);
  if (heicLoadPromise) return heicLoadPromise;
  heicLoadPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = HEIC_CDN;
    s.async = true;
    s.onload = () => (window.heic2any ? resolve(window.heic2any) : reject(new Error('heic2any unavailable')));
    s.onerror = () => reject(new Error('Could not load HEIC converter'));
    document.head.appendChild(s);
  });
  return heicLoadPromise;
}

function decodeToCanvas(blob, maxDim = 1400, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const w0 = img.naturalWidth || img.width;
        const h0 = img.naturalHeight || img.height;
        if (!w0 || !h0) throw new Error('Invalid image dimensions');
        const scale = Math.min(1, maxDim / Math.max(w0, h0));
        const w = Math.max(1, Math.round(w0 * scale));
        const h = Math.max(1, Math.round(h0 * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable');
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(out => {
          URL.revokeObjectURL(url);
          out ? resolve(out) : reject(new Error('Image encode failed'));
        }, 'image/jpeg', quality);
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Browser could not decode image'));
    };
    img.src = url;
  });
}

export async function processImageFile(file) {
  let blob = file;
  try {
    return await decodeToCanvas(blob, 1400, 0.82);
  } catch {
    const isHeic = /heic|heif/i.test(file.type || '') || /\.(heic|heif)$/i.test(file.name || '');
    if (!isHeic) throw new Error(`Could not read "${file.name}". Please try a JPG, PNG, or WebP photo.`);
    const heic2any = await loadHeic2Any();
    const converted = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.85 });
    blob = Array.isArray(converted) ? converted[0] : converted;
    return await decodeToCanvas(blob, 1400, 0.82);
  }
}

export async function extractVideoKeyframes(file, count = 5) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    video.src = url;

    const cleanup = () => URL.revokeObjectURL(url);

    video.onerror = () => { cleanup(); reject(new Error('Could not decode video file.')); };
    video.onloadedmetadata = async () => {
      try {
        const dur = video.duration;
        if (!Number.isFinite(dur) || dur <= 0) throw new Error('Invalid video duration.');
        const frames = [];
        const targetCount = Math.max(1, Math.min(6, count));
        const maxDim = 1280;
        const scale = Math.min(1, maxDim / Math.max(video.videoWidth || 1280, video.videoHeight || 720));
        const w = Math.max(1, Math.round((video.videoWidth || 1280) * scale));
        const h = Math.max(1, Math.round((video.videoHeight || 720) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');

        for (let i = 0; i < targetCount; i++) {
          const t = targetCount === 1 ? dur * 0.2 : Math.min(dur - 0.1, (dur * (i + 0.5)) / targetCount);
          await new Promise(res => {
            const onSeek = () => { video.removeEventListener('seeked', onSeek); res(); };
            video.addEventListener('seeked', onSeek);
            video.currentTime = Math.max(0, t);
          });
          ctx.drawImage(video, 0, 0, w, h);
          const blob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', 0.8));
          if (blob) frames.push(blob);
        }
        cleanup();
        resolve(frames);
      } catch (err) {
        cleanup();
        reject(err);
      }
    };
  });
}

export async function exportVaultJson(state) {
  const photos = {};
  for (const room of state.rooms || []) {
    for (const pid of room.photoIds || []) {
      try {
        const blob = await getMediaBlob(pid);
        if (blob) photos[pid] = await blobToDataUrl(blob);
      } catch { /* skip missing blob */ }
    }
  }
  const bundle = {
    format: 'bli-home-inventory-vault',
    version: 2,
    exportedAt: new Date().toISOString(),
    state,
    photos
  };
  const blob = new Blob([JSON.stringify(bundle)], { type: 'application/json' });
  const a = document.createElement('a');
  const slug = String(state.customerInfo?.name || 'home').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'home';
  a.href = URL.createObjectURL(blob);
  a.download = `bill-layne-inventory-${slug}.bli-inventory.json`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

export async function importVaultJson(file) {
  const text = await file.text();
  const bundle = JSON.parse(text);
  if (!bundle || bundle.format !== 'bli-home-inventory-vault' || !bundle.state || !Array.isArray(bundle.state.rooms)) {
    throw new Error('This file is not a valid Bill Layne Home Inventory backup.');
  }
  const photos = bundle.photos || {};
  for (const [pid, dataUrl] of Object.entries(photos)) {
    if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
      await putMediaBlob(pid, dataUrlToBlob(dataUrl));
    }
  }
  await saveState(bundle.state);
  return bundle.state;
}
