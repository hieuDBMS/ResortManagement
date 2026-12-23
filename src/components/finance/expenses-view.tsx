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
import { chipOptions, FilterChips } from "@/components/finance/list-parts";
import {
  Notice,
  RowActions,
  type RowAction,
} from "@/components/finance/record-sheet";
import { useDayGroups } from "@/components/finance/use-day-groups";
import { DataTable } from "@/components/manager/data-table";
import { SearchInput } from "@/components/manager/search-input";
import { StatusBadge } from "@/components/manager/status-badge";
import { useNewParam } from "@/components/manager/use-new-param";
import { usePart } from "@/components/manager/use-part";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EXPENSE_STATUS, type ExpenseStatus } from "@/lib/domain";
import { cashDefaults } from "@/lib/finance/forms";
import type { ExpenseRow, FinanceCatalogs } from "@/lib/finance/types";
import { formatVND } from "@/lib/format";
import { matchesAmount, matchesSearch } from "@/lib/search";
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
  matchesSearch(
    `${row.number} ${row.description} ${row.supplier_name ?? ""} ${row.category} ${row.department} ${row.items.map((item) => item.name).join(" ")}`,
    query,
  ) || matchesAmount(row.amount, query);
const BAR = "bg-chart-2";
const totalOf = (rows: ExpenseRow[], status: ExpenseStatus) =>
  rows.reduce((sum, row) => sum + (row.status === status ? row.amount : 0), 0);

/**
 * Expenses under one heading per day, with status tabs, search, filters and create /
 * edit / delete (FR-E02, FR-E05, FR-F12, FR-F23).
 */
export function ExpensesView({
  rows,
  catalogs,
  canEdit,
  defaultDate,
  today,
}: {
  rows: ExpenseRow[];
  catalogs: FinanceCatalogs;
  canEdit: boolean;
  defaultDate: string;
  today: string;
}) {
  const editor = usePart(loadExpenseEditor, canEdit);
  const [editing, setEditing] = useState<ExpenseDefaults | null>(null);
  const [deleting, setDeleting] = useState<ExpenseRow[] | null>(null);
  const [notice, setNotice] = useState<string>();
  const [filter, setFilter] = useState<"all" | ExpenseStatus>("all");
  const [category, setCategory] = useState("");
  const [department, setDepartment] = useState("");
  const [query, setQuery] = useState("");
  // Typing stays smooth: the list catches up once the browser is free.
  const search = useDeferredValue(query).trim();
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(new Set());

  const inTab = (row: ExpenseRow, status: "all" | ExpenseStatus) =>
    status === "all" ? row.status !== "void" : row.status === status;
  const count = (status: "all" | ExpenseStatus) =>
    rows.filter((row) => inTab(row, status)).length;
  // What the figures add up: what is paid, or the status that was picked.
  const counted = filter === "all" ? "paid" : filter;
  const amountOf = (row: ExpenseRow) =>
    row.status === counted ? row.amount : 0;

  const listed = rows.filter((row) => inTab(row, filter));
  const categories = chipOptions(
    listed,
    (row) => row.category_id,
    (row) => row.category,
    amountOf,
  );
  const departments = chipOptions(
    listed,
    (row) => row.department_id,
    (row) => row.department,
    amountOf,
  );
  // A filter without rows, such as after a change of month, is off.
  const categoryId = categories.some((o) => o.value === category)
    ? category
    : "";
  const departmentId = departments.some((o) => o.value === department)
    ? department
    : "";
  const shown = listed.filter(
    (row) =>
      (!categoryId || row.category_id === categoryId) &&
      (!departmentId || row.department_id === departmentId) &&
      (!search || matches(row, search)),
  );
  const { groups, visible, more, foldAll, dayCount } = useDayGroups({
    rows: shown,
    dateOf: (row) => row.expense_date,
    today,
    searching: search !== "",
    amountOf,
    valueOf: (list) => {
      const unpaid = filter === "all" ? totalOf(list, "draft") : 0;
      return (
        <>
          <span className="block font-semibold">
            {formatVND(totalOf(list, counted))}
          </span>
          {unpaid > 0 ? (
            <span className="block text-xs text-muted-foreground">
              chưa chi {formatVND(unpaid)}
            </span>
          ) : null}
        </>
      );
    },
    barClassName: BAR,
  });
  const selection = useRowSelection(visible);

  function edit(defaults: ExpenseDefaults) {
    editor.load();
    setEditing(defaults);
  }
  const newExpense = () => ({
    expense_date: defaultDate,
    status: "paid" as const,
    ...cashDefaults(catalogs),
  });
  useNewParam(() => canEdit && setEditing(newExpense()), editor.load);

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
      <div className="-mt-1 mb-2">
        <FilterChips
          label="Lọc theo hạng mục"
          all="Mọi hạng mục"
          options={categories}
          value={categoryId}
          onValueChange={setCategory}
        />
        <FilterChips
          label="Lọc theo bộ phận"
          all="Mọi bộ phận"
          options={departments}
          value={departmentId}
          onValueChange={setDepartment}
        />
      </div>
      <div className="flex flex-wrap items-center gap-x-1 gap-y-2 sm:gap-x-2">
        <div className="flex basis-full lg:flex-1 lg:basis-0">
          <SearchInput
            label="Tìm khoản chi"
            placeholder="Tìm nội dung, món, nhà cung cấp"
            value={query}
            onValueChange={setQuery}
          />
        </div>
        <Tabs
          className="max-sm:basis-full sm:mr-auto lg:mr-0"
          value={filter}
          onValueChange={(value) => setFilter(value as typeof filter)}
        >
          <TabsList>
            {FILTERS.filter(
              (status) =>
                IN_USE.includes(status) ||
                filter === status ||
                count(status) > 0,
            ).map((status) => (
              <TabsTrigger key={status} value={status}>
                {status === "all" ? "Tất cả" : EXPENSE_STATUS[status].label} (
                {count(status)})
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <span className="flex-1 text-sm text-muted-foreground sm:hidden">
          {dayCount} ngày có chi
        </span>
        {canEdit && shown.length > 0 ? selection.toggle : null}
        {foldAll}
        {canEdit ? (
          <Button
            // Within reach of the thumb however long the list is.
            className={cn(
              "max-md:floating-button",
              // SelectionBar takes its place.
              selection.selected.length > 0 && "max-md:hidden",
            )}
            // Starts loading the form before the click.
            onMouseEnter={editor.load}
            onFocus={editor.load}
            onClick={() => edit(newExpense())}
          >
            <Plus aria-hidden />
            Tạo khoản chi
          </Button>
        ) : null}
      </div>
      <Notice message={notice} />
      <SelectionBar
        rows={selection.selected}
        onClear={selection.clear}
        onDelete={() => setDeleting(selection.selected)}
      />

      <DataTable<ExpenseRow>
        groups={groups}
        rowKey={(row) => row.id}
        detail={(row) =>
          openIds.has(row.id) && row.items.length > 0 ? (
            <div className="max-w-2xl py-1 pr-2 sm:pl-8">
              <ExpenseItemsTable items={row.items} />
            </div>
          ) : null
        }
        empty="Không có khoản chi nào phù hợp."
        footer={
          <div className="flex justify-between">
            <span className="text-muted-foreground">{shown.length} khoản</span>
            <span className="font-medium tabular-nums">
              {EXPENSE_STATUS[counted].label}{" "}
              {formatVND(totalOf(shown, counted))}
            </span>
          </div>
        }
        columns={[
          ...(canEdit ? [selection.column] : []),
          {
            key: "number",
            header: "Số phiếu",
            phone: "last",
            className: "unstacked:w-34",
            cell: (row) => (
              <span className="font-mono text-xs whitespace-nowrap text-muted-foreground">
                {row.number}
              </span>
            ),
          },
          {
            key: "description",
            phone: "title",
            header: "Nội dung",
            className: "unstacked:min-w-48 unstacked:whitespace-normal",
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
                    className="flex max-w-80 items-center gap-1 rounded-sm py-0.5 text-left text-xs text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none pointer-coarse:-mb-2 pointer-coarse:min-h-10 stacked:max-w-full"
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
                <span className="block stacked:inline">{row.category}</span>
                <span className="text-xs text-muted-foreground stacked:before:whitespace-pre stacked:before:content-['_·_']">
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
            cell: (row) => (
              <StatusBadge
                {...EXPENSE_STATUS[row.status]}
                // On a phone only what is not paid needs saying.
                className={cn(row.status === "paid" && "stacked:hidden")}
              />
            ),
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
            selection.clear();
            setNotice(state.message);
          }}
        />
      ) : null}
    </div>
  );
}
