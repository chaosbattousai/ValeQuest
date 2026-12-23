const base = new URL(self.registration.scope);
const prefijo = `valequest-aplicacion-${encodeURIComponent(base.pathname)}-`;
const CACHE = `${prefijo}__VERSION__`;
const inicio = new URL("index.html", base).href;
const recursos = [inicio, new URL("manifest.webmanifest", base).href, new URL("loki-icono.png", base).href];

self.addEventListener("install", evento => {
  evento.waitUntil(caches.open(CACHE).then(cache => cache.addAll(recursos)));
});

self.addEventListener("activate", evento => {
  evento.waitUntil(caches.keys().then(claves => Promise.all(claves
    .filter(clave => clave.startsWith(prefijo) && clave !== CACHE)
    .map(clave => caches.delete(clave)))));
});

self.addEventListener("fetch", evento => {
  const url = new URL(evento.request.url);
  if (url.origin !== base.origin || evento.request.method !== "GET") return;
  if (evento.request.mode === "navigate" && (url.pathname === base.pathname || url.pathname === new URL(inicio).pathname)) {
    evento.respondWith(fetch(evento.request).catch(() => caches.open(CACHE).then(cache => cache.match(inicio))));
    return;
  }
  if (recursos.includes(url.href)) {
    evento.respondWith(caches.open(CACHE).then(async cache => (await cache.match(evento.request)) ?? fetch(evento.request)));
  }
});
