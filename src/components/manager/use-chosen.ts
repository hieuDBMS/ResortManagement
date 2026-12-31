"use client";

import { startTransition, useCallback, useOptimistic } from "react";

/**
 * Which of a row of links is marked. From the moment one is tapped it is that one (FR-M10):
 * the mark is on its way before the device starts on the new screen, which takes it longer
 * than a finger waits. Should the screen not come, the mark goes back by itself, together
 * with the link's own spinner.
 */
export function useChosen(current: string | undefined) {
  const [chosen, setChosen] = useOptimistic(current);
  /** For `onNavigate` of the links: in the same event as Next.js's own transition. */
  const choose = useCallback(
    (href: string) => startTransition(() => setChosen(href)),
    [setChosen],
  );
  return { chosen, choose };
}
