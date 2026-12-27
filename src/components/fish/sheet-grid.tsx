import { COLUMN, type Sheet } from "@/lib/fish/boxes";
import { formatKg } from "@/lib/fish/kg";
import type { Basket } from "@/lib/fish/types";
import { cn } from "@/lib/utils";

const CELL =
  "flex min-w-0 items-center justify-center rounded-md border text-base leading-none font-medium tabular-nums";

/**
 * 25 baskets as in the paper book: 5 columns of 5, filled column by column, with the sum
 * of each column below it, so that both books can be read out side by side.
 */
export function SheetGrid({
  sheet,
  onPick,
  latest,
  className,
  cellClassName = "h-9 pointer-coarse:h-11",
}: {
  /** Left out for a box that has nothing in it yet. */
  sheet?: Sheet;
  /** Opens a basket to correct it. */
  onPick?: (basket: Basket) => void;
  /** Id of the basket that was just weighed. */
  latest?: string;
  className?: string;
  cellClassName?: string;
}) {
  return (
    <div className={cn("grid grid-cols-5 gap-1", className)}>
      {Array.from({ length: COLUMN }, (_, column) => (
        <div key={column} className="flex min-w-0 flex-col gap-1">
          {Array.from({ length: COLUMN }, (_, row) => {
            const basket = sheet?.columns[column]?.[row];
            if (!basket) {
              return (
                <span
                  key={row}
                  aria-hidden
                  className={cn(CELL, "border-dashed", cellClassName)}
                />
              );
            }
            const place = (sheet?.start ?? 0) + column * COLUMN + row + 1;
            const look = cn(
              CELL,
              "bg-card",
              basket.id === latest &&
                "border-primary bg-accent text-accent-foreground",
              basket.first_kg !== undefined && "italic",
              cellClassName,
            );
            return onPick ? (
              <button
                key={row}
                type="button"
                onClick={() => onPick(basket)}
                aria-label={`Rổ ${place}: ${formatKg(basket.kg)} kg. Sửa`}
                className={cn(
                  look,
                  "outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
                )}
              >
                {formatKg(basket.kg)}
              </button>
            ) : (
              <span key={row} className={look}>
                {formatKg(basket.kg)}
              </span>
            );
          })}
          <span className="flex h-6 items-center justify-center text-xs font-semibold text-muted-foreground tabular-nums">
            {sheet?.sums[column] ? formatKg(sheet.sums[column]) : "–"}
          </span>
        </div>
      ))}
    </div>
  );
}
