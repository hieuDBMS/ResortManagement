import { ArrowDownRight, ArrowUpRight } from "lucide-react";

import { formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * A key figure: label, value and an optional change against a named period.
 * The change is green when it is good news and red when it is bad news.
 */
export function StatTile({
  label,
  value,
  hint,
  change,
  upIsGood = true,
}: {
  label: string;
  value: string;
  hint?: string;
  change?: { ratio: number | null; period: string };
  upIsGood?: boolean;
}) {
  const ratio = change?.ratio ?? null;
  const up = ratio !== null && ratio >= 0;
  const good = ratio !== null && up === upIsGood;
  const Arrow = up ? ArrowUpRight : ArrowDownRight;

  return (
    <div className="h-full rounded-xl border bg-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      {/* As large as its tile allows, so billions fit half a phone. */}
      <p className="@container mt-1 font-semibold tracking-tight">
        <span
          className="block leading-8 whitespace-nowrap"
          style={{
            fontSize: `clamp(0.75rem, ${(165 / value.length).toFixed(1)}cqw, 1.5rem)`,
          }}
        >
          {value}
        </span>
      </p>
      {change ? (
        <p className="mt-1 flex flex-wrap items-center gap-x-1 text-xs text-muted-foreground">
          {ratio === null ? (
            <span>Chưa có số liệu {change.period}</span>
          ) : (
            <>
              <span
                className={cn(
                  "inline-flex items-center font-medium",
                  good ? "text-success" : "text-destructive",
                )}
              >
                <Arrow className="size-3.5" aria-hidden />
                {up ? "+" : "−"}
                {formatPercent(Math.abs(ratio))}
              </span>
              <span>so với {change.period}</span>
            </>
          )}
        </p>
      ) : hint ? (
        <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}
