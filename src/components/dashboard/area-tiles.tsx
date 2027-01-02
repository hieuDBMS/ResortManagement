import { useRef, type CSSProperties, type ReactNode } from "react";

import { AREA_GRID } from "@/components/dashboard/area-grid";
import { ResultText } from "@/components/finance/result";
import { useSettle } from "@/components/manager/use-settle";
import type { BoardPeriod } from "@/lib/finance/board";
import {
  BOOK_ORDER,
  BOOKS,
  type ByBook,
  type FinanceBook,
} from "@/lib/finance/books";
import { resultText } from "@/lib/finance/result";
import { formatCompactVND, formatVND } from "@/lib/format";
import { BOOK_ICONS } from "@/lib/navigation";
import { cn } from "@/lib/utils";

/**
 * Every area of the place side by side, each with its own income, expenses and profit or loss
 * (FR-D16). They are businesses apart (FR-F29): there is no total under them. A tap on one
 * shows it below; the period above them is that of all.
 */
export function AreaTiles({
  periods,
  chosen,
  onChoose,
  children,
  className,
  tilesClassName,
}: {
  /** The period on screen, as each area had it. */
  periods: ByBook<BoardPeriod>;
  chosen: FinanceBook;
  onChoose: (book: FinanceBook) => void;
  /** Above the tiles: the choice of the period. */
  children: ReactNode;
  className?: string;
  tilesClassName?: string;
}) {
  const tiles = useRef<HTMLDivElement>(null);
  const { name, range } = periods[chosen];
  useSettle(tiles, range.query);
  return (
    <section
      aria-label={`Thu chi từng khu vực, ${name}`}
      className={cn("min-w-0 space-y-2.5 sm:space-y-3", className)}
    >
      <h2 className="sr-only">Thu chi từng khu vực, {name}</h2>
      {children}
      <div
        ref={tiles}
        role="group"
        aria-label="Chọn khu vực"
        className={cn(AREA_GRID, tilesClassName)}
      >
        {BOOK_ORDER.map((book) => (
          <Tile
            key={book}
            book={book}
            period={periods[book]}
            chosen={book === chosen}
            onChoose={() => onChoose(book)}
          />
        ))}
      </div>
    </section>
  );
}

function Tile({
  book,
  period: { income, expense, count },
  chosen,
  onChoose,
}: {
  book: FinanceBook;
  period: BoardPeriod;
  chosen: boolean;
  onChoose: () => void;
}) {
  const Icon = BOOK_ICONS[book];
  const { name } = BOOKS[book];
  const net = income - expense;
  const words = resultText(net);
  return (
    <button
      type="button"
      aria-pressed={chosen}
      aria-label={
        count === 0
          ? `${name}: chưa ghi khoản nào`
          : `${name}: thu ${formatVND(income)}, chi ${formatVND(expense)}, ${words.toLowerCase()}`
      }
      onClick={onChoose}
      className="group/tile min-w-0 pressable panel p-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-primary aria-pressed:ring-1 aria-pressed:ring-primary sm:p-3.5"
    >
      {/* A wide one has its result beside the name. */}
      <span className="@container/tile block">
        <span className="grid items-center gap-x-2 @min-[18rem]/tile:grid-cols-[minmax(0,1fr)_auto]">
          <span className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden
              className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary group-aria-pressed/tile:bg-primary group-aria-pressed/tile:text-primary-foreground [&_svg]:size-4"
            >
              <Icon />
            </span>
            <span className="truncate text-sm font-medium">{name}</span>
          </span>
          {/* As large as its place allows: a billion fits half a phone. A wide tile has it beside the name. */}
          <span
            className="mt-2 block h-6 leading-6 @min-[18rem]/tile:mt-0"
            style={
              {
                fontSize: `clamp(0.6875rem, ${(160 / (words.length + 2)).toFixed(1)}cqw, 1.0625rem)`,
              } as CSSProperties
            }
          >
            {count === 0 ? (
              <span className="text-xs text-muted-foreground">
                Chưa ghi khoản
              </span>
            ) : (
              <ResultText net={net} />
            )}
          </span>
          <span className="mt-1 flex justify-between gap-x-2 text-xs whitespace-nowrap text-muted-foreground tabular-nums @min-[18rem]/tile:col-span-2 @min-[18rem]/tile:mt-2 tiny:@max-[16rem]/tile:flex-col">
            <Side name="Thu" amount={income} />
            <Side name="Chi" amount={expense} />
          </span>
        </span>
      </span>
    </button>
  );
}

/** To the dong where the tile is wide enough for both. */
const Side = ({ name, amount }: { name: string; amount: number }) => (
  <span>
    {name}{" "}
    {amount === 0 ? (
      "–"
    ) : (
      <>
        <span className="@min-[14rem]/tile:hidden">
          {formatCompactVND(amount)}
        </span>
        <span className="hidden @min-[14rem]/tile:inline">
          {formatVND(amount)}
        </span>
      </>
    )}
  </span>
);
