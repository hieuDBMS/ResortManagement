"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";

/**
 * Picks one of `count` points by pointing, dragging a finger or with the arrow
 * keys. A finger leaves its point picked, so the figures can be read after the
 * hand is gone; a mouse clears it on the way out.
 */
export function useScrub(
  count: number,
  {
    start,
    centered,
  }: {
    /** Where the arrow keys begin. */
    start: number;
    /** True for columns (each has a slot), false for points on a line. */
    centered: boolean;
  },
) {
  const [active, setActive] = useState<number | null>(null);
  const clamp = (index: number) => Math.min(count - 1, Math.max(0, index));

  const pick = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0) return;
    const ratio = (event.clientX - box.left) / box.width;
    setActive(
      clamp(
        centered ? Math.floor(ratio * count) : Math.round(ratio * (count - 1)),
      ),
    );
  };

  return {
    /** The data may have become shorter since the point was picked. */
    active: active !== null && active < count ? active : null,
    handlers: {
      onPointerMove: pick,
      onPointerDown: pick,
      onPointerLeave: (event: PointerEvent) => {
        if (event.pointerType === "mouse") setActive(null);
      },
      onKeyDown: (event: KeyboardEvent) => {
        if (event.key === "Escape") setActive(null);
        const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
        if (!step) return;
        event.preventDefault();
        setActive((index) => clamp(index === null ? start : index + step));
      },
      onBlur: () => setActive(null),
    },
  };
}
