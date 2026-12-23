// Auto and Home only. The modal spans the save, then any separate file transfer.
(() => {
  'use strict';
  if (window.BLI_HQ_VARIANT === 'landlord') return;

  function start() {
    const panel = document.createElement('dialog');
    panel.id = 'bli-sending';
    panel.setAttribute('aria-labelledby', 'bli-send-title');
    panel.setAttribute('aria-describedby', 'bli-send-detail');
    panel.innerHTML = `
      <style>
        #bli-sending{box-sizing:border-box;position:fixed;inset:0;margin:auto;width:min(400px,calc(100% - 32px));max-width:none;max-height:calc(100% - 32px);overflow:auto;overscroll-behavior:contain;padding:clamp(20px,6vw,32px) 22px;border:0;border-radius:24px;background:#fff;color:#102844;text-align:center;box-shadow:0 22px 80px #051b3659;font:inherit}
        #bli-sending::backdrop{background:rgba(5,21,43,.73);backdrop-filter:blur(4px)}
        html:has(#bli-sending[open]){overflow:hidden}
        #bli-sending [hidden]{display:none!important}
        #bli-sending .send-icon{display:block;margin:0 auto 16px;width:74px;height:74px}
        #bli-sending .send-ring{transform-origin:40px 40px;animation:bli-send-spin 1.35s linear infinite}
        @keyframes bli-send-spin{to{transform:rotate(360deg)}}
        @media(prefers-reduced-motion:reduce){#bli-sending .send-ring{animation:none}}
        #bli-sending .send-brand{font-size:12px;line-height:1.4;text-transform:uppercase;letter-spacing:1.3px;font-weight:800;color:#375677}
        #bli-send-title{font:inherit;font-size:clamp(22px,6vw,26px);font-weight:800;line-height:1.17;letter-spacing:-.6px;margin:10px auto;max-width:260px;color:#0b1f3a;text-wrap:balance}
        #bli-sending p{margin:0 auto;line-height:1.5;font-size:16px;color:#3c526a;max-width:305px;text-wrap:pretty}
        #bli-sending #bli-send-ref{font-weight:800;color:#0b1f3a;margin:12px auto;overflow-wrap:anywhere;background:#edf6f6;border-radius:12px;padding:10px 6px}
        #bli-sending #bli-send-note:not(:empty){border-top:1px solid #dae2eb;padding-top:14px;margin-top:16px;font-size:15px}
        #bli-sending a{display:flex;justify-content:center;align-items:center;min-height:48px;border-radius:13px;background:#ffc72c;color:#0b1f3a;font-size:16px;font-weight:800;margin:16px auto 0;max-width:305px;text-decoration:none}
        #bli-sending a:focus-visible{outline:3px solid #165b99;outline-offset:3px}
      </style>
      <svg class="send-icon" viewBox="0 0 80 80" fill="none" aria-hidden="true">
        <circle cx="40" cy="40" r="37" fill="#0b2749"/>
        <circle cx="40" cy="40" r="37" stroke="#dbe6f1" stroke-width="5"/>
        <circle class="send-ring" cx="40" cy="40" r="37" stroke="#ffc72c" stroke-width="5" stroke-dasharray="76 160" stroke-linecap="round"/>
        <path d="M22 38 58 22 46 58 38 44 22 38ZM38 44 58 22" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>
      </svg>
      <div class="send-brand">Bill Layne Insurance</div>
      <div role="status" aria-live="polite" aria-atomic="true">
        <h2 id="bli-send-title">Sending your quote request…</h2>
        <p id="bli-send-ref" hidden></p>
        <p id="bli-send-detail">Please keep this page open until your confirmation number appears.</p>
        <p id="bli-send-note"></p>
      </div>
      <a hidden href="tel:3368351993">Call us at 336-835-1993</a>`;
    const note = panel.querySelector('#bli-send-note');
    const call = panel.querySelector('a');
    const timers = [];
    const guard = event => { event.preventDefault(); event.returnValue = true; };
    function clear() {
      while (timers.length) clearTimeout(timers.pop());
    }
    function phase(files) {
      clear();
      note.textContent = '';
      const controller = new AbortController();
      timers.push(setTimeout(() => {
        note.textContent = files ? 'Your request is saved. Your files are still sending.' :
          'Still sending. Slow connections can take a few extra seconds.';
      }, 6000));
      timers.push(setTimeout(() => { call.hidden = false; }, 20000));
      // Save can spend up to 25 s and 45 s upstream. Bound response reads too.
      timers.push(setTimeout(() => controller.abort(), files ? 90000 : 75000));
      return controller.signal;
    }
    panel.addEventListener('cancel', event => event.preventDefault());
    document.body.append(panel);
    try { panel.showModal(); } catch (_) { panel.remove(); } // Keep the existing inline status on older browsers.
    window.addEventListener('beforeunload', guard);
    return {
      signal: phase(false),
      files(number) {
        panel.querySelector('#bli-send-title').textContent = 'Quote request received';
        const ref = panel.querySelector('#bli-send-ref');
        ref.textContent = 'Confirmation number: ' + number;
        ref.hidden = false;
        panel.querySelector('#bli-send-detail').textContent = 'Sending your files… Please keep this page open.';
        return phase(true);
      },
      close() {
        clear();
        window.removeEventListener('beforeunload', guard);
        if (panel.open) panel.close();
        panel.remove();
      }
    };
  }
  window.BLISending = { start };
})();
