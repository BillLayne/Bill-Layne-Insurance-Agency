/* "How should we reach you?" for the quote forms.
   2026-12-01: Bill chose "pick one" - the customer must tap Text, Call or Email (nothing pre-selected),
   so the text opt-in is the customer's own choice. Text = confirmation text from (336) 827-9065 plus the
   email; Call / Email = email only. The question sits on each form's phone + email page (moved there
   2026-12-01 so it is next to the number it applies to). Each form calls BLIContactPref.html(state.contact_method)
   under the email field, BLIContactPref.bind(pick => ...) after render (the tiles update in place, so typed
   name/phone/email are never lost), BLIContactPref.check(state.contact_method) before moving on, and sends
   contact_method in its payload. */
(function () {
  var OPTS = [['text', 'Text', '(fastest)'], ['phone', 'Call', ''], ['email', 'Email', '']];
  var NOTE = 'We&rsquo;ll only text about your quote. Msg frequency varies. Msg &amp; data rates may apply. Reply STOP to opt out, HELP for help.';
  function norm(v) {
    v = String(v || '').trim().toLowerCase();
    if (v === 'text' || v === 'sms') return 'text';
    if (v === 'phone' || v === 'call') return 'phone';
    if (v === 'email') return 'email';
    return '';
  }
  function html(cur) {
    cur = norm(cur);
    return '<div class="v2-field" id="cp-field"><label>How should we reach you about your quote?</label>' +
      '<div class="v2-grid-3" style="margin:8px 0 0">' +
      OPTS.map(function (o) {
        var on = cur === o[0];
        return '<button type="button" class="v2-tile compact' + (on ? ' is-selected' : '') + '" aria-pressed="' + on + '" data-contact-pref="' + o[0] + '" style="flex-direction:column;gap:0"><span>' + o[1] + '</span>' +
          (o[2] ? '<span style="font-size:12px;font-weight:600;opacity:.75">' + o[2] + '</span>' : '') + '</button>';
      }).join('') + '</div>' +
      '<div class="v2-field-err" id="cp-err" role="alert" hidden>Please pick Text, Call or Email.</div>' +
      '<p class="v2-contact-note" id="cp-note" style="margin:8px 0 0;font-size:14px;font-weight:600;color:#475569;line-height:1.4"' + (cur === 'text' ? '' : ' hidden') + '>' + NOTE + '</p>' +
      '</div>';
  }
  function bind(onPick) {
    var btns = document.querySelectorAll('[data-contact-pref]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        var v = norm(this.getAttribute('data-contact-pref'));
        for (var j = 0; j < btns.length; j++) {
          var on = btns[j].getAttribute('data-contact-pref') === v;
          btns[j].classList.toggle('is-selected', on); btns[j].setAttribute('aria-pressed', on ? 'true' : 'false');
        }
        var note = document.getElementById('cp-note'); if (note) note.hidden = v !== 'text';
        var err = document.getElementById('cp-err'); if (err) err.hidden = true;
        onPick(v);
      });
    }
  }
  function check(v) {
    if (norm(v)) return true;
    var err = document.getElementById('cp-err'), field = document.getElementById('cp-field');
    if (err) err.hidden = false;
    if (field) {
      field.scrollIntoView({ behavior: 'smooth', block: 'center' });
      var first = field.querySelector('[data-contact-pref]'); if (first) { try { first.focus({ preventScroll: true }); } catch (_) {} }
    }
    return false;
  }
  function label(v) { return { text: 'Text', phone: 'Call', email: 'Email' }[norm(v)] || ''; }
  window.BLIContactPref = { norm: norm, html: html, bind: bind, check: check, label: label, NOTE: NOTE };
})();
