const CACHE = "expense-breakdown-v7";
const SCAN = "expense-scan-v1"; // the large bill reader files, kept between app updates
const ASSETS = ["./", "./index.html", "./manifest.json", "./styles.css", "./core.js", "./pdf.js", "./bill.js", "./scan.js", "./app.js", "./icon-192.png", "./icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== SCAN).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

// Network-first so updates show up; fall back to cache when offline.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  // Bill reader files never change, so use the saved copy first.
  if (url.origin === self.location.origin && url.pathname.includes("/vendor/")) {
    e.respondWith(
      caches.open(SCAN).then((c) => c.match(e.request).then((m) => m || fetch(e.request).then((r) => {
        if (r.ok) e.waitUntil(c.put(e.request, r.clone()).catch(() => {}));
        return r;
      })))
    );
    return;
  }
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        const copy = r.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return r;
      })
      .catch(() => caches.match(e.request).then((m) => m || caches.match("./index.html")))
  );
});
