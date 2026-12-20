// ServiceNotes – Offline-Cache. Bei jedem Update VERSION erhöhen.
const VERSION = 'sn-v0.19.0';
const FILES = [
  './', 'index.html', 'style.css', 'sprache.js', 'en.js', 'app.js', 'katalog.js', 'symbole.js', 'wissen.js', 'pmi.js', 'manifest.webmanifest',
  'lib/pdf-lib.min.js', 'lib/jszip.min.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'
];

// cache: 'reload' holt die Dateien frisch vom Server statt aus dem Browser-Zwischenspeicher (GitHub hält sie sonst bis 10 Min.)
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => {
      const copy = res.clone();
      caches.open(VERSION).then(c => c.put(req, copy));
      return res;
    }).catch(() => caches.match('index.html')))
  );
});
