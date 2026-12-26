"use client";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { RangeKind } from "@/lib/finance/range";
import { cn } from "@/lib/utils";

const KINDS: Array<{ kind: Exclude<RangeKind, "custom">; name: string }> = [
  { kind: "day", name: "Ngày" },
  { kind: "week", name: "Tuần" },
  { kind: "month", name: "Tháng" },
  { kind: "quarter", name: "Quý" },
  { kind: "year", name: "Năm" },
];

/** "tháng này": the period that today is in. */
export const CURRENT_PERIOD: Record<Exclude<RangeKind, "custom">, string> = {
  day: "hôm nay",
  week: "tuần này",
  month: "tháng này",
  quarter: "quý này",
  year: "năm nay",
};

/** Day, week, month, quarter, year, and any other dates under the name given for them. */
export function KindTabs({
  value,
  onValueChange,
  label,
  custom,
  disabled,
}: {
  value: RangeKind;
  onValueChange: (kind: RangeKind) => void;
  label: string;
  /** Name of the tab for any dates; without one there is no such tab. */
  custom?: string;
  disabled?: boolean;
}) {
  const kinds = custom
    ? [...KINDS, { kind: "custom" as const, name: custom }]
    : KINDS;
  return (
    <Tabs
      value={value}
      onValueChange={(kind) => onValueChange(kind as RangeKind)}
    >
      <TabsList
        aria-label={label}
        // Six names do not fit in one line of a phone.
        className={cn(
          "w-full gap-y-1 group-data-[orientation=horizontal]/tabs:h-auto max-sm:grid pointer-coarse:group-data-[orientation=horizontal]/tabs:h-auto",
          custom ? "max-sm:grid-cols-3" : "max-sm:grid-cols-5",
        )}
      >
        {kinds.map(({ kind, name }) => (
          <TabsTrigger
            key={kind}
            value={kind}
            disabled={disabled}
            className="h-8 px-1 sm:px-3 pointer-coarse:h-9.5"
          >
            {name}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
