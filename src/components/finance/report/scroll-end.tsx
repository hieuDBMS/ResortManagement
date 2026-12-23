"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

/** A wide table that starts at its right end, where the newest month is. */
export function ScrollEnd({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const toEnd = () => {
      box.scrollLeft = box.scrollWidth;
    };
    toEnd();
    // Its part of the report may still be hidden, without a size to scroll in.
    if (box.clientWidth > 0 || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (box.clientWidth === 0) return;
      toEnd();
      observer.disconnect();
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  return (
    <div
      ref={ref}
      tabIndex={0}
      role="region"
      aria-label={label}
      className="overflow-x-auto overscroll-x-contain outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {children}
    </div>
  );
}
