// Home Inventory (/home-inventory/) -> Bill Layne Insurance via BLI Mail Gateway.
// Mirrors the security, health check, and ASCII-safe HTML rules of functions/api/accident-report.js.

const MAX_BODY = 16 * 1024 * 1024;
const MAX_PDF_BYTES = 8 * 1024 * 1024;
const MAIL_PAGE = 'https://mail.billlayneinsurance.com';
const HEALTH_SECONDS = 120;

const reply = (body, status = 200) => Response.json(body, {
  status,
  headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }
});

// Gmail corrupts astral characters; everything non-ASCII goes out as a numeric entity.
const esc = s => String(s ?? '')
  .replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  .replace(/[^\x00-\x7F]/gu, c => '&#x' + c.codePointAt(0).toString(16) + ';');

const ascii = s => String(s ?? '').replace(/[\u{10000}-\u{10FFFF}]/gu, '').replace(/[\r\n]+/g, ' ').trim();
const money = n => '$' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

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
    if (size > MAX_BODY) { await reader.cancel(); throw new Error('too-large'); }
    raw += decoder.decode(value, { stream: true });
  }
  return raw + decoder.decode();
}

function makeRef() {
  const d = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York', year: '2-digit', month: '2-digit', day: '2-digit'
  }).format(new Date()).replace(/-/g, '');
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return 'INV-' + d + '-' + Array.from(bytes, b => chars[b % chars.length]).join('');
}

function approxBase64Bytes(b64) {
  const pad = b64.endsWith('==') ? 2 : (b64.endsWith('=') ? 1 : 0);
  return Math.max(0, Math.floor((b64.length * 3) / 4) - pad);
}

function buildEmailHtml(p) {
  const row = (label, v) => v
    ? `<tr><td style="padding:6px 10px;color:#5a6779;font:600 13px Arial,sans-serif;white-space:nowrap;vertical-align:top">${esc(label)}</td><td style="padding:6px 10px;font:14px Arial,sans-serif;color:#1c2b41">${esc(v)}</td></tr>`
    : '';

  const roomRows = p.rooms.map(r =>
    `<tr><td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;font:13px Arial,sans-serif;color:#0f172a">${esc(r.name)}</td><td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;text-align:center;font:13px Arial,sans-serif;color:#475569">${esc(String(r.itemCount))}</td><td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font:700 13px Arial,sans-serif;color:#003f87">${esc(money(r.totalValue))}</td></tr>`
  ).join('');

  const subRows = p.subLimits.map(s =>
    `<tr><td style="padding:6px 10px;border-bottom:1px solid #fde68a;font:13px Arial,sans-serif;color:#78350f">${esc(s.label)}</td><td style="padding:6px 10px;border-bottom:1px solid #fde68a;text-align:right;font:13px Arial,sans-serif;color:#78350f">${esc(s.capLabel)}</td><td style="padding:6px 10px;border-bottom:1px solid #fde68a;text-align:right;font:700 13px Arial,sans-serif;color:${s.overage > 0 ? '#b91c1c' : '#0f172a'}">${esc(money(s.totalValue))}${s.overage > 0 ? ' (OVER by ' + esc(money(s.overage)) + ')' : ''}</td></tr>`
  ).join('');

  const gapLine = p.currentCoverageC > 0
    ? (p.suggestedLimit > p.currentCoverageC
      ? `<p style="margin:8px 0 0;font:700 14px Arial,sans-serif;color:#b91c1c">Estimated Coverage C Gap: ${esc(money(p.suggestedLimit - p.currentCoverageC))} (Current: ${esc(money(p.currentCoverageC))} vs. Suggested: ${esc(money(p.suggestedLimit))})</p>`
      : `<p style="margin:8px 0 0;font:700 14px Arial,sans-serif;color:#047857">Current Coverage C (${esc(money(p.currentCoverageC))}) meets or exceeds suggested ${esc(money(p.suggestedLimit))}.</p>`)
    : '';

  return `<!doctype html><html><body style="margin:0;background:#f2f0ea;padding:20px 0">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#fff;border:1px solid #dfe3ea;border-radius:12px">
  <tr><td style="background:#003f87;color:#fff;padding:18px 22px;border-radius:12px 12px 0 0;font:800 20px Arial,sans-serif">Home Inventory Review Request ${esc(p.ref)}</td></tr>
  <tr><td style="padding:16px 12px 6px">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
      ${row('Name', p.name)}
      ${row('Phone', p.phone)}
      ${row('Email', p.email)}
      ${row('Property', p.address)}
      ${row('Policy / Notes', p.notes)}
    </table>
  </td></tr>
  <tr><td style="padding:12px 22px">
    <div style="background:#e6effa;border:1px solid #99c1eb;border-radius:8px;padding:12px 14px">
      <div style="font:700 12px Arial,sans-serif;color:#003f87;text-transform:uppercase">Coverage C Summary (RCV)</div>
      <div style="font:14px Arial,sans-serif;color:#0f172a;margin-top:4px">Itemized Inventory: <strong>${esc(money(p.itemizedTotal))}</strong> | +20% Buffer: <strong>${esc(money(p.bufferAmount))}</strong></div>
      <div style="font:800 18px Arial,sans-serif;color:#001d42;margin-top:4px">Suggested Coverage C Limit: ${esc(money(p.suggestedLimit))}</div>
      ${gapLine}
    </div>
  </td></tr>
  ${roomRows ? `<tr><td style="padding:6px 22px 12px"><div style="font:700 13px Arial,sans-serif;color:#0f172a;margin-bottom:6px">Room &amp; Collection Breakdown</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;border-radius:6px">${roomRows}</table></td></tr>` : ''}
  ${subRows ? `<tr><td style="padding:6px 22px 14px"><div style="font:700 13px Arial,sans-serif;color:#92400e;margin-bottom:6px">NC HO-3 Special Sub-Limits Flagged</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fffbeb;border:1px solid #fde68a;border-radius:6px">${subRows}</table></td></tr>` : ''}
  ${p.pdfAttachment ? `<tr><td style="padding:4px 22px 14px;font:13px Arial,sans-serif;color:#475569">PDF Report Attached: ${esc(p.pdfAttachment.name)}</td></tr>` : ''}
  <tr><td style="padding:12px 22px;border-top:1px solid #dfe3ea;font:12px Arial,sans-serif;color:#5a6779">Sent from the Home Inventory AI Tool at billlayneinsurance.com/home-inventory/. Estimates are AI-assisted planning figures.</td></tr>
</table></td></tr></table></body></html>`;
}

async function sendSms(env, p, fetcher) {
  const smsTo = env.HOME_INVENTORY_SMS_TO || env.ACCIDENT_SMS_TO;
  if (!env.TWILIO_SID || !env.TWILIO_TOKEN || !env.TWILIO_FROM || !smsTo) return 'skipped';
  const body = ascii([
    'HOME INVENTORY',
    p.name,
    p.phone || p.email,
    'Suggested C: ' + money(p.suggestedLimit),
    p.subLimits.some(s => s.overage > 0) ? 'SUB-LIMIT ALERT' : '',
    p.ref
  ].filter(Boolean).join(' / ')).slice(0, 300);
  try {
    const r = await fetcher(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(env.TWILIO_SID)}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: 'Basic ' + btoa(env.TWILIO_SID + ':' + env.TWILIO_TOKEN),
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: new URLSearchParams({ To: smsTo, From: env.TWILIO_FROM, Body: body }),
      signal: AbortSignal.timeout(15000)
    });
    return r.ok ? 'sent' : 'failed';
  } catch {
    return 'failed';
  }
}

export async function inventorySubmitHealth({ request, env = {}, waitUntil }, fetcher = fetch, cache = (typeof caches !== 'undefined' && caches.default) || null) {
  const key = new Request(new URL(request.url).origin + '/api/home-inventory/submit?health=1');
  const headers = {
    'Cache-Control': 'public, max-age=' + HEALTH_SECONDS,
    'X-Robots-Tag': 'noindex',
    'Access-Control-Allow-Origin': MAIL_PAGE,
    'Vary': 'Origin'
  };
  try { const hit = cache && await cache.match(key); if (hit) return hit; } catch { /* ignore cache miss */ }
  const to = String(env.HOME_INVENTORY_TO || 'Save@BillLayneInsurance.com').trim();
  const out = { ok: true, connected: false, ready: false, scope: null, version: null };
  if (env.BLI_MAIL_GATEWAY_URL && env.BLI_MAIL_GATEWAY_SECRET) {
    try {
      const upstream = await fetcher(env.BLI_MAIL_GATEWAY_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ secret: env.BLI_MAIL_GATEWAY_SECRET, mode: 'ping' }),
        redirect: 'follow',
        signal: AbortSignal.timeout(20000)
      });
      const r = await upstream.json();
      if (upstream.ok && r?.ok === true && r.mode === 'ping') {
        out.connected = true;
        out.scope = ['full', 'draft', 'agency'].includes(r.scope) ? r.scope : 'full';
        out.version = typeof r.version === 'string' ? r.version.slice(0, 10) : null;
        out.ready = out.scope === 'full' || (out.scope === 'agency' && /^[^\s@<>]+@billlayneinsurance\.com$/i.test(to));
      }
    } catch { /* unreachable */ }
  }
  const res = Response.json(out, { status: 200, headers });
  try { if (cache) { const put = cache.put(key, res.clone()); if (waitUntil) waitUntil(put); else await put; } } catch { /* best effort */ }
  return res;
}

export async function handleInventorySubmit({ request, env = {}, waitUntil }, fetcher = fetch) {
  if (request.method === 'GET' && new URL(request.url).searchParams.has('health')) {
    return inventorySubmitHealth({ request, env, waitUntil }, fetcher);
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
  if (!env.BLI_MAIL_GATEWAY_URL || !env.BLI_MAIL_GATEWAY_SECRET) {
    return reply({ ok: false, status: 'not-connected', error: 'Direct email delivery is not connected yet.' }, 503);
  }

  let data;
  try {
    data = JSON.parse(await readLimited(request));
  } catch (err) {
    return reply({ ok: false, error: err.message === 'too-large' ? 'Payload too large.' : 'Invalid JSON.' }, err.message === 'too-large' ? 413 : 400);
  }

  const str = (v, max) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
  const num = v => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 0; };

  const name = str(data?.name, 140);
  const email = str(data?.email, 254);
  const phone = str(data?.phone, 50);
  const address = str(data?.address, 240);
  const notes = str(data?.notes, 2000);
  if (!name || (!email && !phone)) {
    return reply({ ok: false, error: 'Please include your name and either an email address or phone number.' }, 400);
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return reply({ ok: false, error: 'Please enter a valid email address.' }, 400);
  }

  const rooms = (Array.isArray(data?.rooms) ? data.rooms : []).slice(0, 60).map(r => ({
    name: str(r?.name, 100) || 'Room',
    itemCount: Math.max(0, Math.round(Number(r?.itemCount) || 0)),
    totalValue: num(r?.totalValue)
  }));

  const subLimits = (Array.isArray(data?.subLimits) ? data.subLimits : []).slice(0, 12).map(s => ({
    label: str(s?.label, 80),
    capLabel: str(s?.capLabel, 40),
    totalValue: num(s?.totalValue),
    overage: num(s?.overage)
  })).filter(s => s.label && s.totalValue > 0);

  let pdfAttachment = null;
  if (data?.pdf && typeof data.pdf.base64 === 'string') {
    const cleanB64 = data.pdf.base64.replace(/^data:application\/pdf;base64,/i, '').replace(/\s+/g, '');
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(cleanB64) || approxBase64Bytes(cleanB64) > MAX_PDF_BYTES) {
      return reply({ ok: false, error: 'PDF attachment is invalid or exceeds 8 MB.' }, 400);
    }
    pdfAttachment = {
      name: (str(data.pdf.name, 120) || 'home-inventory-report.pdf').replace(/[^a-zA-Z0-9._-]/g, '_'),
      mimeType: 'application/pdf',
      base64: cleanB64
    };
  }

  const itemizedTotal = num(data?.itemizedTotal);
  const bufferAmount = num(data?.bufferAmount);
  const suggestedLimit = num(data?.suggestedLimit) || (itemizedTotal + bufferAmount);
  const currentCoverageC = num(data?.currentCoverageC);
  const ref = makeRef();

  const payload = {
    ref, name, email, phone, address, notes,
    itemizedTotal, bufferAmount, suggestedLimit, currentCoverageC,
    rooms, subLimits, pdfAttachment
  };

  const to = String(env.HOME_INVENTORY_TO || 'Save@BillLayneInsurance.com').trim();
  const subject = ascii(`Home Inventory Review ${ref} - ${name}${address ? ' (' + address + ')' : ''}`);
  const plainBody = ascii([
    `Home Inventory Review Request ${ref}`,
    `Name: ${name}`,
    phone ? `Phone: ${phone}` : '',
    email ? `Email: ${email}` : '',
    address ? `Property: ${address}` : '',
    `Suggested Coverage C: ${money(suggestedLimit)} (Itemized ${money(itemizedTotal)} + 20% Buffer ${money(bufferAmount)})`,
    currentCoverageC > 0 ? `Current Coverage C: ${money(currentCoverageC)}` : '',
    notes ? `Notes: ${notes}` : ''
  ].filter(Boolean).join('\n'));

  try {
    const gatewayBody = {
      secret: env.BLI_MAIL_GATEWAY_SECRET,
      mode: 'send',
      to,
      subject,
      htmlBody: buildEmailHtml(payload),
      plainBody,
      attachments: pdfAttachment ? [pdfAttachment] : []
    };
    const upstream = await fetcher(env.BLI_MAIL_GATEWAY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(gatewayBody),
      redirect: 'follow',
      signal: AbortSignal.timeout(45000)
    });
    const out = await upstream.json();
    if (!upstream.ok || out?.ok !== true) {
      return reply({ ok: false, status: 'gateway-error', error: 'We could not send your report right now. You can download the PDF instead.' }, 502);
    }
    const smsStatus = await sendSms(env, payload, fetcher);
    return reply({
      ok: true,
      ref,
      attached: Boolean(pdfAttachment),
      sms: smsStatus
    }, 200);
  } catch {
    return reply({ ok: false, status: 'gateway-error', error: 'We could not send your report right now. You can download the PDF instead.' }, 502);
  }
}

export const onRequest = context => handleInventorySubmit(context);
