// Service worker dashboard mentoring.
// Tampilan disimpan biar aplikasi kebuka cepat; data dari Apps Script selalu ambil langsung.
// Juga yang nampilin notifikasi (dikirim Apps Script lewat Firebase Cloud Messaging).
const CACHE = 'mentoring-v18';
const META = 'mentoring-meta';
const SHELL = ['./', 'index.html', 'config.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-maskable-192.png', 'icons/icon-maskable-512.png', 'icons/badge-96.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  // satu domain dipakai bareng aplikasi lain (Razara, Prospek): cuma hapus cache punya mentoring sendiri
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => /^mentoring-v\d+$/.test(k) && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // API & font: lewat langsung
  if (!url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;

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

/* ---------- notifikasi ---------- */
self.addEventListener('push', e => {
  let d = {};
  try {
    const j = e.data ? e.data.json() : {};
    d = j.data || j.notification || j || {};
  } catch (x) {
    d = { body: e.data ? e.data.text() : '' };
  }
  const title = d.title || 'Ashabul Istiqomah';
  const alarm = d.kat === 'kegiatan' || d.kat === 'adzan';
  e.waitUntil(self.registration.showNotification(title, {
    body: d.body || '',
    icon: 'icons/icon-192.png',
    badge: 'icons/badge-96.png',
    tag: d.tag || 'info',
    renotify: true,
    requireInteraction: alarm,            // alarm kegiatan & adzan nempel sampai ditutup
    vibrate: alarm ? [400, 150, 400, 150, 400] : [150, 80, 150],
    data: { url: d.url || './' }
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const tujuan = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const scope = self.registration.scope;
    for (const c of list) {
      if (c.url.indexOf(scope) === 0 && 'focus' in c) {
        await c.focus();
        try { await c.navigate(tujuan); } catch (x) {}
        return;
      }
    }
    await self.clients.openWindow(tujuan);
  })());
});

// alamat notif diganti browser → kasih tanda, halaman bakal daftar ulang pas dibuka
self.addEventListener('pushsubscriptionchange', e => {
  e.waitUntil(caches.open(META).then(c => c.put('/__pushchg', new Response('1'))));
});
