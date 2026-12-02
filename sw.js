// Service worker dashboard mentoring.
// Tampilan disimpan biar aplikasi kebuka cepat; data dari Apps Script selalu ambil langsung.
const CACHE = 'mentoring-v10';
const SHELL = ['./', 'index.html', 'config.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-maskable-192.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // API & font: lewat langsung

  // Utamakan versi terbaru dari GitHub, pakai simpanan kalau lagi offline.
  e.respondWith(
    fetch(req)
      .then(res => {
        if (res.ok) {
          const salin = res.clone();
          caches.open(CACHE).then(c => c.put(req, salin));
        }
        return res;
      })
      .catch(() => caches.match(req).then(r => r || caches.match('index.html')))
  );
});
