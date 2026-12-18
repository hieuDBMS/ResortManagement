import { describe, expect, it } from "vitest";

import { monthPeriod } from "@/lib/finance/period";
import { monthMatrix } from "@/lib/finance/report";
import type { FinanceEntry } from "@/lib/finance/types";
import { reportSheets } from "@/lib/finance/workbook";

const entry: FinanceEntry = {
  id: "1",
  kind: "expense",
  number: "PC-2612-0001",
  entry_date: "2026-12-05",
  amount: 1_250_000,
  category: "Thực phẩm",
  department: null,
  payment_method: "Tiền mặt",
  account_id: "a",
  account: "Két chính",
  description: "=1+1",
};

describe("reportSheets", () => {
  const [table, detail] = reportSheets(
    "Tháng 12/2026",
    monthMatrix([entry], [monthPeriod("2026-12")]),
    [entry],
  );

  it("writes amounts as numbers and dates as dates", () => {
    const row = detail.data[1];
    expect(row[0]).toMatchObject({
      type: Date,
      value: new Date("2026-12-05T00:00:00Z"),
    });
    expect(row.at(-1)).toMatchObject({ type: Number, value: 1_250_000 });
  });

  it("keeps a description that looks like a formula as text", () => {
    expect(detail.data[1][7]).toEqual({ type: String, value: "=1+1" });
  });

  it("has the totals of the table", () => {
    expect(table.data.at(-1)).toMatchObject([
      { value: "Chênh lệch thu − chi" },
      { value: -1_250_000 },
      { value: -1_250_000 },
    ]);
  });
});
