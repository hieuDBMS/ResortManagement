"use client";

import type { PointerEvent } from "react";

/** So far down, or so fast, and it is meant. */
const FAR = 90;
const FAST = 0.5;

/**
 * For the grip of a sheet at the bottom of a phone (FR-M10): the sheet follows the finger and
 * closes when it is pulled down far enough, otherwise it goes back. Closing presses the
 * sheet's own cross, so whatever guards it is asked as always.
 */
export function pullDown(event: PointerEvent<HTMLElement>) {
  const grip = event.currentTarget;
  const sheet = grip.closest<HTMLElement>(
    '[data-slot="sheet-content"],[data-slot="dialog-content"],[data-slot="ready-sheet"]',
  );
  if (!sheet || !event.isPrimary) return;
  const start = event.clientY;
  const since = event.timeStamp;
  let down = 0;
  grip.setPointerCapture?.(event.pointerId);

  const move = (next: globalThis.PointerEvent) => {
    down = Math.max(0, next.clientY - start);
    sheet.style.transition = "none";
    sheet.style.transform = `translateY(${down}px)`;
  };
  const end = (last: globalThis.PointerEvent) => {
    grip.removeEventListener("pointermove", move);
    grip.removeEventListener("pointerup", end);
    grip.removeEventListener("pointercancel", end);
    sheet.style.transition = "";
    const speed = down / Math.max(1, last.timeStamp - since);
    if (
      last.type === "pointerup" &&
      (down > FAR || (down > 24 && speed > FAST))
    ) {
      sheet.querySelector<HTMLElement>("[data-sheet-close]")?.click();
    }
    // Still there, because it was not far enough or because something is not saved.
    requestAnimationFrame(() => {
      if (!sheet.isConnected || sheet.dataset.state !== "open") return;
      sheet.style.transform = "";
      sheet.animate?.(
        [{ transform: `translateY(${down}px)` }, { transform: "none" }],
        { duration: 260, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      );
    });
  };
  grip.addEventListener("pointermove", move);
  grip.addEventListener("pointerup", end);
  grip.addEventListener("pointercancel", end);
}
