"use client";

import { useEffect, useState } from "react";

import type { ExchangeRates } from "@/lib/exchange/rates";

/** The server asks the bank every 5 minutes at most; this reads the CDN's copy. */
const POLL_MS = 120_000;
const POLL_TIMEOUT_MS = 10_000;
/** Older than this, the screen says so. */
const OLD_MS = 30 * 60_000;

async function readRates(): Promise<ExchangeRates | null> {
  try {
    const response = await fetch("/api/exchange-rates", {
      signal: AbortSignal.timeout(POLL_TIMEOUT_MS),
    });
    return response.ok ? ((await response.json()) as ExchangeRates) : null;
  } catch {
    // No network, or not an answer from our server.
    return null;
  }
}

/**
 * Keeps the rates current while the screen is open and visible. A failed read
 * keeps the last rates; `old` is true once those are over 30 minutes old.
 */
export function useLiveRates(initial: ExchangeRates) {
  const [latest, setLatest] = useState(initial);
  const [old, setOld] = useState(false);
  // LiveStatus may refresh the whole screen with newer rates than the last poll.
  const rates = initial.fetchedAt > latest.fetchedAt ? initial : latest;
  const { fetchedAt } = rates;

  useEffect(() => {
    let stopped = false;
    const checkAge = () => setOld(Date.now() - Date.parse(fetchedAt) > OLD_MS);

    async function poll() {
      if (document.hidden) return;
      checkAge();
      const next = await readRates();
      if (!stopped && next && next.fetchedAt > fetchedAt) {
        setLatest(next);
        setOld(false);
      }
    }

    const timer = setInterval(() => void poll(), POLL_MS);
    const onReturn = () => void poll();
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("online", onReturn);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("online", onReturn);
    };
  }, [fetchedAt]);

  return { rates, old };
}
