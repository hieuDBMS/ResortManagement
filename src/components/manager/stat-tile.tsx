import { Delta } from "@/components/finance/report/delta";
import { NavLink } from "@/components/manager/nav-link";
import { cn } from "@/lib/utils";

/**
 * A key figure: label, value and an optional change against a named period.
 * The change is green when it is good news and red when it is bad news. With
 * `href` the whole tile leads to the screen behind the figure.
 */
export function StatTile({
  label,
  value,
  hint,
  change,
  upIsGood = true,
  href,
  className,
}: {
  label: string;
  value: string;
  hint?: string;
  /** "result" for a profit or loss, where a percentage says nothing. */
  change?: {
    current: number;
    previous: number;
    period: string;
    as?: "percent" | "result";
  } | null;
  upIsGood?: boolean;
  href?: string;
  className?: string;
}) {
  const tile = (
    <div className="h-full panel p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      {/* As large as its tile allows, so billions fit half a phone. */}
      <p className="@container mt-1 font-semibold tracking-tight">
        <span
          key={value}
          className="block settle leading-8 whitespace-nowrap"
          style={{
            fontSize: `clamp(0.75rem, ${(165 / value.length).toFixed(1)}cqw, 1.5rem)`,
          }}
        >
          {value}
        </span>
      </p>
      {change ? (
        <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
          <Delta
            current={change.current}
            previous={change.previous}
            as={change.as}
            upIsGood={upIsGood}
          />
          <span>so với {change.period}</span>
        </p>
      ) : hint ? (
        <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
  if (!href) return className ? <div className={className}>{tile}</div> : tile;
  return (
    <NavLink
      href={href}
      className={cn(
        "block pressable rounded-2xl outline-none hover:shadow-float focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      {tile}
    </NavLink>
  );
}
