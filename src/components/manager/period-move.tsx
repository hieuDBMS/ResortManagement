"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

/**
 * What a period fills (FR-M10): the figures of another period come from the side where it
 * lies, an earlier one from the left. `at` is the first day of the period or its month. The
 * buttons that choose the period stay outside and still. One movement for everything in it,
 * after the new figures are in place: nothing is mounted again and nothing waits.
 */
export function PeriodMove({
  at,
  className,
  children,
}: {
  at: string;
  className?: string;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const shown = useRef(at);
  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = at;
    const content = box.current;
    if (
      before === at ||
      !content?.animate ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    // A button that is fixed to the screen would travel along: then the content only fades.
    const button = content.querySelector('[class*="floating-button"]');
    const from =
      button && getComputedStyle(button).position === "fixed"
        ? "none"
        : `translateX(${at < before ? -1.5 : 1.5}rem)`;
    content.animate(
      [
        { opacity: 0.2, transform: from },
        { opacity: 1, transform: "none" },
      ],
      { duration: 320, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
  }, [at]);
  return (
    <div ref={box} className={className}>
      {children}
    </div>
  );
}
