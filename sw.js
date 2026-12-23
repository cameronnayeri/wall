// Newest version from the internet first, the saved one when there is none.
const APP = 'wall-app', ART = 'wall-art', MOST = 60;
const SHELL = ['./', 'index.html', 'app.css', 'config.js', 'store.js', 'feeds.js', 'app.js', 'manifest.webmanifest', 'fonts/switzer-400.woff2',
  'art/wheat-field.jpg', 'art/houses.jpg', 'art/great-wave.jpg', 'art/olive-trees.jpg', 'art/night-cafe.jpg', 'art/starry-night.jpg'];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(APP).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))); });
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
async function shell(req) {
  const c = await caches.open(APP), stop = new AbortController(), t = setTimeout(() => stop.abort(), 5000);
  try {
    const r = await fetch(req.url, { cache: 'no-cache', signal: stop.signal });
    if (r.ok) { c.put(req, r.clone()); return r; }
    return (await c.match(req, { ignoreSearch: true })) || r;
  } catch (err) {
    const old = await c.match(req, { ignoreSearch: true });
    if (old) return old;
    if (req.mode === 'navigate') return c.match('index.html');
    throw err;
  } finally { clearTimeout(t); }
}
async function art(req) {
  const c = await caches.open(ART), old = await c.match(req);
  if (old) return old;
  const r = await fetch(req);
  if (r.ok || r.type === 'opaque') {
    await c.put(req, r.clone()).catch(() => {});
    const k = await c.keys();
    for (let i = 0; i < k.length - MOST; i++) await c.delete(k[i]);
  }
  return r;
}
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.origin === location.origin) e.respondWith(shell(e.request));
  else if (e.request.destination === 'image') e.respondWith(art(e.request));
});
