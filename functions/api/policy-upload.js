// Validate upload-policy submissions before forwarding them to the existing policy intake.
// Answers ok only after that intake confirms receipt, so the page never shows success early.
const BACKEND = 'https://script.google.com/macros/s/AKfycbwNgkzMPDQy2RFv9WI3kAOpk-pMdnPvr5pLa3Ex_aZqG03CUpJNT9mpd3L0eJAffNpB/exec';
const MAX_BODY = 30 * 1024 * 1024;
const MAX_FILE = 8 * 1024 * 1024;
const MAX_TOTAL = 12 * 1024 * 1024;
const MAX_FILES = 6;
const POLICY_TYPES = ['auto', 'home', 'both', 'other'];
const FILE_EXT = /\.(pdf|jpg|jpeg|png|heic|heif|webp)$/i;
const reply = (body, status) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

// Incoming requests (2026-12-05): after the backend confirms, hand a copy to Quote Template Studio
// in the background. Off unless both Pages secrets are set; any failure is ignored, so the
// customer's reply never waits on or depends on the Studio.
function sendToStudio(context, body) {
  const url = context.env?.QTS_INTAKE_URL, key = context.env?.QTS_INTAKE_CODE;
  if (!url || !key || typeof context.waitUntil !== 'function') return;
  context.waitUntil(fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-qts-intake-key': key },
    body: JSON.stringify(body), signal: AbortSignal.timeout(25000)
  }).then(r => { if (!r.ok) console.error('Studio intake answered ' + r.status); }).catch(() => console.error('Studio intake failed')));
}

// Uploads get no number from their intake, so the Studio copy gets its own: UPLOAD-YYMMDD-XXXX (Eastern date).
function uploadId() {
  const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: '2-digit', month: '2-digit', day: '2-digit' }).format(new Date()).replace(/-/g, '');
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const r = crypto.getRandomValues(new Uint8Array(6));
  return 'UPLOAD-' + d + '-' + Array.from(r, b => chars[b % chars.length]).join('');
}

async function readLimited(request) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error('invalid');
  const decoder = new TextDecoder();
  let raw = '';
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY) {
      await reader.cancel();
      throw new Error('too-large');
    }
    raw += decoder.decode(value, { stream: true });
  }
  return raw + decoder.decode();
}

// Same file rules as the page: PDFs, any image/*, or an allowed extension when the browser sends no type.
const allowedFile = (type, name) =>
  type === 'application/pdf' || /^image\/[a-z0-9.+-]+$/i.test(type) || FILE_EXT.test(name);

export async function onRequest(context) {
  const { request } = context;
  if (request.method !== 'POST') return reply({ ok: false }, 405);
  if (request.headers.get('origin') !== new URL(request.url).origin) return reply({ ok: false }, 403);
  if (!request.headers.get('content-type')?.startsWith('application/json')) return reply({ ok: false }, 415);
  if (Number(request.headers.get('content-length')) > MAX_BODY) return reply({ ok: false }, 413);

  let payload;
  try {
    const raw = await readLimited(request);
    const data = JSON.parse(raw);
    const field = (key, max, required = false) => {
      const value = data?.[key] ?? '';
      if (typeof value !== 'string' || value.length > max || (required && !value.trim())) throw new Error('invalid');
      return value.trim();
    };
    const list = data?.files ?? [];
    if (data?.formType !== 'policy-upload' || !POLICY_TYPES.includes(data?.policyType) ||
        !Array.isArray(list) || list.length > MAX_FILES) throw new Error('invalid');
    const email = field('email', 254, true);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('invalid');
    let total = 0;
    const files = list.map(file => {
      if (!file || typeof file.name !== 'string' || file.name.length > 200 ||
          typeof file.type !== 'string' || file.type.length > 100 || !allowedFile(file.type, file.name) ||
          typeof file.base64 !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(file.base64)) throw new Error('invalid');
      const bytes = Math.floor(file.base64.length * 3 / 4) - (file.base64.endsWith('==') ? 2 : file.base64.endsWith('=') ? 1 : 0);
      if (bytes < 1 || bytes > MAX_FILE) throw new Error('invalid');
      total += bytes;
      return { name: file.name, type: file.type, sizeKB: Math.max(1, Math.round(bytes / 1024)), base64: file.base64 };
    });
    if (total > MAX_TOTAL) return reply({ ok: false }, 413);
    // Birth dates (2026-12-05): a declarations page does not show them. Optional here so the
    // quote forms that share this endpoint keep working; the Upload page requires the first one.
    const isoDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
    const usDate = (iso) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;
    const dob = isoDate(data?.dob);
    const drivers = (Array.isArray(data?.drivers) ? data.drivers : []).slice(0, 6)
      .map(d => ({ name: typeof d?.name === 'string' ? d.name.trim().slice(0, 60) : '', dob: isoDate(d?.dob) }))
      .filter(d => d.dob);
    const dobLines = [];
    if (dob) dobLines.push(`Policyholder: ${usDate(dob)}`);
    drivers.forEach(d => dobLines.push(`${d.name || 'Another driver'}: ${usDate(d.dob)}`));
    const notesIn = field('notes', 6000);
    const notes = dobLines.length ? `DATES OF BIRTH\n${dobLines.join('\n')}${notesIn ? `\n\n${notesIn}` : ''}` : notesIn;
    payload = {
      formType: 'policy-upload', name: field('name', 150, true), phone: field('phone', 50, true), email,
      policyType: data.policyType, currentCarrier: field('currentCarrier', 150), renewalDate: field('renewalDate', 80),
      notes, dob, drivers, source: 'upload-policy-page'
    };
    // The page allows sending without a file; the intake's single-file fields mirror the first file when present.
    if (files.length) {
      Object.assign(payload, { files, fileName: files[0].name, fileType: files[0].type, fileSizeKB: files[0].sizeKB, fileBase64: files[0].base64 });
    }
  } catch (error) { return reply({ ok: false }, error.message === 'too-large' ? 413 : 400); }

  try {
    const upstream = await fetch(BACKEND, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload), redirect: 'follow', signal: AbortSignal.timeout(60000)
    });
    const result = await upstream.json();
    if (!upstream.ok || result?.status !== 'success' || result.formType !== 'policy-upload') {
      return reply({ ok: false, status: 'unconfirmed' }, 502);
    }
    const { files: sent, fileBase64, ...answers } = payload;
    sendToStudio(context, { id: uploadId(), quoteType: 'UPLOAD', receivedAt: new Date().toISOString(), answers, files: (sent || []).map(f => ({ name: f.name, type: f.type, base64: f.base64 })) });
    return reply({ ok: true, formType: 'policy-upload' }, 200);
  } catch { return reply({ ok: false, status: 'unconfirmed' }, 502); }
}
