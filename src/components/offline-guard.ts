"use client";

import { useState, type FormEvent } from "react";

import { useOnline } from "@/lib/connection";

/**
 * For a form with a Server Action as its `action`: without a network it stays
 * as typed and says why. Otherwise the failed call would replace the screen
 * with the error page. The action itself is not wrapped, so the form also
 * works before the page's JavaScript has arrived on a slow connection.
 */
export function useOfflineGuard() {
  const online = useOnline();
  const [blocked, setBlocked] = useState(false);
  return {
    /** False when the form was stopped. */
    guard(event: FormEvent<HTMLFormElement>): boolean {
      setBlocked(!navigator.onLine);
      if (navigator.onLine) return true;
      event.preventDefault();
      return false;
    },
    offlineMessage:
      blocked && !online
        ? "Đang mất mạng nên chưa gửi. Hãy gửi lại khi có mạng."
        : undefined,
  };
}
