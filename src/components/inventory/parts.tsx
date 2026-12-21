"use client";

import {
  ArrowLeftRight,
  ClipboardCheck,
  PackageMinus,
  PackagePlus,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import { formatStock, type StockRow } from "@/lib/inventory/stock";
import type { StockDocumentType } from "@/lib/inventory/types";
import { cn } from "@/lib/utils";

/** Small building blocks shared by the inventory screens. */

export const DOCUMENT_ICON: Record<StockDocumentType, LucideIcon> = {
  receipt: PackagePlus,
  issue: PackageMinus,
  transfer: ArrowLeftRight,
  count: ClipboardCheck,
};

/** In is blue and out is orange, as incomes and expenses are in the charts. */
const TINT: Record<StockDocumentType, string> = {
  receipt: "bg-chart-1/12 text-chart-1",
  issue: "bg-chart-2/12 text-chart-2",
  transfer: "bg-foreground/8 text-foreground",
  count: "bg-foreground/8 text-foreground",
};

export function DocumentIcon({
  type,
  className,
}: {
  type: StockDocumentType;
  className?: string;
}) {
  const Icon = DOCUMENT_ICON[type];
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-lg [&_svg]:size-4.5",
        TINT[type],
        className,
      )}
    >
      <Icon />
    </span>
  );
}

const FILL = {
  ok: "bg-status-good",
  low: "bg-status-warning",
  out: "bg-status-critical",
};

/**
 * How full the shelves are against the minimum of an item: the line in the
 * middle is the minimum, a full bar is twice as much. The status next to it
 * says the same in words. Items without a minimum have no bar.
 */
export function StockMeter({
  row,
  className,
}: {
  row: Pick<StockRow, "item" | "total" | "level">;
  className?: string;
}) {
  const { min_stock, base_unit } = row.item;
  if (min_stock <= 0) return null;
  const share = Math.min(1, Math.max(0, row.total / (min_stock * 2)));
  return (
    <span
      role="img"
      aria-label={`Có ${formatStock(row.total, base_unit)}, tối thiểu ${formatStock(min_stock, base_unit)}`}
      title={`Tối thiểu ${formatStock(min_stock, base_unit)}`}
      className={cn("relative block h-1.5 rounded-full bg-muted", className)}
    >
      <span
        className={cn(
          "absolute inset-y-0 left-0 rounded-full",
          FILL[row.level],
        )}
        style={{ width: `${share * 100}%` }}
      />
      <span className="absolute -inset-y-0.5 left-1/2 w-0.5 bg-foreground/50" />
    </span>
  );
}

/** One choice out of a few, all in view: radio buttons drawn as chips. */
export function Choices<T extends string>({
  legend,
  name,
  value,
  onChange,
  options,
  error,
}: {
  legend: string;
  name: string;
  value: T | undefined;
  onChange: (value: T) => void;
  options: Array<{ value: T; label: string }>;
  error?: string;
}) {
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="mb-2 text-sm leading-none font-medium">
        {legend}
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex cursor-pointer items-center rounded-full border px-3 py-1.5 text-sm transition-colors select-none hover:bg-accent has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50 pointer-coarse:min-h-11 pointer-coarse:px-4"
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </fieldset>
  );
}

/** A titled part of a long form. */
export function FormSection({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3 rounded-xl border p-3 sm:p-4">
      <div>
        <h3 className="text-sm font-semibold">{title}</h3>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** Stays in reach of the thumb on a phone, however long the list is. */
export const FLOATING_BUTTON =
  "max-md:fixed max-md:right-4 max-md:bottom-[calc(var(--tab-bar)+1rem)] max-md:z-20 max-md:h-12 max-md:rounded-full max-md:px-5 max-md:shadow-lg";
