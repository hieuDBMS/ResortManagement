import {
  ChevronRight,
  CircleAlert,
  Info,
  TrendingUp,
  TriangleAlert,
} from "lucide-react";

import { OpenDay } from "@/components/finance/report/day-book";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Insight } from "@/lib/finance/insights";
import { cn } from "@/lib/utils";

const TONES = {
  critical: { icon: CircleAlert, className: "text-status-critical" },
  warning: { icon: TriangleAlert, className: "text-status-serious" },
  good: { icon: TrendingUp, className: "text-success" },
  info: { icon: Info, className: "text-muted-foreground" },
};

/** What stands out in this period, most important first. Remarks about a day open it. */
export function InsightsCard({
  insights,
  className,
}: {
  insights: readonly Insight[];
  className?: string;
}) {
  return (
    <Card className={cn("gap-2 sm:gap-3", className)}>
      <CardHeader>
        <CardTitle>Đáng chú ý</CardTitle>
      </CardHeader>
      <CardContent className="px-2 sm:px-3">
        <ul>
          {insights.map((insight) => (
            <li key={insight.title}>
              {insight.day ? (
                <OpenDay
                  date={insight.day}
                  className={cn(
                    ROW,
                    "w-full text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
                  )}
                >
                  <Remark {...insight} />
                  <ChevronRight
                    aria-hidden
                    className="ml-auto size-4 shrink-0 self-center text-muted-foreground print:hidden"
                  />
                </OpenDay>
              ) : (
                <div className={ROW}>
                  <Remark {...insight} />
                </div>
              )}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

const ROW = "flex gap-3 rounded-lg px-2 py-2";

function Remark({ tone, title, detail }: Insight) {
  const { icon: Icon, className } = TONES[tone];
  return (
    <>
      <Icon aria-hidden className={cn("mt-0.5 size-4 shrink-0", className)} />
      <span className="min-w-0 space-y-0.5">
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-xs text-muted-foreground">{detail}</span>
      </span>
    </>
  );
}
