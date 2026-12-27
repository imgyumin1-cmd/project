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
  // the 3D athlete: the same addresses as in index.html, leap.js and model.js (tools/sw-check.mjs compares them)
  './athlete.js?v=1',
  './leap.js?v=2',
  './jump302.js?v=1',
  './model.js?v=1',
];
// App name, colours and icons are small and change with the brand: they are fetched fresh when
// online and come from the saved copy only when offline.
const SHELL = [
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
];
const isShell = p => /\/(manifest\.webmanifest|icon-\d+\.png|apple-touch-icon\.png|og\.jpg)$/.test(p);

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    // Only what is missing: a new sw.js must not make every phone download the engine again.
    const missing = [];
    for (const u of CORE) if (!(await c.match(u))) missing.push(u);
    await c.addAll(missing);
    await Promise.all(SHELL.map(u => fetch(new Request(u, { cache: 'reload' }))
      .then(res => { if (res.ok) return c.put(u, res); })
      .catch(() => {})));
    await self.skipWaiting();
  })());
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
    // The pages, their settings and the app's name and icons: try the network first so updates
    // show up, fall back to the copy when offline.
    if (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html') ||
        url.pathname.endsWith('/config.js') || isShell(url.pathname)) {
      e.respondWith(
        fetch(req).then(res => {
          if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
          return res;
        }).catch(() => caches.match(req, { ignoreSearch: isShell(url.pathname) }).then(r => r || (req.mode === 'navigate' ? caches.match('./') : r)))
      );
      return;
    }
    // Engine, model, libraries and fonts: from the phone first, network only the first time.
    e.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
        return res;
      }))
    );
  }
});
