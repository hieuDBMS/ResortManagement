"use client";

import { useEffect } from "react";

/**
 * Installs public/sw.js, which answers a page load without a network with
 * public/offline.html instead of the browser's error page (NFR-10). Production
 * only: in development it would hide a stopped server.
 */
export function OfflinePage() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      // Only a nicer error page is missing then.
      .catch(() => {});
  }, []);
  return null;
}
