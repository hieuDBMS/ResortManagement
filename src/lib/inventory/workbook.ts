import type { Row, SheetOptions, FileContent } from "write-excel-file/node";

import { formatDate } from "@/lib/format";
import { reportTotals, type ReportLine } from "@/lib/inventory/report";
import {
  DOCUMENT_LABELS,
  reasonLabel,
  type StockDocument,
} from "@/lib/inventory/types";

/**
 * The Excel file of the stock report (FR-I09): opening stock, in, out and closing
 * stock per item, and every line of every document. Real numbers and dates, and
 * totals as values, like the finance report (ADR 0011).
 */

type Sheet = SheetOptions<FileContent> & {
  sheet: string;
  data: Row[];
  columns: Array<{ width: number }>;
};

const MONEY = '#,##0;[Red]-#,##0;"–"';
/** Excel would show 50 as "50." with the format for decimals. */
const quantityFormat = (value: number) =>
  Number.isInteger(value) ? MONEY : '#,##0.###;[Red]-#,##0.###;"–"';

const HEAD = {
  fontWeight: "bold",
  backgroundColor: "#1F2937",
  textColor: "#FFFFFF",
  align: "center",
  alignVertical: "center",
  wrap: true,
} as const;
const TOTAL = { fontWeight: "bold", backgroundColor: "#F3F4F6" } as const;
const GROUP = { fontWeight: "bold", backgroundColor: "#E8F0FB" } as const;

const money = (value: number, style = {}) => ({
  value,
  type: Number,
  format: MONEY,
  ...style,
});
const quantity = (value: number) => ({
  value,
  type: Number,
  format: quantityFormat(value),
});
const day = (value: string | null) =>
  value
    ? {
        value: new Date(`${value}T00:00:00Z`),
        type: Date,
        format: "dd/mm/yyyy",
      }
    : null;

export function stockSheets({
  title,
  warehouse,
  from,
  to,
  lines,
  documents,
}: {
  /** "Tháng 12/2026" */
  title: string;
  /** Name of the warehouse, or "Tất cả kho". */
  warehouse: string;
  from: string;
  to: string;
  lines: ReportLine[];
  documents: StockDocument[];
}): Sheet[] {
  const totals = reportTotals(lines);
  const categories = [...new Set(lines.map((line) => line.category))];

  const heading = (text: string): Row[] => [
    [{ value: text, fontWeight: "bold", fontSize: 14 }],
    [
      {
        value: `${title} (${formatDate(from)} – ${formatDate(to)}) · ${warehouse}`,
        textColor: "#6B7280",
      },
    ],
    [],
  ];

  const report: Row[] = [
    ...heading("Báo cáo nhập xuất tồn"),
    [
      { value: "Mã hàng", rowSpan: 2, ...HEAD },
      { value: "Mặt hàng", rowSpan: 2, ...HEAD },
      { value: "Đơn vị", rowSpan: 2, ...HEAD },
      { value: "Tồn đầu kỳ", columnSpan: 2, ...HEAD },
      null,
      { value: "Nhập trong kỳ", columnSpan: 2, ...HEAD },
      null,
      { value: "Xuất trong kỳ", columnSpan: 2, ...HEAD },
      null,
      { value: "Tồn cuối kỳ", columnSpan: 2, ...HEAD },
      null,
    ],
    [
      null,
      null,
      null,
      ...[0, 1, 2, 3].flatMap(() => [
        { value: "Số lượng", ...HEAD },
        { value: "Giá trị (₫)", ...HEAD },
      ]),
    ],
    ...categories.flatMap((category): Row[] => {
      const own = lines.filter((line) => line.category === category);
      const sum = reportTotals(own);
      const blank = { value: "", ...GROUP };
      return [
        [
          blank,
          { value: category, ...GROUP },
          blank,
          blank,
          money(sum.opening, GROUP),
          blank,
          money(sum.received, GROUP),
          blank,
          money(sum.issued, GROUP),
          blank,
          money(sum.closing, GROUP),
        ],
        ...own.map((line): Row => [
          { value: line.sku },
          { value: line.name },
          { value: line.unit },
          quantity(line.opening_quantity),
          money(line.opening_value),
          quantity(line.in_quantity),
          money(line.in_value),
          quantity(line.out_quantity),
          money(line.out_value),
          quantity(line.closing_quantity),
          money(line.closing_value),
        ]),
      ];
    }),
    [
      { value: "", ...TOTAL },
      { value: "Tổng cộng", ...TOTAL },
      { value: "", ...TOTAL },
      { value: "", ...TOTAL },
      money(totals.opening, TOTAL),
      { value: "", ...TOTAL },
      money(totals.received, TOTAL),
      { value: "", ...TOTAL },
      money(totals.issued, TOTAL),
      { value: "", ...TOTAL },
      money(totals.closing, TOTAL),
    ],
  ];

  const detail: Row[] = [
    ...heading("Chi tiết phiếu kho"),
    [
      "Ngày",
      "Số phiếu",
      "Loại",
      "Lý do",
      "Kho",
      "Kho nhận",
      "Nhà cung cấp / Bộ phận",
      "Mã hàng",
      "Mặt hàng",
      "Số lượng",
      "Đơn vị",
      "SL đơn vị gốc",
      "Giá trị (₫)",
      "Hạn sử dụng",
      "Số lô",
      "Ghi chú",
    ].map((value) => ({ value, ...HEAD })),
    ...documents
      // Cancelled documents are in no total, so they are not listed either.
      .filter((doc) => !doc.void_reason)
      .sort(
        (a, b) =>
          a.doc_date.localeCompare(b.doc_date) ||
          a.number.localeCompare(b.number),
      )
      .flatMap((doc) =>
        doc.lines.map((line): Row => [
          day(doc.doc_date),
          { value: doc.number },
          { value: DOCUMENT_LABELS[doc.type].short },
          { value: reasonLabel(doc.type, doc.reason) },
          { value: doc.warehouse },
          { value: doc.to_warehouse ?? "" },
          { value: doc.supplier ?? doc.department ?? "" },
          { value: line.sku },
          { value: line.item },
          quantity(line.quantity),
          { value: line.unit },
          quantity(line.base_quantity),
          money(line.value),
          day(line.expiry_date),
          { value: line.lot_no ?? "" },
          { value: doc.note ?? "" },
        ]),
      ),
  ];

  return [
    {
      sheet: "Nhập xuất tồn",
      data: report,
      columns: [11, 34, 10, 12, 16, 12, 16, 12, 16, 12, 16].map((width) => ({
        width,
      })),
      stickyRowsCount: 5,
      orientation: "landscape",
    },
    {
      sheet: "Chi tiết phiếu",
      data: detail,
      columns: [
        12, 15, 10, 16, 18, 18, 24, 11, 32, 11, 10, 14, 15, 13, 12, 30,
      ].map((width) => ({ width })),
      stickyRowsCount: 4,
      orientation: "landscape",
    },
  ];
}
