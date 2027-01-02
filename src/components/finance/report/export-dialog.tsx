"use client";

import { Check, Download, Loader2, Printer } from "lucide-react";
import { useState } from "react";

import { useBook } from "@/components/finance/book";
import { KindTabs } from "@/components/finance/report/kind-tabs";
import { PeriodGrid } from "@/components/finance/report/period-grid";
import { NavLink } from "@/components/manager/nav-link";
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
import { BOOKS, paperPath, type FinanceBook } from "@/lib/finance/books";
import { downloadReport } from "@/lib/finance/export-client";
import {
  isSheetPeriod,
  rangeAt,
  reportQuery,
  type CompareMode,
  type ReportRange,
} from "@/lib/finance/range";

/** Pay is for managers and the director (FR-H10): whoever else downloads the file is told. */
const targetLine = (book: FinanceBook) =>
  BOOKS[book].target
    ? ["Mục tiêu doanh thu theo lương phải trả (chỉ quản lý và sếp)"]
    : [];

/** What the file of a day or a week holds, in the order of the paper report (FR-D12). */
const sheetContents = (book: FinanceBook, unit: "ngày" | "tuần") => [
  ...(BOOKS[book].funds
    ? [
        `Quỹ: số dư đầu ${unit}, thu, chi, số dư cuối ${unit}`,
        "Chi tiết thu và chi, chia cột theo quỹ, có đường dẫn xem hóa đơn",
      ]
    : [
        `Tổng thu, tổng chi, lãi lỗ trong ${unit}`,
        "Chi tiết thu và chi, ai trả, có đường dẫn xem hóa đơn",
      ]),
  ...targetLine(book),
  ...(!BOOKS[book].stock
    ? []
    : unit === "ngày"
      ? ["Hàng trong kho: đầu ngày, nhập, xuất, còn cuối ngày"]
      : ["Hàng trong kho: đầu tuần, nhập, xuất, còn lại cuối mỗi ngày"]),
  unit === "ngày"
    ? "Từng món đã bán, đã mua và khoản chưa chi"
    : "Từng ngày trong tuần có biểu đồ, món đã bán, đã mua, phân tích thu chi",
];

const contents = (book: FinanceBook) => [
  "Tổng quan, biểu đồ và so sánh với kỳ trước",
  ...targetLine(book),
  "Thu chi theo tháng và theo từng ngày",
  BOOKS[book].departments
    ? "Nguồn thu, hạng mục, bộ phận, phương thức, quỹ"
    : "Nguồn thu, hạng mục, phương thức, ai trả",
  "Từng khoản thu, khoản chi và giá từng món đã mua",
];

type Props = {
  /** The period on screen: what the dialog starts with. */
  shown: ReportRange;
  compare: CompareMode;
  today: string;
};

/**
 * Picks a day, week, month, quarter or year and downloads its Excel file (FR-D08), or
 * opens the sheet for paper of a day or a week (FR-D12).
 */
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
        <ExportForm
          {...props}
          onPrint={() => {
            setOpen(false);
            // Once the dialog is gone, or it would be on the paper.
            setTimeout(() => window.print(), 100);
          }}
          onLeave={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function ExportForm({
  shown,
  compare,
  today,
  onPrint,
  onLeave,
}: Props & {
  /** Prints the period on screen. */
  onPrint: () => void;
  onLeave: () => void;
}) {
  const book = useBook();
  const [range, setRange] = useState(shown);
  const [state, setState] = useState<"idle" | "working" | "done">("idle");
  const [error, setError] = useState<string>();
  const working = state === "working";
  const slow = useSlow(working, 5000);

  const pick = (next: ReportRange) => {
    setRange(next);
    setState("idle");
    setError(undefined);
  };

  async function download() {
    setState("working");
    setError(undefined);
    const problem = await downloadReport(
      book,
      reportQuery(range.query, compare),
    );
    setError(problem);
    setState(problem ? "idle" : "done");
  }

  return (
    <div className="min-w-0 space-y-4">
      <KindTabs
        label="Loại kỳ xuất"
        value={range.kind}
        custom={shown.kind === "custom" ? "Đang xem" : undefined}
        disabled={working}
        onValueChange={(kind) =>
          pick(
            kind === shown.kind
              ? shown
              : rangeAt(
                  kind,
                  // From a running year to this month, not to December.
                  range.to > today && range.from <= today ? today : range.to,
                ),
          )
        }
      />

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
          {(isSheetPeriod(range)
            ? sheetContents(book, range.kind === "day" ? "ngày" : "tuần")
            : [
                ...contents(book),
                ...(range.kind === "month"
                  ? []
                  : ["Mỗi tháng một trang chi tiết riêng"]),
              ]
          ).map((line) => (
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
      {isSheetPeriod(range) ? (
        <Button asChild variant="outline" className="w-full">
          <NavLink
            href={`${paperPath(book)}?${reportQuery(range.query, compare)}`}
            onClick={onLeave}
          >
            <Printer aria-hidden />
            Xem bản in, lưu PDF
          </NavLink>
        </Button>
      ) : (
        // Beside "Excel" on a wide screen.
        <Button
          variant="outline"
          className="w-full sm:hidden"
          onClick={onPrint}
        >
          <Printer aria-hidden />
          In hoặc lưu PDF kỳ đang xem
        </Button>
      )}
    </div>
  );
}
