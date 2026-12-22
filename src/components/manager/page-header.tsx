import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  children,
  inline = false,
}: {
  title: string;
  description?: string;
  /** Actions shown on the right, e.g. buttons. */
  children?: ReactNode;
  /** Keep the actions beside the title on a phone too: only for small ones. */
  inline?: boolean;
}) {
  return (
    <div
      className={cn(
        "mb-4 flex gap-3 sm:mb-6 sm:items-end sm:justify-between",
        inline ? "items-start justify-between" : "flex-col sm:flex-row",
      )}
    >
      <div className="space-y-1">
        <h1 className="font-display text-xl font-semibold tracking-tight sm:text-2xl">
          {title}
        </h1>
        {description ? (
          <p className="text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {children ? <div className="flex flex-wrap gap-2">{children}</div> : null}
    </div>
  );
}
