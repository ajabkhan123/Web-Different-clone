// sw.js (Service Worker for PWA/Offline)
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open("imei-cache").then((cache) => {
      return cache.addAll(["index.html", "styles.css", "app.js", "worker.js"]);
    })
  );
});

self.addEventListener("fetch", (event) => {
  event.respondWith(
    caches.match(event.request).then((response) => {
      return response || fetch(event.request);
    })
  );
});
