import type { ReactNode } from "react";

/**
 * Cards next to each other. On a phone they form a strip to swipe through, so
 * that the list below them is not pushed two screens down.
 */
export function CardStrip({ children }: { children: ReactNode }) {
  return (
    <div className="-mx-4 no-scrollbar flex snap-x snap-mandatory scroll-px-4 items-start gap-3 overflow-x-auto px-4 pb-1 *:w-[86%] *:shrink-0 *:snap-start sm:*:w-[60%] lg:mx-0 lg:grid lg:grid-cols-2 lg:items-stretch lg:gap-4 lg:overflow-visible lg:px-0 lg:pb-0 lg:*:w-auto">
      {children}
    </div>
  );
}
