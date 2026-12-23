// Service worker simples: guarda a "casca" do app para abrir rápido e funcionar como aplicativo instalado.
// Os dados (/api) sempre vêm da rede, para nunca mostrar valores velhos.
const CACHE = 'financas-v2';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/', '/manifest.webmanifest', '/icon-192.png'])));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api')) return;
  // Rede primeiro; se estiver sem internet, usa o que está guardado.
  event.respondWith(
    // A página (index.html) sempre vem fresca da rede, para pegar a versão nova do app.
    fetch(event.request, event.request.mode === 'navigate' ? { cache: 'no-store' } : undefined)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request).then((r) => r || caches.match('/'))),
  );
});
