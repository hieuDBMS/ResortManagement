import type { ReactNode } from "react";

import { StatusBadge } from "@/components/manager/status-badge";
import { dayMonth } from "@/lib/calendar";
import {
  gapOf,
  gapText,
  leftOf,
  reachedOf,
  type RevenueTarget,
  type TargetRow,
} from "@/lib/finance/target";
import { formatPercent, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Above it, on the screen and on paper. */
export const TARGET_IDEA =
  "Thu trừ chi phải đủ trả lương nhân viên resort cả tháng.";

/**
 * The revenue target for somebody who reads it on a phone in a few seconds (FR-D17): is there
 * enough for the pay, how much is missing, how far it is, and what each day to come has to
 * bring. Every figure says what it is, so no column has to be compared with another.
 */
export function TargetFigures({ target }: { target: RevenueTarget }) {
  const { whole, passed, since, part, ahead, notes } = target;
  const enough = gapOf(whole) >= 0;
  const reached = reachedOf(whole);
  const left = leftOf(whole);
  return (
    <div className="@container text-sm tabular-nums">
      <div className="break-inside-avoid">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
          <p className="min-w-0 font-medium">
            {whole.name}
            {passed ? (
              <span className="font-normal text-muted-foreground">
                , {passed}
              </span>
            ) : null}
          </p>
          <StatusBadge
            {...(enough
              ? { label: "Đã đủ trả lương", tone: "good" }
              : // Nobody expects it to be enough before the month is over.
                {
                  label: "Chưa đủ trả lương",
                  tone: passed ? "neutral" : "warning",
                })}
          />
        </div>
        <p className="mt-1 text-2xl leading-8 font-semibold tracking-tight tiny:text-xl">
          {gapText(whole, passed !== null)}
        </p>
        {since ? (
          <p className="text-xs text-muted-foreground">
            Đủ từ ngày {dayMonth(since)}.
          </p>
        ) : null}
        <div
          aria-hidden
          className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-chart-1/20"
        >
          <div
            className="h-full rounded-full bg-chart-1"
            style={{ width: `${Math.min(1, reached) * 100}%` }}
          />
        </div>
        <dl className="mt-2 grid grid-cols-2 gap-x-4">
          <Side
            name={
              left < 0
                ? "Đang lỗ"
                : enough
                  ? "Đã có"
                  : `Đã có ${formatPercent(reached)}`
            }
            value={Math.abs(left)}
          >
            Thu&nbsp;{plain(whole.income)}{" "}
            <span className="whitespace-nowrap">
              trừ chi&nbsp;{plain(whole.spent)}
            </span>
          </Side>
          <Side name="Cần có" value={whole.pay} last>
            {whole.payOf}
          </Side>
        </dl>
      </div>
      {part || ahead ? (
        <div
          className={cn(
            "mt-3 grid gap-2",
            part && ahead && "@md:grid-cols-2 print:grid-cols-2",
          )}
        >
          {part ? <Part row={part} /> : null}
          {ahead ? (
            <Box
              title={
                ahead.days === 1
                  ? "Ngày cuối tháng cần"
                  : `${ahead.days} ngày còn lại, mỗi ngày cần`
              }
              value={formatVND(ahead.each)}
            >
              Là số tiền thu phải hơn chi.
            </Box>
          ) : null}
        </div>
      ) : null}
      <p className="mt-3 text-xs text-pretty text-muted-foreground">
        {notes.join(" ")}
      </p>
    </div>
  );
}

/** One end of the bar. */
const Side = ({
  name,
  value,
  last = false,
  children,
}: {
  name: string;
  value: number;
  last?: boolean;
  children: ReactNode;
}) => (
  <div className={cn("min-w-0", last && "text-right")}>
    <dt className="text-xs text-muted-foreground">{name}</dt>
    <dd className="text-base font-semibold whitespace-nowrap tiny:text-sm">
      {formatVND(value)}
    </dd>
    <dd className="text-xs text-balance text-muted-foreground">{children}</dd>
  </div>
);

/** A day or a week by itself. */
function Part({ row }: { row: TargetRow }) {
  const left = leftOf(row);
  const due = `${row.payOf.toLowerCase()} là\u00a0${plain(row.pay)}`;
  return (
    <Box
      title={`Riêng ${row.name.charAt(0).toLowerCase()}${row.name.slice(1)}`}
      value={gapText(row)}
    >
      {left < 0
        ? `Chi hơn thu ${plain(-left)}, ${due}.`
        : `Thu trừ chi còn ${plain(left)}, ${due}.`}
    </Box>
  );
}

const Box = ({
  title,
  value,
  children,
}: {
  title: string;
  value: string;
  children: ReactNode;
}) => (
  <div className="break-inside-avoid rounded-lg border px-3 py-2">
    <p className="text-xs text-muted-foreground">{title}</p>
    <p className="text-base font-semibold">{value}</p>
    <p className="text-xs text-muted-foreground">{children}</p>
  </div>
);

/** Without the unit, beside an amount that has it. */
const plain = (value: number) => formatVND(value).replace(/\s*₫$/, "");
