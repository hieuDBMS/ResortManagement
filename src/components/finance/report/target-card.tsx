import { LoadError } from "@/components/finance/load-error";
import { Skeleton } from "@/components/manager/skeletons";
import { StatusBadge } from "@/components/manager/status-badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  gapText,
  leftText,
  reachedOf,
  type RevenueTarget,
  type TargetRow,
} from "@/lib/finance/target";
import type { loadTarget } from "@/lib/finance/target-data";
import { formatPercent, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

const DESCRIPTION =
  "Thu trừ chi, phần còn lại phải đủ trả lương nhân viên resort.";
/** What the notes of a running month need: never lower than the placeholder (NFR-13). */
const NOTES_HEIGHT = "min-h-26 tiny:min-h-30 md:min-h-14";

/** What is left after the expenses, against the pay (FR-D17). Not awaited by the report. */
export async function TargetPart({
  target,
}: {
  target: ReturnType<typeof loadTarget>;
}) {
  const { data, error } = await target;
  return error !== null ? (
    <LoadError message={error} />
  ) : (
    <TargetCard target={data} />
  );
}

export function TargetCard({ target }: { target: RevenueTarget | null }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Mục tiêu doanh thu</CardTitle>
        <CardDescription>{DESCRIPTION}</CardDescription>
      </CardHeader>
      <CardContent>
        {target ? (
          <>
            <Progress row={target.rows[0]} />
            <ul
              className={cn(
                "mt-4 space-y-1 text-xs text-pretty text-muted-foreground",
                NOTES_HEIGHT,
              )}
            >
              {target.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            Chưa có chấm công hoặc mức lương của kỳ này nên chưa đặt được mục
            tiêu.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function Progress({ row }: { row: TargetRow }) {
  const reached = reachedOf(row);
  return (
    <div className="text-sm tabular-nums">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <StatusBadge
            {...(reached >= 1
              ? { label: "Đã đủ trả lương", tone: "good" }
              : { label: "Chưa đủ trả lương", tone: "warning" })}
          />
          <p className="mt-1.5 text-base font-semibold">{gapText(row)}</p>
        </div>
        <p className="shrink-0 text-2xl leading-7 font-semibold tracking-tight">
          {formatPercent(reached)}
        </p>
      </div>
      <div
        aria-hidden
        className="mt-3 h-2 overflow-hidden rounded-full bg-chart-1/20"
      >
        <div
          className="h-full rounded-full bg-chart-1"
          style={{ width: `${Math.min(1, reached) * 100}%` }}
        />
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs md:grid-cols-4 print:grid-cols-4">
        <Figure name="Đã thu" value={formatVND(row.income)} />
        <Figure name="Đã chi" value={formatVND(row.spent)} />
        <Figure name="Còn lại" value={leftText(row)} />
        <Figure name="Lương phải trả" value={formatVND(row.pay)} />
      </dl>
    </div>
  );
}

const Figure = ({ name, value }: { name: string; value: string }) => (
  <div className="min-w-0">
    <dt className="text-muted-foreground">{name}</dt>
    <dd className="text-sm font-semibold whitespace-nowrap">{value}</dd>
  </div>
);

export function TargetSkeleton() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Mục tiêu doanh thu</CardTitle>
        <CardDescription>{DESCRIPTION}</CardDescription>
      </CardHeader>
      <CardContent aria-hidden>
        <Skeleton className="h-41 md:h-30" />
        <Skeleton className={cn("mt-4", NOTES_HEIGHT)} />
      </CardContent>
    </Card>
  );
}
