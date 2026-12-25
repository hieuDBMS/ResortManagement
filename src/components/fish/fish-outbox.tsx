"use client";

import { useEffect } from "react";

import { unsentLots } from "@/lib/fish/keep";

/**
 * Sends what was weighed without a network, whatever screen is open next (ADR 0025). The
 * code that sends is only downloaded when something waits.
 */
export function FishOutbox() {
  useEffect(() => {
    const send = () => {
      const waiting = unsentLots();
      if (waiting.length === 0) return;
      import("@/lib/fish/store").then(
        ({ openLot }) => waiting.forEach((id) => void openLot(id).sync()),
        // No network for the code either: "online" comes here again.
        () => {},
      );
    };
    send();
    window.addEventListener("online", send);
    return () => window.removeEventListener("online", send);
  }, []);
  return null;
}
