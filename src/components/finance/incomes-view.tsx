"use client";

import { Plus, Search } from "lucide-react";
import { useState } from "react";

import { deleteIncomes } from "@/app/(manager)/finance/actions";
import {
  DeleteDialog,
  SelectionBar,
  useRowSelection,
} from "@/components/finance/delete-records";
import { NativeSelect } from "@/components/finance/fields";
import {
  IncomeForm,
  type IncomeDefaults,
} from "@/components/finance/income-form";
import { ScanReceipt } from "@/components/finance/scan-receipt";
import { useScanQueue } from "@/components/finance/use-scan-queue";
import {
  Notice,
  RecordSheet,
  RowActions,
} from "@/components/finance/record-sheet";
import { DataTable } from "@/components/manager/data-table";
import { StatusBadge } from "@/components/manager/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { INCOME_STATUS } from "@/lib/domain";
import { cashDefaults } from "@/lib/finance/forms";
import { incomeFieldsFromScan } from "@/lib/finance/scan";
import type { FinanceCatalogs, IncomeRow } from "@/lib/finance/types";
import { formatDate, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

const matches = (row: IncomeRow, query: string) =>
  `${row.number} ${row.description}`
    .toLowerCase()
    .includes(query.trim().toLowerCase());

/** Income list with search, filters and create / edit / delete (FR-F03, FR-F06, FR-F12). */
export function IncomesView({
  rows,
  catalogs,
  canEdit,
  defaultDate,
}: {
  rows: IncomeRow[];
  catalogs: FinanceCatalogs;
  canEdit: boolean;
  /** Date for a new income: today, or the last day of a past month. */
  defaultDate: string;
}) {
  const [editing, setEditing] = useState<IncomeDefaults | null>(null);
  const queue = useScanQueue("income");
  const [deleting, setDeleting] = useState<IncomeRow[] | null>(null);
  const [notice, setNotice] = useState<string>();
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [showVoid, setShowVoid] = useState(false);

  const shown = rows.filter(
    (row) =>
      (showVoid || !row.void_reason) &&
      (!categoryId || row.category_id === categoryId) &&
      (!query || matches(row, query)),
  );
  const selection = useRowSelection(shown);
  const total = shown
    .filter((row) => !row.void_reason)
    .reduce((sum, row) => sum + row.amount, 0);
  const voidCount = rows.filter((row) => row.void_reason).length;

  function closeSheet() {
    queue.reset();
    setEditing(null);
  }

  /** After a save or skip: the next receipt of the batch, or close (FR-F10). */
  function advance(
    id: number | undefined,
    status: "saved" | "skipped",
    message?: string,
  ) {
    const { done, saved } = queue.finish(id, status);
    if (!done) return;
    setNotice(saved > 0 ? `Đã lưu ${saved} hóa đơn.` : message);
    closeSheet();
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            aria-hidden
            className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            aria-label="Tìm khoản thu"
            placeholder="Tìm theo số phiếu, diễn giải, số hóa đơn"
            className="pl-8"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <NativeSelect
          aria-label="Lọc theo nguồn thu"
          className="sm:w-48"
          value={categoryId}
          onChange={(event) => setCategoryId(event.target.value)}
          placeholder="Mọi nguồn thu"
          options={catalogs.incomeCategories.map((c) => ({
            value: c.id,
            label: c.name,
          }))}
        />
        {voidCount > 0 ? (
          <label className="flex items-center gap-2 text-sm whitespace-nowrap">
            <input
              type="checkbox"
              checked={showVoid}
              onChange={(event) => setShowVoid(event.target.checked)}
            />
            Hiện {voidCount} khoản đã hủy
          </label>
        ) : null}
        {canEdit ? (
          <Button
            onClick={() =>
              setEditing({
                income_date: defaultDate,
                ...cashDefaults(catalogs),
              })
            }
          >
            <Plus aria-hidden />
            Ghi khoản thu
          </Button>
        ) : null}
      </div>
      <Notice message={notice} />
      <SelectionBar
        rows={selection.selected}
        onClear={selection.clear}
        onDelete={() => setDeleting(selection.selected)}
      />

      <DataTable<IncomeRow>
        rows={shown}
        rowKey={(row) => row.id}
        empty="Không có khoản thu nào trong tháng này."
        footer={
          <div className="flex justify-between">
            <span className="text-muted-foreground">
              {shown.length} khoản thu
            </span>
            <span className="font-medium tabular-nums">
              Tổng {formatVND(total)}
            </span>
          </div>
        }
        columns={[
          ...(canEdit ? [selection.column] : []),
          {
            key: "date",
            header: "Ngày",
            cell: (row) => (
              <span className="whitespace-nowrap">
                <span className="block">{formatDate(row.income_date)}</span>
                <span className="font-mono text-xs text-muted-foreground">
                  {row.number}
                </span>
              </span>
            ),
          },
          { key: "category", header: "Nguồn thu", cell: (row) => row.category },
          {
            key: "description",
            header: "Diễn giải",
            cell: (row) => (
              <span className="flex flex-col gap-1">
                <span className={cn(row.void_reason && "line-through")}>
                  {row.description}
                </span>
                {row.void_reason ? (
                  <span className="text-xs text-muted-foreground">
                    Lý do hủy: {row.void_reason}
                  </span>
                ) : null}
              </span>
            ),
          },
          {
            key: "method",
            header: "Phương thức · Quỹ",
            cell: (row) => (
              <span>
                <span className="block">{row.payment_method}</span>
                <span className="text-xs text-muted-foreground">
                  {row.account}
                </span>
              </span>
            ),
          },
          {
            key: "amount",
            header: "Số tiền",
            align: "right",
            cell: (row) =>
              row.void_reason ? (
                <StatusBadge {...INCOME_STATUS.void} />
              ) : (
                <span className="font-medium">{formatVND(row.amount)}</span>
              ),
          },
          {
            key: "actions",
            header: "",
            align: "right",
            className: "w-10",
            cell: (row) =>
              canEdit ? (
                <RowActions
                  label={row.number}
                  actions={[
                    ...(row.void_reason
                      ? []
                      : [{ label: "Sửa", onSelect: () => setEditing(row) }]),
                    {
                      label: "Xóa",
                      destructive: true,
                      onSelect: () => setDeleting([row]),
                    },
                  ]}
                />
              ) : null,
          },
        ]}
      />

      <RecordSheet
        open={editing !== null}
        onOpenChange={(open) => {
          if (open) return;
          if (
            queue.left > 0 &&
            !window.confirm(
              `Còn ${queue.left} hóa đơn chưa lưu. Đóng và bỏ các hóa đơn này?`,
            )
          ) {
            return;
          }
          closeSheet();
        }}
        title={editing?.id ? "Sửa khoản thu" : "Ghi khoản thu"}
        description="Tiền phòng, nhà hàng, spa, tour, sự kiện..."
      >
        {editing && !editing.id ? (
          <ScanReceipt
            queue={queue}
            onSkip={() => advance(queue.shown?.id, "skipped")}
          />
        ) : null}
        {editing && !queue.waiting ? (
          <IncomeForm
            // Starts again from the scanned values of each receipt.
            key={queue.shown?.id ?? "new"}
            catalogs={catalogs}
            defaults={
              queue.shown?.result
                ? { ...editing, ...incomeFieldsFromScan(queue.shown.result) }
                : editing
            }
            onDone={(state) => advance(queue.shown?.id, "saved", state.message)}
          />
        ) : null}
      </RecordSheet>

      {deleting ? (
        <DeleteDialog
          rows={deleting}
          noun="khoản thu"
          action={deleteIncomes}
          onClose={() => setDeleting(null)}
          onDone={(state) => {
            setDeleting(null);
            setNotice(state.message);
          }}
        />
      ) : null}
    </div>
  );
}
