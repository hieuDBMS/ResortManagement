import { CircleAlert, Info, TrendingUp, TriangleAlert } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Insight } from "@/lib/finance/insights";
import { cn } from "@/lib/utils";

const TONES = {
  critical: { icon: CircleAlert, className: "text-status-critical" },
  warning: { icon: TriangleAlert, className: "text-status-serious" },
  good: { icon: TrendingUp, className: "text-success" },
  info: { icon: Info, className: "text-muted-foreground" },
};

/** What stands out in this period, most important first. */
export function InsightsCard({
  insights,
  className,
}: {
  insights: Insight[];
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Đáng chú ý</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="space-y-4">
          {insights.map(({ tone, title, detail }) => {
            const { icon: Icon, className: color } = TONES[tone];
            return (
              <li key={title} className="flex gap-3">
                <Icon
                  aria-hidden
                  className={cn("mt-0.5 size-4 shrink-0", color)}
                />
                <div className="space-y-0.5">
                  <p className="text-sm font-medium">{title}</p>
                  <p className="text-xs text-muted-foreground">{detail}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
