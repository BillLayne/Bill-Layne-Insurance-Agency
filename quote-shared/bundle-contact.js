/* Auto/Home only. A shopper controls reuse on a confirmed request.
   Contact values never go into a link, analytics event or a new persistent store. */
(function () {
  'use strict';
  const fields = ['firstname', 'lastname', 'phone', 'email'];
  const live = window.BLI_AQ_MODE === 'live' || window.BLI_HQ_MODE === 'live';
  const key = live ? 'bli_bundle_once_v1' : 'bli_bundle_test_once_v1';
  const paths = live ? {auto: '/auto-quote', home: '/home-quote'} :
    {auto: '/auto-quote-v2-test/', home: '/home-quote-v2-test/'};
  const targets = {home_quote_done: 'auto', home_v2_done_bundle: 'auto', auto_v2_done_bundle: 'home'};
  const loc = new URL(location.href);
  const via = loc.searchParams.get('src');
  const line = Object.keys(paths).find(k => paths[k] === loc.pathname);
  const fromPartner = !!line && Object.hasOwn(targets, via) && targets[via] === line;
  const valid = data => data && fields.every(k => typeof data[k] === 'string' &&
    data[k].trim() && data[k].length <= 254);
  const ttl = 90000;
  let pending = null;
  let expires = 0;
  function forget() { pending = null; }
  function discard() {
    try { sessionStorage.removeItem(key); } catch (_) {}
  }
  // Older drafts can exist from the first page view, even before a tap.
  // Fail closed if a draft cannot be read or its shape is unfamiliar.
  function clearOfContacts(raw) {
    if (raw === null) return true;
    const saved = JSON.parse(raw)?.state;
    return !!saved && typeof saved === 'object' && !Array.isArray(saved) &&
      fields.every(k => !Object.hasOwn(saved, k) ||
        (typeof saved[k] === 'string' && !saved[k].trim()));
  }
  // Consume at startup, before either form starts saving its progress.
  try {
    const raw = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    if (raw && fromPartner && !window.BLI_HQ_VARIANT) {
      const record = JSON.parse(raw);
      const age = Date.now() - record.at;
      const draft = live ? 'bli_' + line + '_quote_session' : 'bli_' + line + '_v2_test_session';
      const resume = live ? 'bli_auto_quote_saved_7d' : 'bli_auto_v2_test_saved_7d';
      if (record.path === loc.pathname + loc.search && Number.isFinite(record.at) &&
          age >= 0 && age < ttl && valid(record.contact) && clearOfContacts(sessionStorage.getItem(draft)) &&
          (line !== 'auto' || clearOfContacts(localStorage.getItem(resume)))) {
        pending = record.contact;
        expires = Date.now() + 15 * 60 * 1000;
        setTimeout(forget, 15 * 60 * 1000);
      }
    }
  } catch (_) { forget(); }
  window.addEventListener('pagehide', forget);
  window.addEventListener('pageshow', e => { if (e.persisted) discard(); });

  function fill(stage) {
    if (!pending || Date.now() >= expires) return forget();
    const inputs = fields.map(id => stage.querySelector('#' + id));
    if (inputs.some(el => !el || el.value.trim())) return forget();
    // Preserve edits, including deliberate deletions, while navigating steps.
    // Never send input events or write these values into a draft on arrival.
    inputs.forEach((el, index) => {
      const id = fields[index];
      el.value = pending[id];
      const remember = () => {
        if (!pending || Date.now() >= expires) return forget();
        pending[id] = el.value;
      };
      el.addEventListener('input', remember);
      el.addEventListener('change', remember);
    });
    const note = document.createElement('p');
    note.className = 'v2-sub';
    note.textContent = 'We filled in your contact details. Check them and make any changes before continuing.';
    const heading = stage.querySelector('h1');
    if (heading) heading.after(note);
  }

  function card(answer) {
    if (!line || window.BLI_HQ_VARIANT) return '';
    const auto = line === 'auto';
    const renters = auto && live ? '<a class="v2-btn-outline" style="width:100%;margin-top:10px" href="/renters-quote?src=auto_v2_done_bundle" data-source="auto_v2_done_bundle_rentersquote">Start a renters quote &rarr;</a>' : '';
    if (fromPartner || (!auto && answer === 'no')) return '';
    const yes = !auto && answer === 'yes';
    const target = auto ? 'home' : 'auto';
    const src = auto ? 'auto_v2_done_bundle' : yes ? 'home_quote_done' : 'home_v2_done_bundle';
    const tag = auto ? 'auto_v2_done_bundle_homequote' : yes ? 'home_quote_done_auto' : 'home_v2_done_bundle_autoquote';
    const title = auto ? 'Want a home quote too?' : yes ? 'You asked for an auto quote too.' : 'Want an auto quote too?';
    const text = auto ? 'Tell us about your home in non-coastal North Carolina.' :
      'Start the auto form to tell us about your drivers and vehicles.';
    const label = auto ? 'home' : 'auto';
    return '<section data-bundle-offer style="margin:16px auto;padding:18px;border:1px solid #bacddd;background:#f4f8fc;border-radius:16px;text-align:left;max-width:620px;color:#0b1f3a">' +
      '<strong style="font-size:19px">' + title + '</strong><p style="margin:8px 0;line-height:1.5">' + text + '</p>' +
      '<label style="display:flex;gap:10px;align-items:center;min-height:48px;padding:10px 0;cursor:pointer;line-height:1.4">' +
      '<input type="checkbox" data-reuse-contact autocomplete="off" style="margin:0;width:22px;height:22px;flex:none;accent-color:#155777">' +
      'Use my name, phone and email on the ' + label + ' form.</label>' +
      '<a class="v2-btn-gold" style="width:100%;margin-top:8px" data-bundle-next data-source="' + tag + '" href="' + paths[target] + '?src=' + src + '">Start my ' + label + ' quote &rarr;</a>' +
      (renters ? '<p style="margin:16px 0 0">Renting in non-coastal North Carolina?</p>' + renters : '') + '</section>';
  }

  function bind(stage, state) {
    const link = stage.querySelector('[data-bundle-next]');
    const opt = stage.querySelector('[data-reuse-contact]');
    if (!link || !opt) return;
    opt.checked = false;
    link.addEventListener('click', event => {
      discard();
      if (!opt.checked || event.defaultPrevented || event.button !== 0 ||
          event.ctrlKey || event.shiftKey || event.metaKey || event.altKey ||
          (link.target && link.target !== '_self') || !valid(state)) return;
      const url = new URL(link.href);
      const route = url.searchParams.get('src');
      if (url.origin !== loc.origin || !Object.hasOwn(targets, route) ||
          targets[route] === line || paths[targets[route]] !== url.pathname) return;
      try {
        const contact = Object.fromEntries(fields.map(k => [k, state[k]]));
        sessionStorage.setItem(key, JSON.stringify({at: Date.now(), path: url.pathname + url.search, contact}));
        setTimeout(discard, ttl);
      } catch (_) { discard(); }
    });
  }
  window.BLIBundle = Object.freeze({ fill, card, bind, forget, fromPartner });
})();
