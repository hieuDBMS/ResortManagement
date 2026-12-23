"use client";

import type { ReactNode } from "react";

/** "Xem dạng bảng" under a chart: every number, for those who want them. */
export function ChartTable({
  children,
  onToggle,
}: {
  children: ReactNode;
  onToggle?: (open: boolean) => void;
}) {
  return (
    <details
      className="text-sm print:hidden"
      onToggle={(event) => onToggle?.(event.currentTarget.open)}
    >
      <summary className="w-fit cursor-pointer text-xs text-muted-foreground hover:text-foreground pointer-coarse:py-3">
        Xem dạng bảng
      </summary>
      <div className="mt-2 max-h-72 overflow-auto [&_td]:whitespace-nowrap [&_td:not(:first-child)]:pl-3 [&_th]:whitespace-nowrap [&_th:not(:first-child)]:pl-3">
        {children}
      </div>
    </details>
  );
}
