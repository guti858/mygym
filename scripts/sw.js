// Service worker de MyGym. La compilación (vite.config.ts) sustituye __VERSION__ y __FILES__.
// La app entera se guarda al instalarla y se sirve siempre de esa copia: funciona sin conexión.
// Una versión nueva se descarga aparte y se activa al cerrar la app o al pulsar «Actualizar».
const CACHE = 'mygym-__VERSION__';
const FILES = __FILES__;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('mygym-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (e) => {
  if (e.data === 'activar') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  e.respondWith(
    caches.open(CACHE).then(async (c) => {
      // ignoreVary: un «Vary: Origin» del servidor no debe impedir usar la copia (los nombres llevan hash).
      const hit = await c.match(request.mode === 'navigate' ? './' : request, { ignoreSearch: true, ignoreVary: true });
      return hit ?? fetch(request);
    }),
  );
});
