import { LoadError } from "@/components/finance/load-error";
import {
  TARGET_IDEA,
  TargetFigures,
} from "@/components/finance/report/target-figures";
import { Skeleton } from "@/components/manager/skeletons";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { RevenueTarget } from "@/lib/finance/target";
import type { loadTarget } from "@/lib/finance/target-data";

/**
 * What the figures need, so that nothing below them moves when they come (NFR-13): a month that
 * runs says what the days to come have to bring.
 */
const HEIGHT = {
  running: "min-h-80 tiny:min-h-82 md:min-h-64",
  over: "min-h-64 md:min-h-52",
};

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
        <CardDescription>{TARGET_IDEA}</CardDescription>
      </CardHeader>
      <CardContent>
        {target ? (
          <div className={HEIGHT[target.passed ? "running" : "over"]}>
            <TargetFigures target={target} />
          </div>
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

export function TargetSkeleton({ running = true }: { running?: boolean }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Mục tiêu doanh thu</CardTitle>
        <CardDescription>{TARGET_IDEA}</CardDescription>
      </CardHeader>
      <CardContent aria-hidden>
        <Skeleton className={HEIGHT[running ? "running" : "over"]} />
      </CardContent>
    </Card>
  );
}
