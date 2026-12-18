"use client";

import { ChevronDown, Plus, Search } from "lucide-react";
import { useState } from "react";

import { deleteExpenses } from "@/app/(manager)/finance/actions";
import {
  DeleteDialog,
  SelectionBar,
  useRowSelection,
} from "@/components/finance/delete-records";
import {
  ExpenseForm,
  type ExpenseDefaults,
} from "@/components/finance/expense-form";
import { ExpenseItemsTable } from "@/components/finance/expense-items";
import { ScanReceipt } from "@/components/finance/scan-receipt";
import { useScanQueue } from "@/components/finance/use-scan-queue";
import {
  Notice,
  RecordSheet,
  RowActions,
  type RowAction,
} from "@/components/finance/record-sheet";
import { DataTable } from "@/components/manager/data-table";
import { StatusBadge } from "@/components/manager/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EXPENSE_STATUS, type ExpenseStatus } from "@/lib/domain";
import { cashDefaults } from "@/lib/finance/forms";
import { expenseFieldsFromScan } from "@/lib/finance/scan";
import type { ExpenseRow, FinanceCatalogs } from "@/lib/finance/types";
import { formatDate, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

const FILTERS: Array<"all" | ExpenseStatus> = [
  "all",
  "draft",
  "paid",
  "pending_approval",
  "approved",
  "rejected",
  "void",
];

/** Other statuses only exist on older records. */
const IN_USE: Array<"all" | ExpenseStatus> = ["all", "draft", "paid"];

const matches = (row: ExpenseRow, query: string) =>
  `${row.number} ${row.description} ${row.supplier_name ?? ""} ${row.category} ${row.department} ${row.items.map((item) => item.name).join(" ")}`
    .toLowerCase()
    .includes(query.trim().toLowerCase());

/** Expense list with status tabs and create / edit / delete (FR-E02, FR-E05, FR-F12). */
export function ExpensesView({
  rows,
  catalogs,
  canEdit,
  defaultDate,
}: {
  rows: ExpenseRow[];
  catalogs: FinanceCatalogs;
  canEdit: boolean;
  defaultDate: string;
}) {
  const [editing, setEditing] = useState<ExpenseDefaults | null>(null);
  const queue = useScanQueue("expense");
  const [deleting, setDeleting] = useState<ExpenseRow[] | null>(null);
  const [notice, setNotice] = useState<string>();
  const [filter, setFilter] = useState<"all" | ExpenseStatus>("all");
  const [query, setQuery] = useState("");
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(new Set());

  const count = (status: "all" | ExpenseStatus) =>
    status === "all"
      ? rows.filter((r) => r.status !== "void").length
      : rows.filter((r) => r.status === status).length;
  const shown = rows.filter(
    (row) =>
      (filter === "all" ? row.status !== "void" : row.status === filter) &&
      (!query || matches(row, query)),
  );
  const selection = useRowSelection(shown);
  const paidTotal = shown
    .filter((row) => row.status === "paid")
    .reduce((sum, row) => sum + row.amount, 0);

  function toggleItems(id: string) {
    setOpenIds((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  function actionsFor(row: ExpenseRow): RowAction[] {
    if (!canEdit) return [];
    const actions: RowAction[] = [];
    if (row.status !== "void") {
      actions.push({ label: "Sửa", onSelect: () => setEditing(row) });
    }
    actions.push({
      label: "Xóa",
      destructive: true,
      onSelect: () => setDeleting([row]),
    });
    return actions;
  }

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
            aria-label="Tìm khoản chi"
            placeholder="Tìm theo số phiếu, nội dung, tên món, nhà cung cấp, hạng mục"
            className="pl-8"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        {canEdit ? (
          <Button
            onClick={() =>
              setEditing({
                expense_date: defaultDate,
                status: "paid",
                ...cashDefaults(catalogs),
              })
            }
          >
            <Plus aria-hidden />
            Tạo khoản chi
          </Button>
        ) : null}
      </div>

      <Tabs
        value={filter}
        onValueChange={(value) => setFilter(value as typeof filter)}
      >
        <TabsList className="h-auto flex-wrap">
          {FILTERS.filter(
            (status) =>
              IN_USE.includes(status) || filter === status || count(status) > 0,
          ).map((status) => (
            <TabsTrigger key={status} value={status}>
              {status === "all" ? "Tất cả" : EXPENSE_STATUS[status].label} (
              {count(status)})
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <Notice message={notice} />
      <SelectionBar
        rows={selection.selected}
        onClear={selection.clear}
        onDelete={() => setDeleting(selection.selected)}
      />

      <DataTable<ExpenseRow>
        rows={shown}
        rowKey={(row) => row.id}
        detail={(row) =>
          openIds.has(row.id) && row.items.length > 0 ? (
            <div className="max-w-2xl py-1 pr-2 sm:pl-8">
              <ExpenseItemsTable items={row.items} />
            </div>
          ) : null
        }
        empty="Không có khoản chi nào."
        footer={
          <div className="flex justify-between">
            <span className="text-muted-foreground">{shown.length} khoản</span>
            <span className="font-medium tabular-nums">
              Đã chi {formatVND(paidTotal)}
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
                <span className="block">{formatDate(row.expense_date)}</span>
                <span className="font-mono text-xs text-muted-foreground">
                  {row.number}
                </span>
              </span>
            ),
          },
          {
            key: "description",
            header: "Nội dung",
            cell: (row) => (
              <span className="flex flex-col">
                <span
                  className={cn(
                    "font-medium",
                    row.status === "void" && "line-through",
                  )}
                >
                  {row.description}
                </span>
                <span className="text-xs text-muted-foreground">
                  {[row.supplier_name, row.created_by_name]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                {row.items.length > 0 ? (
                  <button
                    type="button"
                    aria-expanded={openIds.has(row.id)}
                    aria-label={`Giá ${row.items.length} món của ${row.number}`}
                    onClick={() => toggleItems(row.id)}
                    className="flex max-w-80 items-center gap-1 rounded-sm py-0.5 text-left text-xs text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <ChevronDown
                      aria-hidden
                      className={cn(
                        "size-3.5 shrink-0 transition-transform",
                        openIds.has(row.id) && "rotate-180",
                      )}
                    />
                    <span className="shrink-0 font-medium">
                      {row.items.length} món:
                    </span>
                    <span className="truncate">
                      {row.items.map((item) => item.name).join(", ")}
                    </span>
                  </button>
                ) : null}
                {row.void_reason ? (
                  <span className="text-xs text-muted-foreground">
                    Lý do: {row.void_reason}
                  </span>
                ) : null}
              </span>
            ),
          },
          {
            key: "category",
            header: "Hạng mục · Bộ phận",
            cell: (row) => (
              <span>
                <span className="block">{row.category}</span>
                <span className="text-xs text-muted-foreground">
                  {row.department}
                </span>
              </span>
            ),
          },
          {
            key: "account",
            header: "Chi từ quỹ",
            cell: (row) => row.account ?? "—",
          },
          {
            key: "amount",
            header: "Số tiền",
            align: "right",
            cell: (row) => (
              <span className="font-medium">{formatVND(row.amount)}</span>
            ),
          },
          {
            key: "status",
            header: "Trạng thái",
            cell: (row) => <StatusBadge {...EXPENSE_STATUS[row.status]} />,
          },
          {
            key: "actions",
            header: "",
            align: "right",
            className: "w-10",
            cell: (row) => (
              <RowActions label={row.number} actions={actionsFor(row)} />
            ),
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
        wide
        title={editing?.id ? "Sửa khoản chi" : "Tạo khoản chi"}
      >
        {editing && !editing.id ? (
          <ScanReceipt
            queue={queue}
            onSkip={() => advance(queue.shown?.id, "skipped")}
          />
        ) : null}
        {editing && !queue.waiting ? (
          <ExpenseForm
            // Starts again from the scanned values of each receipt.
            key={queue.shown?.id ?? "new"}
            catalogs={catalogs}
            defaults={
              queue.shown?.result
                ? { ...editing, ...expenseFieldsFromScan(queue.shown.result) }
                : editing
            }
            onDone={(state) => advance(queue.shown?.id, "saved", state.message)}
          />
        ) : null}
      </RecordSheet>

      {deleting ? (
        <DeleteDialog
          rows={deleting}
          noun="khoản chi"
          action={deleteExpenses}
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
