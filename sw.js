// Service worker DESATIVADO (kill-switch).
// Motivo: a tela "Sem conexão" aparecia mesmo com internet. Este arquivo substitui o service worker
// antigo, apaga os caches e se desregistra. Sem fetch handler, o navegador carrega o site normalmente.
// O site continua instalável como app (manifest.json); só deixa de abrir offline.

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map(k => caches.delete(k)));
    await self.registration.unregister();
  })());
});
