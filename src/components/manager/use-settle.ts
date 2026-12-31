"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";

/**
 * Lets figures that somebody just changed settle in (FR-M10): one movement for the block that
 * holds them. Only a change moves. A screen that opens, or is shown again, has its figures in
 * place from the first picture on: they never fade in one after the other.
 */
export function useSettle(box: RefObject<HTMLElement | null>, key: string) {
  const shown = useRef(key);
  useLayoutEffect(() => {
    if (shown.current === key) return;
    shown.current = key;
    if (
      !box.current?.animate ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    box.current.animate(
      [
        { opacity: 0.2, transform: "translateY(0.375rem)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 260, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
  }, [box, key]);
}
