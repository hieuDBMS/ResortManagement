import type { Row } from "write-excel-file/node";

import { IMPORT_COLUMNS } from "@/lib/inventory/import";

/** The Excel file to fill in for FR-I14: the table, and what each column takes. */

const HEAD = {
  fontWeight: "bold",
  backgroundColor: "#1F2937",
  textColor: "#FFFFFF",
  align: "center",
  alignVertical: "center",
  wrap: true,
} as const;

export function templateSheets(categories: string[]) {
  const columns = Object.values(IMPORT_COLUMNS);
  const table: Row[] = [
    columns.map(({ title }) => ({ value: title, ...HEAD })),
  ];
  const guide: Row[] = [
    ["Cột", "Cách điền"].map((value) => ({ value, ...HEAD })),
    ...columns.map(({ title, hint }): Row => [
      { value: title, fontWeight: "bold" },
      { value: hint, wrap: true },
    ]),
    [],
    [{ value: "Nhóm hàng đang có", ...HEAD }],
    ...categories.map((value): Row => [{ value }]),
  ];
  return [
    {
      sheet: "Mặt hàng",
      data: table,
      columns: columns.map(({ width }) => ({ width: Number(width) })),
      stickyRowsCount: 1,
      orientation: "landscape" as const,
    },
    {
      sheet: "Hướng dẫn",
      data: guide,
      columns: [{ width: 24 }, { width: 70 }],
    },
  ];
}
