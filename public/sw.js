/**
 * Shows /offline.html when a page cannot be loaded at all (NFR-10, ADR 0010).
 * It never stores or answers anything else: figures always come from the
 * server, and requests that save data do not pass through here.
 * Change the version when offline.html changes.
 */
const CACHE = "offline-v1";
const PAGE = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.add(new Request(PAGE, { cache: "reload" })))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names.filter((name) => name !== CACHE).map((n) => caches.delete(n)),
      );
      // The request starts at once instead of waiting for this worker to start.
      await self.registration.navigationPreload?.enable();
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.mode !== "navigate" || request.method !== "GET") return;
  // A file download: an error is better than a page saved as a spreadsheet.
  if (new URL(request.url).pathname.endsWith("/export")) return;
  event.respondWith(
    (async () => {
      try {
        return (await event.preloadResponse) ?? (await fetch(request));
      } catch {
        return (await caches.match(PAGE)) ?? Response.error();
      }
    })(),
  );
});
