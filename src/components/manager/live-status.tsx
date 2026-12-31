"use client";

import { Loader2 } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { StatusBadge } from "@/components/manager/status-badge";
import { FRESH_SECONDS } from "@/lib/cache";
import { serverReachable, useOnline } from "@/lib/connection";
import { isOld, noteLoading, noteRefreshed } from "@/lib/freshness";
import { dialogOpen } from "@/lib/open-dialog";

/** An open form or dialog: the figures behind it can wait. */
const isBusy = () => dialogOpen();

/** Waits between checks while the server does not answer; doubles each time. */
const CHECK_AGAIN_MS = 5000;
const CHECK_AGAIN_MAX_MS = 60_000;

/** Somebody who only passes through a screen needs no new figures of it. */
const STAYS_MS = 2000;
const OLD_SCREEN = "screen-is-old";
const address = () => window.location.pathname + window.location.search;

/**
 * Notices a screen that was opened from the browser's copy and is old (NFR-08). Apart from
 * LiveStatus because the address is only known at request time: put it in <Suspense>.
 */
export function Arrivals() {
  const href = `${usePathname()}?${useSearchParams()}`;
  useEffect(() => {
    noteLoading(href);
    if (!isOld(href)) return;
    const timer = setTimeout(
      () => window.dispatchEvent(new Event(OLD_SCREEN)),
      STAYS_MS,
    );
    return () => clearTimeout(timer);
  }, [href]);
  return null;
}

/**
 * Keeps an open screen current (NFR-09). Coming back to the tab after a minute, opening
 * a kept screen that is older, or getting the network back, loads the figures again while the old ones
 * stay on screen. Says so in the header, and says when there is no network or,
 * with the Wi-Fi up, the server does not answer (NFR-10).
 */
export function LiveStatus() {
  const router = useRouter();
  const online = useOnline();
  const [refreshing, startRefresh] = useTransition();
  const [unreachable, setUnreachable] = useState(false);
  const hiddenAt = useRef<number | null>(null);
  /** The screen may be out of date; stays set until a refresh has started. */
  const due = useRef(false);

  useEffect(() => {
    let checking = false;
    let stopped = false;
    let wait = CHECK_AGAIN_MS;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function refreshIfDue() {
      const failing = wait > CHECK_AGAIN_MS;
      if (!due.current || checking || document.hidden) return;
      // While the header says "no answer", keep checking behind an open form.
      if (isBusy() && !failing) return;
      clearTimeout(timer);
      checking = true;
      const reachable = await serverReachable();
      checking = false;
      if (stopped) return;
      setUnreachable(!reachable);
      if (reachable) {
        wait = CHECK_AGAIN_MS;
      } else if (navigator.onLine) {
        // Without a network the "online" event says when to check again.
        timer = setTimeout(() => void refreshIfDue(), wait);
        wait = Math.min(wait * 2, CHECK_AGAIN_MAX_MS);
      }
      // Things may have changed while waiting for the answer.
      if (!reachable || !due.current || document.hidden || isBusy()) return;
      due.current = false;
      noteRefreshed(address());
      startRefresh(() => router.refresh());
    }

    function onVisibilityChange() {
      if (document.hidden) {
        hiddenAt.current = Date.now();
        return;
      }
      const away = hiddenAt.current ? Date.now() - hiddenAt.current : 0;
      if (away >= FRESH_SECONDS * 1000) due.current = true;
      void refreshIfDue();
    }
    function onOldScreen() {
      due.current = true;
      void refreshIfDue();
    }
    function onOffline() {
      due.current = true;
    }
    function onOnline() {
      void refreshIfDue();
    }

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener(OLD_SCREEN, onOldScreen);
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener(OLD_SCREEN, onOldScreen);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, [router]);

  return (
    <div role="status" className="text-xs whitespace-nowrap">
      {!online ? (
        <span title="Số liệu trên màn hình có thể đã cũ. Sẽ tự cập nhật khi có mạng lại.">
          <StatusBadge label="Mất mạng" tone="critical" />
        </span>
      ) : unreachable ? (
        <span title="Số liệu trên màn hình có thể đã cũ. Đang tự thử kết nối lại.">
          <StatusBadge label="Máy chủ chưa trả lời" tone="warning" />
        </span>
      ) : refreshing ? (
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <Loader2
            aria-hidden
            className="size-3.5 animate-spin motion-reduce:animate-none"
          />
          <span className="max-sm:sr-only">Đang cập nhật...</span>
        </span>
      ) : null}
    </div>
  );
}
