"use client";

import { useDeferredValue, useState } from "react";

import { DataTable, type Column } from "@/components/manager/data-table";
import { SearchInput } from "@/components/manager/search-input";
import { useRowLimit } from "@/components/manager/use-row-limit";
import { formatVND } from "@/lib/format";
import type { ReportLine } from "@/lib/inventory/report";
import { formatStock } from "@/lib/inventory/stock";
import { matchesSearch } from "@/lib/search";

/** Quantity over value, the way a stock report is read. */
function Figure({ quantity, value }: { quantity: number; value: number }) {
  return (
    <span className="inline-block unstacked:block">
      <span className="unstacked:block">
        {quantity === 0 ? "–" : formatStock(quantity)}
      </span>
      {value !== 0 ? (
        <span className="text-xs font-normal text-muted-foreground stacked:before:whitespace-pre stacked:before:content-['_·_'] unstacked:block">
          {formatVND(value)}
        </span>
      ) : null}
    </span>
  );
}

const figure = (
  header: string,
  key: "opening" | "in" | "out" | "closing",
): Column<ReportLine> => ({
  key,
  header,
  align: "right",
  // Each on its own line, so the four read like a sum.
  className: "stacked:basis-full",
  cell: (row) => (
    <Figure quantity={row[`${key}_quantity`]} value={row[`${key}_value`]} />
  ),
});

/** Opening stock, in, out and closing stock of every item (FR-I09). */
export function ReportTable({ lines }: { lines: ReportLine[] }) {
  const [query, setQuery] = useState("");
  const search = useDeferredValue(query);
  const shown = lines.filter(
    (line) =>
      !search ||
      matchesSearch(`${line.name} ${line.sku} ${line.category}`, search),
  );
  const { visible, more } = useRowLimit(shown);
  return (
    <div className="space-y-3">
      <div className="print:hidden">
        <SearchInput
          label="Tìm trong báo cáo"
          placeholder="Tìm tên, mã hàng, nhóm hàng"
          value={query}
          onValueChange={setQuery}
        />
      </div>
      <DataTable<ReportLine>
        rows={visible}
        rowKey={(row) => row.item_id}
        empty={
          lines.length === 0
            ? "Chưa có tồn kho hay nhập xuất nào trong kỳ này."
            : "Không có mặt hàng nào phù hợp."
        }
        footer={
          <span className="text-muted-foreground">{shown.length} mặt hàng</span>
        }
        columns={[
          {
            key: "item",
            header: "Mặt hàng",
            phone: "title",
            cell: (row) => (
              <span className="block">
                <span className="block font-medium">{row.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {row.sku} · {row.category}
                </span>
              </span>
            ),
          },
          {
            key: "unit",
            header: "Đơn vị",
            phone: "value",
            cell: (row) => row.unit,
          },
          figure("Tồn đầu", "opening"),
          figure("Nhập", "in"),
          figure("Xuất", "out"),
          figure("Tồn cuối", "closing"),
        ]}
      />
      {more}
    </div>
  );
}
