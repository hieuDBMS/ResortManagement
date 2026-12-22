"use client";

import { useEffect, useState } from "react";

import type { ExchangeRates } from "@/lib/exchange/rates";

/** Vietcombank allows one request in five minutes; the CDN answers in between (ADR 0012). */
const EVERY_MS = 5 * 60 * 1000;

/**
 * The exchange rates, kept current while the menu is open and visible (FR-Q06).
 * Starts with the rates the page came with; a failed refresh keeps the last ones.
 */
export function useGuestRates(initial: ExchangeRates | null) {
  const [rates, setRates] = useState(initial);

  useEffect(() => {
    let last = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function refresh() {
      last = Date.now();
      try {
        const response = await fetch("/api/exchange-rates", {
          cache: "no-store",
        });
        if (response.ok) setRates((await response.json()) as ExchangeRates);
      } catch {
        // No network: the rates shown say how old they are.
      }
    }
    function plan() {
      clearTimeout(timer);
      if (document.hidden) return;
      const wait = Math.max(0, last + EVERY_MS - Date.now());
      timer = setTimeout(() => refresh().finally(plan), wait);
    }
    document.addEventListener("visibilitychange", plan);
    plan();
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", plan);
    };
  }, []);

  return rates;
}
