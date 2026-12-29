import { ChartTable } from "@/components/charts/chart-table";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { FlowStep } from "@/lib/finance/analysis";
import { formatCompactVND, formatPercent, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

const COLOR: Record<FlowStep["kind"], string> = {
  source: "bg-chart-1",
  income: "bg-chart-1",
  expense: "bg-chart-2",
  left: "bg-foreground/75",
};

/**
 * Where the money came from and went (FR-D10, FR-F24): each bar starts where the one before
 * it ended, up from source to source to everything that came in, then down to the profit or loss.
 */
export function MoneyFlowCard({ steps }: { steps: FlowStep[] }) {
  const income = steps.find((step) => step.kind === "income")?.amount ?? 0;
  const withSources = steps[0].kind === "source";
  const low = Math.min(...steps.map((step) => step.from));
  const high = Math.max(...steps.map((step) => step.to));
  const at = (value: number) => ((value - low) / (high - low || 1)) * 100;
  // "Lỗ" says it already: a loss needs no minus sign.
  const share = (amount: number) =>
    income > 0 ? formatPercent(Math.abs(amount) / income) : "–";

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {withSources ? "Tiền từ đâu, đi đâu" : "Tiền đi đâu"}
        </CardTitle>
        <CardDescription>
          {withSources
            ? "Các nguồn thu cộng lại thành tổng thu, rồi trừ dần từng hạng mục chi."
            : "Từ tổng thu, trừ dần từng hạng mục chi."}{" "}
          Phần trăm tính trên tổng thu.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <figure aria-label="Từ các nguồn thu đến lãi hoặc lỗ">
          <ol>
            {steps.map((step, i) => {
              const strong = step.kind === "income" || step.kind === "left";
              return (
                <li
                  key={`${step.kind} ${step.label}`}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 py-1.5 sm:grid-cols-[10rem_minmax(0,1fr)_6rem_4rem]"
                >
                  <span
                    className={cn(
                      "truncate text-sm",
                      strong && "font-semibold",
                    )}
                  >
                    {step.label}
                  </span>
                  <span className="flex items-baseline justify-end gap-2 sm:order-1">
                    <span
                      className={cn(
                        "text-sm font-medium whitespace-nowrap tabular-nums",
                        strong && "font-semibold",
                        step.kind === "left" &&
                          step.amount < 0 &&
                          "text-destructive",
                      )}
                      title={formatVND(Math.abs(step.amount))}
                    >
                      {step.kind === "expense" ? "−" : ""}
                      {formatCompactVND(Math.abs(step.amount))}
                    </span>
                    <span className="w-11 text-right text-xs text-muted-foreground tabular-nums sm:hidden">
                      {step.kind === "income" ? "" : share(step.amount)}
                    </span>
                  </span>
                  <span
                    aria-hidden
                    className="relative col-span-2 mt-1 h-3 sm:col-span-1 sm:mt-0 sm:h-5"
                  >
                    {/* Down to the next bar, which begins at this edge. On a phone the
                        names stand in between. */}
                    {i < steps.length - 1 ? (
                      <span
                        className="absolute top-full h-3 border-l border-muted-foreground/40 max-sm:hidden"
                        style={{
                          left: `${at(step.kind === "expense" ? step.from : step.to)}%`,
                        }}
                      />
                    ) : null}
                    {low < 0 ? (
                      <span
                        className="absolute -inset-y-1.5 border-l border-muted-foreground/40"
                        style={{ left: `${at(0)}%` }}
                      />
                    ) : null}
                    <span
                      className={cn(
                        "absolute inset-y-0 min-w-0.5 rounded-[4px]",
                        COLOR[step.kind],
                      )}
                      style={{
                        left: `${at(step.from)}%`,
                        width: `${at(step.to) - at(step.from)}%`,
                      }}
                    />
                  </span>
                  <span className="order-2 text-right text-xs text-muted-foreground tabular-nums max-sm:hidden">
                    {step.kind === "income" ? "" : share(step.amount)}
                  </span>
                </li>
              );
            })}
          </ol>
          <ChartTable>
            <table className="w-full text-xs">
              <tbody className="tabular-nums">
                {steps.map((step) => (
                  <tr key={`${step.kind} ${step.label}`} className="border-t">
                    <td className="py-1">{step.label}</td>
                    <td className="py-1 text-right">
                      {step.kind === "expense" ? "−" : ""}
                      {formatVND(Math.abs(step.amount))}
                    </td>
                    <td className="py-1 text-right text-muted-foreground">
                      {share(step.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ChartTable>
        </figure>
      </CardContent>
    </Card>
  );
}
