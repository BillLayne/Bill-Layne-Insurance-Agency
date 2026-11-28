/*
 * Optional hero image for an email - Universal Sender and Mail Studio (2026-11-28).
 *
 * Two ways in, both end as one hosted link:
 *   - Upload an image: it is flattened onto white, sized to at most 1200 px wide, saved as a
 *     JPEG and stored on the BLI image host (img.billlayneinsurance.com). The link it gets back
 *     is permanent and on the agency's own domain.
 *   - Paste an image link.
 *
 * The image goes into the email as the SAME row the approved Gmail White card templates use
 * (<!--IF:HERO_IMAGE--> block): a full-width picture between the header and the hero banner.
 * Why a flattened JPEG: Gmail on Android paints transparent areas black, and Outlook on a PC
 * cannot show WebP. A link to the BLI image host is therefore always served through its
 * resizer as a JPEG no wider than 1200 px.
 *
 * Nothing here talks to the mail gateway. The only network calls are to the BLI image host,
 * and only when Upload is used. The image host access code is typed once by a person and
 * kept in this browser's storage for this address.
 */
(function () {
  'use strict';
  if (window.__bliMailMoved) return;   // old public address: moved.js passes the visitor on

  var HOST = 'https://img.billlayneinsurance.com';
  var RESIZE = HOST + '/cdn-cgi/image/format=jpeg,width=1200,quality=85/';
  var LS_CODE = 'bliImageHost.code';
  var MAX_W = 1200, JPEG_Q = 0.86, MAX_FILE = 30 * 1024 * 1024;
  var DEFAULT_ALT = 'Bill Layne Insurance';

  var state = null;                    // { url, alt, name } while a hero image is set
  var el = {};                         // the control's own elements, once mounted
  var onChange = function () {};

  function attr(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function ls(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function lsSet(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) {} }

  /* ---------- the link ---------- */
  // '' when the text is not a usable https image link. A BLI image host link comes back routed
  // through the host's resizer (flattened JPEG, 1200 px at most), unless it already is.
  function normalizeUrl(u) {
    u = String(u || '').trim();
    if (!/^https:\/\/[^\s"'<>\\]+$/i.test(u)) return '';
    var m = /^https:\/\/img\.billlayneinsurance\.com\/(i\/[^?#]+)$/i.exec(u);
    return m ? RESIZE + m[1] : u;
  }
  function isOwnHost(u) { return /^https:\/\/img\.billlayneinsurance\.com\//i.test(u || ''); }

  /* ---------- the email markup ---------- */
  // The approved hero photo row (same shape as the Gmail White card templates).
  function rowHtml() {
    if (!state) return '';
    return '<tr><td bgcolor="#EAF2FB" style="background-color:#EAF2FB;padding:0;line-height:0;font-size:0;">' +
      '<img class="hero-img" src="' + attr(state.url) + '" alt="' + attr(state.alt || DEFAULT_ALT) + '" width="600" ' +
      'style="display:block;width:100%;max-width:600px;height:auto;border:0;background-color:#EAF2FB;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#64748B;"></td></tr>\n';
  }

  // Put the hero image into a finished email (a string). Returns { html, where }.
  //   1. the email has an empty hero photo slot ({{HERO_IMAGE_URL}})      -> fill it
  //   2. the email already has a hero photo (img.hero-img, or a row with    -> swap the picture
  //      one full-width picture directly above the hero banner)
  //   3. the email has a hero banner (a cell with class hero-pad)         -> new row just above it
  //   4. otherwise                                                       -> first row of the 600 px card,
  //                                                                         or the top of the email
  function applyToHtml(html) {
    html = String(html || '');
    if (!state || !html) return { html: html, where: '' };
    var url = attr(state.url), alt = attr(state.alt || DEFAULT_ALT);

    if (html.indexOf('{{HERO_IMAGE_URL}}') !== -1) {
      return { html: html.split('{{HERO_IMAGE_URL}}').join(url).split('{{HERO_IMAGE_ALT}}').join(alt), where: 'filled the hero photo slot' };
    }

    function swapPicture(index, tag) {
      var swapped = /\bsrc=(["'])[^"']*\1/i.test(tag) ? tag.replace(/\bsrc=(["'])[^"']*\1/i, 'src="' + url + '"') : tag.replace(/^<img\b/i, '<img src="' + url + '"');
      swapped = /\balt=(["'])[^"']*\1/i.test(swapped) ? swapped.replace(/\balt=(["'])[^"']*\1/i, 'alt="' + alt + '"') : swapped.replace(/^<img\b/i, '<img alt="' + alt + '"');
      return { html: html.slice(0, index) + swapped + html.slice(index + tag.length), where: 'replaced the hero photo' };
    }
    var existing = /<img\b(?=[^>]*\bclass=["'][^"']*\bhero-img\b)[^>]*>/i.exec(html);
    if (existing) return swapPicture(existing.index, existing[0]);

    var row = rowHtml();
    var banner = /<td\b[^>]*\bclass=["'][^"']*\bhero-pad\b[^"']*["'][^>]*>/i.exec(html);
    if (banner) {
      var tr = html.lastIndexOf('<tr', banner.index);
      if (tr !== -1 && !/<\/tr\s*>/i.test(html.slice(tr, banner.index))) {
        // A hero photo without the class (Gold Elite emails): the row directly above the banner
        // holding nothing but one full-width picture. Swap that picture rather than stack two.
        var above = /<tr\b[^>]*>(?:(?!<tr\b)[\s\S])*?<\/tr\s*>\s*(?:<!--(?:(?!-->)[\s\S])*-->\s*)*$/i.exec(html.slice(0, tr));   // a comment may not run past its own -->
        if (above) {
          var rowText = above[0], pics = rowText.match(/<img\b[^>]*>/gi) || [];
          var wide = pics.length === 1 && /\bwidth=["']?600\b/i.test(pics[0]) && !/\bheight=["']?1\b/i.test(pics[0]);
          var words = rowText.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, '').replace(/&nbsp;|\s/g, '');
          if (wide && !words) return swapPicture(above.index + rowText.indexOf(pics[0]), pics[0]);
        }
        return { html: html.slice(0, tr) + row + html.slice(tr), where: 'added above the hero section' };
      }
    }

    var card = /<table\b(?=[^>]*(?:\bclass=["'][^"']*\bcontainer\b|\bwidth=["']600["']))[^>]*>\s*(?:<tbody\b[^>]*>\s*)?/i.exec(html);
    if (card) {
      var at = card.index + card[0].length;
      return { html: html.slice(0, at) + row + html.slice(at), where: 'added at the top of the email' };
    }

    var block = '<div style="max-width:600px;margin:0 auto;line-height:0;font-size:0;"><img class="hero-img" src="' + url + '" alt="' + alt + '" width="600" ' +
      'style="display:block;width:100%;max-width:600px;height:auto;border:0;"></div>\n';
    var body = /<body\b[^>]*>/i.exec(html);
    if (body) {
      var b = body.index + body[0].length;
      return { html: html.slice(0, b) + '\n' + block + html.slice(b), where: 'added at the top of the email' };
    }
    return { html: block + html, where: 'added at the top of the email' };
  }

  /* ---------- state ---------- */
  function get() { return state ? { url: state.url, alt: state.alt, name: state.name } : null; }
  function describe() { return state ? (state.name || state.url.replace(/^.*\//, '').slice(0, 60)) : ''; }
  function set(url, alt, name, silent) {
    var u = normalizeUrl(url);
    if (!u) return false;
    state = { url: u, alt: String(alt || '').trim() || DEFAULT_ALT, name: String(name || '').trim() };
    paint();
    if (!silent) onChange();
    return true;
  }
  function clear(silent) {
    var had = !!state;
    state = null;
    paint();
    if (had && !silent) onChange();
  }

  /* ---------- the control ---------- */
  function say(kind, text) {
    if (!el.status) return;
    el.status.textContent = text || '';
    el.status.style.color = kind === 'err' ? '#b91c1c' : kind === 'ok' ? '#166534' : '#475569';
    el.status.style.fontWeight = kind === 'err' ? '700' : '500';
  }
  function paint() {
    if (!el.box) return;
    el.current.hidden = !state;
    el.summary.textContent = state ? 'added: ' + describe() : '(optional)';
    if (state) {
      el.thumb.src = state.url;
      el.alt.value = state.alt === DEFAULT_ALT ? '' : state.alt;
    } else {
      el.thumb.removeAttribute('src');
      el.url.value = '';
    }
  }
  function make(tag, props, css) {
    var n = document.createElement(tag), k;
    for (k in (props || {})) { if (k === 'text') n.textContent = props[k]; else n.setAttribute(k, props[k]); }
    if (css) n.style.cssText = css;
    return n;
  }

  // Does the link really load as a picture? Resolves { w, h } or rejects.
  function probe(url) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      var t = setTimeout(function () { img.src = ''; reject(new Error('timeout')); }, 15000);
      img.onload = function () { clearTimeout(t); resolve({ w: img.naturalWidth, h: img.naturalHeight }); };
      img.onerror = function () { clearTimeout(t); reject(new Error('load')); };
      img.src = url;
    });
  }
  function sizeNote(d) {
    if (!d || !d.w) return '';
    var note = ' (' + d.w + ' x ' + d.h + ')';
    if (d.w < 600) note += '. It is narrow, so it may look soft: 1200 wide is best';
    else if (d.h > d.w * 0.8) note += '. It is tall for a hero: a wide photo, about 1200 x 460, looks best';
    return note;
  }

  function useLink() {
    var raw = el.url.value.trim();
    if (!raw) { say('err', 'Paste an image link first, or use Upload.'); return; }
    var u = normalizeUrl(raw);
    if (!u) { say('err', 'Use a full image link that starts with https://'); return; }
    say('', 'Checking the image...');
    probe(u).then(function (d) {
      set(u, el.alt.value, raw.replace(/[?#].*$/, '').replace(/^.*\//, ''));
      say('ok', 'Hero image added' + sizeNote(d) + '.' +
        (isOwnHost(u) ? '' : ' Tip: this picture is not on the BLI image host. Upload it here instead and the link can never break.'));
    }, function () {
      say('err', 'That link did not load as an image. Open it in a new tab to check it, or upload the picture instead.');
    });
  }

  // Flatten onto white, cap the width, save as a JPEG.
  function toJpeg(file) {
    return createImageBitmap(file).then(function (bmp) {
      var w = Math.min(MAX_W, bmp.width), h = Math.max(1, Math.round(bmp.height * w / bmp.width));
      var c = document.createElement('canvas');
      c.width = w; c.height = h;
      var g = c.getContext('2d');
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
      g.drawImage(bmp, 0, 0, w, h);
      if (bmp.close) bmp.close();
      return new Promise(function (resolve, reject) {
        c.toBlob(function (blob) { if (blob) resolve({ blob: blob, w: w, h: h }); else reject(new Error('encode')); }, 'image/jpeg', JPEG_Q);
      });
    });
  }
  function askForCode(message) {
    el.codeRow.hidden = false;
    say('err', message);
    el.code.focus();
  }
  function upload(file) {
    if (!file) return;
    if (!/^image\//i.test(file.type || '')) { say('err', 'That file is not a picture. Choose a JPG or PNG.'); return; }
    if (file.size > MAX_FILE) { say('err', 'That picture is over 30 MB. Choose a smaller one.'); return; }
    var code = ls(LS_CODE);
    if (!code) { pendingFile = file; askForCode('Uploading needs the image host access code. Type it once below and click Save. It is remembered in this browser.'); return; }
    say('', 'Preparing the picture...');
    toJpeg(file).then(function (out) {
      say('', 'Uploading...');
      var base = String(file.name || 'hero').replace(/\.[A-Za-z0-9]+$/, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'hero';
      return fetch(HOST + '/api/upload?filename=' + encodeURIComponent(base + '.jpg') + '&label=mail-gateway-hero', {
        method: 'POST', headers: { 'x-access-code': code, 'content-type': 'image/jpeg' }, body: out.blob
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, j: j, out: out }; });
      });
    }).then(function (res) {
      if (res.status === 401 || res.status === 403) {
        lsSet(LS_CODE, '');
        pendingFile = file;
        askForCode('The image host did not accept the saved access code. Type it again below. Nothing was uploaded.');
        return;
      }
      if (res.status !== 200 || !res.j || !res.j.url || !/^https:\/\/img\.billlayneinsurance\.com\/i\//.test(res.j.url)) {
        say('err', 'The upload did not finish' + (res.j && res.j.error ? ': ' + res.j.error : '') + '. Nothing was added. Try again, or paste a link.');
        return;
      }
      // Uploaded from here = already a flattened JPEG of the right size: use the link as it is.
      state = { url: res.j.url, alt: el.alt.value.trim() || DEFAULT_ALT, name: file.name || 'uploaded picture' };
      paint();
      el.url.value = res.j.url;
      onChange();
      say('ok', 'Uploaded and added' + sizeNote({ w: res.out.w, h: res.out.h }) + '. It is saved on the BLI image host.');
    }).catch(function (e) {
      say('err', e && e.message === 'encode' ? 'That picture could not be converted. Try a JPG or PNG.'
        : (e && /fetch|network/i.test(e.message || '') ? 'Could not reach the image host. Check the connection and try again. Nothing was added.'
        : 'That file could not be read as a picture. Use a JPG or PNG. Nothing was added.'));
    });
  }
  var pendingFile = null;
  function saveCode() {
    var code = el.code.value.trim();
    if (!code) { say('err', 'Type the image host access code first.'); return; }
    say('', 'Checking the access code...');
    fetch(HOST + '/api/check', { headers: { 'x-access-code': code } }).then(function (r) {
      if (r.status !== 200) { say('err', 'That access code was not accepted. Check it and try again.'); return; }
      lsSet(LS_CODE, code);
      el.code.value = '';
      el.codeRow.hidden = true;
      say('ok', 'Access code saved in this browser.');
      if (pendingFile) { var f = pendingFile; pendingFile = null; upload(f); }
    }, function () { say('err', 'Could not reach the image host to check the code. Try again.'); });
  }

  function mount(host, opts) {
    if (!host) return;
    onChange = (opts && opts.onChange) || onChange;
    var BTN = 'btn-quiet btn-mini quiet mini-btn';
    var box = make('details', { id: 'heroDetails' }, 'margin-top:12px;border-top:1px dashed #e2e8f0;padding-top:10px;');
    var sum = make('summary', {}, 'cursor:pointer;font-weight:700;font-size:13.5px;color:#003f87;');
    sum.appendChild(document.createTextNode('🖼️ Hero image '));
    el.summary = make('span', { id: 'heroSummary', text: '(optional)' }, 'font-weight:500;color:#475569;');
    sum.appendChild(el.summary);

    var body = make('div', {}, 'margin-top:10px;font-size:13px;line-height:1.45;');
    var hint = make('div', { text: 'A wide photo at the top of the email. Upload one, or paste the link to a picture that is already online.' }, 'color:#475569;margin-bottom:8px;');

    var row1 = make('div', {}, 'display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px;');
    el.uploadBtn = make('button', { type: 'button', id: 'heroUploadBtn', 'class': 'btn-primary btn-mini primary mini-btn', text: 'Upload an image' });
    el.file = make('input', { type: 'file', id: 'heroFile', accept: 'image/*', 'aria-label': 'Choose a hero image to upload' }, 'display:none;');
    row1.appendChild(el.uploadBtn); row1.appendChild(el.file);

    var row2 = make('div', {}, 'display:flex;gap:8px;flex-wrap:wrap;align-items:center;');
    el.url = make('input', { type: 'text', id: 'heroUrl', placeholder: 'or paste an image link: https://...', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Hero image link' }, 'flex:1 1 220px;min-width:0;');
    el.useBtn = make('button', { type: 'button', id: 'heroUseBtn', 'class': BTN, text: 'Use this link' });
    row2.appendChild(el.url); row2.appendChild(el.useBtn);

    el.codeRow = make('div', { id: 'heroCodeRow' }, 'margin-top:10px;padding:10px;border:1px solid #e2e8f0;border-radius:9px;background:#f8fafc;');
    el.codeRow.hidden = true;
    el.codeRow.appendChild(make('label', { 'for': 'heroCode', text: 'Image host access code (asked once)' }, 'display:block;font-weight:700;margin-bottom:4px;'));
    var codeLine = make('div', {}, 'display:flex;gap:8px;flex-wrap:wrap;');
    el.code = make('input', { type: 'text', id: 'heroCode', 'class': 'masked', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off', 'data-lpignore': 'true', 'data-1p-ignore': '', 'data-form-type': 'other' }, 'flex:1 1 200px;min-width:0;');
    el.codeSave = make('button', { type: 'button', id: 'heroCodeSave', 'class': BTN, text: 'Save' });
    codeLine.appendChild(el.code); codeLine.appendChild(el.codeSave);
    el.codeRow.appendChild(codeLine);

    el.status = make('div', { id: 'heroStatus', role: 'status' }, 'margin-top:8px;min-height:18px;font-size:12.5px;');

    el.current = make('div', { id: 'heroCurrent' }, 'margin-top:8px;padding:10px;border:1px solid #bbf7d0;border-radius:9px;background:#f0fdf4;');
    el.current.hidden = true;
    el.thumb = make('img', { id: 'heroThumb', alt: 'Hero image preview' }, 'display:block;max-width:100%;max-height:130px;border-radius:6px;margin-bottom:8px;');
    el.alt = make('input', { type: 'text', id: 'heroAlt', placeholder: 'Describe the photo in a few words (optional)', autocomplete: 'off', 'aria-label': 'Hero image description' }, 'width:100%;box-sizing:border-box;margin-bottom:8px;');
    el.removeBtn = make('button', { type: 'button', id: 'heroRemove', 'class': BTN, text: 'Remove hero image' });
    el.current.appendChild(el.thumb); el.current.appendChild(el.alt); el.current.appendChild(el.removeBtn);

    body.appendChild(hint); body.appendChild(row1); body.appendChild(row2); body.appendChild(el.codeRow); body.appendChild(el.status); body.appendChild(el.current);
    box.appendChild(sum); box.appendChild(body);
    host.appendChild(box);
    el.box = box;

    el.uploadBtn.addEventListener('click', function () { el.file.click(); });
    el.file.addEventListener('change', function () { var f = this.files && this.files[0]; this.value = ''; upload(f); });
    el.useBtn.addEventListener('click', useLink);
    el.url.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); useLink(); } });
    el.codeSave.addEventListener('click', saveCode);
    el.code.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); saveCode(); } });
    el.alt.addEventListener('change', function () { if (state) { state.alt = this.value.trim() || DEFAULT_ALT; onChange(); } });
    el.removeBtn.addEventListener('click', function () { clear(); say('', 'Hero image removed.'); });
    paint();
  }

  window.BLIHero = {
    mount: mount, get: get, set: set, clear: clear, describe: describe,
    rowHtml: rowHtml, applyToHtml: applyToHtml, normalizeUrl: normalizeUrl
  };
})();
