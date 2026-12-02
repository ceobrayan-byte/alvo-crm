/* ALVO CRM · service worker mínimo: permite instalar como app. Não guarda nada em cache (sempre a versão mais nova). */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
