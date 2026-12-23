"use client";

import {
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";

/**
 * Picks one of `count` points by pointing, dragging a finger or with the arrow
 * keys. A finger leaves its point picked, so the figures can be read after the
 * hand is gone; a mouse clears it on the way out. A finger that scrolls the
 * page past the chart picks nothing. `onOpen` leads further: a click with the mouse,
 * a second tap on the same point, or the Enter key. The first tap shows the figures.
 */
export function useScrub(
  count: number,
  {
    start,
    centered,
    onOpen,
  }: {
    /** Where the arrow keys begin. */
    start: number;
    /** True for columns (each has a slot), false for points on a line. */
    centered: boolean;
    onOpen?: (index: number) => void;
  },
) {
  const [active, setActive] = useState<number | null>(null);
  const clamp = (index: number) => Math.min(count - 1, Math.max(0, index));

  const down = useRef<{ x: number; y: number } | null>(null);
  const withMouse = useRef(false);
  /** The point picked when the finger came down. */
  const before = useRef<number | null>(null);

  const pick = (event: MouseEvent<HTMLElement>): number | null => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0) return null;
    const ratio = (event.clientX - box.left) / box.width;
    const index = clamp(
      centered ? Math.floor(ratio * count) : Math.round(ratio * (count - 1)),
    );
    setActive(index);
    return index;
  };

  return {
    /** The data may have become shorter since the point was picked. */
    active: active !== null && active < count ? active : null,
    handlers: {
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        down.current = { x: event.clientX, y: event.clientY };
        withMouse.current = event.pointerType === "mouse";
        before.current = active;
        if (withMouse.current) pick(event);
      },
      onPointerMove: (event: PointerEvent<HTMLElement>) => {
        if (event.pointerType !== "mouse" && down.current) {
          const dx = Math.abs(event.clientX - down.current.x);
          const dy = Math.abs(event.clientY - down.current.y);
          if (dx <= dy) return;
          // Sideways: from here on the finger may also drift up and down.
          down.current = null;
        }
        pick(event);
      },
      // A tap; a scroll never ends in a click.
      onClick: (event: MouseEvent<HTMLElement>) => {
        const index = pick(event);
        if (index === null) return;
        if (withMouse.current || index === before.current) onOpen?.(index);
      },
      onPointerLeave: (event: PointerEvent) => {
        if (event.pointerType === "mouse") setActive(null);
      },
      onKeyDown: (event: KeyboardEvent) => {
        if (event.key === "Escape") setActive(null);
        if (event.key === "Enter" && active !== null) onOpen?.(active);
        const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
        if (!step) return;
        event.preventDefault();
        setActive((index) => clamp(index === null ? start : index + step));
      },
      onBlur: () => setActive(null),
    },
  };
}
