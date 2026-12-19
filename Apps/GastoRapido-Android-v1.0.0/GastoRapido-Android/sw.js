/* GastoRápido — service worker: la app funciona 100% sin internet. */
const VERSION = 'gastorapido-v1.0.0';
const ARCHIVOS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './js/app.js',
  './js/store.js',
  './js/db.js',
  './js/monto.js',
  './js/fechas.js',
  './js/csv.js',
  './js/stats.js',
  './js/cotizacion.js',
  './js/png.js',
  './js/ui/base.js',
  './js/ui/iconos.js',
  './js/ui/cargar.js',
  './js/ui/mes.js',
  './js/ui/ajustes.js',
  './js/ui/categorias.js',
  './js/ui/gasto.js',
  './js/ui/usd.js',
  './fonts/orbitron-latin-600-normal.woff2',
  './fonts/orbitron-latin-800-normal.woff2',
  './fonts/rajdhani-latin-500-normal.woff2',
  './fonts/rajdhani-latin-600-normal.woff2',
  './fonts/rajdhani-latin-700-normal.woff2',
  './fonts/jetbrains-mono-latin-500-normal.woff2',
  './fonts/jetbrains-mono-latin-700-normal.woff2',
  './icons/favicon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/atajo-nuevo.png',
  './icons/atajo-debe.png',
  './icons/atajo-mes.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VERSION)
      .then((c) => c.addAll(ARCHIVOS.map((u) => new Request(u, { cache: 'reload' }))))
      // Primera instalación: activar ya. En actualizaciones, la app pregunta antes.
      .then(() => self.registration.active ? null : self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const claves = await caches.keys();
    await Promise.all(claves.filter((k) => k.startsWith('gastorapido-') && k !== VERSION).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data?.tipo === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // APIs externas (cotización): siempre a la red; la app cachea los valores en IndexedDB.
  if (url.origin !== self.location.origin) return;

  // Navegación: la app es una sola página. Sirve index.html desde caché aunque haya ?accion=…
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const cache = await caches.open(VERSION);
      const enCache = await cache.match('./index.html');
      if (enCache) return enCache;
      try { return await fetch(req); } catch { return new Response('Sin conexión', { status: 503 }); }
    })());
    return;
  }

  // Recursos propios: caché primero, red como respaldo (y se guarda).
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const enCache = await cache.match(req, { ignoreSearch: true });
    if (enCache) return enCache;
    try {
      const resp = await fetch(req);
      if (resp.ok && resp.type === 'basic') cache.put(req, resp.clone());
      return resp;
    } catch {
      return new Response('', { status: 504 });
    }
  })());
});
