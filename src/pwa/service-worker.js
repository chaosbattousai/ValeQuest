// Keeps the last published page to open the game without connection.
const base = new URL(self.registration.scope);
const scopeName = encodeURIComponent(base.pathname);
const prefix = `valequest-app-${scopeName}-`;
const earlierPrefix = `valequest-aplicacion-${scopeName}-`; // caches of versions before 1.8.0
const CACHE = `${prefix}__VERSION__`;
const start = new URL("index.html", base).href;
const resources = [start, new URL("manifest.webmanifest", base).href, new URL("loki-icon.png", base).href];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(resources)));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key !== CACHE && (key.startsWith(prefix) || key.startsWith(earlierPrefix)))
    .map(key => caches.delete(key)))));
});

self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  if (url.origin !== base.origin || event.request.method !== "GET") return;
  if (event.request.mode === "navigate" && (url.pathname === base.pathname || url.pathname === new URL(start).pathname)) {
    event.respondWith(fetch(event.request).catch(() => caches.open(CACHE).then(cache => cache.match(start))));
    return;
  }
  if (resources.includes(url.href)) {
    event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(event.request)) ?? fetch(event.request)));
  }
});
