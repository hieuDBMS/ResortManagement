"use client";

import { ChevronDown, Plus } from "lucide-react";
import { useDeferredValue, useState } from "react";

import { deleteExpenses } from "@/app/(manager)/finance/actions";
import {
  DeleteDialog,
  LIST_ABOVE_BUTTON,
  SelectionBar,
  useRowSelection,
} from "@/components/finance/delete-records";
import type { ExpenseDefaults } from "@/components/finance/expense-form";
import { ExpenseItemsTable } from "@/components/finance/expense-items";
import { EditorPart } from "@/components/finance/editor-part";
import {
  Notice,
  RowActions,
  type RowAction,
} from "@/components/finance/record-sheet";
import { DataTable } from "@/components/manager/data-table";
import { SearchInput } from "@/components/manager/search-input";
import { StatusBadge } from "@/components/manager/status-badge";
import { usePart } from "@/components/manager/use-part";
import { useRowLimit } from "@/components/manager/use-row-limit";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EXPENSE_STATUS, type ExpenseStatus } from "@/lib/domain";
import { cashDefaults } from "@/lib/finance/forms";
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

const loadExpenseEditor = () =>
  import("@/components/finance/expense-editor").then((m) => m.ExpenseEditor);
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
  const editor = usePart(loadExpenseEditor, canEdit);
  const [editing, setEditing] = useState<ExpenseDefaults | null>(null);
  const [deleting, setDeleting] = useState<ExpenseRow[] | null>(null);
  const [notice, setNotice] = useState<string>();
  const [filter, setFilter] = useState<"all" | ExpenseStatus>("all");
  const [query, setQuery] = useState("");
  // Typing stays smooth: the list catches up once the browser is free.
  const search = useDeferredValue(query);
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(new Set());

  const count = (status: "all" | ExpenseStatus) =>
    status === "all"
      ? rows.filter((r) => r.status !== "void").length
      : rows.filter((r) => r.status === status).length;
  const shown = rows.filter(
    (row) =>
      (filter === "all" ? row.status !== "void" : row.status === filter) &&
      (!search || matches(row, search)),
  );
  const { visible, more } = useRowLimit(shown);
  const selection = useRowSelection(visible);
  const paidTotal = shown
    .filter((row) => row.status === "paid")
    .reduce((sum, row) => sum + row.amount, 0);

  function edit(defaults: ExpenseDefaults) {
    editor.load();
    setEditing(defaults);
  }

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
      actions.push({ label: "Sửa", onSelect: () => edit(row) });
    }
    actions.push({
      label: "Xóa",
      destructive: true,
      onSelect: () => setDeleting([row]),
    });
    return actions;
  }

  return (
    <div className={cn("space-y-3", canEdit && LIST_ABOVE_BUTTON)}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <SearchInput
          label="Tìm khoản chi"
          placeholder="Tìm theo số phiếu, nội dung, tên món, nhà cung cấp, hạng mục"
          value={query}
          onValueChange={setQuery}
        />
        {canEdit ? (
          <Button
            // Within reach of the thumb however long the list is.
            className={cn(
              "max-md:fixed max-md:right-4 max-md:bottom-[calc(var(--tab-bar)+1rem)] max-md:z-20 max-md:h-12 max-md:rounded-full max-md:px-5 max-md:shadow-lg",
              // SelectionBar takes its place.
              selection.selected.length > 0 && "max-md:hidden",
            )}
            // Starts loading the form before the click.
            onMouseEnter={editor.load}
            onFocus={editor.load}
            onClick={() =>
              edit({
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
        <TabsList>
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
        rows={visible}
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
            phone: "meta",
            cell: (row) => (
              <span className="whitespace-nowrap">
                <span className="block max-md:mr-2 max-md:inline">
                  {formatDate(row.expense_date)}
                </span>
                <span className="font-mono text-xs text-muted-foreground">
                  {row.number}
                </span>
              </span>
            ),
          },
          {
            key: "description",
            phone: "title",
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
                    className="flex max-w-80 items-center gap-1 rounded-sm py-0.5 text-left text-xs text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none max-md:max-w-full pointer-coarse:min-h-10"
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
            phone: "meta",
            header: "Hạng mục · Bộ phận",
            cell: (row) => (
              <span>
                <span className="block max-md:inline">{row.category}</span>
                <span className="text-xs text-muted-foreground max-md:before:content-['_·_']">
                  {row.department}
                </span>
              </span>
            ),
          },
          {
            key: "account",
            phone: "meta",
            header: "Chi từ quỹ",
            cell: (row) => row.account ?? "—",
          },
          {
            key: "amount",
            phone: "value",
            header: "Số tiền",
            align: "right",
            cell: (row) => (
              <span className="font-medium">{formatVND(row.amount)}</span>
            ),
          },
          {
            key: "status",
            phone: "meta",
            header: "Trạng thái",
            cell: (row) => <StatusBadge {...EXPENSE_STATUS[row.status]} />,
          },
          {
            key: "actions",
            phone: "action",
            header: "",
            align: "right",
            className: "w-10",
            cell: (row) => (
              <RowActions label={row.number} actions={actionsFor(row)} />
            ),
          },
        ]}
      />

      {more}

      {editing ? (
        <EditorPart
          editor={editor}
          wide
          catalogs={catalogs}
          defaults={editing}
          onClose={() => setEditing(null)}
          onDone={(message) => {
            setEditing(null);
            setNotice(message);
          }}
        />
      ) : null}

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
