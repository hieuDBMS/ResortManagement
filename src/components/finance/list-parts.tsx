"use client";

import { X } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import { dayMonth } from "@/lib/calendar";
import type { DayFacts } from "@/lib/finance/day-groups";
import { formatCompactVND, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Above the list of incomes or expenses: the month in figures (FR-F06, FR-F23). */
export function ListSummary({
  label,
  total,
  hint,
  aside,
  facts,
}: {
  label: string;
  total: number;
  hint: string;
  /** A second figure beside the total, such as what is not paid yet. */
  aside?: ReactNode;
  facts: DayFacts;
}) {
  const { today, average, best } = facts;
  return (
    <section
      aria-label={label}
      className="flex flex-col gap-3 panel p-4 sm:p-5 lg:flex-row lg:items-center lg:gap-8"
    >
      <div className="flex flex-1 flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="mt-0.5 text-[1.75rem] leading-9 font-semibold tracking-tight whitespace-nowrap">
            {formatVND(total)}
          </p>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </div>
        {aside}
      </div>
      <dl className="grid auto-cols-fr grid-flow-col gap-3 border-t border-border/70 pt-3 text-xs lg:flex lg:gap-8 lg:border-0 lg:pt-0 tiny:flex tiny:justify-between">
        {today !== null ? <Fact name="Hôm nay" amount={today} /> : null}
        <Fact name="Trung bình" detail="một ngày" amount={average} />
        {best ? (
          <Fact name={`Cao nhất ${dayMonth(best.date)}`} amount={best.amount} />
        ) : null}
      </dl>
    </section>
  );
}

function Fact({
  name,
  detail,
  amount,
}: {
  name: string;
  /** Not shown where there is no room for it. */
  detail?: string;
  amount: number;
}) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-muted-foreground">
        {name}
        {detail ? <span className="max-sm:sr-only"> {detail}</span> : null}
      </dt>
      <dd
        className="mt-0.5 text-base font-semibold whitespace-nowrap tabular-nums"
        title={formatVND(amount)}
      >
        {formatCompactVND(Math.round(amount))}
      </dd>
    </div>
  );
}

export type ChipOption = { value: string; label: string; amount: number };

/** Adds up `rows` by one of their fields, the largest amount first. */
export function chipOptions<T>(
  rows: T[],
  valueOf: (row: T) => string | null,
  labelOf: (row: T) => string | null,
  amountOf: (row: T) => number,
): ChipOption[] {
  const options = new Map<string, ChipOption>();
  for (const row of rows) {
    const value = valueOf(row);
    if (value === null) continue;
    const option = options.get(value);
    if (option) option.amount += amountOf(row);
    else {
      options.set(value, {
        value,
        label: labelOf(row) ?? "Khác",
        amount: amountOf(row),
      });
    }
  }
  return [...options.values()].sort((a, b) => b.amount - a.amount);
}

/**
 * The option that is chosen, by its value or by its name: a link from the overview only
 * knows the name (FR-D16). Without rows, such as after a change of month, a filter is off.
 */
export const chosenOption = (options: ChipOption[], chosen: string): string =>
  options.find(({ value, label }) => value === chosen || label === chosen)
    ?.value ?? "";

/**
 * A breakdown that is also a filter (FR-F06): each part with its amount, and a tap
 * leaves only its rows in the list; a second tap brings the others back. Round
 * buttons as in the forms, filled only while they filter. One line to swipe through
 * on a phone, so that the list starts on the first screen. `children` end the line: a
 * button for the list of the parts itself.
 */
export function FilterChips({
  label,
  all,
  options,
  value,
  onValueChange,
  children,
}: {
  /** Accessible name, e.g. "Lọc theo nguồn thu". */
  label: string;
  /** The chip that takes the filter away, e.g. "Mọi nguồn thu". */
  all: string;
  options: ChipOption[];
  value: string;
  onValueChange: (value: string) => void;
  children?: ReactNode;
}) {
  // Nothing to choose from: the part would only repeat the total.
  const chips = options.length < 2 ? [] : options;
  if (chips.length === 0 && !children) return null;
  return (
    <div
      role="group"
      aria-label={label}
      // The padding is room for the focus ring and for the taller touch area.
      className="-mx-(--gutter) no-scrollbar flex scroll-px-(--gutter) gap-2 overflow-x-auto px-(--gutter) py-1 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0"
    >
      {chips.length > 0 ? (
        <button
          type="button"
          aria-pressed={value === ""}
          onClick={() => onValueChange("")}
          className={cn(
            CHIP,
            "aria-pressed:border-transparent aria-pressed:bg-accent aria-pressed:font-medium aria-pressed:text-accent-foreground aria-pressed:shadow-none",
          )}
        >
          {all}
        </button>
      ) : null}
      {chips.map((option) => {
        const chosen = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={chosen}
            onClick={(event) => {
              onValueChange(chosen ? "" : option.value);
              // Its cross makes it wider: at the edge of a phone it would be cut off.
              const chip = event.currentTarget;
              requestAnimationFrame(() =>
                chip.scrollIntoView?.({
                  inline: "nearest",
                  block: "nearest",
                  behavior: "smooth",
                }),
              );
            }}
            className={cn(
              CHIP,
              "aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground",
            )}
          >
            {option.label}{" "}
            <span
              className={cn(
                "font-semibold tabular-nums",
                !chosen && "text-foreground",
              )}
              title={formatVND(option.amount)}
            >
              {formatCompactVND(option.amount)}
            </span>
            {chosen ? <X aria-hidden className="-mr-1 size-3.5" /> : null}
          </button>
        );
      })}
      {children}
    </div>
  );
}

/** Ends a line of filters: what it opens changes the list, it filters nothing. */
export function ChipButton({
  children,
  ...props
}: Omit<ComponentProps<"button">, "type" | "className">) {
  return (
    <button
      type="button"
      className={cn(CHIP, "border-dashed bg-transparent shadow-none")}
      {...props}
    >
      {children}
    </button>
  );
}

/** 36 px to look at, 44 px to tap. */
export const CHIP =
  "relative flex h-9 shrink-0 items-center gap-1.5 rounded-full border bg-card px-3.5 text-[0.8125rem] whitespace-nowrap text-muted-foreground shadow-xs transition-colors outline-none after:absolute after:inset-x-0 after:-inset-y-1.25 hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50";
