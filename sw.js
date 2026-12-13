// Offline support. The app's own files are served from cache straight away and refreshed in
// the background; the body-tracking library and model are cached the first time they load.

const SHELL = 'formcoach-shell-v1';
const RUNTIME = 'formcoach-runtime-v1';
const FILES = [
  './',
  'index.html',
  'styles.css',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
  'src/app.js',
  'src/camera.js',
  'src/cues.js',
  'src/engine.js',
  'src/exercises.js',
  'src/geometry.js',
  'src/history.js',
  'src/notes.js',
  'src/pose.js',
  'src/scoring.js',
  'src/speech.js',
  'src/wakelock.js',
];
const CDN_HOSTS = ['cdn.jsdelivr.net', 'storage.googleapis.com'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== RUNTIME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    // stale-while-revalidate: fast and offline-proof, updates arrive on the next open
    event.respondWith(caches.open(SHELL).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: true });
      const fresh = fetch(req)
        .then((res) => {
          if (res.ok) cache.put(req, res.clone());
          return res;
        })
        .catch(() => null);
      return cached || (await fresh) || (await cache.match('index.html')) || Response.error();
    }));
    return;
  }

  if (CDN_HOSTS.includes(url.hostname)) {
    event.respondWith(caches.open(RUNTIME).then(async (cache) => {
      const cached = await cache.match(req);
      if (cached) return cached;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
      return res;
    }));
  }
});
