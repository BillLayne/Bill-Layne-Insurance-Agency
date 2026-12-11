/* The last step of every quote form except auto (which has its own copy in auto-quote-app/app.js), 2026-12-11.
   "Ready to send your request?" + one Review your answers box whose rows open on a tap. Design by Bill, 2026-12-10.
   A page gets it only by loading this file BEFORE its form script; a form without it keeps the older Review screen.
   Styles: .v2-r3-* in auto-quote-app/styles.css (body.v2-r3 is set only while the last step is on screen). */
(function () {
  'use strict';
  var SEND = 'Send my quote request &rarr;';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var EMAIL = /^[A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/;

  function emailOk(v) { var e = String(v || '').trim(); return e.length <= 120 && EMAIL.test(e) && !/\.\.|^\.|\.@/.test(e); }
  function emailMsg(v) {
    return /[•●∙·…]|\*{2,}/.test(String(v || ''))
      ? 'Part of your email address is hidden by dots. Please clear the box and type the full address.'
      : 'Please enter a valid email address.';
  }
  function reach(method) {
    var l = window.BLIContactPref ? String(window.BLIContactPref.label(method) || '').toLowerCase() : '';
    return /text/.test(l) ? ['texts', 'Text'] : /mail/.test(l) ? ['emails', 'Email'] : /call|phone/.test(l) ? ['calls you with', 'Call'] : ['sends', ''];
  }
  /* o: rows [[label, value, editId]], groups [{title, short, ids:[editId or 'prefix:']}] (rows no group claims go to the last one),
        phone, method, sendId, sending, error, underSend (html right below the first Send), extra (html), fine */
  function html(o) {
    var r = reach(o.method), taken = {};
    var groups = o.groups.map(function (g) { return { title: g.title, short: g.short, ids: g.ids || [], rows: [] }; });
    groups.push({ title: 'Contact', short: o.phone + (r[1] ? ' (' + r[1] + ' me)' : ''), ids: ['contact'], rows: [] });
    o.rows.forEach(function (row) {
      var id = String(row[2]), g = groups.filter(function (x) { return x.ids.some(function (k) { return k === id || (k.slice(-1) === ':' && id.indexOf(k) === 0); }); })[0];
      (g || groups[groups.length - 1]).rows.push(row);
    });
    var dis = o.sending ? ' disabled' : '', txt = o.sending ? 'Sending…' : SEND;
    return '<h1 class="v2-heading">Ready to send your request?</h1>' +
      '<p class="v2-sub v2-r3-sub">Our local team compares options and usually ' + r[0] + ' your quotes within one business day.</p>' +
      '<p class="v2-r3-free">Free, no obligation.</p>' +
      (o.error ? '<div class="v2-error v2-r3-err" role="alert">' + esc(o.error) + '</div>' : '') +
      '<div class="v2-actions-stack"><button type="button" class="v2-btn-gold" id="' + o.sendId + '"' + dis + '>' + txt + '</button></div>' + (o.underSend || '') +
      '<section class="v2-r3-box" aria-labelledby="v2-r3-h"><h2 class="v2-r3-h" id="v2-r3-h">Review your answers</h2>' +
      groups.filter(function (g) { return g.rows.length; }).map(function (g, i) {
        return '<div class="v2-r3-item"><button type="button" class="v2-r3-row" aria-expanded="false" aria-controls="v2-r3-g' + i + '">' +
          '<span class="v2-r3-text"><span class="v2-r3-title">' + esc(g.title) + '</span><span class="v2-r3-short">' + esc(g.short) + '</span></span>' +
          '<svg class="v2-r3-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 9l7 7 7-7"/></svg></button>' +
          '<div class="v2-r3-rows" id="v2-r3-g' + i + '" hidden>' + g.rows.map(function (row) {
            return '<div class="v2-review-row"><div><div class="v2-review-label">' + esc(row[0]) + '</div><div class="v2-review-val">' + esc(row[1]) + '</div></div>' +
              '<button type="button" class="v2-edit-btn" data-edit="' + esc(row[2]) + '" aria-label="Change ' + esc(String(row[0]).toLowerCase()) + '">Change</button></div>';
          }).join('') + '</div></div>';
      }).join('') + '</section>' +
      '<div class="v2-actions-stack v2-r2-send2"><button type="button" class="v2-btn-gold" id="v2-r3-send2"' + dis + '>' + txt + '</button></div>' +
      (o.extra || '') + (o.fine ? '<p class="hq-fineprint">' + o.fine + '</p>' : '');
  }
  var showing = false;
  /* Call after every redraw, before the phone bar is drawn. */
  function frame(on, sendId) {
    showing = !!on;
    document.body.classList.toggle('v2-r3', showing);
    if (!showing) return;
    var lab = document.getElementById('v2-progress-label'); if (lab) lab.textContent = 'Step 5 of 5';
    var rows = document.querySelectorAll('#stage .v2-r3-row');
    Array.prototype.forEach.call(rows, function (b) {
      b.addEventListener('click', function () {
        var open = b.getAttribute('aria-expanded') !== 'true';
        Array.prototype.forEach.call(rows, function (x) {   // one open at a time
          var me = x === b && open; x.setAttribute('aria-expanded', me); x.parentNode.classList.toggle('is-open', me);
          document.getElementById(x.getAttribute('aria-controls')).hidden = !me;
        });
      });
    });
    var two = document.getElementById('v2-r3-send2'), one = document.getElementById(sendId);
    if (two && one) two.addEventListener('click', function () { one.click(); });
    var err = document.querySelector('#stage .v2-r3-err'); if (err) setTimeout(function () { err.scrollIntoView({ block: 'center' }); }, 0);
  }
  /* Shows "Sending..." on every Send button without redrawing the screen (a redraw would restart the security check). */
  function busy(sendId) {
    [sendId, 'v2-r3-send2', 'v2-m-next'].forEach(function (id) { var b = document.getElementById(id); if (b) { b.disabled = true; b.textContent = 'Sending…'; } });
  }
  function waitFor(test, ms) {
    return new Promise(function (res) { var t0 = Date.now(); (function tick() { if (test()) return res(true); if (Date.now() - t0 > (typeof ms === 'function' ? ms() : ms)) return res(false); setTimeout(tick, 200); })(); });
  }
  /* After the browser's Back button the browser restores the old scroll position a moment later, which can hide Send. */
  window.addEventListener('popstate', function () { [60, 250].forEach(function (ms) { setTimeout(function () { if (showing) window.scrollTo(0, 0); }, ms); }); });
  window.BLILastStep = { html: html, frame: frame, busy: busy, waitFor: waitFor, emailOk: emailOk, emailMsg: emailMsg };
})();
