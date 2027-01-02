"use client";

import { useState } from "react";

import { AreaTiles } from "@/components/dashboard/area-tiles";
import { BoardPeriodBar } from "@/components/dashboard/board-period";
import { DepartmentsCard } from "@/components/dashboard/departments-card";
import { MonthResult, type Pay } from "@/components/dashboard/month-result";
import { ResultCard, type Foot } from "@/components/dashboard/result-card";
import { useBoardPeriod } from "@/components/dashboard/use-board-period";
import {
  boardPeriods,
  comparedWith,
  openingAt,
  type BoardPeriod,
} from "@/lib/finance/board";
import {
  BOOK_ORDER,
  BOOKS,
  type ByBook,
  type FinanceBook,
} from "@/lib/finance/books";
import {
  departmentsIn,
  quietDepartments,
  type DepartmentDay,
} from "@/lib/finance/department-book";
import { isRunning, monthsOf, type ReportRange } from "@/lib/finance/range";
import { cn } from "@/lib/utils";

/** What the overview knows of an area. */
export type Area = {
  days: DepartmentDay[];
  /** An ordinary day. */
  average: { income: number; expense: number };
  /** By month, "2026-12": what is known of its pay. */
  pay: Record<string, Pay>;
  /** Its funds, or what the boss still has to pay back; null when it could not be read. */
  foot: Foot | null;
};

/**
 * Every area for one period (FR-D16): the period and the area are chosen at the top, and the
 * cards under it follow. Everything is added up here from the days that came with the page,
 * one area at a time (FR-F29).
 */
export function Board({
  today,
  range: given,
  loaded,
  areas,
}: {
  today: string;
  /** What the address asked for when the days were read. */
  range: ReportRange;
  /** The days that can be shown without asking the server. */
  loaded: { from: string; to: string };
  areas: ByBook<Area>;
}) {
  const [book, setBook] = useState<FinanceBook>("resort");
  const { range, ranges, pending, coming, go } = useBoardPeriod({
    given,
    loaded,
    today,
  });
  const lists = BOOK_ORDER.map((one) =>
    boardPeriods(ranges, areas[one].days, today),
  );
  const place = ranges.findIndex(({ query }) => query === range.query);
  const periods = lists[BOOK_ORDER.indexOf(book)];
  const shown = periods[place];
  const { days, average, pay, foot } = areas[book];
  const wages = wagesIn(range, pay);
  /** Figures of another period than the one named above them. */
  const waiting = cn(
    "transition-opacity duration-200 motion-reduce:transition-none",
    coming && "opacity-50",
  );

  return (
    <>
      <AreaTiles
        className="xl:col-span-3"
        tilesClassName={waiting}
        periods={
          Object.fromEntries(
            BOOK_ORDER.map((one, i) => [one, lists[i][place]]),
          ) as ByBook<BoardPeriod>
        }
        chosen={book}
        onChoose={setBook}
      >
        <BoardPeriodBar
          range={coming ?? range}
          today={today}
          pending={pending}
          onPick={go}
          onKind={(kind) =>
            go(
              openingAt(
                kind,
                coming ?? range,
                today,
                BOOK_ORDER.map((one) => areas[one].days),
              ),
            )
          }
        />
      </AreaTiles>
      {/* As tall as the departments beside it, but not as tall as an opened one; it stays in
          sight, so that another period can be chosen from the middle of the days. */}
      <div className={waiting}>
        <ResultCard
          className="xl:sticky xl:top-18 xl:h-[min(100%,46rem)]"
          book={book}
          periods={periods}
          shown={shown}
          onPick={({ range }) => go(range)}
          comparison={comparedWith(shown, days, today, loaded.from)}
          average={average}
          foot={foot}
          past={!isRunning(range, today)}
        />
      </div>
      <DepartmentsCard
        // An opened department or a list that was let out belongs to its area.
        key={book}
        className={cn("xl:col-span-2", waiting)}
        book={book}
        period={shown}
        departments={departmentsIn(days, shown.range)}
        quiet={quietDepartments(days, shown.range)}
      >
        {shown.count > 0 && (BOOKS[book].staff || wages) ? (
          <MonthResult
            name={shown.name.toLowerCase()}
            net={shown.income - shown.expense}
            pay={wages}
          />
        ) : null}
      </DepartmentsCard>
    </>
  );
}

/** What is known of the pay in a period: of a month all of it, of a longer one whether it is written down. */
function wagesIn(range: ReportRange, pay: Area["pay"]): Pay | null {
  if (range.kind === "month") return pay[range.from.slice(0, 7)] ?? null;
  if (range.kind === "day" || range.kind === "week") return null;
  return monthsOf(range).some(({ key }) => pay[key] === "recorded")
    ? "recorded"
    : null;
}
