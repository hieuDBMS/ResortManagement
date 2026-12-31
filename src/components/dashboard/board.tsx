"use client";

import { useState } from "react";

import { AreaTiles } from "@/components/dashboard/area-tiles";
import { DepartmentsCard } from "@/components/dashboard/departments-card";
import { MonthResult, type Pay } from "@/components/dashboard/month-result";
import { ResultCard, type Foot } from "@/components/dashboard/result-card";
import {
  boardPeriods,
  comparedWith,
  firstShown,
  type BoardKind,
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
 * cards under it follow at once. Everything is added up here from the days that came with
 * the page, one area at a time (FR-F29).
 */
export function Board({
  today,
  since,
  areas,
}: {
  today: string;
  /** The first day that the days can have. */
  since: string;
  areas: ByBook<Area>;
}) {
  const [book, setBook] = useState<FinanceBook>("resort");
  const [kind, setKind] = useState<BoardKind>("month");
  const [picked, setPicked] = useState<string | null>(null);
  const lists = BOOK_ORDER.map((one) =>
    boardPeriods(kind, areas[one].days, today),
  );
  const at = lists[0].findIndex(({ range }) => range.query === picked);
  const place = at < 0 ? firstShown(lists) : at;
  const periods = lists[BOOK_ORDER.indexOf(book)];
  const shown = periods[place];
  const { days, average, pay, foot } = areas[book];
  const wages = (kind === "month" && pay[shown.range.from.slice(0, 7)]) || null;

  return (
    <>
      <AreaTiles
        className="xl:col-span-3"
        kind={kind}
        onKindChange={(next) => {
          setKind(next);
          setPicked(null);
        }}
        periods={
          Object.fromEntries(
            BOOK_ORDER.map((one, i) => [one, lists[i][place]]),
          ) as ByBook<BoardPeriod>
        }
        chosen={book}
        onChoose={setBook}
      />
      {/* As tall as the departments beside it, but not as tall as an opened one; it stays in
          sight, so that another period can be chosen from the middle of the days. */}
      <div>
        <ResultCard
          className="xl:sticky xl:top-18 xl:h-[min(100%,46rem)]"
          book={book}
          kind={kind}
          periods={periods}
          shown={shown}
          onPick={({ range }) => setPicked(range.query)}
          comparison={comparedWith(shown, days, today, since)}
          average={average}
          foot={foot}
        />
      </div>
      <DepartmentsCard
        // An opened department or a list that was let out belongs to its area.
        key={book}
        className="xl:col-span-2"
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
