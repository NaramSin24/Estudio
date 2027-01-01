// Cambiar VERSION en cada publicación para que salga el aviso de actualización.
const VERSION = 'estudio-v10';
const FILES = ['./', 'index.html', 'style.css', 'fonts/firma.woff2', 'fonts/titulos.woff2', 'fonts/texto-400.woff2', 'fonts/texto-700.woff2', 'fonts/texto-800.woff2', 'manifest.webmanifest', 'icons/icon3d-192.png', 'icons/icon3d-512.png',
  'js/app.js', 'js/db.js', 'js/ui.js', 'js/views.js', 'js/files.js', 'js/pomodoro.js', 'js/drive.js', 'js/config.js',
  'vendor/pdf.min.mjs', 'vendor/pdf.worker.min.mjs'];

self.addEventListener('install', e => e.waitUntil(
  caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('estudio-') && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'activar') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  if (e.request.method === 'POST' && url.pathname.endsWith('/compartir')) {
    e.respondWith((async () => {
      const data = await e.request.formData();
      const cache = await caches.open('compartido');
      let i = 0;
      for (const f of data.getAll('files')) {
        await cache.put(`compartido-${Date.now()}-${i++}`, new Response(f, { headers: { 'Content-Type': f.type, 'X-Name': encodeURIComponent(f.name) } }));
      }
      return Response.redirect('./', 303);
    })());
    return;
  }
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open(VERSION).then(async c =>
    (await c.match(e.request, { ignoreSearch: true })) || fetch(e.request)));
});
