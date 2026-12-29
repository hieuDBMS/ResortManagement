import { ChevronDown } from "lucide-react";
import { Fragment, type ReactNode } from "react";

import { formatPercent, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * A part of a total on the overview, with its share, that opens to what is behind it.
 * Opens without any script, as in "Cần xử lý". For spending: the bar has its colour.
 */
export function ShareRow({
  name,
  amount,
  share,
  detail,
  children,
}: {
  name: string;
  /** Null when it is not known, never shown as 0. */
  amount: number | null;
  /** 0 to 1. */
  share: number;
  detail: string[];
  children: ReactNode;
}) {
  return (
    <DetailsRow
      summary={
        <>
          <span className="flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate font-medium">{name}</span>
            <Amount value={amount} />
          </span>
          <span className="mt-1.5 flex items-center gap-3">
            <span
              aria-hidden
              className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
            >
              <span
                className="block h-full rounded-full bg-chart-2"
                style={{ width: `${share * 100}%` }}
              />
            </span>
            <span className="w-11 text-right text-xs text-muted-foreground tabular-nums">
              {formatPercent(share)}
            </span>
          </span>
          <Parts of={detail} />
        </>
      }
    >
      {children}
    </DetailsRow>
  );
}

/** A line that opens to what is behind it. */
export function DetailsRow({
  summary,
  children,
}: {
  summary: ReactNode;
  /** List items. */
  children: ReactNode;
}) {
  return (
    <li className="py-1">
      <details className="group/line">
        <summary className="flex cursor-pointer list-none items-center gap-3 rounded-lg px-2 py-2 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1">{summary}</span>
          <ChevronDown
            aria-hidden
            className="size-4 shrink-0 text-muted-foreground transition-transform group-open/line:rotate-180 motion-reduce:transition-none"
          />
        </summary>
        <ul className="mx-2 mt-1 mb-2 grid grid-cols-1 gap-x-8 md:grid-cols-2">
          {children}
        </ul>
      </details>
    </li>
  );
}

/** One thing behind a part: who or when, what about it, and its amount. */
export function ShareItem({
  title,
  amount,
  children,
}: {
  title: ReactNode;
  amount: number | null;
  children: ReactNode;
}) {
  return (
    <li className="flex items-baseline justify-between gap-3 border-t border-dashed py-2 text-sm">
      <span className="min-w-0">
        <span className="block">{title}</span>
        {children}
      </span>
      <Amount value={amount} />
    </li>
  );
}

/** Short parts in one line; it breaks between two of them, never inside one. */
export const Parts = ({
  of,
  className,
}: {
  of: string[];
  className?: string;
}) => (
  <span
    className={cn(
      "mt-1 block text-xs text-muted-foreground tabular-nums",
      className,
    )}
  >
    {of.map((part, i) => (
      <Fragment key={part}>
        <span className="whitespace-nowrap">
          {part}
          {i < of.length - 1 ? " ·" : ""}
        </span>{" "}
      </Fragment>
    ))}
  </span>
);

const Amount = ({ value }: { value: number | null }) => (
  <span
    className={cn(
      "shrink-0 whitespace-nowrap tabular-nums",
      value === null ? "text-muted-foreground" : "font-semibold",
    )}
  >
    {value === null ? "Chưa tính" : formatVND(value)}
  </span>
);
