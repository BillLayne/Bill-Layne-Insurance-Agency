/**
 * Home Inventory AI v2 Cloudflare Pages Functions test suite.
 * Runs the real functions in Node with stand-in fetchers — no live API calls or emails sent.
 *
 *   node tools/home-inventory-tests/home-inventory.test.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const fnDir = path.resolve(here, '..', '..', 'functions', 'api', 'home-inventory');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hi-test-'));

// Copy ES modules into a temp dir with .mjs extension so Node loads them directly regardless of package.json
for (const name of ['analyze.js', 'reevaluate.js', 'submit.js']) {
  let code = fs.readFileSync(path.join(fnDir, name), 'utf8');
  code = code.replace(/from '\.\/analyze\.js'/g, "from './analyze.mjs'");
  fs.writeFileSync(path.join(tmpDir, name.replace(/\.js$/, '.mjs')), code, 'utf8');
}

const analyzeMod = await import(pathToFileURL(path.join(tmpDir, 'analyze.mjs')).href);
const reevalMod = await import(pathToFileURL(path.join(tmpDir, 'reevaluate.mjs')).href);
const submitMod = await import(pathToFileURL(path.join(tmpDir, 'submit.mjs')).href);

const results = [];
const check = (name, pass, info) => {
  results.push({ name, pass: Boolean(pass) });
  console.log((pass ? '  PASS ' : '  FAIL ') + name + (!pass && info !== undefined ? ' -> ' + JSON.stringify(info) : ''));
};

const ORIGIN = 'https://www.billlayneinsurance.com';
const SAMPLE_JPEG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==';

const post = (url, body, origin = ORIGIN, contentType = 'application/json') =>
  new Request(url, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': contentType },
    body: typeof body === 'string' ? body : JSON.stringify(body)
  });

console.log('\n--- analyze.js ---');
{
  // Health check: legacy vs gemini
  let r = await analyzeMod.handleAnalyze({ request: new Request(`${ORIGIN}/api/home-inventory/analyze?health=1`), env: {} });
  let b = await r.json();
  check('health without GEMINI_API_KEY reports legacy mode', r.status === 200 && b.ok && b.mode === 'legacy' && b.capabilities.photo === true && b.capabilities.video === false, b);

  r = await analyzeMod.handleAnalyze({ request: new Request(`${ORIGIN}/api/home-inventory/analyze?health=1`), env: { GEMINI_API_KEY: 'secret-key-never-leak' } });
  b = await r.json();
  check('health with GEMINI_API_KEY reports gemini mode & leaks no secret', r.status === 200 && b.mode === 'gemini' && b.capabilities.video === true && b.capabilities.boundingBoxes === true && !JSON.stringify(b).includes('secret-key'), b);

  // Origin, method, content-type guards
  r = await analyzeMod.handleAnalyze({ request: new Request(`${ORIGIN}/api/home-inventory/analyze`, { method: 'GET' }), env: {} });
  check('GET without ?health=1 returns 405', r.status === 405, r.status);

  r = await analyzeMod.handleAnalyze({ request: post(`${ORIGIN}/api/home-inventory/analyze`, { mode: 'photos', images: [SAMPLE_JPEG] }, 'https://evil.example'), env: {} });
  check('cross-origin POST returns 403', r.status === 403, r.status);

  r = await analyzeMod.handleAnalyze({ request: post(`${ORIGIN}/api/home-inventory/analyze`, '{}', ORIGIN, 'text/plain'), env: {} });
  check('wrong content-type returns 415', r.status === 415, r.status);

  // Sub-limit classifier
  check('classifySubLimit detects jewelry', analyzeMod.classifySubLimit({ name: '14k Gold Diamond Ring' }) === 'jewelry_watches_furs');
  check('classifySubLimit detects firearms', analyzeMod.classifySubLimit({ name: 'Remington 870 Shotgun' }) === 'firearms');
  check('classifySubLimit detects silverware', analyzeMod.classifySubLimit({ name: 'Sterling Silver Flatware Set' }) === 'silverware');
  check('classifySubLimit keeps sofa standard', analyzeMod.classifySubLimit({ name: 'Sectional Sofa' }) === 'none');

  // Non-destructive merge preserving manual edits
  const merged = analyzeMod.mergeInventoryItems(
    [{ id: 'keep-1', name: 'Samsung TV', condition: 'Good', quantity: 1, estimatedValue: 1850, notes: 'Receipt in folder', manualEdited: true, subLimitCategory: 'none', isSpecialty: false }],
    [
      { matchedExistingId: 'keep-1', name: 'Samsung QN65Q80C 65-inch TV', brand: 'Samsung', model: 'QN65Q80C', serialNumber: 'SN123', condition: 'Good', quantity: 1, estimatedValue: 999, photoIndex: 0, box2d: [100, 120, 480, 760], subLimitCategory: 'none', isSpecialty: false, valuationRationale: 'Retail' },
      { name: 'Gold Rolex Submariner Watch', condition: 'Like New', quantity: 1, estimatedValue: 12000, subLimitCategory: 'jewelry_watches_furs', isSpecialty: true, valuationRationale: 'Luxury watch RCV' }
    ]
  );
  const tv = merged.items.find(i => i.id === 'keep-1');
  const watch = merged.items.find(i => i.name.includes('Rolex'));
  check('merge preserves manually edited price & notes while enriching model/serial/box2d', tv.estimatedValue === 1850 && tv.notes === 'Receipt in folder' && tv.model === 'QN65Q80C' && tv.serialNumber === 'SN123' && Array.isArray(tv.box2d), tv);
  check('merge adds new specialty item with counts', merged.addedCount === 1 && merged.updatedCount === 1 && watch?.subLimitCategory === 'jewelry_watches_furs', merged);

  // Gemini photo mode with bounding box
  let calledUrl = '';
  const fakeGeminiFetch = async (url, init) => {
    calledUrl = url;
    const body = JSON.parse(init.body);
    if (!body.systemInstruction?.parts?.[0]?.text?.includes('Replacement Cost Value')) throw new Error('missing system instruction');
    return Response.json({
      candidates: [{
        content: {
          parts: [{
            text: JSON.stringify([{
              name: 'LG 65-inch OLED TV',
              brand: 'LG',
              model: 'C4',
              condition: 'Like New',
              quantity: 1,
              estimatedValue: 1699.99,
              subLimitCategory: 'none',
              isSpecialty: false,
              valuationRationale: 'Current US retail RCV',
              photoIndex: 0,
              box2d: [120, 200, 560, 800]
            }])
          }]
        }
      }]
    });
  };
  r = await analyzeMod.handleAnalyze({
    request: post(`${ORIGIN}/api/home-inventory/analyze`, { mode: 'photos', roomName: 'Living Room', images: [SAMPLE_JPEG] }),
    env: { GEMINI_API_KEY: 'test-gemini-key' }
  }, fakeGeminiFetch);
  b = await r.json();
  check('Gemini photo path returns structured item with box2d & systemInstruction', r.status === 200 && b.mode === 'gemini' && b.items[0].box2d.length === 4 && calledUrl.includes('gemini-2.5-flash'), b);

  // Legacy photo fallback
  const fakeLegacyFetch = async () => Response.json([{ name: 'Leather Sofa', condition: 'Good', estimatedValue: 2200, quantity: 1, isSpecialty: false, notes: 'Brown', valuationRationale: 'Retail RCV' }]);
  r = await analyzeMod.handleAnalyze({
    request: post(`${ORIGIN}/api/home-inventory/analyze`, { mode: 'photos', roomName: 'Den', images: [SAMPLE_JPEG] }),
    env: {}
  }, fakeLegacyFetch);
  b = await r.json();
  check('legacy fallback proxies server-side and normalizes items', r.status === 200 && b.mode === 'legacy' && b.items[0].name === 'Leather Sofa', b);

  // Voice transcript fallback works without GEMINI_API_KEY
  r = await analyzeMod.handleAnalyze({
    request: post(`${ORIGIN}/api/home-inventory/analyze`, { mode: 'voice', roomName: 'Closet', transcript: '20 dress shirts, DeWalt 20V drill set $299, and a gold ring $1,800' }),
    env: {}
  });
  b = await r.json();
  check('voice transcript fallback parses quantities, prices, and jewelry sub-limit', r.status === 200 && b.mode === 'legacy-transcript' && b.items.length === 3 && b.items[0].quantity === 20 && b.items[2].subLimitCategory === 'jewelry_watches_furs', b);

  // Receipt without GEMINI_API_KEY returns helpful 503
  r = await analyzeMod.handleAnalyze({
    request: post(`${ORIGIN}/api/home-inventory/analyze`, { mode: 'receipt', roomName: 'Kitchen', image: SAMPLE_JPEG }),
    env: {}
  });
  b = await r.json();
  check('receipt OCR without GEMINI_API_KEY returns 503 gemini-key-required', r.status === 503 && b.code === 'gemini-key-required', b);
}

console.log('\n--- reevaluate.js ---');
{
  let r = await reevalMod.handleReevaluate({ request: post(`${ORIGIN}/api/home-inventory/reevaluate`, { itemName: 'TV' }, 'https://bad.origin'), env: {} });
  check('reevaluate cross-origin returns 403', r.status === 403, r.status);

  const fakeGrounded = async (url, init) => {
    const body = JSON.parse(init.body);
    if (!body.tools?.[0]?.google_search) throw new Error('missing google_search tool');
    return Response.json({
      candidates: [{
        content: { parts: [{ text: '```json\n{"estimatedValue": 1499.99, "valuationRationale": "Best Buy US retail price", "retailSource": "BestBuy.com"}\n```' }] },
        groundingMetadata: { groundingChunks: [{ web: { title: 'Best Buy', uri: 'https://www.bestbuy.com' } }] }
      }]
    });
  };
  r = await reevalMod.handleReevaluate({
    request: post(`${ORIGIN}/api/home-inventory/reevaluate`, { itemName: '65-inch QLED TV', brand: 'Samsung', condition: 'Good' }),
    env: { GEMINI_API_KEY: 'test-gemini-key' }
  }, fakeGrounded);
  let b = await r.json();
  check('reevaluate uses Gemini Google Search Grounding and parses fenced JSON', r.status === 200 && b.grounded === true && b.estimatedValue === 1499.99 && b.retailSource === 'BestBuy.com', b);

  r = await reevalMod.handleReevaluate({
    request: post(`${ORIGIN}/api/home-inventory/reevaluate`, { itemName: '65-inch QLED TV', condition: 'Good' }),
    env: {}
  }, async () => Response.json({ estimatedValue: 1100, valuationRationale: 'Estimated RCV' }));
  b = await r.json();
  check('reevaluate falls back cleanly to legacy endpoint', r.status === 200 && b.mode === 'legacy' && b.estimatedValue === 1100, b);
}

console.log('\n--- submit.js ---');
{
  const ENV = { BLI_MAIL_GATEWAY_URL: 'https://gateway.invalid/exec', BLI_MAIL_GATEWAY_SECRET: 'test-secret-123456' };
  const fakeGateway = async (url, init) => {
    const body = JSON.parse(init.body);
    if (body.mode === 'ping') return Response.json({ ok: true, mode: 'ping', scope: 'agency', version: '1.4' });
    return Response.json({ ok: true, mode: 'send', attached: (body.attachments || []).length });
  };

  let r = await submitMod.inventorySubmitHealth({ request: new Request(`${ORIGIN}/api/home-inventory/submit?health=1`), env: ENV }, fakeGateway, null);
  let b = await r.json();
  check('submit health reports connected & ready for agency key', r.status === 200 && b.connected && b.ready && b.scope === 'agency', b);

  r = await submitMod.handleInventorySubmit({ request: post(`${ORIGIN}/api/home-inventory/submit`, { name: 'Test', email: 't@example.com' }, 'https://evil.example'), env: ENV }, fakeGateway);
  check('submit cross-origin returns 403', r.status === 403, r.status);

  r = await submitMod.handleInventorySubmit({ request: post(`${ORIGIN}/api/home-inventory/submit`, { name: 'Test' }), env: ENV }, fakeGateway);
  check('submit without phone or email returns 400', r.status === 400, r.status);

  r = await submitMod.handleInventorySubmit({ request: post(`${ORIGIN}/api/home-inventory/submit`, { name: 'Test', email: 'test@example.com' }), env: {} }, fakeGateway);
  check('submit without mail gateway env vars returns 503', r.status === 503, r.status);

  r = await submitMod.handleInventorySubmit({
    request: post(`${ORIGIN}/api/home-inventory/submit`, {
      name: 'Jane Smith',
      email: 'jane@example.com',
      phone: '336-555-0100',
      address: '123 Maple St, Elkin, NC',
      itemizedTotal: 10000,
      bufferAmount: 2000,
      suggestedLimit: 12000,
      currentCoverageC: 8000,
      rooms: [{ name: 'Living Room', itemCount: 5, totalValue: 10000 }],
      subLimits: [{ label: 'Jewelry, Watches & Furs', capLabel: '$1,500 theft cap', totalValue: 3200, overage: 1700 }],
      pdf: { name: 'inventory.pdf', base64: 'JVBERi0xLjQK' }
    }),
    env: ENV
  }, fakeGateway);
  b = await r.json();
  check('submit sends via BLI Mail Gateway with PDF attachment & INV ref', r.status === 200 && b.ok && /^INV-\d{6}-[A-Z0-9]{4}$/.test(b.ref) && b.attached === true, b);
}

fs.rmSync(tmpDir, { recursive: true, force: true });

const failed = results.filter(r => !r.pass);
console.log(`\nSummary: ${results.length - failed.length}/${results.length} passed.`);
if (failed.length) process.exit(1);
