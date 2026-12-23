import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Name of a screen, what it is for, and its buttons. On a phone the bar at the top
 * shows the name (ScreenTitle), so only the buttons take room here.
 */
export function PageHeader({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  /** Actions shown on the right, e.g. buttons. */
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex gap-3 max-sm:flex-col sm:mb-6 sm:items-end sm:justify-between",
        children && "max-sm:mb-3",
      )}
    >
      {/* On a phone this box would leave a gap above the buttons. */}
      <div className="min-w-0 space-y-1 max-sm:contents">
        <h1 className="font-display text-2xl font-semibold tracking-tight max-sm:sr-only lg:text-[1.75rem] lg:leading-9">
          {title}
        </h1>
        {description ? (
          <p className="max-w-3xl text-sm text-pretty text-muted-foreground max-sm:hidden">
            {description}
          </p>
        ) : null}
      </div>
      {children ? (
        <div className="flex shrink-0 flex-wrap gap-2">{children}</div>
      ) : null}
    </div>
  );
}
