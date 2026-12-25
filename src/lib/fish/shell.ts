"use client";

/**
 * Keeps the weighing page itself on the phone (FR-W02, ADR 0025), so that public/sw.js can
 * open it at a pond without a network. The list of lots asks for it too: somebody who only
 * looked at the list at home can still weigh later. The page holds no figures: those are
 * in keep.ts. The page and its files are kept as one set: after a new release the old set
 * still works until the new one is complete.
 */

const SHELL = "fish-shell-v1";
const PAGE = "/fish/weigh";
const SETTLED_MS = 2000;

/** Scripts, styles and fonts that the page names, also inside its data. */
export const filesOf = (html: string): string[] => [
  ...new Set(
    [...html.matchAll(/static\/[\w./~-]+\.(?:js|css|woff2)/g)].map(
      ([path]) => `/_next/${path}`,
    ),
  ),
];

async function store() {
  const page = await fetch(PAGE);
  // Sent to the sign-in page: not what should open next time.
  if (!page.ok || page.redirected) return;
  const cache = await caches.open(SHELL);
  const files = new Set(filesOf(await page.clone().text()));
  const kept = new Map(
    (await cache.keys()).map((request) => [
      new URL(request.url).pathname,
      request,
    ]),
  );
  await cache.addAll([...files].filter((name) => !kept.has(name)));
  await cache.put(PAGE, page);
  for (const [name, request] of kept) {
    if (name !== PAGE && !files.has(name)) await cache.delete(request);
  }
}

export function keepShell() {
  if (process.env.NODE_ENV !== "production" || !("caches" in window)) return;
  const timer = setTimeout(() => {
    // Without it the page only needs a network to be opened.
    if (navigator.onLine) store().catch(() => {});
  }, SETTLED_MS);
  return () => clearTimeout(timer);
}
