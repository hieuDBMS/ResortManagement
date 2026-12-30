import { ChevronRight, FishSymbol } from "lucide-react";

import { ResultText } from "@/components/finance/result";
import { NavLink } from "@/components/manager/nav-link";
import { BOOKS } from "@/lib/finance/books";
import { formatVND } from "@/lib/format";

/**
 * What the fish brought in and cost in the period on screen. They have a book of their own
 * (FR-F29), so this stands under the total of the resort, says that it is not in it, and
 * opens the report of that book.
 */
export function FishLine({
  sums,
  query,
}: {
  /** Null when they could not be read. */
  sums: { income: number; expense: number } | null;
  /** The period in the address of a report, "month=2026-12". */
  query: string;
}) {
  const { href, title } = BOOKS.fish.report;
  return (
    <NavLink
      href={`${href}?${query}`}
      className="flex items-center gap-2.5 rounded-xl border p-3 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring sm:px-4 @xl:gap-3"
    >
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary tiny:hidden [&_svg]:size-4.5"
      >
        <FishSymbol />
      </span>
      <span className="min-w-0 flex-1 @xl:flex @xl:items-center @xl:justify-between @xl:gap-4">
        <span className="flex flex-wrap items-baseline justify-between gap-x-3 @xl:block">
          <span className="font-medium">{title}</span>
          {sums ? (
            <ResultText
              net={sums.income - sums.expense}
              className="@xl:hidden"
            />
          ) : null}
          <span className="block basis-full text-xs text-muted-foreground">
            {sums
              ? "Sổ riêng, không cộng vào khu nghỉ"
              : "Chưa đọc được. Bấm để mở sổ."}
          </span>
        </span>
        {sums ? (
          <span className="mt-1 flex justify-between gap-x-4 text-xs whitespace-nowrap text-muted-foreground tabular-nums @xl:mt-0 @xl:items-baseline @xl:text-sm">
            <span>Thu {formatVND(sums.income)}</span>
            <span>Chi {formatVND(sums.expense)}</span>
            <ResultText
              net={sums.income - sums.expense}
              className="text-foreground @max-xl:hidden"
            />
          </span>
        ) : null}
      </span>
      <ChevronRight
        aria-hidden
        className="size-4 shrink-0 text-muted-foreground"
      />
    </NavLink>
  );
}
