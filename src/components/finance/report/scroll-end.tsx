"use client";

import {
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
} from "react";

import { cn } from "@/lib/utils";

/**
 * A wide table that starts at its right end, where the newest month is. `data-more` says
 * that there is something left of what is in view.
 */
export function ScrollEnd({
  label,
  className,
  style,
  children,
}: {
  label: string;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const toEnd = () => {
      box.scrollLeft = box.scrollWidth;
      markMore(box);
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
      onScroll={(event) => markMore(event.currentTarget)}
      className={cn(
        "overflow-x-auto overscroll-x-contain outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
      style={style}
    >
      {children}
    </div>
  );
}

const markMore = (box: HTMLElement) =>
  box.toggleAttribute("data-more", box.scrollLeft > 1);
