// Offline support. The build fills in VERSION (a hash of every file) and FILES,
// so each deploy that changes anything becomes one complete new version.
const VERSION = '__VERSION__';
const FILES = ['__FILES__'];
const CACHE = 'siam-ah-' + VERSION;

self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('siam-ah-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

// The page asks for this when the player taps "Update".
self.addEventListener('message', e => { if (e.data === 'update') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(e.request.mode === 'navigate' && url.pathname === '/index.html' ? '/' : e.request, { ignoreSearch: true });
    if (hit) return hit;
    try { return await fetch(e.request); }
    catch (err) { if (e.request.mode === 'navigate') { const home = await cache.match('/'); if (home) return home; } throw err; }
  })());
});
