"""Puts the "What's going on with your car insurance?" box on the top DMV pages (2026-12-11).
Edit the answers here, then run:  python tools/build-dmv-box.py
The block between DMV-QUICK-BOX markers is replaced; the first run inserts it at the spot named for each page.
Facts checked 2026-12-10: G.S. 20-7(c1), 20-309(a)(d), 20-311 as amended by S.L. 2026-46, and ncdot.gov/dmv."""
import os, re
V = '20261211b'
ICON = {
 'lapse': '<path d="M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z"/><path d="M9.500 9.500l5 5M14.500 9.500l-5 5"/>',
 'license': '<rect x="2.500" y="5" width="19" height="14" rx="2"/><circle cx="8" cy="11" r="2"/><path d="M5 16c.6-1.600 5.400-1.600 6 0M14 10h4M14 14h4"/>',
 'letter': '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.500 7l8.500 6 8.500-6"/>',
 'switch': '<path d="M4 8h14l-3.500-3.500M20 16H6l3.500 3.500"/>',
 'sold': '<path d="M3 11l9-7 9 7M6 10v9h12v-9M9 14h6"/>',
 'moving': '<path d="M12 21s7-6.200 7-11a7 7 0 10-14 0c0 4.800 7 11 7 11z"/><circle cx="12" cy="10" r="2.500"/>',
}
ICON['sold'] = '<path d="M4 15v-3l2-5h12l2 5v3zM4 15v3h3v-3M17 15v3h3v-3"/><path d="M8 11h8"/>'
A = {
 'lapse': ('My insurance lapsed or was canceled', 'Get new coverage started first', [
   'New insurance can&rsquo;t be backdated, so the gap keeps growing until a new policy starts.',
   'Don&rsquo;t drive the car until you&rsquo;re covered again.',
   'Once the policy starts, your new company can send proof (Form FS&#8209;1) to NCDMV.'], 'Get covered again'),
 'license': ('I need insurance for my license or plates', 'You need the policy before the DMV visit', [
   '<strong>First NC license:</strong> NCDMV asks for proof of liability insurance, such as Form DL&#8209;123. It isn&rsquo;t needed for a learner permit or a license renewal.',
   '<strong>Plates:</strong> the owner must show NC liability insurance before the car can be registered. Out&#8209;of&#8209;state policies don&rsquo;t count.',
   '<strong>Don&rsquo;t own a car?</strong> If you live with someone who has car insurance, ask their company about adding you.'], 'Get a quote for my car'),
 'letter': ('I got a letter from the DMV', 'Check the date on the letter today', [
   'For insurance notices issued October 1, 2026 or later, you have 30 days from the date it was sent. Go by the date printed on yours.',
   '<strong>No gap in coverage?</strong> Ask your current company to send proof to NCDMV. You may not need a new policy.',
   '<strong>Not covered now?</strong> You need an active policy before proof can be sent.',
   'Not sure which one you are? Use our <a href="/resources/nc-fs5-notice-response-checker/">DMV letter checker</a>.'], 'I need a new policy'),
 'switch': ('I&rsquo;m switching companies', 'Start the new policy before the old one ends', [
   'Even a short gap can bring a DMV notice and a penalty.',
   'Don&rsquo;t cancel the old policy until you know the new one is active.',
   'Have your current policy page handy, so we can compare the same coverage.'], 'Compare my options'),
 'sold': ('I sold my car or want to cancel', 'Plate first, then cancel', [
   'Turn in the license plate before you cancel the insurance on that car, and keep the receipt.',
   'Moving the plate to another car? Keep the insurance going and tell your company about the change first.',
   'Buying another car? Get the insurance lined up before you drive it home.'], 'Quote my next car'),
 'moving': ('I&rsquo;m moving to North Carolina', 'Get an NC policy before you register the car', [
   'NCDMV needs liability insurance from a company licensed in North Carolina. Your out&#8209;of&#8209;state policy won&rsquo;t work for NC plates.',
   'New residents have 60 days to get an NC license, and NCDMV asks for proof of insurance with a first one.',
   'Keep your old policy until the NC one starts, so there is no gap.'], 'Get an NC quote'),
}
B = 'blog/blogs/'
def after(s, start, end):
    i = s.index(start); return s.index(end, i) + len(end)
PAGES = {   # key: (file, answers in order, where the box goes, old block it replaces)
 'nolicense': ('claims-center/no-insurance-no-license/index.html', ['license','lapse','letter','switch'], lambda s: s.index('<section class="key-takeaways">'), None),
 'tag': (B+'why-north-carolina-makes-you-turn-in-your-tag-before-you-cancel-car-insurance.html', ['sold','letter','lapse','switch'], lambda s: s.index('<p>Imagine you just sold'), 'callout'),
 'plates': (B+'nc-plates-before-insurance.html', ['sold','letter','lapse','switch'], lambda s: after(s, '<h1', '</section>'), None),
 'fs1': (B+'what-is-fs1-form-north-carolina-2026.html', ['letter','license','lapse','switch'], lambda s: after(s, '<h1', '</section>'), None),
 'lapsefee': (B+'how-to-pay-an-ncdmv-insurance-lapse-fee-online-via-myncdmv-in-2026.html', ['letter','lapse','switch','sold'], lambda s: s.index('<p>Imagine you&rsquo;re driving') if '<p>Imagine you&rsquo;re driving' in s else s.index('<p>Imagine you’re driving'), 'callout'),
 'termination': (B+'nc-dmv-notice-liability-insurance-termination.html', ['letter','lapse','switch','sold'], lambda s: s.index('<section class="hub" aria-label="The answer">'), None),
 'fs5': (B+'nc-dmv-fs-5-insurance-letter-what-to-do.html', ['letter','lapse','switch','sold'], lambda s: after(s, '<h1', '</section>'), 'needbox'),
 'dlguide': ('resources/nc-drivers-license-guide.html', ['moving','license','lapse','switch'], None, None),
}
OLD = {'callout': re.compile(r'[ \t]*<!-- NC Auto Insurance Quote Callout \(NCDOI compliant\) -->\s*<div\b.*?since 2005</p>\s*</div>\s*', re.S),
       'needbox': re.compile(r'[ \t]*<aside class="bli-need-box".*?</aside>\s*', re.S)}
def box(key, order):
    btn, ans = [], []
    for k in order:
        t, h, li, cta = A[k]; src = f'dmvbox_{key}_{k}'
        btn.append(f'<button type="button" class="dqb-opt" data-k="{k}" aria-pressed="false" aria-controls="dqb-{k}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{ICON[k]}</svg><span>{t}</span></button>')
        ans.append(f'<div class="dqb-ans" id="dqb-{k}" hidden><p class="dqb-h3">{h}</p><ul>' + ''.join(f'<li>{x}</li>' for x in li) + f'</ul><div class="dqb-btns"><a class="dqb-q" href="/auto-quote?src={src}" data-cta-source="{src}">{cta} &rarr;</a><a class="dqb-c" href="tel:3368351993" data-cta-source="{src}_call">Call (336) 835-1993</a></div></div>')
    return f'''<!-- DMV-QUICK-BOX:START (tools/build-dmv-box.py) -->
<link rel="stylesheet" href="/css/dmv-quick-box.css?v={V}">
<section class="dqb" id="dmv-quick-box" aria-labelledby="dqb-h" data-page="{key}">
<div class="dqb-top"><p class="dqb-title" id="dqb-h">What&rsquo;s going on with your car insurance?</p><p class="dqb-sub">Tap one for a quick answer. No personal information needed.</p></div>
<div class="dqb-body"><div class="dqb-opts" role="group" aria-labelledby="dqb-h">
{chr(10).join(btn)}
</div><div aria-live="polite">
{chr(10).join(ans)}
</div><p class="dqb-note">Office open Mon&ndash;Fri, 9&ndash;5. A quote request does not start coverage. We are not affiliated with NCDMV.</p></div>
</section>
<script defer src="/js/dmv-quick-box.js?v={V}"></script>
<!-- DMV-QUICK-BOX:END -->
'''
def main():
    for key, (f, order, where, old) in PAGES.items():
        s = open(f, encoding='utf-8', newline='').read(); crlf = '\r\n' in s; s = s.replace('\r\n', '\n'); b = box(key, order)
        m = re.search(r'<!-- DMV-QUICK-BOX:START.*?DMV-QUICK-BOX:END -->\n', s, re.S)
        if m: s = s[:m.start()] + b + s[m.end():]
        else:
            if key == 'dlguide':   # right after the "short answer" block in the article
                i = s.index('The short answer</div>'); pos = s.index('</div>', s.index('</p>', i)) + 6; pos = s.index('\n', pos) + 1
            else: pos = where(s)
            s = s[:pos] + ('\n' if s[pos-1] != '\n' else '') + b + s[pos:]
        if old:
            s, n = OLD[old].subn('', s); print('   old block removed:', n)
        open(f, 'w', encoding='utf-8', newline='').write(s.replace('\n', '\r\n') if crlf else s); print(key, 'ok')
if __name__ == '__main__': main()
