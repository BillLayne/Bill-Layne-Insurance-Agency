/* NC Home Coverage Estimator (/resources/homeowners-estimator).
   Step 1 looks the address up in public county records through the same-site /api/home-property
   connector (Find My Home). Nothing typed here is stored or put in a URL.
   The rebuild range is heated square feet x a cost per square foot the visitor can see and change.
   B, C and D use the NC Rate Bureau homeowners program starting points (10% / 50% / 20% of A). */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var RATES = { standard: 205, updated: 230, custom: 270 };   // example starting points, editable on the page
  var matches = [], current = null, rateTouched = false, started = false;

  function ev(name, params) { try { if (window.gtag) window.gtag('event', name, params || {}); } catch (e) {} }
  function start() { if (!started) { started = true; ev('tool_start', { tool_name: 'home_coverage_estimator' }); } }
  function money(n) { return '$' + Math.round(n).toLocaleString('en-US'); }
  function round1k(n) { return Math.round(n / 1000) * 1000; }
  function num(id) { var v = parseFloat(String($(id).value || '').replace(/[^0-9.]/g, '')); return isFinite(v) ? v : 0; }
  function say(text, kind) { var m = $('lookupMsg'); m.textContent = text || ''; m.className = 'lookup-msg' + (kind ? ' ' + kind : ''); }

  function mapConstruction(raw) {
    if (!raw || typeof raw !== 'string') return '';
    var s = raw.toLowerCase();
    var brick = /\bbrick\b|masonry|\bstone\b/.test(s), frame = /\bvinyl\b|\bframe\b|\bwood\b|clapboard|hardi|fiber cement|masonite|weatherboard|aluminum/.test(s);
    if (brick && !frame) return 'brick';
    if (frame && !brick) return 'frame';
    return 'other';
  }
  function mapStories(v) {
    var n = parseFloat(v); if (!isFinite(n)) return '';
    if (n >= 2.5) return '3'; if (n >= 2) return '2'; if (n >= 1.5) return '1.5'; return '1';
  }
  function fullAddress() {
    var st = $('street_address').value.trim(), c = $('city').value.trim(), z = $('zip_code').value.trim();
    return [st, c, ('NC ' + z).trim()].filter(Boolean).join(', ');
  }

  function fact(label, value) {
    if (value === null || value === undefined || value === '') return '';
    var dt = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd');
    a.textContent = label; b.textContent = String(value); dt.appendChild(a); dt.appendChild(b); return dt;
  }
  function showRecord(i) {
    current = matches[i] || null; if (!current) return;
    $('recAddr').textContent = current.address;
    $('recMeta').textContent = [current.county ? current.county + ' County' : '', current.parcel ? 'Parcel ' + current.parcel : ''].filter(Boolean).join(' · ');
    var f = $('recFacts'); f.textContent = '';
    var rows = [
      ['Year built', current.yearBuilt], ['Heated square feet', current.heatedArea ? Math.round(current.heatedArea).toLocaleString('en-US') : ''],
      ['Stories', current.stories], ['Exterior walls', current.exteriorWall], ['Foundation', current.foundation],
      ['Roof covering', current.roofCover], ['Heating', current.heatingType]
    ];
    var shown = 0;
    rows.forEach(function (r) { var el = fact(r[0], r[1]); if (el) { f.appendChild(el); shown++; } });
    if (!shown) {
      var p = document.createElement('p'); p.className = 'calc-note';
      p.textContent = 'This county record has no building details we can use. Enter what you know in Step 2.';
      f.appendChild(p);
    }
    $('useRecord').hidden = !shown;
    var L = $('recLinks'); L.textContent = '';
    var names = { taxCard: 'County property card', gisParcel: 'County GIS map', gis: 'County GIS map', fema: 'FEMA flood map', ncFlood: 'NC flood risk' };
    var seen = {};
    Object.keys(names).forEach(function (k) {
      var u = current.links && current.links[k]; if (!u || seen[names[k]]) return; seen[names[k]] = 1;
      var a = document.createElement('a'); a.href = u; a.target = '_blank'; a.rel = 'noopener nofollow'; a.textContent = names[k] + ' ↗'; L.appendChild(a);
    });
    $('record').hidden = false;
  }

  async function lookup() {
    start();
    var addr = fullAddress();
    if (!$('street_address').value.trim() || (!$('city').value.trim() && !$('zip_code').value.trim())) {
      say('Enter a street address plus a city or ZIP.', 'warn'); $('street_address').focus(); return;
    }
    $('record').hidden = true; say('Checking county records…');
    var btn = $('lookupBtn'); btn.disabled = true;
    try {
      var r = await fetch('/api/home-property', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ address: addr }) });
      var data = await r.json().catch(function () { return {}; });
      if (!r.ok || !Array.isArray(data.matches)) throw new Error(data.error || 'unavailable');
      matches = data.matches.filter(function (p) { return p && typeof p.address === 'string'; });
      if (!matches.length) {
        say('We couldn’t find a county record for this address. Enter your home details in Step 2.', 'warn');
        ev('home_lookup', { tool_name: 'home_coverage_estimator', result: 'none' }); return;
      }
      var pick = $('recPick'); pick.textContent = '';
      matches.forEach(function (p, i) { pick.add(new Option(p.address + (p.parcel ? ' — ' + p.parcel : ''), String(i))); });
      pick.hidden = matches.length < 2;
      say(matches.length > 1 ? 'We found more than one record. Choose your home and check the details.' : 'We found a county record. Check that it’s your home.', 'ok');
      showRecord(0);
      ev('home_lookup', { tool_name: 'home_coverage_estimator', result: 'found', count: matches.length });
    } catch (e) {
      say('County records aren’t available right now. Enter your home details in Step 2.', 'warn');
      ev('home_lookup', { tool_name: 'home_coverage_estimator', result: 'error' });
    } finally { btn.disabled = false; }
  }

  function markFromRecord(id, on) { var el = document.querySelector('.from-rec[data-for="' + id + '"]'); if (el) el.hidden = !on; }
  function useRecord() {
    if (!current) return;
    if (current.heatedArea) { $('sqft').value = Math.round(current.heatedArea); markFromRecord('sqft', true); }
    if (current.yearBuilt) { $('yearBuilt').value = current.yearBuilt; markFromRecord('yearBuilt', true); }
    var st = mapStories(current.stories); if (st) { $('stories').value = st; markFromRecord('stories', true); }
    if (current.exteriorWall) { $('construction').value = mapConstruction(current.exteriorWall); markFromRecord('construction', true); }
    ev('home_lookup_used', { tool_name: 'home_coverage_estimator' });
    $('homeForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(function () { ($('sqft').value ? $('finish') : $('sqft')).focus({ preventScroll: true }); }, 450);
  }

  function setRate() { if (!rateTouched) $('rate').value = RATES[$('finish').value] || RATES.updated; }

  function estimate() {
    start();
    var sq = num('sqft'), rate = num('rate');
    if (sq < 300) { $('sqft').focus(); $('sqft').setCustomValidity('Enter heated square feet (300 or more).'); $('sqft').reportValidity(); return; }
    $('sqft').setCustomValidity('');
    if (rate < 50) { setRate(); rate = num('rate'); }
    var mid = sq * rate, low = round1k(mid * 0.9), high = round1k(mid * 1.15), A = round1k(mid);
    $('resRange').textContent = money(low) + ' – ' + money(high);
    $('resMath').textContent = sq.toLocaleString('en-US') + ' sq ft × ' + money(rate) + ' per sq ft = about ' + money(A) + '. Range shown is 10% under to 15% over.';
    var erc = parseFloat($('erc').value) || 0, e = $('resErc');
    if (erc) { e.hidden = false; e.textContent = 'With ' + erc + '% extended replacement cost, the policy could pay up to about ' + money(round1k(A * (1 + erc / 100))) + ' to rebuild if costs run over.'; }
    else e.hidden = true;
    $('covB').textContent = money(round1k(A * 0.10));
    $('covC').textContent = money(round1k(A * 0.50));
    $('covD').textContent = money(round1k(A * 0.20));
    var tips = [], yr = num('yearBuilt'), roof = $('roofAge').value;
    if (roof === 'old' || roof === 'mid') tips.push(['Your roof', 'Some companies settle wind and hail roof claims on a payment schedule by roof age. Ask how each company handles yours.']);
    if (yr && yr < 1980) tips.push(['Older home', 'Ask about ordinance or law coverage, which helps pay to bring a rebuilt home up to current building code.']);
    tips.push(['Valuables', 'Jewelry, firearms, collectibles and similar items often have low theft limits unless you list them on the policy. Ask about scheduling anything valuable.']);
    tips.push(['Water damage add-ons', 'Water backup from drains and broken underground service lines are usually excluded unless you add them.']);
    if ($('construction').value === 'brick') tips.push(['Brick or stone', 'Masonry often costs more to rebuild. If a builder&rsquo;s price is higher, raise the cost per square foot.']);
    var ul = $('resTips'); ul.textContent = '';
    tips.forEach(function (t) { var li = document.createElement('li'), s = document.createElement('strong'), sp = document.createElement('span'); s.textContent = t[0]; sp.innerHTML = t[1]; li.appendChild(s); li.appendChild(sp); ul.appendChild(li); });
    $('resultCard').hidden = false;
    $('resultCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
    ev('tool_complete', { tool_name: 'home_coverage_estimator' });
  }

  function copySummary() {
    var lines = ['Home coverage estimate (educational, not a quote)',
      'Heated sq ft: ' + ($('sqft').value || '-') + ' | Year built: ' + ($('yearBuilt').value || '-') + ' | Stories: ' + ($('stories').value || '-'),
      'Cost per sq ft used: ' + money(num('rate')),
      'Dwelling (rough range): ' + $('resRange').textContent,
      'Other structures: ' + $('covB').textContent + ' | Personal property: ' + $('covC').textContent + ' | Loss of use: ' + $('covD').textContent];
    var t = lines.join('\n'), b = $('copyBtn');
    if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy my summary'; }, 1600); }, function () {});
  }

  function init() {
    setRate();
    $('lookupBtn').addEventListener('click', lookup);
    ['street_address', 'city', 'zip_code'].forEach(function (id) { $(id).addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); lookup(); } }); });
    $('recPick').addEventListener('change', function () { showRecord(Number(this.value) || 0); });
    $('useRecord').addEventListener('click', useRecord);
    $('skipRecord').addEventListener('click', function () { $('record').hidden = true; say('No problem. Enter your home details in Step 2.'); $('homeForm').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    $('skipLookup').addEventListener('click', function () { $('homeForm').scrollIntoView({ behavior: 'smooth', block: 'start' }); setTimeout(function () { $('sqft').focus({ preventScroll: true }); }, 450); });
    $('finish').addEventListener('change', setRate);
    $('rate').addEventListener('input', function () { rateTouched = true; });
    ['sqft', 'yearBuilt', 'stories', 'construction'].forEach(function (id) { $(id).addEventListener('input', function () { markFromRecord(id, false); start(); }); });
    $('estimateBtn').addEventListener('click', estimate);
    $('copyBtn').addEventListener('click', copySummary);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
