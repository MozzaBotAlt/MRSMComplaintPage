const CACHE_NAME = "mrsm-online-v2";
const SHELL = [
  "/",
  "/index.html",
  "/portal.html",
  "/complaints.html",
  "/report.html",
  "/offline.html",
  "/manifest.webmanifest",
  "/assets/styles.css",
  "/assets/config.js",
  "/assets/api.js",
  "/assets/ui.js",
  "/assets/brand.js",
  "/assets/i18n.js",
  "/assets/public.js",
  "/icons/favico.ico",
  "/icons/favico.png",
  "/icons/favico.svg",
  "/icons/mrsm-logo.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];
const protectedPath = (pathname) =>
  pathname.startsWith("/staff") || pathname.startsWith("/admin");
const cacheable = (response) =>
  response.status === 200 && response.type === "basic";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("mrsm-online-") && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (protectedPath(url.pathname)) return;

  event.respondWith(
    (async () => {
      try {
        const response = await fetch(request);
        if (cacheable(response)) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone()).catch(() => {});
        }
        return response;
      } catch {
        const cached = await caches.match(request, { ignoreSearch: true });
        if (cached) return cached;
        if (request.mode === "navigate") {
          return (await caches.match("/offline.html")) || Response.error();
        }
        return Response.error();
      }
    })(),
  );
});
