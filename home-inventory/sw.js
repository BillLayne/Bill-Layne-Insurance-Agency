/* Bill Layne Home Inventory AI - lightweight offline app-shell cache */
const CACHE = 'bli-home-inventory-v2-20270101b';
const SHELL_ASSETS = [
  '/home-inventory/',
  '/home-inventory/index.html',
  '/home-inventory/inventory.css?v=20270101',
  '/home-inventory/manifest.json',
  '/home-inventory/js/constants.js?v=20270101',
  '/home-inventory/js/db.js',
  '/home-inventory/js/api.js',
  '/home-inventory/js/pdf.js',
  '/home-inventory/js/app.js?v=20270101',
  '/home-inventory/assets/home-inventory-hero-visual.webp',
  '/home-inventory/assets/home-inventory-hero-mobile.webp'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(SHELL_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('bli-home-inventory-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (!url.pathname.startsWith('/home-inventory/')) return;

  // Network-first for HTML/CSS/JS so updates ship immediately; cache fallback when offline.
  event.respondWith(
    fetch(req)
      .then(res => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then(hit => hit || caches.match('/home-inventory/index.html')))
  );
});
