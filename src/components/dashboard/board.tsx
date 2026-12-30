"use client";

import { useState } from "react";

import { DepartmentsCard } from "@/components/dashboard/departments-card";
import { MonthResult, type Pay } from "@/components/dashboard/month-result";
import { ResultCard } from "@/components/dashboard/result-card";
import {
  boardPeriods,
  comparedWith,
  firstShown,
  type BoardKind,
} from "@/lib/finance/board";
import { FishLine } from "@/components/dashboard/fish-line";
import type { DayTotal } from "@/lib/finance/day-book";
import {
  daysIn,
  departmentsIn,
  quietDepartments,
  sumOfDays,
  type DepartmentDay,
} from "@/lib/finance/department-book";

/**
 * The resort and its departments for one period (FR-D16). The period is chosen in the first
 * card and both cards follow it at once: everything is added up here from the same days.
 */
export function Board({
  today,
  since,
  days,
  fish,
  average,
  pay,
  funds,
}: {
  today: string;
  /** The first day that `days` can have. */
  since: string;
  days: DepartmentDay[];
  /** Days of the fish, in no figure of the resort (FR-F29); null when they were not read. */
  fish: DayTotal[] | null;
  /** An ordinary day. */
  average: { income: number; expense: number };
  /** By month, "2026-12": what is known of its pay. */
  pay: Record<string, Pay>;
  /** All funds together; null when they could not be read. */
  funds: number | null;
}) {
  const [kind, setKind] = useState<BoardKind>("month");
  const [picked, setPicked] = useState<string | null>(null);
  const periods = boardPeriods(kind, days, today);
  const shown =
    periods.find(({ range }) => range.query === picked) ?? firstShown(periods);
  const departments = departmentsIn(days, shown.range);
  const ofFish = fish && sumOfDays(daysIn(fish, shown.range));

  return (
    <>
      {/* As tall as the departments beside it, but not as tall as an opened one; it stays in
          sight, so that another period can be chosen from the middle of the days. */}
      <div>
        <ResultCard
          className="xl:sticky xl:top-18 xl:h-[min(100%,46rem)]"
          kind={kind}
          onKindChange={(next) => {
            setKind(next);
            setPicked(null);
          }}
          periods={periods}
          shown={shown}
          onPick={({ range }) => setPicked(range.query)}
          comparison={comparedWith(shown, days, today, since)}
          average={average}
          funds={funds}
        />
      </div>
      <DepartmentsCard
        className="xl:col-span-2"
        period={shown}
        departments={departments}
        quiet={quietDepartments(days, shown.range)}
      >
        {ofFish === null || ofFish.count > 0 ? (
          <FishLine sums={ofFish} query={shown.range.query} />
        ) : null}
        {departments.length > 0 ? (
          <MonthResult
            name={shown.name.toLowerCase()}
            net={shown.income - shown.expense}
            pay={kind === "month" ? pay[shown.range.from.slice(0, 7)] : null}
          />
        ) : null}
      </DepartmentsCard>
    </>
  );
}
