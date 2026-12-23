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
  income: "bg-chart-1",
  expense: "bg-chart-2",
  left: "bg-foreground/75",
};

/**
 * Where the income went (FR-D10): each bar starts where the one before it ended, from
 * everything that came in down to what is left.
 */
export function MoneyFlowCard({ steps }: { steps: FlowStep[] }) {
  const income = steps[0].amount;
  const low = Math.min(...steps.map((step) => step.from));
  const high = Math.max(...steps.map((step) => step.to));
  const at = (value: number) => ((value - low) / (high - low || 1)) * 100;
  const share = (amount: number) =>
    income > 0 ? formatPercent(amount / income).replace("-", "−") : "–";

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tiền đi đâu</CardTitle>
        <CardDescription>
          Từ tổng thu, trừ dần từng hạng mục chi. Phần trăm tính trên tổng thu.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <figure aria-label="Tổng thu trừ dần từng hạng mục chi">
          <ol>
            {steps.map((step, i) => {
              const strong = step.kind !== "expense";
              return (
                <li
                  key={step.label}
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
                      title={formatVND(step.amount)}
                    >
                      {step.kind === "expense" ? "−" : ""}
                      {formatCompactVND(step.amount)}
                    </span>
                    <span className="w-11 text-right text-xs text-muted-foreground tabular-nums sm:hidden">
                      {i === 0 ? "" : share(step.amount)}
                    </span>
                  </span>
                  <span
                    aria-hidden
                    className="relative col-span-2 mt-1 h-3 sm:col-span-1 sm:mt-0 sm:h-5"
                  >
                    {/* Down to the next bar, which starts at this edge. On a phone
                        the names stand in between. */}
                    {i < steps.length - 1 ? (
                      <span
                        className="absolute top-full h-3 border-l border-muted-foreground/40 max-sm:hidden"
                        style={{
                          left: `${at(step.kind === "income" ? step.to : step.from)}%`,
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
                    {i === 0 ? "" : share(step.amount)}
                  </span>
                </li>
              );
            })}
          </ol>
          <ChartTable>
            <table className="w-full text-xs">
              <tbody className="tabular-nums">
                {steps.map((step) => (
                  <tr key={step.label} className="border-t">
                    <td className="py-1">{step.label}</td>
                    <td className="py-1 text-right">
                      {formatVND(
                        step.kind === "expense" ? -step.amount : step.amount,
                      )}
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
