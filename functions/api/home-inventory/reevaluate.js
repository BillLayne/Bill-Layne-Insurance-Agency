// Same-origin Search-Grounded retail Replacement Cost Value (RCV) verification endpoint.
// Primary path uses Gemini 2.5 Flash + Google Search Grounding (when GEMINI_API_KEY is set).
// Fallback path proxies server-side to the legacy /api/reevaluate endpoint.

import { classifySubLimit } from './analyze.js';

const LEGACY_REEVALUATE_URL = 'https://home-inventory-bi2.pages.dev/api/reevaluate';
const DEFAULT_MODEL = 'gemini-2.5-flash';
const MAX_BODY = 16 * 1024;

const reply = (body, status = 200) => Response.json(body, {
  status,
  headers: {
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow',
    'X-Content-Type-Options': 'nosniff'
  }
});

const cleanText = (v, max = 300) =>
  typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';

function extractJsonObject(text) {
  if (typeof text !== 'string') return null;
  const trimmed = text.replace(/^```(?:json)?\s*|\s*```$/gi, '').trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try { return JSON.parse(trimmed.slice(start, end + 1)); } catch { return null; }
    }
    return null;
  }
}

export async function handleReevaluate({ request, env = {} }, fetcher = fetch) {
  if (request.method !== 'POST') return reply({ ok: false, error: 'Use POST.' }, 405);
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return reply({ ok: false, error: 'Origin not allowed.' }, 403);
  }
  if (!request.headers.get('content-type')?.startsWith('application/json')) {
    return reply({ ok: false, error: 'Use application/json.' }, 415);
  }
  if (Number(request.headers.get('content-length')) > MAX_BODY) {
    return reply({ ok: false, error: 'Request too large.' }, 413);
  }

  if (env.HOME_INVENTORY_RATE_LIMITER) {
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const { success } = await env.HOME_INVENTORY_RATE_LIMITER.limit({ key: ip });
    if (!success) return reply({ ok: false, error: 'Too many requests. Please wait a moment.' }, 429);
  }

  let data;
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > MAX_BODY) {
      return reply({ ok: false, error: 'Request too large.' }, 413);
    }
    data = JSON.parse(raw);
  } catch {
    return reply({ ok: false, error: 'Invalid JSON.' }, 400);
  }

  const itemName = cleanText(data?.itemName, 160);
  const brand = cleanText(data?.brand, 80);
  const modelName = cleanText(data?.model, 80);
  const condition = cleanText(data?.condition, 24) || 'Good';
  const notes = cleanText(data?.notes, 300);
  const originalRationale = cleanText(data?.originalRationale, 300);
  if (!itemName) return reply({ ok: false, error: 'Item name is required.' }, 400);

  const queryLabel = [brand, modelName, itemName].filter(Boolean).join(' ');
  const legacyEnabled = env.HOME_INVENTORY_LEGACY_FALLBACK !== 'false';
  const geminiModel = cleanText(env.HOME_INVENTORY_GEMINI_MODEL, 60) || DEFAULT_MODEL;

  if (env.GEMINI_API_KEY) {
    try {
      const prompt = [
        `Find the current brand-new US retail Replacement Cost Value (RCV) in USD for 1 single unit of: "${queryLabel}".`,
        notes ? `Extra item details: ${notes}` : '',
        `Item condition "${condition}" should only be used to gauge comparable quality tier—do NOT return used/pawn-shop prices. Always return brand-new retail replacement cost for a North Carolina HO-3 Replacement Cost policy.`,
        'Respond strictly with a JSON object (no extra commentary) containing: {"estimatedValue": number, "valuationRationale": string, "retailSource": string}'
      ].filter(Boolean).join('\n');

      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
      const upstream = await fetcher(geminiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          tools: [{ google_search: {} }],
          generationConfig: { temperature: 0.1 }
        }),
        signal: AbortSignal.timeout(30000)
      });

      if (!upstream.ok) {
        return reply({ ok: false, error: `Retail lookup returned HTTP ${upstream.status}.` }, 502);
      }

      const payload = await upstream.json();
      const cand = payload?.candidates?.[0];
      const text = cand?.content?.parts?.map(p => p.text || '').join('\n') || '';
      const parsed = extractJsonObject(text);
      const val = Number(parsed?.estimatedValue);
      if (!parsed || !Number.isFinite(val) || val < 0) {
        return reply({ ok: false, error: 'Could not determine a grounded retail price.' }, 502);
      }

      const chunks = Array.isArray(cand?.groundingMetadata?.groundingChunks)
        ? cand.groundingMetadata.groundingChunks
        : [];
      const firstWeb = chunks.find(c => c?.web?.title || c?.web?.uri)?.web;
      const retailSource = cleanText(
        parsed.retailSource || (firstWeb ? `${firstWeb.title || ''} ${firstWeb.uri || ''}` : ''),
        220
      );
      const subLimitCategory = classifySubLimit({ name: itemName, brand, model: modelName, notes });

      return reply({
        ok: true,
        mode: 'gemini',
        grounded: true,
        estimatedValue: Math.round(val * 100) / 100,
        valuationRationale: cleanText(parsed.valuationRationale, 400) || 'Verified against current US retail replacement pricing.',
        retailSource,
        subLimitCategory
      }, 200);
    } catch {
      return reply({ ok: false, error: 'Retail price verification failed. Please try again.' }, 502);
    }
  }

  if (legacyEnabled) {
    try {
      const upstream = await fetcher(LEGACY_REEVALUATE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itemName: queryLabel,
          condition,
          originalRationale: `${originalRationale || 'N/A'} | IMPORTANT: Estimate brand-new retail Replacement Cost Value (RCV) in USD for 1 single unit of this item for a North Carolina HO-3 Replacement Cost policy (do NOT use pawn-shop or depreciated used market value).`
        }),
        signal: AbortSignal.timeout(25000)
      });
      if (!upstream.ok) return reply({ ok: false, error: 'Price estimate service unavailable.' }, 502);
      const out = await upstream.json();
      const val = Number(out?.estimatedValue);
      if (!Number.isFinite(val)) return reply({ ok: false, error: 'Unexpected price response.' }, 502);
      const subLimitCategory = classifySubLimit({ name: itemName, brand, model: modelName, notes });
      return reply({
        ok: true,
        mode: 'legacy',
        grounded: false,
        estimatedValue: Math.round(val * 100) / 100,
        valuationRationale: cleanText(out.valuationRationale, 400) || 'AI-estimated brand-new Replacement Cost Value (RCV).',
        retailSource: '',
        subLimitCategory
      }, 200);
    } catch {
      return reply({ ok: false, error: 'Price estimate service unavailable.' }, 502);
    }
  }

  return reply({ ok: false, error: 'Price verification is not configured.' }, 503);
}

export const onRequest = context => handleReevaluate(context);
