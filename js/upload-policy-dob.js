/* Upload Your Policy page: date of birth for the policyholder (required) and any other
   drivers / people on the policy (optional). A declarations page does not show birth dates,
   and carriers need them to price a quote (Bill, 2026-12-04). */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var MAX_EXTRA = 6;
  var count = 0;

  function digits(el, max) {
    el.addEventListener('input', function () {
      el.value = el.value.replace(/\D/g, '').slice(0, max);
      if (el.value.length === max && el.dataset.next) { var n = $(el.dataset.next); if (n) n.focus(); }
    });
  }
  function wire(prefix) {
    var m = $(prefix + '-m'), d = $(prefix + '-d'), y = $(prefix + '-y');
    if (!m) return;
    m.dataset.next = prefix + '-d'; d.dataset.next = prefix + '-y';
    digits(m, 2); digits(d, 2); digits(y, 4);
  }
  // Returns 'YYYY-MM-DD', '' when all three boxes are empty, or null when it is not a real birth date.
  function readDate(prefix) {
    var m = $(prefix + '-m').value.trim(), d = $(prefix + '-d').value.trim(), y = $(prefix + '-y').value.trim();
    if (!m && !d && !y) return '';
    var mm = +m, dd = +d, yy = +y;
    if (!(mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31 && y.length === 4)) return null;
    var dt = new Date(yy, mm - 1, dd);
    if (dt.getFullYear() !== yy || dt.getMonth() !== mm - 1 || dt.getDate() !== dd) return null;
    var now = new Date();
    if (yy < 1900 || dt > new Date(now.getFullYear() - 13, now.getMonth(), now.getDate())) return null;
    return yy + '-' + String(mm).padStart(2, '0') + '-' + String(dd).padStart(2, '0');
  }
  function us(iso) { var p = iso.split('-'); return p[1] + '/' + p[2] + '/' + p[0]; }

  function addRow() {
    if (count >= MAX_EXTRA) return;
    count += 1;
    var id = 'up-drv' + count;
    var row = document.createElement('div');
    row.className = 'up-driver-row';
    row.innerHTML =
      '<input id="' + id + '-name" class="up-input up-driver-name" type="text" maxlength="60" placeholder="First name" aria-label="Driver ' + (count + 1) + ' first name" autocomplete="off">' +
      '<div class="up-dob" role="group" aria-label="Driver ' + (count + 1) + ' date of birth">' +
      '<input id="' + id + '-m" class="up-input up-dob-part" type="text" inputmode="numeric" maxlength="2" placeholder="MM" aria-label="Birth month">' +
      '<span aria-hidden="true">/</span>' +
      '<input id="' + id + '-d" class="up-input up-dob-part" type="text" inputmode="numeric" maxlength="2" placeholder="DD" aria-label="Birth day">' +
      '<span aria-hidden="true">/</span>' +
      '<input id="' + id + '-y" class="up-input up-dob-part up-dob-year" type="text" inputmode="numeric" maxlength="4" placeholder="YYYY" aria-label="Birth year">' +
      '</div>' +
      '<button type="button" class="up-driver-remove" aria-label="Remove this person">&times;</button>';
    row.dataset.prefix = id;
    $('up-drivers').appendChild(row);
    wire(id);
    row.querySelector('.up-driver-remove').addEventListener('click', function () { row.remove(); toggleAdd(); });
    $(id + '-name').focus();
    toggleAdd();
  }
  function toggleAdd() {
    var btn = $('up-add-driver');
    if (btn) btn.hidden = $('up-drivers').children.length >= MAX_EXTRA;
  }
  function showErr(msg, focusId) {
    var err = $('up-dob-err');
    err.textContent = msg; err.hidden = false;
    var f = $(focusId);
    if (f) { f.focus(); f.scrollIntoView({ block: 'center' }); }
  }

  function read() {
    var err = $('up-dob-err');
    err.hidden = true;
    var dob = readDate('up-dob');
    if (!dob) { showErr('Please enter your date of birth as month, day and four-digit year.', 'up-dob-m'); return { ok: false }; }
    var drivers = [];
    var rows = $('up-drivers').querySelectorAll('.up-driver-row');
    for (var i = 0; i < rows.length; i++) {
      var p = rows[i].dataset.prefix;
      var name = $(p + '-name').value.trim();
      var dd = readDate(p);
      if (!name && dd === '') continue;            // an empty extra row is simply skipped
      if (dd === null || dd === '') { showErr('Please finish the date of birth for ' + (name || 'the extra person') + ', or remove that row.', p + '-m'); return { ok: false }; }
      drivers.push({ name: name.slice(0, 60), dob: dd });
    }
    return { ok: true, dob: dob, drivers: drivers };
  }

  function init() {
    if (!$('up-dob-m')) return;
    wire('up-dob');
    var add = $('up-add-driver');
    if (add) add.addEventListener('click', addRow);
    window.bliUploadDob = { read: read, us: us };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
