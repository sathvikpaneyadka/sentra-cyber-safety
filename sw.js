const CACHE_NAME = "sentra-shell-v3";
const APP_SHELL = ["./", "./index.html", "./styles.css", "./app.js", "./manifest.webmanifest", "./icon.svg", "./vendor/jsQR.js"];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith("sentra-shell-") && key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== self.location.origin) return;
  const cachePromise = caches.open(CACHE_NAME);
  if (event.request.mode === "navigate") {
    event.respondWith(cachePromise.then(cache => cache.match("./index.html")).then(cached => cached || fetch(event.request)));
    return;
  }
  event.respondWith(cachePromise.then(cache => cache.match(event.request)).then(cached => cached || fetch(event.request).then(response => {
    if (response.ok) {
      const copy = response.clone();
      cachePromise.then(cache => cache.put(event.request, copy));
    }
    return response;
  })));
});
