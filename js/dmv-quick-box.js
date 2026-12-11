/* DMV question box: one tap shows one answer. Markup: tools/build-dmv-box.py */
(function () {
  'use strict';
  var box = document.getElementById('dmv-quick-box'); if (!box) return;
  var page = box.getAttribute('data-page'), opts = box.querySelectorAll('.dqb-opt'), started = false;
  function ev(name, k) { if (typeof window.gtag === 'function') window.gtag('event', name, { tool_name: 'dmv_quick_box', cta_source: 'dmvbox_' + page, answer: k }); }
  Array.prototype.forEach.call(opts, function (b) {
    b.addEventListener('click', function () {
      Array.prototype.forEach.call(opts, function (o) {
        var on = o === b; o.setAttribute('aria-pressed', on);
        document.getElementById(o.getAttribute('aria-controls')).hidden = !on;
      });
      var k = b.getAttribute('data-k');
      if (!started) { started = true; ev('tool_start', k); }
      ev('tool_complete', k);
      var r = document.getElementById(b.getAttribute('aria-controls')).querySelector('.dqb-q').getBoundingClientRect();
      if (r.bottom > window.innerHeight - 90) window.scrollBy({ top: r.bottom - window.innerHeight + 100, behavior: 'smooth' });
    });
  });
})();
