"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";

import { StatusBadge } from "@/components/manager/status-badge";
import { SCREEN_LIFE } from "@/lib/cache";
import { serverReachable, useOnline } from "@/lib/connection";

/** An open form or dialog: the figures behind it can wait. */
const isBusy = () => document.querySelector('[role="dialog"]') !== null;

/**
 * Keeps an open screen current (NFR-09). Coming back to the tab after a minute,
 * or getting the network back, loads the figures again while the old ones
 * stay on screen. Says so in the header, and says when there is no network.
 */
export function LiveStatus() {
  const router = useRouter();
  const online = useOnline();
  const [refreshing, startRefresh] = useTransition();
  const hiddenAt = useRef<number | null>(null);
  /** The screen may be out of date; stays set until a refresh has started. */
  const due = useRef(false);

  useEffect(() => {
    let checking = false;

    async function refreshIfDue() {
      if (!due.current || checking || document.hidden || isBusy()) return;
      checking = true;
      const reachable = await serverReachable();
      checking = false;
      // Things may have changed while waiting for the answer.
      if (!reachable || !due.current || document.hidden || isBusy()) return;
      due.current = false;
      startRefresh(() => router.refresh());
    }

    function onVisibilityChange() {
      if (document.hidden) {
        hiddenAt.current = Date.now();
        return;
      }
      const away = hiddenAt.current ? Date.now() - hiddenAt.current : 0;
      if (away >= SCREEN_LIFE.stale * 1000) due.current = true;
      void refreshIfDue();
    }
    function onOffline() {
      due.current = true;
    }
    function onOnline() {
      void refreshIfDue();
    }

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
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
