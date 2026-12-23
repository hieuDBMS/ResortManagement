"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";

import { Delta } from "@/components/finance/report/delta";
import { EntryLines } from "@/components/finance/report/entry-lines";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { BreakdownRow } from "@/lib/finance/report";
import { formatPercent, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

const SHOWN = 6;

/**
 * Where money came from or went, largest first, in one or more views. A row
 * opens to show the entries behind it.
 */
export function BreakdownCard({
  title,
  description = "Bấm vào một dòng để xem từng khoản.",
  color,
  upIsGood = true,
  empty = "Chưa có số liệu trong kỳ này.",
  views,
}: {
  title: string;
  description?: string;
  color: string;
  upIsGood?: boolean;
  empty?: string;
  views: Array<{ name: string; rows: BreakdownRow[] }>;
}) {
  return (
    <Card>
      <Tabs defaultValue={views[0].name} className="gap-4">
        <CardHeader className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1.5">
            <CardTitle>{title}</CardTitle>
            <CardDescription className="print:hidden">
              {description}
            </CardDescription>
          </div>
          {views.length > 1 ? (
            <TabsList className="print:hidden">
              {views.map((view) => (
                <TabsTrigger key={view.name} value={view.name}>
                  {view.name}
                </TabsTrigger>
              ))}
            </TabsList>
          ) : null}
        </CardHeader>
        {views.map((view) => (
          <TabsContent key={view.name} value={view.name}>
            <CardContent className="px-2 sm:px-4">
              <Rows
                rows={view.rows}
                color={color}
                upIsGood={upIsGood}
                empty={empty}
              />
            </CardContent>
          </TabsContent>
        ))}
      </Tabs>
    </Card>
  );
}

function Rows({
  rows,
  color,
  upIsGood,
  empty,
}: {
  rows: BreakdownRow[];
  color: string;
  upIsGood: boolean;
  empty: string;
}) {
  const [all, setAll] = useState(false);
  if (rows.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">{empty}</p>
    );
  }
  const largest = Math.max(...rows.map((row) => row.value), 1);
  return (
    <>
      <ul className="space-y-1">
        {rows.slice(0, all ? undefined : SHOWN).map((row) => (
          <Row
            key={row.label}
            row={row}
            width={(row.value / largest) * 100}
            color={color}
            upIsGood={upIsGood}
          />
        ))}
      </ul>
      {rows.length > SHOWN ? (
        <Button
          variant="ghost"
          size="sm"
          className="mt-2 print:hidden"
          onClick={() => setAll(!all)}
        >
          {all ? "Thu gọn" : `Xem thêm ${rows.length - SHOWN} mục`}
        </Button>
      ) : null}
    </>
  );
}

function Row({
  row,
  width,
  color,
  upIsGood,
}: {
  row: BreakdownRow;
  width: number;
  color: string;
  upIsGood: boolean;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const hidden = row.count - row.top.length;
  return (
    <li>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        disabled={row.count === 0}
        onClick={() => setOpen(!open)}
        className="w-full rounded-md px-2 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring enabled:hover:bg-muted/60"
      >
        <span className="flex items-center justify-between gap-3 text-sm">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate font-medium">{row.label}</span>
            <ChevronDown
              aria-hidden
              className={cn(
                "size-3.5 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none print:hidden",
                open && "rotate-180",
                row.count === 0 && "invisible",
              )}
            />
          </span>
          <span className="shrink-0 font-medium tabular-nums">
            {formatVND(row.value)}
          </span>
        </span>
        <span className="mt-1.5 flex items-center gap-3">
          <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
            <span
              className="block h-full rounded-full"
              style={{ width: `${width}%`, background: color }}
            />
          </span>
          <span className="w-11 text-right text-xs text-muted-foreground tabular-nums">
            {formatPercent(row.share)}
          </span>
          {row.change ? (
            <span className="flex w-18 justify-end">
              <Delta
                current={row.change.current}
                previous={row.change.previous}
                upIsGood={upIsGood}
              />
            </span>
          ) : null}
        </span>
      </button>
      {open ? (
        <div id={id} className="mx-2 mb-2 border-l-2 pl-3 print:hidden">
          <EntryLines entries={row.top} />
          {hidden > 0 ? (
            <p className="py-2 text-xs text-muted-foreground">
              Và {hidden} khoản nhỏ hơn. Xuất Excel để xem đủ.
            </p>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
