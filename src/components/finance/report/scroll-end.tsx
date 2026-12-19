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
    if (ref.current) ref.current.scrollLeft = ref.current.scrollWidth;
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
