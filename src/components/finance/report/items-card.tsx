"use client";

import { useState, type ReactNode } from "react";

import { Delta } from "@/components/finance/report/delta";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ItemTotal, PriceChange } from "@/lib/finance/analysis";
import { formatQuantity } from "@/lib/finance/items";
import { formatUnitPrice, formatVND } from "@/lib/format";

const SHOWN = 6;

const perUnit = (price: number, unit: string) =>
  `${formatUnitPrice(Math.round(price))}${unit ? `/${unit}` : ""}`;

/** What was bought (FR-D10): the items that cost most, and those whose price moved. */
export function ItemsCard({
  items,
  changes,
  compared,
}: {
  items: ItemTotal[];
  /** Null without a period to compare with. */
  changes: PriceChange[] | null;
  /** Name of the period compared with. */
  compared: string | null;
}) {
  const largest = Math.max(1, ...items.map((item) => item.amount));
  return (
    <Card>
      <Tabs defaultValue="most" className="gap-4">
        <CardHeader className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1.5">
            <CardTitle>Món đã mua</CardTitle>
            <CardDescription>
              Tính từ các khoản chi có ghi từng món.
            </CardDescription>
          </div>
          <TabsList className="print:hidden">
            <TabsTrigger value="most">Tốn nhiều</TabsTrigger>
            <TabsTrigger value="price">Đổi giá</TabsTrigger>
          </TabsList>
        </CardHeader>
        <TabsContent value="most">
          <CardContent>
            <MoreLines
              empty="Chưa có khoản chi nào ghi từng món."
              lines={items.map((item) => (
                <li key={`${item.name}\n${item.unit}`} className="py-2.5">
                  <p className="flex items-baseline justify-between gap-3 text-sm font-medium">
                    <span className="min-w-0 break-words">{item.name}</span>
                    <span className="shrink-0 tabular-nums">
                      {formatVND(item.amount)}
                    </span>
                  </p>
                  <p className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
                    <span
                      aria-hidden
                      className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"
                    >
                      <span
                        className="block h-full rounded-full bg-chart-2"
                        style={{ width: `${(item.amount / largest) * 100}%` }}
                      />
                    </span>
                    {/* One width for all, or the bars could not be compared. */}
                    <span className="w-28 shrink-0 text-right tabular-nums">
                      {formatQuantity({
                        ...item,
                        quantity: Math.round(item.quantity * 100) / 100,
                      })}{" "}
                      · {item.count} lần
                    </span>
                  </p>
                </li>
              ))}
            />
          </CardContent>
        </TabsContent>
        <TabsContent value="price">
          <CardContent>
            <MoreLines
              empty={
                changes === null
                  ? "Chọn một kỳ so sánh để thấy món nào đổi giá."
                  : `Không món nào đổi giá từ 5% so với ${compared}.`
              }
              lines={(changes ?? []).map((item) => (
                <li
                  key={`${item.name}\n${item.unit}`}
                  className="flex items-start justify-between gap-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium break-words">
                      {item.name}
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {formatUnitPrice(Math.round(item.before))} →{" "}
                      {perUnit(item.now, item.unit)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <Delta
                      current={item.now}
                      previous={item.before}
                      upIsGood={false}
                    />
                    <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                      {item.extra > 0 ? "tốn thêm " : "bớt "}
                      {formatVND(Math.abs(item.extra))}
                    </p>
                  </div>
                </li>
              ))}
            />
          </CardContent>
        </TabsContent>
      </Tabs>
    </Card>
  );
}

/** The first lines of a list, and a button for the rest. */
export function MoreLines({
  lines,
  empty,
}: {
  lines: ReactNode[];
  empty: string;
}) {
  const [all, setAll] = useState(false);
  if (lines.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-balance text-muted-foreground">
        {empty}
      </p>
    );
  }
  return (
    <>
      <ul className="-my-1 divide-y divide-border/70">
        {all ? lines : lines.slice(0, SHOWN)}
      </ul>
      {lines.length > SHOWN ? (
        <Button
          variant="ghost"
          size="sm"
          className="mt-2 -ml-2.5 print:hidden"
          onClick={() => setAll(!all)}
        >
          {all ? "Thu gọn" : `Xem thêm ${lines.length - SHOWN} món`}
        </Button>
      ) : null}
    </>
  );
}
