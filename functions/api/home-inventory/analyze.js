// Same-origin AI analysis endpoint for /home-inventory/.
// Supports four capture modes: photos, video walkthrough, receipt/serial OCR, and voice.
// Primary path uses Gemini 2.5 Flash with strict JSON schema + bounding boxes (when GEMINI_API_KEY is set).
// Fallback path proxies photo analysis server-side to the legacy endpoint and parses voice transcripts
// deterministically so the tool continues working with zero downtime before GEMINI_API_KEY is configured.

const LEGACY_INVENTORY_URL = 'https://home-inventory-bi2.pages.dev/api/inventory';
const DEFAULT_MODEL = 'gemini-2.5-flash';
const MAX_BODY = 22 * 1024 * 1024;
const MAX_PHOTOS = 8;
const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
const MAX_RECEIPT_BYTES = 6 * 1024 * 1024;
const MAX_VIDEO_BYTES = 16 * 1024 * 1024;
const MAX_AUDIO_BYTES = 8 * 1024 * 1024;
const MAX_EXISTING_ITEMS = 150;
const ALLOWED_MODES = ['photos', 'video', 'receipt', 'voice'];
const ALLOWED_CONDITIONS = ['New', 'Like New', 'Good', 'Fair', 'Poor'];
const ALLOWED_SUBLIMITS = [
  'none',
  'jewelry_watches_furs',
  'firearms',
  'silverware',
  'money_coins',
  'business_property',
  'watercraft_trailers',
  'fine_art_collectibles'
];
const VIDEO_MIMES = ['video/mp4', 'video/webm', 'video/quicktime'];
const AUDIO_MIMES = ['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/wav', 'audio/mpeg'];
const IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp'];

const reply = (body, status = 200) => Response.json(body, {
  status,
  headers: {
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow',
    'X-Content-Type-Options': 'nosniff'
  }
});

async function readLimited(request, maxBytes = MAX_BODY) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error('invalid');
  const decoder = new TextDecoder();
  let raw = '';
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new Error('too-large');
    }
    raw += decoder.decode(value, { stream: true });
  }
  return raw + decoder.decode();
}

function approxBase64Bytes(b64) {
  if (!b64 || typeof b64 !== 'string') return 0;
  const pad = b64.endsWith('==') ? 2 : (b64.endsWith('=') ? 1 : 0);
  return Math.max(0, Math.floor((b64.length * 3) / 4) - pad);
}

function parseDataUrlOrBase64(input, allowedMimes, fallbackMime) {
  if (typeof input !== 'string' || !input.trim()) return null;
  const trimmed = input.trim();
  const dataUrlMatch = trimmed.match(/^data:([a-zA-Z0-9.+/-]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (dataUrlMatch) {
    const mimeType = dataUrlMatch[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : dataUrlMatch[1].toLowerCase();
    const data = dataUrlMatch[2].replace(/\s+/g, '');
    if (!allowedMimes.includes(mimeType) || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return null;
    return { mimeType, data };
  }
  const clean = trimmed.replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(clean)) return null;
  return { mimeType: fallbackMime, data: clean };
}

function cleanText(val, max = 300) {
  return typeof val === 'string' ? val.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

function normalizeCondition(val) {
  const s = cleanText(val, 20).toLowerCase();
  const map = { new: 'New', 'like new': 'Like New', likenew: 'Like New', good: 'Good', fair: 'Fair', poor: 'Poor' };
  return map[s] || 'Good';
}

function normalizeBox2d(box) {
  if (!Array.isArray(box) || box.length !== 4) return null;
  const nums = box.map(n => Number(n));
  if (nums.some(n => !Number.isFinite(n))) return null;
  const clamped = nums.map(n => Math.max(0, Math.min(1000, Math.round(n))));
  if (clamped[2] <= clamped[0] || clamped[3] <= clamped[1]) return null;
  return clamped;
}

export function classifySubLimit(item) {
  const explicit = cleanText(item?.subLimitCategory, 40);
  if (ALLOWED_SUBLIMITS.includes(explicit) && explicit !== 'none') return explicit;

  const text = `${item?.name || ''} ${item?.brand || ''} ${item?.model || ''} ${item?.notes || ''}`.toLowerCase();
  if (/\b(ring|necklace|bracelet|earring|watch|rolex|omega|diamond|gold chain|pendant|jewelry|jewellery|fur coat|mink|sapphire|ruby|emerald|pearl)\b/.test(text)) {
    return 'jewelry_watches_furs';
  }
  if (/\b(firearm|rifle|shotgun|handgun|pistol|revolver|glock|sig sauer|smith & wesson|smith and wesson|remington|winchester|ar-15|ammo|gun safe)\b/.test(text)) {
    return 'firearms';
  }
  if (/\b(silverware|sterling silver|flatware|tea service|goldware|pewter set|silver tray|silver candelab)\b/.test(text)) {
    return 'silverware';
  }
  if (/\b(cash|currency|bullion|gold coin|silver coin|numismatic|banknote|money collection|krugerand|krugerrand)\b/.test(text)) {
    return 'money_coins';
  }
  if (/\b(kayak|canoe|paddleboard|boat trailer|utility trailer|jet ski|pwc|outboard motor|dinghy|jon boat|watercraft)\b/.test(text)) {
    return 'watercraft_trailers';
  }
  if (/\b(oil painting|watercolor painting|sculpture|fine art|signed print|antique|collectible|baseball card|pokemon card|comic book|vintage guitar|memorabilia|heirloom)\b/.test(text)) {
    return 'fine_art_collectibles';
  }
  if (/\b(commercial printer|pos terminal|inventory stock|salon chair|dental|server rack|studio lighting|business equipment|work inventory)\b/.test(text)) {
    return 'business_property';
  }
  return 'none';
}

function normalizeNameKey(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\b(the|a|an|set of|pair of|new|used|black|white|brown|silver|wood|wooden|small|large|medium)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeItem(raw, fallbackSource = 'ai') {
  const name = cleanText(raw?.name, 140) || 'Unnamed Item';
  const brand = cleanText(raw?.brand, 80);
  const model = cleanText(raw?.model, 80);
  const serialNumber = cleanText(raw?.serialNumber, 80);
  const yearNum = Number(raw?.purchaseYear);
  const currentYear = new Date().getFullYear() + 1;
  const purchaseYear = Number.isInteger(yearNum) && yearNum >= 1900 && yearNum <= currentYear ? String(yearNum) : '';
  const condition = normalizeCondition(raw?.condition);
  const qtyNum = Number(raw?.quantity);
  const quantity = Number.isFinite(qtyNum) && qtyNum > 0 ? Math.min(999, Math.max(1, Math.round(qtyNum))) : 1;
  const valNum = Number(raw?.estimatedValue);
  const estimatedValue = Number.isFinite(valNum) && valNum >= 0 ? Math.min(10000000, Math.round(valNum * 100) / 100) : 0;
  const notes = cleanText(raw?.notes, 500);
  const valuationRationale = cleanText(raw?.valuationRationale, 400) ||
    'AI-estimated brand-new Replacement Cost Value (RCV) based on US retail pricing.';
  const retailSource = cleanText(raw?.retailSource, 200);
  const subLimitCategory = classifySubLimit({
    subLimitCategory: raw?.subLimitCategory,
    name,
    brand,
    model,
    notes
  });
  const isSpecialty = Boolean(raw?.isSpecialty) || subLimitCategory !== 'none';
  const photoIdxRaw = raw?.photoIndex;
  const photoIndex = Number.isInteger(Number(photoIdxRaw)) && Number(photoIdxRaw) >= 0 && photoIdxRaw !== null && photoIdxRaw !== ''
    ? Number(photoIdxRaw)
    : null;
  const box2d = normalizeBox2d(raw?.box2d);
  const matchedExistingId = cleanText(raw?.matchedExistingId, 80) || null;
  const id = cleanText(raw?.id, 80) || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `item-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

  return {
    id,
    name,
    brand,
    model,
    serialNumber,
    purchaseYear,
    condition,
    quantity,
    estimatedValue,
    subLimitCategory,
    isSpecialty,
    notes,
    valuationRationale,
    retailSource,
    photoIndex,
    box2d,
    matchedExistingId,
    source: cleanText(raw?.source, 30) || fallbackSource,
    manualEdited: Boolean(raw?.manualEdited)
  };
}

export function mergeInventoryItems(existingItems = [], incomingItems = []) {
  const safeExisting = Array.isArray(existingItems) ? existingItems.map(item => ({ ...item })) : [];
  const byId = new Map(safeExisting.map(item => [item.id, item]));
  const byKey = new Map();
  safeExisting.forEach(item => {
    const key = normalizeNameKey(item.name);
    if (key) byKey.set(key, item);
  });

  let addedCount = 0;
  let updatedCount = 0;
  const merged = safeExisting.slice();

  for (const rawIn of incomingItems) {
    const candidate = normalizeItem(rawIn);
    let target = (candidate.matchedExistingId && byId.get(candidate.matchedExistingId)) || null;
    if (!target) {
      const key = normalizeNameKey(candidate.name);
      if (key && byKey.has(key)) target = byKey.get(key);
    }

    if (target) {
      let changed = false;
      // Enrich missing specs without wiping manual user edits or prices.
      if (!target.brand && candidate.brand) { target.brand = candidate.brand; changed = true; }
      if (!target.model && candidate.model) { target.model = candidate.model; changed = true; }
      if (!target.serialNumber && candidate.serialNumber) { target.serialNumber = candidate.serialNumber; changed = true; }
      if (!target.purchaseYear && candidate.purchaseYear) { target.purchaseYear = candidate.purchaseYear; changed = true; }
      if (!target.retailSource && candidate.retailSource) { target.retailSource = candidate.retailSource; changed = true; }
      if ((target.subLimitCategory === 'none' || !target.subLimitCategory) && candidate.subLimitCategory !== 'none') {
        target.subLimitCategory = candidate.subLimitCategory;
        target.isSpecialty = true;
        changed = true;
      }
      if (!target.box2d && candidate.box2d) {
        target.box2d = candidate.box2d;
        if (target.photoIndex === null && candidate.photoIndex !== null) {
          target.photoIndex = candidate.photoIndex;
        }
        changed = true;
      }
      // Only overwrite name/value/notes when the user has NOT manually edited this row.
      if (!target.manualEdited) {
        if ((!target.estimatedValue || target.estimatedValue === 0) && candidate.estimatedValue > 0) {
          target.estimatedValue = candidate.estimatedValue;
          target.valuationRationale = candidate.valuationRationale;
          changed = true;
        }
        if (!target.notes && candidate.notes) {
          target.notes = candidate.notes;
          changed = true;
        }
        if (candidate.name.length > target.name.length + 4 && (candidate.brand || candidate.model)) {
          target.name = candidate.name;
          changed = true;
        }
      } else if (candidate.notes && !String(target.notes || '').includes(candidate.notes)) {
        // Append receipt/serial extra info safely for manually edited items.
        if (candidate.source === 'receipt' && (candidate.serialNumber || candidate.model)) {
          target.notes = [target.notes, candidate.notes].filter(Boolean).join(' | ').slice(0, 500);
          changed = true;
        }
      }
      if (changed) updatedCount += 1;
    } else {
      delete candidate.matchedExistingId;
      merged.push(candidate);
      byId.set(candidate.id, candidate);
      const key = normalizeNameKey(candidate.name);
      if (key) byKey.set(key, candidate);
      addedCount += 1;
    }
  }

  return {
    items: merged,
    addedCount,
    updatedCount,
    preservedCount: safeExisting.length
  };
}

const NUMBER_WORDS = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12,
  fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50
};

export function parseVoiceTranscript(transcript, roomName = '') {
  const cleaned = cleanText(transcript, 6000)
    .replace(/\b(in the|in my|there is|there are|we have|i have|also|plus|about|approximately|around)\b/gi, ', ');
  const parts = cleaned
    .replace(/(\$\s*\d{1,3}),(\d{3})/g, '$1$2')
    .replace(/(\d{1,3}),(\d{3}\b)/g, '$1$2')
    .split(/(?:,|;|\band\b|\bthen\b|\n)+/i)
    .map(s => s.replace(/^[\s.:-]+|[\s.:-]+$/g, '').trim())
    .filter(s => s.length >= 2);

  const items = [];
  for (const part of parts.slice(0, 50)) {
    let working = part;
    let estimatedValue = 0;
    const priceMatch = working.match(/\$\s*([\d,]+(?:\.\d{1,2})?)/);
    if (priceMatch) {
      estimatedValue = Number(priceMatch[1].replace(/,/g, '')) || 0;
      working = working.replace(priceMatch[0], ' ').replace(/\b(worth|valued at|cost|paid|for|at|each|apiece)\b/gi, ' ');
    }

    let quantity = 1;
    const numQty = working.match(/^(\d{1,3})\s+(?:pairs?\s+of\s+|sets?\s+of\s+)?(.+)$/i);
    const wordQty = !numQty && working.match(/^(one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty|forty|fifty|a|an)\s+(?:pairs?\s+of\s+|sets?\s+of\s+)?(.+)$/i);
    if (numQty) {
      quantity = Math.max(1, Math.min(999, parseInt(numQty[1], 10)));
      working = numQty[2];
    } else if (wordQty) {
      quantity = NUMBER_WORDS[wordQty[1].toLowerCase()] || 1;
      working = wordQty[2];
    }

    const name = working.replace(/\s+/g, ' ').trim();
    if (name.length < 2) continue;
    const prettyName = name.charAt(0).toUpperCase() + name.slice(1);
    const isPerUnit = !/\b(total|all together|combined)\b/i.test(part);
    const unitValue = !isPerUnit && quantity > 1 && estimatedValue > 0
      ? Math.round((estimatedValue / quantity) * 100) / 100
      : estimatedValue;

    items.push(normalizeItem({
      name: prettyName,
      quantity,
      estimatedValue: unitValue,
      condition: 'Good',
      notes: `From voice note${roomName ? ' (' + roomName + ')' : ''} — verify RCV`,
      valuationRationale: unitValue > 0 ? 'Amount stated in voice note.' : 'Enter retail replacement cost (RCV) or tap Verify Price.',
      source: 'voice'
    }, 'voice'));
  }
  return items;
}

const RESPONSE_SCHEMA = {
  type: 'ARRAY',
  items: {
    type: 'OBJECT',
    properties: {
      name: { type: 'STRING' },
      brand: { type: 'STRING' },
      model: { type: 'STRING' },
      serialNumber: { type: 'STRING' },
      purchaseYear: { type: 'STRING' },
      condition: { type: 'STRING', enum: ALLOWED_CONDITIONS },
      quantity: { type: 'INTEGER' },
      estimatedValue: { type: 'NUMBER' },
      subLimitCategory: { type: 'STRING', enum: ALLOWED_SUBLIMITS },
      isSpecialty: { type: 'BOOLEAN' },
      notes: { type: 'STRING' },
      valuationRationale: { type: 'STRING' },
      photoIndex: { type: 'INTEGER', nullable: true },
      box2d: { type: 'ARRAY', items: { type: 'INTEGER' }, nullable: true },
      matchedExistingId: { type: 'STRING', nullable: true }
    },
    required: ['name', 'condition', 'quantity', 'estimatedValue', 'subLimitCategory', 'isSpecialty', 'valuationRationale']
  }
};

function buildSystemInstruction(mode, roomName, existingItems) {
  const existingSummary = existingItems.length
    ? existingItems.slice(0, 60).map(i => ({ id: i.id, name: i.name, brand: i.brand || '', model: i.model || '', quantity: i.quantity || 1 }))
    : [];
  return [
    'You are an expert North Carolina personal property insurance adjuster and home inventory specialist.',
    'Always estimate brand-new US retail Replacement Cost Value (RCV) in USD for 1 SINGLE UNIT (unit price, so quantity * estimatedValue = line total).',
    'Never use depreciated Actual Cash Value (ACV), thrift-store, or pawn-shop prices. Use condition only to infer quality tier when uncertain.',
    'Classify every item into the correct NC HO-3 Special Sub-Limit category: none, jewelry_watches_furs ($1,500 theft cap), firearms ($2,500 theft cap), silverware ($2,500 theft cap), money_coins ($200 cap), business_property ($2,500 on-prem cap), watercraft_trailers ($1,500 cap), or fine_art_collectibles (appraisal/scheduled coverage recommended). Set isSpecialty=true whenever subLimitCategory != "none".',
    'Extract brand, model, serialNumber, and purchaseYear whenever visible or spoken.',
    existingSummary.length
      ? `DEDUPLICATION & MERGE: The room already has these items: ${JSON.stringify(existingSummary)}. If you see the SAME item from another angle or with clearer detail, set matchedExistingId to that item's exact "id" so we enrich it instead of duplicating.`
      : 'Ignore walls, floors, ceilings, built-in cabinetry, fixtures, and doors unless removable personal property.',
    mode === 'photos'
      ? 'For each distinct visible item, return photoIndex (0-based index of the clearest input photo showing the item) and box2d as [ymin, xmin, ymax, xmax] normalized 0-1000 for that photo.'
      : '',
    mode === 'video'
      ? 'Analyze BOTH the video frames and spoken audio narration together. If the speaker states brand, age, paid price, or items inside closed drawers/closets, include them accurately. Set photoIndex to null and box2d to null.'
      : '',
    mode === 'receipt'
      ? 'Read this receipt, invoice, appraisal, TV/appliance model sticker, or serial-number plate carefully. Extract exact brand, model, serialNumber, purchaseYear, and exact retail price paid as estimatedValue. Set photoIndex to 0.'
      : '',
    mode === 'voice'
      ? 'Extract every distinct household item mentioned in the spoken audio or transcript, including quantities and any stated brands or prices. Estimate realistic brand-new US retail RCV unit prices when not stated.'
      : '',
    roomName ? `Room context: ${roomName}.` : ''
  ].filter(Boolean).join('\n');
}

async function verifyTurnstile(env, token, ip, fetcher) {
  if (!env.TURNSTILE_SECRET_KEY) return true;
  if (!token || typeof token !== 'string') return false;
  try {
    const r = await fetcher('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        secret: env.TURNSTILE_SECRET_KEY,
        response: token,
        remoteip: ip || ''
      }),
      signal: AbortSignal.timeout(8000)
    });
    const out = await r.json();
    return Boolean(out?.success);
  } catch {
    return false;
  }
}

export async function handleAnalyze({ request, env = {} }, fetcher = fetch) {
  const legacyEnabled = env.HOME_INVENTORY_LEGACY_FALLBACK !== 'false';
  const model = cleanText(env.HOME_INVENTORY_GEMINI_MODEL, 60) || DEFAULT_MODEL;
  const hasGemini = Boolean(env.GEMINI_API_KEY);

  if (request.method === 'GET' && new URL(request.url).searchParams.has('health')) {
    return reply({
      ok: true,
      mode: hasGemini ? 'gemini' : (legacyEnabled ? 'legacy' : 'unconfigured'),
      model,
      turnstileRequired: Boolean(env.TURNSTILE_SECRET_KEY),
      capabilities: {
        photo: hasGemini || legacyEnabled,
        video: hasGemini,
        voice: hasGemini || true, // deterministic transcript fallback works without GEMINI_API_KEY
        receipt: hasGemini,
        boundingBoxes: hasGemini,
        incrementalMerge: true,
        groundedPricing: hasGemini
      }
    }, 200);
  }

  if (request.method !== 'POST') return reply({ ok: false, error: 'Use POST.' }, 405);
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return reply({ ok: false, error: 'Origin not allowed.' }, 403);
  }
  if (!request.headers.get('content-type')?.startsWith('application/json')) {
    return reply({ ok: false, error: 'Use application/json.' }, 415);
  }
  if (Number(request.headers.get('content-length')) > MAX_BODY) {
    return reply({ ok: false, error: 'Payload too large.' }, 413);
  }

  if (env.HOME_INVENTORY_RATE_LIMITER) {
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const { success } = await env.HOME_INVENTORY_RATE_LIMITER.limit({ key: ip });
    if (!success) return reply({ ok: false, error: 'Too many requests. Please wait a minute and try again.' }, 429);
  }

  let data;
  try {
    data = JSON.parse(await readLimited(request));
  } catch (err) {
    return reply({ ok: false, error: err.message === 'too-large' ? 'Payload too large.' : 'Invalid JSON.' }, err.message === 'too-large' ? 413 : 400);
  }

  const mode = cleanText(data?.mode || 'photos', 20).toLowerCase();
  if (!ALLOWED_MODES.includes(mode)) {
    return reply({ ok: false, error: 'Unsupported mode.' }, 400);
  }

  if (env.TURNSTILE_SECRET_KEY) {
    const okHuman = await verifyTurnstile(env, data?.turnstileToken, request.headers.get('CF-Connecting-IP') || '', fetcher);
    if (!okHuman) return reply({ ok: false, error: 'Verification failed. Please refresh and try again.' }, 403);
  }

  const roomName = cleanText(data?.roomName, 80) || 'Room';
  const existingItems = Array.isArray(data?.existingItems)
    ? data.existingItems.slice(0, MAX_EXISTING_ITEMS).map(i => normalizeItem(i, i?.source || 'existing'))
    : [];

  // Mode-specific input validation
  let parts = [];
  let legacyImages = [];
  let voiceTranscript = '';

  if (mode === 'photos') {
    if (!Array.isArray(data?.images) || data.images.length < 1 || data.images.length > MAX_PHOTOS) {
      return reply({ ok: false, error: `Upload between 1 and ${MAX_PHOTOS} photos.` }, 400);
    }
    for (const rawImg of data.images) {
      const parsed = parseDataUrlOrBase64(rawImg, IMAGE_MIMES, 'image/jpeg');
      if (!parsed || approxBase64Bytes(parsed.data) > MAX_PHOTO_BYTES) {
        return reply({ ok: false, error: 'One or more photos are invalid or exceed 4 MB.' }, 400);
      }
      parts.push({ inline_data: { mime_type: parsed.mimeType, data: parsed.data } });
      legacyImages.push(`data:${parsed.mimeType};base64,${parsed.data}`);
    }
    parts.push({ text: `Identify all personal property items in this ${roomName}. Return JSON array only.` });
  } else if (mode === 'receipt') {
    const parsed = parseDataUrlOrBase64(data?.image, IMAGE_MIMES, 'image/jpeg');
    if (!parsed || approxBase64Bytes(parsed.data) > MAX_RECEIPT_BYTES) {
      return reply({ ok: false, error: 'Upload a valid receipt or serial tag image (max 6 MB).' }, 400);
    }
    parts.push({ inline_data: { mime_type: parsed.mimeType, data: parsed.data } });
    parts.push({ text: `Extract item details, brand, model, serial number, purchase year, and exact retail price from this document/tag for ${roomName}.` });
  } else if (mode === 'video') {
    const m = data?.media;
    const parsed = m && typeof m.data === 'string' && VIDEO_MIMES.includes(String(m.mimeType || '').toLowerCase())
      ? parseDataUrlOrBase64(m.data, VIDEO_MIMES, String(m.mimeType).toLowerCase())
      : null;
    if (!parsed || approxBase64Bytes(parsed.data) > MAX_VIDEO_BYTES) {
      return reply({ ok: false, error: 'Upload a valid MP4, WebM, or MOV video clip (max 16 MB).' }, 400);
    }
    parts.push({ inline_data: { mime_type: parsed.mimeType, data: parsed.data } });
    parts.push({ text: `Watch and listen carefully to this ${roomName} walkthrough video. Return all household items visible or narrated.` });
  } else if (mode === 'voice') {
    voiceTranscript = cleanText(data?.transcript, 6000);
    const m = data?.media;
    if (m && m.data) {
      const parsed = VIDEO_MIMES.includes(String(m.mimeType || '').toLowerCase())
        ? null
        : (AUDIO_MIMES.includes(String(m.mimeType || '').toLowerCase())
          ? parseDataUrlOrBase64(m.data, AUDIO_MIMES, String(m.mimeType).toLowerCase())
          : null);
      if (!parsed || approxBase64Bytes(parsed.data) > MAX_AUDIO_BYTES) {
        return reply({ ok: false, error: 'Upload a valid audio clip (WebM, MP4, OGG, WAV, or MP3, max 8 MB).' }, 400);
      }
      parts.push({ inline_data: { mime_type: parsed.mimeType, data: parsed.data } });
      parts.push({ text: `Transcribe and itemize every household item mentioned for ${roomName}.` });
    } else if (voiceTranscript) {
      parts.push({ text: `Itemize every household item described in this voice transcript for ${roomName}:\n"${voiceTranscript}"` });
    } else {
      return reply({ ok: false, error: 'Provide either a voice recording or a spoken transcript.' }, 400);
    }
  }

  // Primary path: Gemini 2.5 Flash
  if (hasGemini) {
    try {
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
      const upstream = await fetcher(geminiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: buildSystemInstruction(mode, roomName, existingItems) }] },
          contents: [{ role: 'user', parts }],
          generationConfig: {
            temperature: 0.15,
            responseMimeType: 'application/json',
            responseSchema: RESPONSE_SCHEMA
          }
        }),
        signal: AbortSignal.timeout(55000)
      });

      if (!upstream.ok) {
        return reply({ ok: false, error: `AI service returned HTTP ${upstream.status}. Please try again.` }, 502);
      }
      const payload = await upstream.json();
      const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
      let parsedItems;
      try {
        parsedItems = JSON.parse(rawText);
      } catch {
        const cleanedJson = rawText.replace(/^```(?:json)?\s*|\s*```$/gi, '').trim();
        parsedItems = JSON.parse(cleanedJson);
      }
      if (!Array.isArray(parsedItems)) throw new Error('Expected JSON array');

      const incoming = parsedItems.map(item => normalizeItem({ ...item, source: mode }, mode));
      const merged = mergeInventoryItems(existingItems, incoming);
      return reply({
        ok: true,
        mode: 'gemini',
        model,
        ...merged
      }, 200);
    } catch {
      return reply({ ok: false, error: 'We could not finish analyzing right now. Please try again.' }, 502);
    }
  }

  // Fallback path when GEMINI_API_KEY is not yet configured on Cloudflare Pages
  if (mode === 'voice' && voiceTranscript) {
    const incoming = parseVoiceTranscript(voiceTranscript, roomName);
    if (!incoming.length) {
      return reply({ ok: false, error: 'No items detected in that voice note. Try naming items separated by commas or "and".' }, 400);
    }
    const merged = mergeInventoryItems(existingItems, incoming);
    return reply({
      ok: true,
      mode: 'legacy-transcript',
      notice: 'Parsed from voice transcript. Configure GEMINI_API_KEY on Cloudflare Pages to add automatic RCV retail estimates.',
      ...merged
    }, 200);
  }

  if (mode === 'photos' && legacyEnabled) {
    try {
      const promptHint = `${roomName} (IMPORTANT: Estimate brand-new retail Replacement Cost Value (RCV) in USD for an NC HO-3 Replacement Cost policy—NOT used or depreciated Actual Cash Value. When quantity > 1, "estimatedValue" MUST be the unit price for 1 single item so quantity * estimatedValue equals the line total.)`;
      const upstream = await fetcher(LEGACY_INVENTORY_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ images: legacyImages, roomName: promptHint }),
        signal: AbortSignal.timeout(45000)
      });
      if (!upstream.ok) {
        return reply({ ok: false, error: 'Photo analyzer is temporarily unavailable. Please try again.' }, 502);
      }
      const rawList = await upstream.json();
      if (!Array.isArray(rawList)) {
        return reply({ ok: false, error: 'Unexpected analyzer response.' }, 502);
      }
      const incoming = rawList.map(item => normalizeItem({ ...item, source: 'photos' }, 'photos'));
      const merged = mergeInventoryItems(existingItems, incoming);
      return reply({
        ok: true,
        mode: 'legacy',
        ...merged
      }, 200);
    } catch {
      return reply({ ok: false, error: 'We could not read those photos clearly. Try a brighter photo or add an item manually.' }, 502);
    }
  }

  return reply({
    ok: false,
    code: 'gemini-key-required',
    error: 'Video walkthrough, audio transcription, and receipt OCR require GEMINI_API_KEY to be configured on Cloudflare Pages. Photo analysis and voice dictation are available now.'
  }, 503);
}

export const onRequest = context => handleAnalyze(context);
