"use client";

import { useState } from "react";

import { CHIP } from "@/components/finance/list-parts";
import { Delta } from "@/components/finance/report/delta";
import { MoreLines } from "@/components/finance/report/items-card";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { SoldItem, SoldSource } from "@/lib/finance/analysis";
import { formatQuantity } from "@/lib/finance/items";
import { formatCompactVND, formatUnitPrice, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

export type SoldView = Omit<SoldSource, "items"> & {
  /** The items that brought in most money, and those of which most were sold. */
  most: SoldItem[];
  often: SoldItem[];
};

/** What the guests bought (FR-F25), one source of income at a time. */
export function SoldCard({
  sources,
  compared,
}: {
  /** The source with the most lines first; it is shown first. */
  sources: SoldView[];
  /** Name of the period compared with; null without one. */
  compared: string | null;
}) {
  const [chosen, setChosen] = useState("");
  const shown = sources.find((s) => s.source === chosen) ?? sources[0];
  return (
    <Card>
      <Tabs defaultValue="most" className="gap-4">
        <CardHeader className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1.5">
            <CardTitle>Món đã bán</CardTitle>
            <CardDescription>
              Tính từ các khoản thu có ghi từng món.
            </CardDescription>
          </div>
          <TabsList className="print:hidden">
            <TabsTrigger value="most">Thu nhiều</TabsTrigger>
            <TabsTrigger value="often">Bán nhiều</TabsTrigger>
          </TabsList>
        </CardHeader>
        {sources.length > 1 ? (
          <div
            role="group"
            aria-label="Nguồn thu của các món"
            className="no-scrollbar flex gap-2 overflow-x-auto px-4 py-1 sm:px-5 print:hidden"
          >
            {sources.map(({ source }) => (
              <button
                key={source}
                type="button"
                aria-pressed={source === shown.source}
                onClick={() => setChosen(source)}
                className={cn(
                  CHIP,
                  "aria-pressed:border-transparent aria-pressed:bg-accent aria-pressed:font-medium aria-pressed:text-accent-foreground aria-pressed:shadow-none",
                )}
              >
                {source}
              </button>
            ))}
          </div>
        ) : null}
        <TabsContent value="most">
          <Lines key={shown?.source} items={shown?.most ?? []} by="amount" />
        </TabsContent>
        <TabsContent value="often">
          <Lines key={shown?.source} items={shown?.often ?? []} by="quantity" />
        </TabsContent>
        {shown ? (
          <CardContent>
            <p className="text-xs text-pretty text-muted-foreground">
              {noteOf(shown, compared)}
            </p>
          </CardContent>
        ) : null}
      </Tabs>
    </Card>
  );
}

function noteOf(
  { source, income, listed, discount, most, often }: SoldView,
  compared: string | null,
): string {
  const known = [...most, ...often].some((item) => item.before !== null);
  return [
    // A few thousand đồng more or less are no gap.
    income - listed >= 1000
      ? `${source}: ${formatCompactVND(listed)} trong ${formatCompactVND(income)} có ghi từng món.`
      : `${source}: mọi khoản thu đều ghi từng món.`,
    discount.amount > 0
      ? `Đã giảm giá ${formatCompactVND(discount.amount)}, ${discount.count} lần.`
      : "",
    compared && !known
      ? `Chưa so từng món với ${compared}: hai kỳ ghi món không đều nhau.`
      : "",
  ]
    .filter(Boolean)
    .join(" ");
}

function Lines({
  items,
  by,
}: {
  items: SoldItem[];
  by: "amount" | "quantity";
}) {
  const largest = Math.max(1, ...items.map((item) => item[by]));
  return (
    <CardContent>
      <MoreLines
        empty="Chưa có khoản thu nào ghi từng món. Khi ghi khoản thu, nhập từng món và đơn giá để biết món nào bán chạy."
        lines={items.map((item) => {
          const paid = item.amount > 0 ? formatVND(item.amount) : "Miễn phí";
          return (
            <li key={`${item.name}\n${item.unit}`} className="py-2.5">
              <p className="flex items-baseline justify-between gap-3 text-sm font-medium">
                <span className="min-w-0 break-words">{item.name}</span>
                <span className="shrink-0 tabular-nums">
                  {by === "amount" ? paid : quantityOf(item)}
                </span>
              </p>
              <p className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
                {/* On the smallest phone the words need its place. */}
                <span
                  aria-hidden
                  className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted tiny:hidden"
                >
                  <span
                    className="block h-full rounded-full bg-chart-1"
                    style={{ width: `${(item[by] / largest) * 100}%` }}
                  />
                </span>
                {/* One width for all, or the bars could not be compared. */}
                <span className="w-30 shrink-0 text-right whitespace-nowrap tabular-nums tiny:w-auto tiny:flex-1 tiny:text-left">
                  {by === "amount" ? priceOf(item) : paid}
                </span>
                {item.before ? (
                  <span className="flex w-16 shrink-0 justify-end">
                    <Delta current={item[by]} previous={item.before[by]} />
                  </span>
                ) : null}
              </p>
            </li>
          );
        })}
      />
    </CardContent>
  );
}

const quantityOf = ({ quantity, unit }: SoldItem) =>
  formatQuantity({ quantity: Math.round(quantity * 100) / 100, unit });

/** "42 × 35.000 ₫"; an average says so. */
function priceOf(item: SoldItem): string {
  const price = item.amount / item.quantity;
  return Number.isInteger(price)
    ? `${quantityOf(item)} × ${formatUnitPrice(price)}`
    : `${quantityOf(item)} · TB ${formatUnitPrice(Math.round(price))}`;
}
