"use client";

import { Plus } from "lucide-react";
import { useDeferredValue, useState } from "react";

import { deleteIncomes } from "@/app/(manager)/finance/actions";
import {
  DeleteDialog,
  LIST_ABOVE_BUTTON,
  SelectionBar,
  useRowSelection,
} from "@/components/finance/delete-records";
import { NativeSelect } from "@/components/finance/fields";
import type { IncomeDefaults } from "@/components/finance/income-form";
import { EditorPart } from "@/components/finance/editor-part";
import { Notice, RowActions } from "@/components/finance/record-sheet";
import { DataTable } from "@/components/manager/data-table";
import { SearchInput } from "@/components/manager/search-input";
import { StatusBadge } from "@/components/manager/status-badge";
import { usePart } from "@/components/manager/use-part";
import { useRowLimit } from "@/components/manager/use-row-limit";
import { Button } from "@/components/ui/button";
import { INCOME_STATUS } from "@/lib/domain";
import { cashDefaults } from "@/lib/finance/forms";
import type { FinanceCatalogs, IncomeRow } from "@/lib/finance/types";
import { formatDate, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

const loadIncomeEditor = () =>
  import("@/components/finance/income-editor").then((m) => m.IncomeEditor);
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
  const editor = usePart(loadIncomeEditor, canEdit);
  const [editing, setEditing] = useState<IncomeDefaults | null>(null);
  const [deleting, setDeleting] = useState<IncomeRow[] | null>(null);
  const [notice, setNotice] = useState<string>();
  /** The income edited last: its row says so, where the person is looking. */
  const [editedId, setEditedId] = useState<string>();
  const [query, setQuery] = useState("");
  // Typing stays smooth: the list catches up once the browser is free.
  const search = useDeferredValue(query);
  const [categoryId, setCategoryId] = useState("");
  const [showVoid, setShowVoid] = useState(false);

  const shown = rows.filter(
    (row) =>
      (showVoid || !row.void_reason) &&
      (!categoryId || row.category_id === categoryId) &&
      (!search || matches(row, search)),
  );
  const { visible, more } = useRowLimit(shown);
  const selection = useRowSelection(visible);
  const total = shown
    .filter((row) => !row.void_reason)
    .reduce((sum, row) => sum + row.amount, 0);
  const voidCount = rows.filter((row) => row.void_reason).length;

  function edit(defaults: IncomeDefaults) {
    editor.load();
    setEditing(defaults);
  }

  return (
    <div className={cn("space-y-3", canEdit && LIST_ABOVE_BUTTON)}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <SearchInput
          label="Tìm khoản thu"
          placeholder="Tìm theo số phiếu, diễn giải, số hóa đơn"
          value={query}
          onValueChange={setQuery}
        />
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
          <label className="flex items-center gap-2 text-sm whitespace-nowrap pointer-coarse:min-h-11 [&_input]:size-4">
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
        rows={visible}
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
            phone: "meta",
            cell: (row) => (
              <span className="whitespace-nowrap">
                <span className="block max-md:mr-2 max-md:inline">
                  {formatDate(row.income_date)}
                </span>
                <span className="font-mono text-xs text-muted-foreground">
                  {row.number}
                </span>
                {row.id === editedId ? (
                  <span className="text-xs font-medium max-md:ml-2 md:block">
                    Vừa sửa
                  </span>
                ) : null}
              </span>
            ),
          },
          {
            key: "category",
            header: "Nguồn thu",
            phone: "meta",
            cell: (row) => row.category,
          },
          {
            key: "description",
            phone: "title",
            header: "Diễn giải",
            // A long text on one line would push the actions off the screen.
            className: "md:min-w-48 md:whitespace-normal",
            cell: (row) => (
              <span className="flex flex-col gap-1">
                {canEdit && !row.void_reason ? (
                  <button
                    type="button"
                    aria-label={`Sửa ${row.number}: ${row.description}`}
                    onMouseEnter={editor.load}
                    onClick={() => edit(row)}
                    // Room for a finger without a higher row.
                    className="rounded-sm text-left break-words underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none pointer-coarse:-my-3 pointer-coarse:py-3"
                  >
                    {row.description}
                  </button>
                ) : (
                  <span className={cn(row.void_reason && "line-through")}>
                    {row.description}
                  </span>
                )}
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
            phone: "meta",
            header: "Phương thức · Quỹ",
            cell: (row) => (
              <span>
                <span className="block max-md:inline">
                  {row.payment_method}
                </span>
                <span className="text-xs text-muted-foreground max-md:before:content-['_·_']">
                  {row.account}
                </span>
              </span>
            ),
          },
          {
            key: "amount",
            phone: "value",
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
            phone: "action",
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
                      : [{ label: "Sửa", onSelect: () => edit(row) }]),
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

      {more}

      {editing ? (
        <EditorPart
          editor={editor}
          catalogs={catalogs}
          defaults={editing}
          onClose={() => setEditing(null)}
          onDone={(message) => {
            setEditedId(editing.id);
            setEditing(null);
            setNotice(message);
          }}
        />
      ) : null}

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
