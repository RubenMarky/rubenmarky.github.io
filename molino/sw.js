'use strict';
/* Molino de 12 fichas: guarda el juego en el teléfono para que abra sin internet.
   Cada vez que se abre con conexión, busca la versión nueva en segundo plano
   y la usa la próxima vez. Si agregás o quitás archivos de la lista, cambiá VERSION. */
const VERSION = 'molino-v1';
const ARCHIVOS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icono-180.png',
  './icono-192.png',
  './icono-512.png',
  './icono-mascara-512.png'
];

self.addEventListener('install', evento => {
  evento.waitUntil(
    caches.open(VERSION)
      .then(cache => cache.addAll(ARCHIVOS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', evento => {
  evento.waitUntil(
    caches.keys()
      .then(claves => Promise.all(claves.filter(c => c !== VERSION).map(c => caches.delete(c))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', evento => {
  const pedido = evento.request;
  if (pedido.method !== 'GET' || new URL(pedido.url).origin !== self.location.origin) return;

  evento.respondWith((async () => {
    const cache = await caches.open(VERSION);
    let guardada = await cache.match(pedido, { ignoreSearch: true });
    if (!guardada && pedido.mode === 'navigate') guardada = await cache.match('./index.html');

    const deLaRed = fetch(pedido)
      .then(respuesta => {
        if (respuesta.ok && respuesta.type === 'basic' && !respuesta.redirected) cache.put(pedido, respuesta.clone());
        return respuesta;
      })
      .catch(() => null);

    if (guardada) {
      evento.waitUntil(deLaRed);
      return guardada;
    }
    return (await deLaRed) || new Response('Sin conexión', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  })());
});
