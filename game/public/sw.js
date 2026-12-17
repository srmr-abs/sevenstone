// Seven Stone service worker: makes the game installable and the pictures / sounds load at once.
// Code (html, js, css) always comes from the network first, so a new version of the game is never stuck behind an old copy.
const CACHE = 'sevenstone-meadow-v2';
self.addEventListener('install', (e) => { self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('sevenstone-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname === '/ws') return;
  const heavy = /^\/(assets|fonts|pwa)\//.test(u.pathname) && u.pathname !== '/assets/audio/manifest.json';
  if (heavy) {                                           // pictures, sounds, fonts: cache first
    e.respondWith(caches.open(CACHE).then(async (c) => { const hit = await c.match(r); if (hit) return hit; const res = await fetch(r); if (res.ok) c.put(r, res.clone()); return res; }));
  } else {                                               // code: network first, cache only as a fallback
    e.respondWith(fetch(r, { cache: 'no-cache' }).then((res) => { if (res.ok) caches.open(CACHE).then((c) => c.put(r, res.clone())); return res; }).catch(() => caches.match(r)));
  }
});
