// Real client-side PDF generator (lazy-loads pdf-lib on demand) with numbered bounding-box photo callouts,
// NC HO-3 special sub-limits table, Coverage C gap analysis, plus Excel-ready CSV export.

import { getSubLimitMeta, NC_SUBLIMITS } from './constants.js';
import { getMediaBlob } from './db.js';

const PDF_LIB_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js';
let pdfLibPromise = null;

function loadPdfLib() {
  if (window.PDFLib) return Promise.resolve(window.PDFLib);
  if (pdfLibPromise) return pdfLibPromise;
  pdfLibPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = PDF_LIB_CDN;
    s.async = true;
    s.onload = () => (window.PDFLib ? resolve(window.PDFLib) : reject(new Error('PDF library failed to initialize.')));
    s.onerror = () => reject(new Error('Could not load PDF library. Please check your internet connection.'));
    document.head.appendChild(s);
  });
  return pdfLibPromise;
}

const safeStr = s => String(s ?? '')
  .replace(/[\u2018\u2019]/g, "'")
  .replace(/[\u201C\u201D]/g, '"')
  .replace(/[\u2013\u2014]/g, '-')
  .replace(/\u2026/g, '...')
  .replace(/[^\x20-\x7E]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const money = n => '$' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const itemLine = it => (Number(it.estimatedValue) || 0) * Math.max(1, Number(it.quantity) || 1);
const groupTotal = g => (g.inventory || []).reduce((sum, it) => sum + itemLine(it), 0);

function wrapText(text, font, size, maxWidth) {
  const words = safeStr(text).split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(test, size) <= maxWidth) {
      line = test;
    } else {
      if (line) lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [''];
}

export function computeSummary(state) {
  const itemizedTotal = (state.rooms || []).reduce((s, r) => s + groupTotal(r), 0) +
    (state.collections || []).reduce((s, c) => s + groupTotal(c), 0);
  const bufferAmount = Math.round(itemizedTotal * 0.2 * 100) / 100;
  const suggestedLimit = Math.round((itemizedTotal + bufferAmount) * 100) / 100;
  const currentCoverageC = Number(state.customerInfo?.currentCoverageC) || 0;

  const buckets = new Map();
  const addItem = it => {
    const cat = it.subLimitCategory && it.subLimitCategory !== 'none'
      ? it.subLimitCategory
      : (it.isSpecialty ? 'fine_art_collectibles' : 'none');
    if (cat === 'none') return;
    if (!buckets.has(cat)) buckets.set(cat, { count: 0, totalValue: 0 });
    const b = buckets.get(cat);
    b.count += Math.max(1, Number(it.quantity) || 1);
    b.totalValue += itemLine(it);
  };
  (state.rooms || []).forEach(r => (r.inventory || []).forEach(addItem));
  (state.collections || []).forEach(c => (c.inventory || []).forEach(addItem));

  const subLimits = NC_SUBLIMITS
    .filter(s => s.id !== 'none' && buckets.has(s.id))
    .map(meta => {
      const b = buckets.get(meta.id);
      const totalValue = Math.round(b.totalValue * 100) / 100;
      const overage = meta.cap !== null && totalValue > meta.cap ? Math.round((totalValue - meta.cap) * 100) / 100 : 0;
      return {
        id: meta.id,
        label: meta.label,
        capLabel: meta.capLabel,
        cap: meta.cap,
        count: b.count,
        totalValue,
        overage
      };
    });

  return { itemizedTotal, bufferAmount, suggestedLimit, currentCoverageC, subLimits };
}

async function renderAnnotatedJpegBytes(blob, pins = [], maxWidth = 960) {
  return new Promise(resolve => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxWidth / Math.max(img.naturalWidth || 1, 1));
        const w = Math.max(1, Math.round((img.naturalWidth || 800) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || 600) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);

        // Draw numbered callout boxes from bounding-box detections
        pins.forEach(pin => {
          if (!Array.isArray(pin.box2d) || pin.box2d.length !== 4) return;
          const [ymin, xmin, ymax, xmax] = pin.box2d;
          const x = (xmin / 1000) * w;
          const y = (ymin / 1000) * h;
          const bw = Math.max(8, ((xmax - xmin) / 1000) * w);
          const bh = Math.max(8, ((ymax - ymin) / 1000) * h);
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = Math.max(2, Math.round(w / 320));
          ctx.strokeRect(x, y, bw, bh);
          const tag = `#${pin.num}`;
          ctx.font = `bold ${Math.max(11, Math.round(w / 55))}px sans-serif`;
          const tw = ctx.measureText(tag).width + 8;
          const th = Math.max(16, Math.round(w / 42));
          ctx.fillStyle = '#001d42';
          ctx.fillRect(x, Math.max(0, y - th), tw, th);
          ctx.fillStyle = '#fbbf24';
          ctx.fillText(tag, x + 4, Math.max(th - 4, y - 4));
        });

        canvas.toBlob(async out => {
          URL.revokeObjectURL(url);
          if (!out) return resolve(null);
          resolve({ bytes: new Uint8Array(await out.arrayBuffer()), width: w, height: h });
        }, 'image/jpeg', 0.8);
      } catch {
        URL.revokeObjectURL(url);
        resolve(null);
      }
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
    img.src = url;
  });
}

export async function buildPdfBytes(state, { detailed = true } = {}) {
  const { PDFDocument, rgb, StandardFonts } = await loadPdfLib();
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const PAGE_W = 612;
  const PAGE_H = 792;
  const MARGIN = 38;
  const CONTENT_W = PAGE_W - MARGIN * 2;
  const NAVY = rgb(0, 0.247, 0.529);
  const NAVY_DARK = rgb(0, 0.114, 0.259);
  const GOLD = rgb(0.984, 0.749, 0.141);
  const SLATE = rgb(0.28, 0.33, 0.41);
  const INK = rgb(0.06, 0.09, 0.16);
  const LIGHT_BG = rgb(0.94, 0.96, 0.99);
  const BORDER = rgb(0.8, 0.84, 0.9);
  const RED = rgb(0.73, 0.11, 0.11);
  const GREEN = rgb(0.02, 0.47, 0.34);

  const summary = computeSummary(state);
  const dateLabel = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const pages = [];
  let page = doc.addPage([PAGE_W, PAGE_H]);
  pages.push(page);
  let y = PAGE_H - MARGIN;

  const newPage = () => {
    page = doc.addPage([PAGE_W, PAGE_H]);
    pages.push(page);
    y = PAGE_H - MARGIN;
  };
  const ensure = needed => {
    if (y - needed < MARGIN + 26) newPage();
  };

  // Letterhead
  page.drawRectangle({ x: MARGIN, y: y - 54, width: CONTENT_W, height: 54, color: NAVY_DARK });
  page.drawRectangle({ x: MARGIN, y: y - 57, width: CONTENT_W, height: 3, color: GOLD });
  page.drawText('BILL LAYNE INSURANCE AGENCY', { x: MARGIN + 14, y: y - 24, size: 15, font: bold, color: rgb(1, 1, 1) });
  page.drawText(detailed ? 'DETAILED HOME INVENTORY REPORT (RCV)' : 'HOME INVENTORY SUMMARY REPORT (RCV)', {
    x: MARGIN + 14, y: y - 41, size: 9, font: bold, color: GOLD
  });
  page.drawText('1283 N Bridge St, Elkin NC 28621', { x: PAGE_W - MARGIN - 155, y: y - 22, size: 8, font, color: rgb(0.85, 0.9, 0.98) });
  page.drawText('(336) 835-1993 | NC Lic #15569731', { x: PAGE_W - MARGIN - 155, y: y - 34, size: 8, font, color: rgb(0.85, 0.9, 0.98) });
  page.drawText('BillLayneInsurance.com', { x: PAGE_W - MARGIN - 155, y: y - 46, size: 8, font, color: GOLD });
  y -= 70;

  // Client Bar
  page.drawRectangle({ x: MARGIN, y: y - 34, width: CONTENT_W, height: 34, color: LIGHT_BG, borderColor: BORDER, borderWidth: 1 });
  page.drawText(`Client: ${safeStr(state.customerInfo?.name || 'Not Provided')}`, { x: MARGIN + 10, y: y - 14, size: 9.5, font: bold, color: INK });
  page.drawText(`Property: ${safeStr(state.customerInfo?.address || 'Not Provided')}`, { x: MARGIN + 10, y: y - 27, size: 8.5, font, color: SLATE });
  page.drawText(`Prepared: ${dateLabel}`, { x: PAGE_W - MARGIN - 145, y: y - 14, size: 8.5, font, color: SLATE });
  y -= 48;

  // Executive Coverage C Box
  const boxH = summary.currentCoverageC > 0 ? 78 : 64;
  page.drawRectangle({ x: MARGIN, y: y - boxH, width: CONTENT_W, height: boxH, color: rgb(0.9, 0.94, 0.98), borderColor: NAVY, borderWidth: 1.5 });
  page.drawText('COVERAGE C (PERSONAL PROPERTY) — ESTIMATED REPLACEMENT COST (RCV)', { x: MARGIN + 12, y: y - 16, size: 8.5, font: bold, color: NAVY });
  page.drawText(`Itemized Inventory (RCV): ${money(summary.itemizedTotal)}`, { x: MARGIN + 12, y: y - 32, size: 9.5, font, color: INK });
  page.drawText(`+ 20% Unlisted Essentials Buffer: ${money(summary.bufferAmount)}`, { x: MARGIN + 12, y: y - 46, size: 9.5, font, color: SLATE });
  page.drawText(`Suggested Coverage C Limit: ${money(summary.suggestedLimit)}`, { x: MARGIN + 260, y: y - 38, size: 12.5, font: bold, color: NAVY_DARK });
  if (summary.currentCoverageC > 0) {
    const gap = summary.suggestedLimit - summary.currentCoverageC;
    const gapText = gap > 0
      ? `Current Coverage C: ${money(summary.currentCoverageC)}  |  ESTIMATED GAP: ${money(gap)} UNDER`
      : `Current Coverage C: ${money(summary.currentCoverageC)}  |  Meets or exceeds suggested limit`;
    page.drawText(gapText, { x: MARGIN + 12, y: y - 64, size: 9, font: bold, color: gap > 0 ? RED : GREEN });
  }
  y -= boxH + 14;

  // NC HO-3 Special Sub-Limits Audit
  if (summary.subLimits.length > 0) {
    const rowH = 16;
    const totalH = 34 + summary.subLimits.length * rowH;
    ensure(totalH + 10);
    page.drawRectangle({ x: MARGIN, y: y - totalH, width: CONTENT_W, height: totalH, color: rgb(1, 0.97, 0.9), borderColor: GOLD, borderWidth: 1.2 });
    page.drawText('NC HO-3 SPECIAL SUB-LIMITS AUDIT (SCHEDULED ENDORSEMENT CHECK)', { x: MARGIN + 10, y: y - 15, size: 8.5, font: bold, color: rgb(0.47, 0.21, 0.06) });
    let sy = y - 31;
    for (const s of summary.subLimits) {
      page.drawText(safeStr(s.label), { x: MARGIN + 10, y: sy, size: 8.5, font: bold, color: INK });
      page.drawText(safeStr(s.capLabel), { x: MARGIN + 215, y: sy, size: 8, font, color: SLATE });
      const status = s.overage > 0 ? `${money(s.totalValue)} (OVER BY ${money(s.overage)})` : money(s.totalValue);
      page.drawText(status, { x: MARGIN + 360, y: sy, size: 8.5, font: bold, color: s.overage > 0 ? RED : INK });
      sy -= rowH;
    }
    y -= totalH + 14;
  }

  // Room-by-Room Overview Table
  const allGroups = [
    ...(state.rooms || []).map(r => ({ ...r, isCollection: false })),
    ...(state.collections || []).map(c => ({ ...c, isCollection: true }))
  ];

  if (allGroups.length > 0) {
    ensure(40 + allGroups.length * 16);
    page.drawText('ROOM & COLLECTION SUMMARY', { x: MARGIN, y: y - 10, size: 9.5, font: bold, color: NAVY_DARK });
    y -= 18;
    page.drawRectangle({ x: MARGIN, y: y - 17, width: CONTENT_W, height: 17, color: NAVY });
    page.drawText('Area / Collection', { x: MARGIN + 8, y: y - 12, size: 8, font: bold, color: rgb(1, 1, 1) });
    page.drawText('Line Items', { x: MARGIN + 290, y: y - 12, size: 8, font: bold, color: rgb(1, 1, 1) });
    page.drawText('Replacement Cost (RCV)', { x: MARGIN + 415, y: y - 12, size: 8, font: bold, color: rgb(1, 1, 1) });
    y -= 17;
    for (const g of allGroups) {
      ensure(18);
      page.drawRectangle({ x: MARGIN, y: y - 16, width: CONTENT_W, height: 16, color: rgb(0.98, 0.99, 1), borderColor: BORDER, borderWidth: 0.4 });
      page.drawText(safeStr(g.isCollection ? `${g.name} (Collection)` : g.name), { x: MARGIN + 8, y: y - 11, size: 8.5, font, color: INK });
      const count = (g.inventory || []).length;
      page.drawText(`${count} ${count === 1 ? 'item' : 'items'}`, { x: MARGIN + 290, y: y - 11, size: 8.5, font, color: SLATE });
      page.drawText(money(groupTotal(g)), { x: MARGIN + 435, y: y - 11, size: 8.5, font: bold, color: NAVY_DARK });
      y -= 16;
    }
    y -= 14;
  }

  // Per-Room / Collection Sections
  for (const g of allGroups) {
    if (detailed) newPage();
    else ensure(70);

    page.drawRectangle({ x: MARGIN, y: y - 22, width: 4, height: 22, color: NAVY });
    page.drawText(safeStr(g.isCollection ? `Collection: ${g.name}` : g.name), { x: MARGIN + 10, y: y - 16, size: 13, font: bold, color: NAVY_DARK });
    page.drawText(money(groupTotal(g)), { x: PAGE_W - MARGIN - 90, y: y - 16, size: 11, font: bold, color: NAVY });
    y -= 30;

    // Room photos with bounding-box pin overlays
    const photoIds = g.photoIds || [];
    if (!g.isCollection && photoIds.length > 0) {
      const cols = detailed ? 2 : 4;
      const gap = 8;
      const imgW = (CONTENT_W - gap * (cols - 1)) / cols;
      const imgH = detailed ? 148 : 76;
      const maxPhotos = detailed ? photoIds.length : Math.min(4, photoIds.length);
      let col = 0;

      for (let idx = 0; idx < maxPhotos; idx++) {
        if (col === 0) ensure(imgH + 10);
        const blob = await getMediaBlob(photoIds[idx]);
        if (blob) {
          const pins = (g.inventory || [])
            .map((it, itemIdx) => ({ num: itemIdx + 1, photoIndex: it.photoIndex, box2d: it.box2d }))
            .filter(p => p.photoIndex === idx && Array.isArray(p.box2d));
          const rendered = await renderAnnotatedJpegBytes(blob, pins, detailed ? 960 : 480);
          if (rendered) {
            const embedded = await doc.embedJpg(rendered.bytes);
            const drawScale = Math.min(imgW / rendered.width, imgH / rendered.height);
            const dw = rendered.width * drawScale;
            const dh = rendered.height * drawScale;
            const px = MARGIN + col * (imgW + gap) + (imgW - dw) / 2;
            const py = y - imgH + (imgH - dh) / 2;
            page.drawRectangle({ x: MARGIN + col * (imgW + gap), y: y - imgH, width: imgW, height: imgH, color: rgb(0.95, 0.96, 0.98), borderColor: BORDER, borderWidth: 0.5 });
            page.drawImage(embedded, { x: px, y: py, width: dw, height: dh });
          }
        }
        col += 1;
        if (col >= cols || idx === maxPhotos - 1) {
          y -= imgH + 10;
          col = 0;
        }
      }
    }

    // Itemized Table
    const items = g.inventory || [];
    if (items.length === 0) {
      page.drawText('No itemized entries recorded yet.', { x: MARGIN + 4, y: y - 10, size: 8.5, font, color: SLATE });
      y -= 22;
      continue;
    }

    const drawHeader = () => {
      ensure(36);
      page.drawRectangle({ x: MARGIN, y: y - 18, width: CONTENT_W, height: 18, color: NAVY });
      page.drawText('#', { x: MARGIN + 6, y: y - 12, size: 7.5, font: bold, color: rgb(1, 1, 1) });
      page.drawText('Item / Brand / Model / Serial', { x: MARGIN + 24, y: y - 12, size: 7.5, font: bold, color: rgb(1, 1, 1) });
      page.drawText('Qty', { x: MARGIN + 242, y: y - 12, size: 7.5, font: bold, color: rgb(1, 1, 1) });
      page.drawText('Cond.', { x: MARGIN + 266, y: y - 12, size: 7.5, font: bold, color: rgb(1, 1, 1) });
      page.drawText('Unit RCV', { x: MARGIN + 312, y: y - 12, size: 7.5, font: bold, color: rgb(1, 1, 1) });
      page.drawText('Total RCV', { x: MARGIN + 368, y: y - 12, size: 7.5, font: bold, color: rgb(1, 1, 1) });
      page.drawText(detailed ? 'Notes & RCV Basis' : 'Notes', { x: MARGIN + 428, y: y - 12, size: 7.5, font: bold, color: rgb(1, 1, 1) });
      y -= 18;
    };

    drawHeader();
    items.forEach((it, idx) => {
      const specs = [it.brand, it.model, it.serialNumber ? `SN: ${it.serialNumber}` : '', it.purchaseYear ? `Yr: ${it.purchaseYear}` : ''].filter(Boolean).join(' | ');
      const subMeta = it.subLimitCategory && it.subLimitCategory !== 'none' ? `[${getSubLimitMeta(it.subLimitCategory).shortLabel}]` : '';
      const nameLines = wrapText([it.name, subMeta].filter(Boolean).join(' '), bold, 8, 210);
      const specLines = specs ? wrapText(specs, font, 7, 210) : [];
      const noteText = detailed
        ? [it.notes, it.valuationRationale ? `RCV Basis: ${it.valuationRationale}` : '', it.retailSource ? `Ref: ${it.retailSource}` : ''].filter(Boolean).join(' | ')
        : (it.notes || '');
      const noteLines = noteText ? wrapText(noteText, font, 7, 102) : [''];
      const rowLines = Math.max(nameLines.length + specLines.length, noteLines.length, 1);
      const rowH = Math.max(18, rowLines * 9.5 + 8);

      if (y - rowH < MARGIN + 26) {
        newPage();
        drawHeader();
      }
      if (idx % 2 === 1) {
        page.drawRectangle({ x: MARGIN, y: y - rowH, width: CONTENT_W, height: rowH, color: rgb(0.975, 0.985, 1) });
      }
      page.drawLine({ start: { x: MARGIN, y: y - rowH }, end: { x: PAGE_W - MARGIN, y: y - rowH }, thickness: 0.4, color: BORDER });

      page.drawText(String(idx + 1), { x: MARGIN + 6, y: y - 11, size: 7.5, font: bold, color: SLATE });
      let ny = y - 11;
      nameLines.forEach(l => { page.drawText(l, { x: MARGIN + 24, y: ny, size: 8, font: bold, color: INK }); ny -= 9.5; });
      specLines.forEach(l => { page.drawText(l, { x: MARGIN + 24, y: ny, size: 7, font, color: SLATE }); ny -= 9; });

      const qty = Math.max(1, Number(it.quantity) || 1);
      page.drawText(String(qty), { x: MARGIN + 246, y: y - 11, size: 8, font, color: INK });
      page.drawText(safeStr(it.condition || 'Good'), { x: MARGIN + 266, y: y - 11, size: 7.5, font, color: SLATE });
      page.drawText(money(it.estimatedValue), { x: MARGIN + 312, y: y - 11, size: 7.5, font, color: SLATE });
      page.drawText(money(itemLine(it)), { x: MARGIN + 368, y: y - 11, size: 8, font: bold, color: NAVY_DARK });

      let noteY = y - 11;
      noteLines.slice(0, 6).forEach(l => { page.drawText(l, { x: MARGIN + 428, y: noteY, size: 7, font, color: SLATE }); noteY -= 9; });

      y -= rowH;
    });
    y -= 14;
  }

  // Disclaimer on last page
  ensure(46);
  page.drawRectangle({ x: MARGIN, y: y - 38, width: CONTENT_W, height: 38, color: LIGHT_BG, borderColor: BORDER, borderWidth: 0.6 });
  const discLines = wrapText(
    'Planning Estimate Only: Values shown are AI-assisted brand-new Replacement Cost Value (RCV) estimates for insurance planning and are not a formal appraisal or coverage guarantee. Review policy limits and scheduled endorsements with Bill Layne Insurance at (336) 835-1993.',
    font, 7.5, CONTENT_W - 18
  );
  let dy = y - 12;
  discLines.forEach(l => { page.drawText(l, { x: MARGIN + 9, y: dy, size: 7.5, font, color: SLATE }); dy -= 10; });

  // Page numbers & footer
  pages.forEach((p, idx) => {
    p.drawText('Bill Layne Insurance Agency | Elkin, NC | (336) 835-1993 | Save@BillLayneInsurance.com', {
      x: MARGIN, y: 18, size: 7.2, font, color: SLATE
    });
    p.drawText(`Page ${idx + 1} of ${pages.length}`, {
      x: PAGE_W - MARGIN - 54, y: 18, size: 7.2, font: bold, color: SLATE
    });
  });

  return await doc.save();
}

export async function downloadPdfReport(state, options = { detailed: true }) {
  const bytes = await buildPdfBytes(state, options);
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const slug = String(state.customerInfo?.name || 'home').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'home';
  const kind = options.detailed ? 'detailed' : 'summary';
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `bill-layne-home-inventory-${slug}-${kind}.pdf`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}

export async function generatePdfBase64(state, options = { detailed: false }) {
  const bytes = await buildPdfBytes(state, options);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function downloadCsv(state) {
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [
    ['Category', 'Room / Collection', 'Item', 'Brand', 'Model', 'Serial #', 'Year', 'Qty', 'Condition', 'Unit RCV', 'Line Total RCV', 'NC HO-3 Sub-Limit', 'Notes', 'Valuation Rationale', 'Retail Source'].map(q).join(',')
  ];

  const pushGroup = (g, label) => {
    (g.inventory || []).forEach(it => {
      rows.push([
        label,
        g.name,
        it.name,
        it.brand || '',
        it.model || '',
        it.serialNumber || '',
        it.purchaseYear || '',
        Math.max(1, Number(it.quantity) || 1),
        it.condition || 'Good',
        (Number(it.estimatedValue) || 0).toFixed(2),
        itemLine(it).toFixed(2),
        getSubLimitMeta(it.subLimitCategory).label,
        it.notes || '',
        it.valuationRationale || '',
        it.retailSource || ''
      ].map(q).join(','));
    });
  };
  (state.rooms || []).forEach(r => pushGroup(r, 'Room'));
  (state.collections || []).forEach(c => pushGroup(c, 'Collection'));

  const sum = computeSummary(state);
  rows.push('');
  rows.push(['SUMMARY', 'Total Itemized RCV', '', '', '', '', '', '', '', '', sum.itemizedTotal.toFixed(2), '', '', '', ''].map(q).join(','));
  rows.push(['SUMMARY', '+ 20% Unlisted Essentials Buffer', '', '', '', '', '', '', '', '', sum.bufferAmount.toFixed(2), '', '', '', ''].map(q).join(','));
  rows.push(['SUMMARY', 'Suggested Coverage C Limit', '', '', '', '', '', '', '', '', sum.suggestedLimit.toFixed(2), '', '', '', ''].map(q).join(','));
  if (sum.currentCoverageC > 0) {
    rows.push(['SUMMARY', 'Current Coverage C Limit', '', '', '', '', '', '', '', '', sum.currentCoverageC.toFixed(2), '', '', '', ''].map(q).join(','));
  }

  const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'bill_layne_inventory_report.csv';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
