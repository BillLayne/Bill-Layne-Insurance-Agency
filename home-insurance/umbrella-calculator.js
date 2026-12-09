/* NC Umbrella Insurance Calculator (/umbrella-policy-calculator).
   Uses only the ranges the visitor picks (midpoints). Starting rule, same as our umbrella guide:
   enough total liability to cover net worth, rounded up to the next $1 million, minimum $1 million.
   Underlying-limit check uses the common requirement (auto 250/500 or 300/300, home 300,000); each company sets its own.
   No prices are estimated. Nothing is stored or sent. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var started = false;
  function ev(n, p) { try { if (window.gtag) window.gtag('event', n, p || {}); } catch (e) {} }
  function money(n) { return '$' + Math.round(n).toLocaleString('en-US'); }
  function millions(n) { return '$' + (n / 1e6) + ' million'; }
  function val(id) { var v = $(id).value; return v === '' ? null : v; }
  function num(id) { var v = val(id); return v === null || v === 'none' ? 0 : Number(v) || 0; }
  function label(id) { var s = $(id); return s.value === '' ? '–' : s.options[s.selectedIndex].text; }

  function calc() {
    if (!started) { started = true; ev('tool_start', { tool_name: 'umbrella_calculator' }); }
    var missing = ['homeVal', 'savings'].filter(function (id) { return val(id) === null; });
    if (missing.length) { var el = $(missing[0]); el.focus(); el.setCustomValidity('Pick a range to continue.'); el.reportValidity(); return; }
    var equity = Math.max(0, num('homeVal') - num('mortgage')), assets = equity + num('savings') + num('otherAssets');
    var umb = Math.max(1e6, Math.ceil(assets / 1e6) * 1e6);
    var risks = [].slice.call(document.querySelectorAll('input[name=risk]:checked')).map(function (c) { return c.parentNode.textContent.trim(); });

    $('resUmb').textContent = millions(umb);
    $('resNet').textContent = 'What you own comes to about ' + money(assets) + ' from the ranges you picked. Umbrellas are usually sold in $1 million steps.' +
      (risks.length >= 2 ? ' With the risks you checked, many households also look at ' + millions(umb + 1e6) + '.' : '');
    $('resAssets').textContent = money(assets);

    var a = val('autoLim'), h = val('homeLim'), tips = [];
    $('resAuto').textContent = label('autoLim').replace(/\s*\(.*\)$/, '');
    if (a === null) $('resAutoNote').textContent = 'Check your auto declarations page.';
    else if (a === 'none') { $('resAutoNote').textContent = 'No auto policy listed.'; }
    else if (Number(a) < 250000) { $('resAutoNote').textContent = 'Often needs raising to 250/500/100 or 300/300/100 first.'; tips.push(['Raise your auto limits', 'Most umbrellas require higher auto liability underneath. Raising it also protects you before the umbrella starts.']); }
    else $('resAutoNote').textContent = 'Meets the common umbrella requirement.';
    $('resHome').textContent = label('homeLim');
    if (h === null) $('resHomeNote').textContent = 'Check your home or renters declarations page.';
    else if (h === 'none') { $('resHomeNote').textContent = 'No home or renters policy listed.'; tips.push(['Home or renters liability', 'An umbrella usually needs a home or renters policy underneath. Renters policies include liability too.']); }
    else if (Number(h) < 300000) { $('resHomeNote').textContent = 'Often needs raising to $300,000 first.'; tips.push(['Raise your home liability', 'Many companies require $300,000 of home or renters liability under an umbrella.']); }
    else $('resHomeNote').textContent = 'Meets the common umbrella requirement.';

    $('resRisk').textContent = String(risks.length);
    $('resRiskNote').textContent = risks.length ? risks.join(', ') : 'None checked';
    if (risks.indexOf('Teen or young adult driver') > -1) tips.push(['Teen drivers', 'Young drivers are one of the most common reasons families add an umbrella. Make sure every driver and car is listed.']);
    if (risks.indexOf('Boat or personal watercraft') > -1 || risks.indexOf('ATV, motorcycle or golf cart') > -1) tips.push(['Boats and toys', 'Companies often require set liability limits on boats, ATVs and other vehicles under the umbrella. We&rsquo;ll check each one.']);
    if (risks.indexOf('Rental property you own') > -1) tips.push(['Rental property', 'Rental homes usually need their own liability limits listed on the umbrella.']);
    tips.push(['Future income', 'A judgment can follow your future earnings, not just what you own today. If your income is high or you are early in your career, consider more.']);
    var ul = $('resTips'); ul.textContent = '';
    tips.forEach(function (t) { var li = document.createElement('li'), s = document.createElement('strong'), sp = document.createElement('span'); s.textContent = t[0]; sp.innerHTML = t[1]; li.appendChild(s); li.appendChild(sp); ul.appendChild(li); });

    $('resultCard').hidden = false;
    $('resultCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
    ev('tool_complete', { tool_name: 'umbrella_calculator', risk_items: risks.length });
  }

  function copy() {
    var t = ['Umbrella starting point (planning only, not a quote)',
      'Suggested umbrella to discuss: ' + $('resUmb').textContent,
      'What I own (estimate): ' + $('resAssets').textContent,
      'Auto liability now: ' + $('resAuto').textContent,
      'Home liability now: ' + $('resHome').textContent,
      'Risk items: ' + $('resRiskNote').textContent].join('\n'), b = $('copyBtn');
    if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy my summary'; }, 1600); }, function () {});
  }

  function init() {
    document.querySelectorAll('select').forEach(function (s) { s.addEventListener('change', function () { s.setCustomValidity(''); if (!started) { started = true; ev('tool_start', { tool_name: 'umbrella_calculator' }); } }); });
    $('calcBtn').addEventListener('click', calc);
    $('copyBtn').addEventListener('click', copy);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
