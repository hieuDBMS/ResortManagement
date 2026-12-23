import type { ReactNode } from "react";

/**
 * Cards next to each other. On a phone they form a strip to swipe through, so
 * that the list below them is not pushed two screens down.
 */
export function CardStrip({ children }: { children: ReactNode }) {
  return (
    <div>
      {/* The room above and below keeps the shadow of the cards inside the strip. */}
      <div className="-mx-(--gutter) -my-2 no-scrollbar flex snap-x snap-mandatory scroll-px-(--gutter) items-start gap-3 overflow-x-auto px-(--gutter) py-2 *:w-[86%] *:shrink-0 *:snap-start sm:*:w-[60%] lg:mx-0 lg:my-0 lg:grid lg:grid-cols-2 lg:items-stretch lg:gap-4 lg:overflow-visible lg:p-0 lg:*:w-auto">
        {children}
      </div>
    </div>
  );
}
