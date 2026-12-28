const CACHE = 'orbital-vortex';
const FILES = [
  './', 'index.html', 'style.css', 'game.js', 'sprites.js', 'audio.js',
  'extras.js', 'music.mp3', '../universalCSS/version.css'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

async function handle(request) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(request);
    if (res.status === 200 || res.type === 'opaque') cache.put(request, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(request, { ignoreSearch: request.mode === 'navigate' });
    if (!hit) throw err;
    const range = request.headers.get('range');
    if (!range) return hit;
    const data = await hit.arrayBuffer();
    const [, from, to] = /bytes=(\d+)-(\d*)/.exec(range);
    const end = to ? Number(to) : data.byteLength - 1;
    return new Response(data.slice(Number(from), end + 1), {
      status: 206,
      headers: {
        'Content-Type': hit.headers.get('Content-Type'),
        'Content-Range': `bytes ${from}-${end}/${data.byteLength}`
      }
    });
  }
}

self.addEventListener('fetch', (e) => {
  if (e.request.method === 'GET') e.respondWith(handle(e.request));
});