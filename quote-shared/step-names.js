/* Named sections under the quote progress bar (live auto + home + landlord forms, 2026-12-01;
   first built as a test-page preview in auto-quote-v2-test/preview.js).
   The form scripts are untouched: this reads the step each form saves to sessionStorage and
   repaints whenever the form redraws #stage. Configure on the list element:
     <ol class="qs-steps" id="qs-steps" data-keys="key1,key2" data-field="stepId"
         data-names='["A","B"]' data-map='{"step":0}' data-default="0"></ol>
   A step not in the map keeps the last section shown (data-default is used before any match). */
(function () {
  'use strict';
  var list = document.getElementById('qs-steps');
  if (!list) return;
  var keys = (list.getAttribute('data-keys') || '').split(',').filter(Boolean);
  var field = list.getAttribute('data-field') || 'stepId';
  var names, map;
  try { names = JSON.parse(list.getAttribute('data-names') || '[]'); map = JSON.parse(list.getAttribute('data-map') || '{}'); } catch (_) { return; }
  if (!names.length) return;
  var def = parseInt(list.getAttribute('data-default') || '0', 10) || 0;
  list.innerHTML = names.map(function (n, i) {
    return '<li class="qs-step" data-i="' + i + '"><span class="qs-dot" aria-hidden="true"></span><span class="qs-name">' + n + '</span></li>';
  }).join('');
  var items = list.querySelectorAll('.qs-step');
  var last = -1;

  function currentStep() {
    for (var k = 0; k < keys.length; k++) {
      try {
        var snap = JSON.parse(sessionStorage.getItem(keys[k]) || 'null');
        if (snap && snap[field]) return snap[field];
      } catch (_) {}
    }
    return null;
  }
  function section(id) {
    if (id === 'done' || id === 'step_20') return names.length;   // everything finished
    if (id && Object.prototype.hasOwnProperty.call(map, id)) return map[id];
    if (id) { for (var p in map) { if (p.charAt(p.length - 1) === '*' && id.indexOf(p.slice(0, -1)) === 0) return map[p]; } }
    return last === -1 ? def : last;
  }
  function paint() {
    var s = section(currentStep());
    if (s === last) return;
    last = s;
    for (var i = 0; i < items.length; i++) {
      var li = items[i];
      li.classList.toggle('is-done', i < s);
      li.classList.toggle('is-now', i === s);
      if (i === s) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    }
  }
  var stage = document.getElementById('stage');
  if (stage && 'MutationObserver' in window) new MutationObserver(function () { setTimeout(paint, 0); }).observe(stage, { childList: true });
  window.addEventListener('popstate', function () { setTimeout(paint, 0); });
  paint();
})();
