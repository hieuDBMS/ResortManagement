"use client";

import { Check, Download, Loader2, Printer } from "lucide-react";
import { useState } from "react";

import { PeriodGrid } from "@/components/finance/report/period-grid";
import { useSlow } from "@/components/manager/use-slow";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { downloadReport } from "@/lib/finance/export-client";
import {
  rangeAt,
  reportQuery,
  type CompareMode,
  type RangeKind,
  type ReportRange,
} from "@/lib/finance/range";

const KINDS: Array<{ kind: RangeKind; name: string }> = [
  { kind: "month", name: "Tháng" },
  { kind: "quarter", name: "Quý" },
  { kind: "year", name: "Năm" },
];

const CONTENTS = [
  "Tổng quan, biểu đồ và so sánh với kỳ trước",
  "Thu chi theo tháng và theo từng ngày",
  "Nguồn thu, hạng mục, bộ phận, phương thức, quỹ",
  "Từng khoản thu, khoản chi và giá từng món đã mua",
];

type Props = {
  /** The period on screen: what the dialog starts with. */
  shown: ReportRange;
  compare: CompareMode;
  today: string;
};

/** Picks a month, quarter or year and downloads its Excel file (FR-D08). */
export function ExportDialog(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="tiny:w-11 tiny:px-0">
          <Download aria-hidden />
          <span className="tiny:sr-only">
            <span className="max-sm:sr-only">Xuất </span>Excel
          </span>
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Xuất báo cáo Excel</DialogTitle>
          <DialogDescription>Chọn kỳ cần xuất.</DialogDescription>
        </DialogHeader>
        {/* Mounted on opening: starts again from the period on screen. */}
        <ExportForm {...props} />
        {/* Beside "Excel" on a wide screen. */}
        <Button
          variant="outline"
          className="sm:hidden"
          onClick={() => {
            setOpen(false);
            // Once the dialog is gone, or it would be on the paper.
            setTimeout(() => window.print(), 100);
          }}
        >
          <Printer aria-hidden />
          In hoặc lưu PDF kỳ đang xem
        </Button>
      </DialogContent>
    </Dialog>
  );
}

function ExportForm({ shown, compare, today }: Props) {
  const [range, setRange] = useState(shown);
  const [state, setState] = useState<"idle" | "working" | "done">("idle");
  const [error, setError] = useState<string>();
  const working = state === "working";
  const slow = useSlow(working, 5000);
  const kinds =
    shown.kind === "custom"
      ? [...KINDS, { kind: "custom" as const, name: "Đang xem" }]
      : KINDS;

  const pick = (next: ReportRange) => {
    setRange(next);
    setState("idle");
    setError(undefined);
  };

  async function download() {
    setState("working");
    setError(undefined);
    const problem = await downloadReport(reportQuery(range.query, compare));
    setError(problem);
    setState(problem ? "idle" : "done");
  }

  return (
    <div className="min-w-0 space-y-4">
      <Tabs
        value={range.kind}
        onValueChange={(kind) =>
          pick(
            kind === shown.kind
              ? shown
              : rangeAt(
                  kind as RangeKind,
                  // From a running year to this month, not to December.
                  range.to > today && range.from <= today ? today : range.to,
                ),
          )
        }
      >
        <TabsList className="w-full" aria-label="Loại kỳ xuất">
          {kinds.map(({ kind, name }) => (
            <TabsTrigger key={kind} value={kind} disabled={working}>
              {name}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {range.kind === "custom" ? (
        <p className="text-sm">{range.label}</p>
      ) : (
        <fieldset disabled={working}>
          <legend className="sr-only">Kỳ xuất</legend>
          <PeriodGrid
            key={range.kind}
            kind={range.kind}
            value={range}
            today={today}
            onPick={pick}
          />
        </fieldset>
      )}

      <div className="rounded-lg bg-muted/60 p-3 text-xs">
        <p className="mb-1.5 font-medium">Trong tệp có:</p>
        <ul className="space-y-1 text-muted-foreground">
          {[
            ...CONTENTS,
            ...(range.kind === "month"
              ? []
              : ["Mỗi tháng một trang chi tiết riêng"]),
          ].map((line) => (
            <li key={line} className="flex gap-2">
              <Check aria-hidden className="mt-0.5 size-3 shrink-0" />
              {line}
            </li>
          ))}
        </ul>
      </div>

      <div aria-live="polite" className="text-sm empty:hidden">
        {error ? (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        ) : state === "done" ? (
          <p>Đã tải báo cáo {range.label}. Mở trong mục Tải xuống của máy.</p>
        ) : slow ? (
          <p className="text-muted-foreground">
            Mạng chậm, vẫn đang tạo tệp...
          </p>
        ) : null}
      </div>

      <Button className="w-full" disabled={working} onClick={download}>
        {working ? (
          <Loader2 aria-hidden className="animate-spin" />
        ) : (
          <Download aria-hidden />
        )}
        {working
          ? "Đang tạo tệp..."
          : error
            ? "Thử lại"
            : `Tải Excel ${range.label}`}
      </Button>
    </div>
  );
}
