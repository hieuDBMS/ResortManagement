"use client";

import { Plus, Search } from "lucide-react";
import { useState, useTransition } from "react";

import {
  approveExpense,
  rejectExpense,
  voidExpense,
} from "@/app/(manager)/finance/actions";
import {
  ExpenseForm,
  type ExpenseDefaults,
} from "@/components/finance/expense-form";
import { ReasonDialog } from "@/components/finance/reason-dialog";
import { ScanReceipt } from "@/components/finance/scan-receipt";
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
import { expenseFieldsFromScan } from "@/lib/finance/scan";
import type { ExpenseRow, FinanceCatalogs } from "@/lib/finance/types";
import { formatDate, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

const FILTERS: Array<"all" | ExpenseStatus> = [
  "all",
  "pending_approval",
  "approved",
  "paid",
  "draft",
  "rejected",
  "void",
];

const matches = (row: ExpenseRow, query: string) =>
  `${row.number} ${row.description} ${row.supplier_name ?? ""} ${row.category} ${row.department}`
    .toLowerCase()
    .includes(query.trim().toLowerCase());

type Dialog = { kind: "void" | "reject"; row: ExpenseRow } | null;

/** Expense list with status tabs and create / edit / approve / cancel (FR-E02, FR-E04, FR-E05). */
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
  // Bumped after a scan so the form starts again from the scanned values.
  const [formKey, setFormKey] = useState(0);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [notice, setNotice] = useState<string>();
  const [filter, setFilter] = useState<"all" | ExpenseStatus>("all");
  const [query, setQuery] = useState("");
  const [approving, startApprove] = useTransition();

  const count = (status: "all" | ExpenseStatus) =>
    status === "all"
      ? rows.filter((r) => r.status !== "void").length
      : rows.filter((r) => r.status === status).length;
  const shown = rows.filter(
    (row) =>
      (filter === "all" ? row.status !== "void" : row.status === filter) &&
      (!query || matches(row, query)),
  );
  const paidTotal = shown
    .filter((row) => row.status === "paid")
    .reduce((sum, row) => sum + row.amount, 0);

  function approve(row: ExpenseRow) {
    const formData = new FormData();
    formData.set("id", row.id);
    startApprove(async () => {
      const state = await approveExpense(formData);
      setNotice(state.message);
    });
  }

  function actionsFor(row: ExpenseRow): RowAction[] {
    if (!canEdit || row.status === "void") return [];
    const actions: RowAction[] = [
      { label: "Sửa", onSelect: () => setEditing(row) },
    ];
    if (row.status === "pending_approval") {
      actions.push(
        { label: "Duyệt", onSelect: () => approve(row) },
        {
          label: "Từ chối",
          onSelect: () => setDialog({ kind: "reject", row }),
        },
      );
    }
    actions.push({
      label: "Xóa (hủy khoản chi)",
      destructive: true,
      onSelect: () => setDialog({ kind: "void", row }),
    });
    return actions;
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
            placeholder="Tìm theo số phiếu, nội dung, nhà cung cấp, hạng mục"
            className="pl-8"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        {canEdit ? (
          <Button
            onClick={() =>
              setEditing({ expense_date: defaultDate, status: "paid" })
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
          {FILTERS.map((status) => (
            <TabsTrigger key={status} value={status}>
              {status === "all" ? "Tất cả" : EXPENSE_STATUS[status].label} (
              {count(status)})
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <Notice message={approving ? "Đang duyệt..." : notice} />

      <DataTable<ExpenseRow>
        rows={shown}
        rowKey={(row) => row.id}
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
                {row.reject_reason || row.void_reason ? (
                  <span className="text-xs text-muted-foreground">
                    Lý do: {row.reject_reason ?? row.void_reason}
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
            cell: (row) => (
              <span className="flex flex-col items-start gap-0.5">
                <StatusBadge {...EXPENSE_STATUS[row.status]} />
                {row.approved_by_name ? (
                  <span className="text-xs text-muted-foreground">
                    Duyệt: {row.approved_by_name}
                  </span>
                ) : null}
              </span>
            ),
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
        onOpenChange={(open) => !open && setEditing(null)}
        title={editing?.id ? "Sửa khoản chi" : "Tạo khoản chi"}
        description={`Khoản từ ${formatVND(catalogs.approvalThreshold)} trở lên cần quản lý duyệt trước khi chi.`}
      >
        {editing && !editing.id ? (
          <ScanReceipt
            kind="expense"
            onScanned={(scan) => {
              setEditing((current) => ({
                ...current,
                ...expenseFieldsFromScan(scan),
              }));
              setFormKey((key) => key + 1);
            }}
          />
        ) : null}
        {editing ? (
          <ExpenseForm
            key={formKey}
            catalogs={catalogs}
            defaults={editing}
            onDone={(state) => {
              setEditing(null);
              setNotice(state.message);
            }}
          />
        ) : null}
      </RecordSheet>

      {dialog ? (
        <ReasonDialog
          open
          onOpenChange={(open) => !open && setDialog(null)}
          id={dialog.row.id}
          action={dialog.kind === "void" ? voidExpense : rejectExpense}
          title={
            dialog.kind === "void"
              ? `Hủy khoản chi ${dialog.row.number}?`
              : `Từ chối khoản chi ${dialog.row.number}?`
          }
          description={
            dialog.kind === "void"
              ? `${formatVND(dialog.row.amount)} · ${dialog.row.description}. Khoản chi được giữ lại với lý do hủy, nhưng không còn tính vào tổng chi và số dư quỹ.`
              : `${formatVND(dialog.row.amount)} · ${dialog.row.description}. Người đề nghị sẽ thấy lý do từ chối.`
          }
          confirmLabel={dialog.kind === "void" ? "Hủy khoản chi" : "Từ chối"}
          onDone={(state) => setNotice(state.message)}
        />
      ) : null}
    </div>
  );
}
