/* Shared pieces of the quote forms' thank-you screen: the "What happens next" box and the "Save our number" link.
   One place for the wording and the office hours, so a change here reaches every form that uses it.
   Usage inside a form's final screen:  BLI_THANKS.next()  and  BLI_THANKS.save('home_v2')  (the name is used for click tracking). */
(function () {
  'use strict';
  var VCARD_URL = '/quote-shared/bill-layne-insurance.vcf';
  // Days the office is closed although it is a weekday, as 'YYYY-MM-DD' in Eastern time.
  var CLOSED_DAYS = ['2026-11-26', '2026-11-27', '2026-12-24', '2026-12-25', '2027-01-01'];

  // true = open now, false = closed now, null = could not tell (the box then shows the plain hours instead).
  function officeOpenNow(at) {
    try {
      var parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', hour12: false,
        year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(at || new Date());
      var get = function (t) { var p = parts.filter(function (x) { return x.type === t; })[0]; return p ? p.value : ''; };
      var hour = Number(get('hour')) % 24;
      if (CLOSED_DAYS.indexOf(get('year') + '-' + get('month') + '-' + get('day')) > -1) return false;
      return ['Sat', 'Sun'].indexOf(get('weekday')) === -1 && hour >= 9 && hour < 17;
    } catch (_) { return null; }
  }

  function next() {
    var open = officeOpenNow();
    var first = open === false ? 'Our office is closed right now. We will start on your quote the next business day.'
      : (open ? 'Our office is open now.' : 'Our office hours are Monday to Friday, 9 AM to 5 PM.');
    return '<div class="v2-next-box" style="max-width:620px;margin:0 auto 18px;padding:14px 16px;border:1.5px solid #d5dce6;border-radius:16px;background:#fff;text-align:left">'
      + '<strong style="display:block;font-size:17px;font-weight:800;color:#05203d;margin-bottom:6px">What happens next</strong>'
      + '<p style="margin:0 0 8px;font-size:15.5px;font-weight:700;color:#05203d">' + first + '</p>'
      + '<ol style="margin:0;padding-left:20px;font-size:15.5px;line-height:1.5;color:#334155">'
      + '<li>Our team reviews your answers and compares carriers.</li>'
      + '<li>We send your prices by text or email.</li>'
      + '<li>You look them over and ask us anything. Asking for a quote does not start or change any coverage.</li>'
      + '</ol></div>';
  }

  function save(name) {
    var src = String(name || 'quote').replace(/[^a-z0-9_]/gi, '') + '_final_save_contact';
    return '<div class="v2-save-contact" style="max-width:620px;margin:14px auto 0;text-align:center">'
      + '<a class="v2-btn-outline" style="width:100%" href="' + VCARD_URL + '" data-source="' + src + '">Save our number to your contacts</a>'
      + '<p style="margin:8px 0 0;font-size:14.5px;color:#5b6b80">So you know it is us when we call or text.</p></div>';
  }

  // ---- 2026-12-02 thank-you upgrades (Bill: "Build 1-4") ----
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function firstName(v) {
    var f = String(v || '').replace(/^\[[^\]]*\]\s*/, '').trim().split(/\s+/)[0] || '';
    return f ? f.charAt(0).toUpperCase() + f.slice(1).toLowerCase() : '';
  }
  // 1. Short headline; the long "an agent is comparing..." sentence moves under it.
  function hero(first, line) {
    var f = firstName(first);
    return '<h1 class="v2-heading">Got it' + (f ? ', ' + esc(f) : '') + '! Your quote request is in.</h1>'
      + (line ? '<p class="v2-final-lead" style="max-width:620px;margin:6px auto 12px;font-size:17px;line-height:1.5;font-weight:600;color:#334155;text-align:center">' + line + '</p>' : '');
  }
  // Eastern hour 0-23, or null.
  function easternHour(at) {
    try {
      var h = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hour12: false }).formatToParts(at || new Date())
        .filter(function (x) { return x.type === 'hour'; })[0];
      return h ? Number(h.value) % 24 : null;
    } catch (_) { return null; }
  }
  // 2. "Watch for our text" for people who chose Text (the backend holds texts 8 PM to 9 AM Eastern).
  function textComing(method) {
    if (String(method || '').toLowerCase() !== 'text') return '';
    var h = easternHour();
    var when = h === null ? 'shortly' : (h >= 20 ? 'tomorrow at 9 AM' : (h < 9 ? 'this morning at 9 AM' : 'in the next minute'));
    return '<div class="v2-text-coming" role="status" style="max-width:620px;margin:0 auto 16px;padding:12px 14px;border:1.5px solid #F5D27A;border-radius:14px;background:#FFF8E1;display:flex;gap:12px;align-items:center;text-align:left">'
      + '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#0B1F3A" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex-shrink:0"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" fill="#FFC72C"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01" stroke-width="2.6"/></svg>'
      + '<span style="font-size:15.5px;line-height:1.45;color:#0B1F3A"><strong>Watch for our text ' + when + '</strong> from <strong>(336) 827-9065</strong>. That is our office number, and your quote will come from it too.</span></div>';
  }
  // 3. Ask for the current policy while they are here (skip when they already uploaded it on the form).
  function decCard(name, already) {
    if (already) return '';
    var src = String(name || 'quote').replace(/[^a-z0-9_]/gi, '');
    var body = encodeURIComponent('Hi Bill Layne Insurance team, here is a photo of my current policy for my quote request.');
    return '<div class="v2-dec-card" style="max-width:620px;margin:16px auto 0;padding:16px;border:1.5px solid #d5dce6;border-radius:16px;background:#fff;text-align:left">'
      + '<strong style="display:block;font-size:17px;font-weight:800;color:#0B1F3A">Want your quote faster?</strong>'
      + '<p style="margin:6px 0 12px;font-size:15.5px;line-height:1.5;color:#334155">Snap a photo of your current policy&rsquo;s declarations page. It helps our team match the coverage you have now and quote faster.</p>'
      + '<a class="v2-btn-navy" style="width:100%" href="/upload-policy?src=' + src + '_done" data-source="' + src + '_done_upload">Upload my current policy</a>'
      + '<a class="v2-btn-outline" style="width:100%;margin-top:8px" href="sms:+13368279065?&body=' + body + '" data-source="' + src + '_done_text_photo">Text a photo to (336) 827-9065</a>'
      + '<p style="margin:8px 0 0;font-size:13.5px;color:#5b6b80">Only the declarations page, please. Never send Social Security, driver&rsquo;s license or bank numbers.</p></div>';
  }
  // 4. Offer the second policy to everyone who did not already ask for it. No savings figures (site rule).
  var OFFERS = {
    auto: [['/home-quote', 'Start a home quote'], ['/renters-quote', 'Start a renters quote']],
    other: [['/auto-quote', 'Start an auto quote']]
  };
  function bundle(kind, name, already) {
    if (already) return '';
    var src = String(name || 'quote').replace(/[^a-z0-9_]/gi, '');
    var list = kind === 'auto' ? OFFERS.auto : OFFERS.other;
    var title = kind === 'auto' ? 'Want to bundle your home or rental too?' : 'Want to bundle your auto too?';
    return '<div class="v2-bundle-card" style="max-width:620px;margin:16px auto 0;padding:16px;border:1.5px dashed #c9d3e0;border-radius:16px;background:#F8FAFC;text-align:left">'
      + '<strong style="display:block;font-size:17px;font-weight:800;color:#0B1F3A">' + title + '</strong>'
      + '<p style="margin:6px 0 12px;font-size:15.5px;line-height:1.5;color:#334155">Quoting both together lets our team look for a package price. Your contact details carry over, so it takes a few minutes.</p>'
      + list.map(function (o, i) {
        return '<a class="v2-btn-outline" style="width:100%' + (i ? ';margin-top:8px' : '') + '" href="' + o[0] + '?src=' + src + '_done_bundle" data-source="' + src + '_done_bundle_' + o[0].replace(/\W/g, '') + '">' + o[1] + ' &rarr;</a>';
      }).join('') + '</div>';
  }

  window.BLI_THANKS = { next: next, save: save, officeOpenNow: officeOpenNow, hero: hero, textComing: textComing, decCard: decCard, bundle: bundle, firstName: firstName };
})();
