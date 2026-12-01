/* "How should we reach you?" for the quote forms (Bill 2026-12-01: pre-select Text).
   Text = one confirmation text from (336) 827-9065 plus the email; Call / Email = email only.
   Each form calls BLIContactPref.html(state.contact_method) on its last step,
   BLIContactPref.bind(pick => ...) after render, and sends contact_method in its payload. */
(function () {
  var OPTS = [['text', 'Text'], ['phone', 'Call'], ['email', 'Email']];
  function norm(v) {
    v = String(v || '').trim().toLowerCase();
    if (v === 'phone' || v === 'call') return 'phone';
    if (v === 'email') return 'email';
    return 'text';
  }
  function html(cur) {
    cur = norm(cur);
    return '<div class="v2-field"><label>How should we reach you about your quote?</label>' +
      '<div class="v2-grid-3" style="margin:8px 0 0">' +
      OPTS.map(function (o) {
        var on = cur === o[0];
        return '<button type="button" class="v2-tile compact' + (on ? ' is-selected' : '') + '" aria-pressed="' + on + '" data-contact-pref="' + o[0] + '"><span>' + o[1] + '</span></button>';
      }).join('') + '</div>' +
      (cur === 'text' ? '<p class="v2-contact-note" style="margin:8px 0 0;font-size:14px;font-weight:600;color:#475569;line-height:1.4">We&rsquo;ll only text about your quote. Msg frequency varies. Msg &amp; data rates may apply. Reply STOP to opt out, HELP for help.</p>' : '') +
      '</div>';
  }
  function bind(onPick) {
    var btns = document.querySelectorAll('[data-contact-pref]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); onPick(norm(this.getAttribute('data-contact-pref'))); });
    }
  }
  function label(v) { return { text: 'Text', phone: 'Call', email: 'Email' }[norm(v)]; }
  window.BLIContactPref = { norm: norm, html: html, bind: bind, label: label };
})();
