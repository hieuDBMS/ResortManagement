"use client";

import { useEffect, type RefObject } from "react";

const CHOSEN =
  '[data-state="active"],[aria-pressed="true"],[aria-checked="true"],[aria-current="page"]';

/** Where the mark of an option is right now, also halfway through a movement. */
function markOf(option: Element) {
  const { left, top, width, height } = option.getBoundingClientRect();
  const { transform } = getComputedStyle(option, "::before");
  const at = new DOMMatrix(transform === "none" ? "" : transform);
  return {
    left: left + at.e,
    top: top + at.f,
    width: width * at.a,
    height: height * at.d,
  };
}

/**
 * Lets the mark of the chosen option glide from the one before it (FR-M10). `box` holds the
 * options, each with the class "glide". It watches the attributes that say what is chosen, so
 * tabs, switches and menus need nothing else, and only moves a layer that is painted already:
 * the page is not laid out again.
 */
export function useGlide(box: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const options = box.current;
    if (!options?.animate) return;
    let last = options.querySelector(CHOSEN);
    const observer = new MutationObserver(() => {
      const next = options.querySelector(CHOSEN);
      // For a moment nothing may be chosen, while a new screen is put in place.
      if (!next || next === last) return;
      const before = last;
      last = next;
      if (
        !before?.isConnected ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        return;
      }
      const from = markOf(before);
      const to = next.getBoundingClientRect();
      if (!from.width || !to.width) return;
      next.animate(
        [
          {
            transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`,
          },
          { transform: "none" },
        ],
        {
          duration: 380,
          easing:
            getComputedStyle(options).getPropertyValue("--ease-spring") ||
            "ease-out",
          pseudoElement: "::before",
        },
      );
    });
    observer.observe(options, {
      subtree: true,
      attributeFilter: [
        "data-state",
        "aria-pressed",
        "aria-checked",
        "aria-current",
      ],
    });
    return () => observer.disconnect();
  }, [box]);
}
