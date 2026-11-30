/*
 * Old-address bridge for the BLI Mail Gateway pages (2026-11-26, simplified 2026-11-30).
 *
 * The mail tools moved from www.billlayneinsurance.com/mail-gateway/ to their own
 * address, https://mail.billlayneinsurance.com/. On the public website the key that
 * sends email sat in storage that every page and every outside script on the site
 * could read. The new address serves nothing but these tools, with a strict policy.
 *
 * This file is loaded first by index.html, studio.html and receipt.html.
 *   - On the NEW address (or a local / preview copy) it does nothing.
 *   - On the OLD address the page no longer runs. Old bookmarks, launcher files and
 *     hand-off links are passed straight on to the new address with their #... part
 *     intact (an email loaded through #z=, a receipt prefill through #d=).
 *
 * It no longer offers to carry a saved connection across. For the first days after the
 * move that offer saved a paste. Then the key was changed (2026-11-26), so whatever is
 * still saved at the old address is the dead key, or the draft-only key that PDF Studio
 * keeps under the same storage names. Carrying either one over a working connection on
 * the new address is how a browser ended up unable to send. This file never reads the
 * saved key now, and never puts it in a link.
 */
(function () {
  'use strict';
  var NEW_ORIGIN = 'https://mail.billlayneinsurance.com';
  var host = String(location.hostname || '').toLowerCase();
  if (host !== 'www.billlayneinsurance.com' && host !== 'billlayneinsurance.com') return;

  window.__bliMailMoved = true;                       // sender.js / studio.js / receipt.js stop on this
  try { document.documentElement.style.visibility = 'hidden'; } catch (e) {}

  var page = location.pathname.replace(/^.*\/mail-gateway\/?/, '').replace(/\.html$/, '').replace(/\/+$/, '');
  var path = page === 'studio' ? '/studio.html' : page === 'receipt' ? '/receipt.html' : '/';
  // ?carry=1 was the old "bring my connection" request. It is dropped, like the offer itself.
  var search = location.search.replace(/[?&]carry=1(?=&|$)/, '').replace(/^&/, '?');
  // The #... part goes on untouched. If it is an old setup link, the new page asks first and
  // checks the key with the gateway before it saves anything.
  location.replace(NEW_ORIGIN + path + search + (location.hash || ''));
})();
