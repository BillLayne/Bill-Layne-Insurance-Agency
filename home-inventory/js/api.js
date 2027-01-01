// Same-origin API client for /api/home-inventory/* and /api/home-property.

export async function checkCapabilities() {
  try {
    const res = await fetch('/api/home-inventory/analyze?health=1', { cache: 'no-store' });
    if (!res.ok) throw new Error('offline');
    return await res.json();
  } catch {
    return {
      ok: false,
      mode: 'preview',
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
  }
}

export async function analyzeRoomMedia(payload) {
  const res = await fetch('/api/home-inventory/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  let data;
  try { data = await res.json(); } catch { data = null; }
  if (!res.ok || !data?.ok) {
    const err = new Error(data?.error || `Analysis failed (HTTP ${res.status}).`);
    err.status = res.status;
    err.code = data?.code || '';
    throw err;
  }
  return data;
}

export async function reevaluateItem(item) {
  const res = await fetch('/api/home-inventory/reevaluate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      itemName: item.name,
      brand: item.brand || '',
      model: item.model || '',
      condition: item.condition || 'Good',
      notes: item.notes || '',
      originalRationale: item.valuationRationale || ''
    })
  });
  let data;
  try { data = await res.json(); } catch { data = null; }
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || `Price check failed (HTTP ${res.status}).`);
  }
  return data;
}

export async function lookupNcProperty(address) {
  const res = await fetch('/api/home-property', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ address })
  });
  let data;
  try { data = await res.json(); } catch { data = null; }
  if (!res.ok) {
    throw new Error(data?.error || 'Could not look up that NC address right now.');
  }
  return Array.isArray(data?.matches) ? data.matches : [];
}

export async function submitToAgency(payload) {
  const res = await fetch('/api/home-inventory/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  let data;
  try { data = await res.json(); } catch { data = null; }
  if (!res.ok || !data?.ok) {
    const err = new Error(data?.error || `Could not send report (HTTP ${res.status}).`);
    err.status = res.status;
    err.code = data?.status || '';
    throw err;
  }
  return data;
}
