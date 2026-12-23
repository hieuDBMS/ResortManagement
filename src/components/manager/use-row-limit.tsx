"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";

/** Rows drawn at first, and added by each "Hiện thêm". */
export const ROWS_STEP = 50;

/**
 * Draws a long list in steps: hundreds of rows with menus and tick boxes make
 * a page slow to open and to type in. Compute totals from all rows, and
 * draw, tick and delete only `visible` ones.
 */
export function useRowLimit<T>(rows: T[]) {
  const [limit, setLimit] = useState(ROWS_STEP);
  const hidden = Math.max(0, rows.length - limit);

  return {
    limit,
    /** Makes room for rows that the user has just asked for. */
    grow: (count: number) => setLimit(limit + count),
    visible: hidden > 0 ? rows.slice(0, limit) : rows,
    more:
      hidden > 0 ? (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="text-sm text-muted-foreground">
            Đang hiện {limit}/{rows.length} dòng
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setLimit(limit + ROWS_STEP)}
          >
            Hiện thêm {Math.min(hidden, ROWS_STEP)}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setLimit(rows.length)}
          >
            Hiện tất cả
          </Button>
        </div>
      ) : null,
  };
}
