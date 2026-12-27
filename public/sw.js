/**
 * Shows /offline.html when a page cannot be loaded at all (NFR-10, ADR 0010), and opens the
 * fish weighing page without a network (FR-W02, ADR 0025) from the copy that the page itself
 * keeps (src/lib/fish/shell.ts). That page holds no figures. Nothing else is stored or
 * answered here: figures always come from the server, and requests that save data do not
 * pass through here. Change the version when offline.html changes.
 */
const CACHE = "offline-v2";
const PAGE = "/offline.html";
const SHELL = "fish-shell-v1";
const WEIGH = "/fish/weigh";
/** With a weak signal the copy opens instead of a blank page. */
const PATIENCE_MS = 4000;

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
        names
          .filter((name) => name !== CACHE && name !== SHELL)
          .map((n) => caches.delete(n)),
      );
      // The request starts at once instead of waiting for this worker to start.
      await self.registration.navigationPreload?.enable();
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const { origin, pathname } = new URL(request.url);
  if (origin !== self.location.origin) return;
  if (pathname.startsWith("/_next/static/")) {
    // Every version of the app names its files anew. So the copy of a file is as good as the
    // server's, and after a release the only one that the kept page still finds.
    event.respondWith(
      caches.match(request).then((copy) => copy ?? fetch(request)),
    );
    return;
  }
  if (request.mode !== "navigate") return;
  // A file download: an error is better than a page saved as a spreadsheet.
  if (pathname.endsWith("/export")) return;
  event.respondWith(open(event, pathname === WEIGH));
});

async function open(event, weighing) {
  const load = (async () =>
    (await event.preloadResponse) ?? (await fetch(event.request)))();
  const kept = weighing ? await caches.match(WEIGH) : undefined;
  try {
    if (!kept) return await load;
    load.catch(() => {});
    return await Promise.race([
      load,
      new Promise((resolve) => setTimeout(resolve, PATIENCE_MS, kept)),
    ]);
  } catch {
    return kept ?? (await caches.match(PAGE)) ?? Response.error();
  }
}
