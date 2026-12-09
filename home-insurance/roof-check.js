/* NC Roof Health Check (/roof-health-audit).
   Photos stay in the browser until the visitor presses "Review My Roof"; then they are shrunk
   (longest side 1600px, JPEG) and sent to the existing roof review Worker. Results are shown with
   textContent only. If the review fails, the visitor gets a "send photos to the team" path. */
(function () {
  'use strict';
  var WORKER_URL = 'https://roof-health-audit.bill-7e3.workers.dev/analyze';
  var MAX = 10, MAX_BYTES = 15 * 1024 * 1024, EDGE = 1600;
  var $ = function (id) { return document.getElementById(id); };
  var files = [], urls = [], busy = false, started = false;
  function ev(n, p) { try { if (window.gtag) window.gtag('event', n, p || {}); } catch (e) {} }
  function say(t, kind) { var m = $('msg'); m.textContent = t || ''; m.className = 'lookup-msg' + (kind ? ' ' + kind : ''); }

  function add(list) {
    var arr = [].slice.call(list || []), skipped = 0;
    arr.forEach(function (f) {
      if (files.length >= MAX) { skipped++; return; }
      if (!/^image\//.test(f.type || '') && !/\.(heic|heif)$/i.test(f.name || '')) { skipped++; return; }
      if (f.size > MAX_BYTES) { skipped++; return; }
      files.push(f); urls.push(URL.createObjectURL(f));
    });
    if (files.length && !started) { started = true; ev('tool_start', { tool_name: 'roof_check' }); }
    say(skipped ? skipped + ' file' + (skipped > 1 ? 's were' : ' was') + ' skipped (photos only, up to 10, under 15 MB each).' : '', skipped ? 'warn' : '');
    render();
  }
  function remove(i) { URL.revokeObjectURL(urls[i]); files.splice(i, 1); urls.splice(i, 1); render(); }
  function render() {
    $('thumbsWrap').hidden = !files.length;
    $('count').textContent = files.length + '/' + MAX;
    var ul = $('thumbs'); ul.textContent = '';
    files.forEach(function (f, i) {
      var li = document.createElement('li'), img = document.createElement('img'), b = document.createElement('button');
      img.src = urls[i]; img.alt = 'Roof photo ' + (i + 1);
      b.type = 'button'; b.textContent = '×'; b.setAttribute('aria-label', 'Remove photo ' + (i + 1));
      b.addEventListener('click', function () { remove(i); });
      li.appendChild(img); li.appendChild(b); ul.appendChild(li);
    });
    $('go').disabled = busy || !files.length;
  }

  function shrink(file) {
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var s = Math.min(1, EDGE / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        resolve({ data: c.toDataURL('image/jpeg', 0.82).split(',')[1], mimeType: 'image/jpeg' });
      };
      img.onerror = function () {   // e.g. HEIC on browsers that can't draw it: send the original
        URL.revokeObjectURL(url);
        var r = new FileReader();
        r.onload = function () { resolve({ data: String(r.result).split(',')[1], mimeType: file.type || 'image/jpeg' }); };
        r.onerror = function () { resolve(null); };
        r.readAsDataURL(file);
      };
      img.src = url;
    });
  }

  function list(id, items) {
    var ul = $(id); ul.textContent = '';
    (Array.isArray(items) ? items : []).slice(0, 12).forEach(function (t) {
      if (typeof t !== 'string' && typeof t !== 'number') return;
      var li = document.createElement('li'); li.textContent = String(t); ul.appendChild(li);
    });
    ul.hidden = !ul.children.length;
  }
  function txt(v) { return (typeof v === 'string' || typeof v === 'number') && String(v).trim() ? String(v) : '–'; }

  function show(r) {
    var score = Number(r.conditionScore);
    $('rScore').textContent = isFinite(score) ? Math.round(score) + ' / 100' : '–';
    $('rScore').className = isFinite(score) ? (score >= 80 ? 'good' : score >= 60 ? 'mid' : 'low') : '';
    $('rAge').textContent = txt(r.estimatedAgeRange);
    $('rMat').textContent = txt(r.roofMaterial);
    $('rConf').textContent = txt(r.confidenceLevel);
    list('rFind', r.topFindings);
    list('rEv', r.visualEvidence);
    $('rLim').textContent = typeof r.limitationsNoted === 'string' && r.limitationsNoted ? 'Limits of this review: ' + r.limitationsNoted : '';
    $('rNext').textContent = typeof r.nextBestAction === 'string' && r.nextBestAction ? r.nextBestAction : 'Ask the team to compare companies with your roof details.';
    $('resultCard').hidden = false;
    $('resultCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function review() {
    if (busy || !files.length) return;
    busy = true; render(); say(''); $('fallback').hidden = true; $('resultCard').hidden = true;
    $('busyN').textContent = files.length; $('busy').hidden = false;
    try {
      var images = (await Promise.all(files.map(shrink))).filter(Boolean);
      if (!images.length) throw new Error('read');
      var res = await fetch(WORKER_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ images: images, prompt: 'Analyze these ' + images.length + ' roof photos and provide a comprehensive Roof Health Audit based on all angles provided.' }) });
      var data = await res.json().catch(function () { return null; });
      if (!res.ok || !data || typeof data !== 'object' || data.error) throw new Error('service');
      show(data);
      ev('tool_complete', { tool_name: 'roof_check', photos: images.length });
    } catch (e) {
      $('fallback').hidden = false;
      $('fallback').scrollIntoView({ behavior: 'smooth', block: 'center' });
      ev('tool_error', { tool_name: 'roof_check' });
    } finally { busy = false; $('busy').hidden = true; render(); }
  }

  function reset() { urls.forEach(function (u) { URL.revokeObjectURL(u); }); files = []; urls = []; $('resultCard').hidden = true; $('fallback').hidden = true; say(''); render(); $('roof-tool').scrollIntoView({ behavior: 'smooth' }); }

  function init() {
    $('pick').addEventListener('change', function (e) { add(e.target.files); e.target.value = ''; });
    $('cam').addEventListener('change', function (e) { add(e.target.files); e.target.value = ''; });
    var d = $('drop');
    ['dragenter', 'dragover'].forEach(function (t) { d.addEventListener(t, function (e) { e.preventDefault(); d.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (t) { d.addEventListener(t, function (e) { e.preventDefault(); d.classList.remove('over'); }); });
    d.addEventListener('drop', function (e) { add(e.dataTransfer && e.dataTransfer.files); });
    $('go').addEventListener('click', review);
    $('clear').addEventListener('click', reset);
    $('again').addEventListener('click', reset);
    render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
