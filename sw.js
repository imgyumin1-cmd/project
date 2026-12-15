// Keeps the ~20 MB analysis engine on the phone so later visits start without downloading it.
// Bump VERSION whenever a cached library or model file changes.
const VERSION = 'pec-v1';
const CORE = [
  './vision_bundle.mjs',
  './wasm/vision_wasm_internal.js',
  './wasm/vision_wasm_internal.wasm',
  './pose.task',
  './lib/three.module.min.js',
  './lib/addons/controls/OrbitControls.js',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    // The pages and their settings: try the network first so updates show up, fall back to the copy when offline.
    if (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html') || url.pathname.endsWith('/config.js')) {
      e.respondWith(
        fetch(req).then(res => {
          const copy = res.clone();
          caches.open(VERSION).then(c => c.put(req, copy));
          return res;
        }).catch(() => caches.match(req).then(r => r || caches.match('./')))
      );
      return;
    }
    // Engine, model and libraries: from the phone first, network only the first time.
    e.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
        return res;
      }))
    );
    return;
  }
  // Web font stylesheet and font files: use the saved copy, refresh it in the background.
  if (/(^|\.)jsdelivr\.net$|fonts\.gstatic\.com$/.test(url.hostname)) {
    e.respondWith(
      caches.open(VERSION).then(c => c.match(req).then(hit => {
        const net = fetch(req).then(res => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => hit);
        return hit || net;
      }))
    );
  }
});
