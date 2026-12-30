"use client";

import { PackageMinus, Plus, Settings2 } from "lucide-react";
import { useDeferredValue, useMemo, useState, useTransition } from "react";

import { deleteIncomes, takeStock } from "@/app/(manager)/finance/actions";
import {
  DeleteDialog,
  LIST_ABOVE_BUTTON,
  SelectionBar,
  useRowSelection,
} from "@/components/finance/delete-records";
import { useBook } from "@/components/finance/book";
import { EditorPart } from "@/components/finance/editor-part";
import type { IncomeDefaults } from "@/components/finance/income-form";
import { IncomeSources } from "@/components/finance/income-sources";
import { ItemsTable, ItemsToggle } from "@/components/finance/items-table";
import {
  ChipButton,
  chipOptions,
  chosenOption,
  FilterChips,
} from "@/components/finance/list-parts";
import { Notice, RowActions } from "@/components/finance/record-sheet";
import {
  StockTakenLine,
  StockToTake,
} from "@/components/finance/sale-stock-list";
import { useDayGroups } from "@/components/finance/use-day-groups";
import { DataTable } from "@/components/manager/data-table";
import { SearchInput } from "@/components/manager/search-input";
import { StatusBadge } from "@/components/manager/status-badge";
import { useNewParam, useOnceParam } from "@/components/manager/use-new-param";
import { usePart } from "@/components/manager/use-part";
import { usePictures } from "@/components/receipts/use-pictures";
import { Button } from "@/components/ui/button";
import { INCOME_STATUS } from "@/lib/domain";
import { BOOKS } from "@/lib/finance/books";
import { cashDefaults, onlyOne } from "@/lib/finance/forms";
import { knownItems } from "@/lib/finance/sales";
import type { FinanceCatalogs, IncomeRow } from "@/lib/finance/types";
import { formatVND } from "@/lib/format";
import {
  saleState,
  type SaleDocument,
  type SaleStock,
} from "@/lib/inventory/sales";
import type { Dish } from "@/lib/menu/types";
import { NO_PICTURES, type PictureBook } from "@/lib/receipts/types";
import { matchesAmount, matchesSearch } from "@/lib/search";
import { cn } from "@/lib/utils";

const loadIncomeEditor = () =>
  import("@/components/finance/income-editor").then((m) => m.IncomeEditor);
const loadSaleItems = () =>
  import("@/components/finance/sale-items-sheet").then((m) => m.SaleItemsSheet);
const matches = (row: IncomeRow, query: string) =>
  matchesSearch(
    `${row.number} ${row.description} ${row.items.map((item) => item.name).join(" ")}`,
    query,
  ) || matchesAmount(row.amount, query);
const billOf = (row: IncomeRow) => ({
  id: row.id,
  title: `${row.number} · ${row.description}`,
});
const BAR = "bg-chart-1";
/** A cancelled income counts for nothing. */
const amountOf = (row: IncomeRow) => (row.void_reason ? 0 : row.amount);
const totalOf = (rows: IncomeRow[]) =>
  rows.reduce((sum, row) => sum + amountOf(row), 0);

/**
 * Incomes under one heading per day, with search, filters and create / edit / delete
 * (FR-F03, FR-F06, FR-F12, FR-F23), what was sold at which price (FR-F25), and the list
 * of their sources (FR-F24).
 */
export function IncomesView({
  rows,
  catalogs,
  dishes,
  stock = null,
  saleDocuments = [],
  pictures: pictureBook = NO_PICTURES,
  canEdit,
  defaultDate,
  today,
}: {
  rows: IncomeRow[];
  catalogs: FinanceCatalogs;
  /** The menu, to fill in names and prices. */
  dishes: Dish[];
  /** What sold goods are taken from (FR-I15); null when it could not be read. */
  stock?: SaleStock | null;
  /** The goods that left with the incomes of this month. */
  saleDocuments?: SaleDocument[];
  /** Photos of the bills (FR-F26). */
  pictures?: PictureBook;
  canEdit: boolean;
  /** Date for a new income: today, or the last day of a past month. */
  defaultDate: string;
  today: string;
}) {
  const { funds: hasFunds } = BOOKS[useBook()];
  const editor = usePart(loadIncomeEditor, canEdit);
  const saleItems = usePart(loadSaleItems, false);
  const pictures = usePictures("income", pictureBook, canEdit);
  const known = useMemo(() => knownItems(dishes, rows), [dishes, rows]);
  const [editing, setEditing] = useState<IncomeDefaults | null>(null);
  const [deleting, setDeleting] = useState<IncomeRow[] | null>(null);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [saleItemsOpen, setSaleItemsOpen] = useState(false);
  const [notice, setNotice] = useState<string>();
  /** The income edited last: its row says so, where the person is looking. */
  const [editedId, setEditedId] = useState<string>();
  const [query, setQuery] = useState("");
  // Typing stays smooth: the list catches up once the browser is free.
  const search = useDeferredValue(query).trim();
  const [source, setSource] = useState("");
  const [method, setMethod] = useState("");
  const [showVoid, setShowVoid] = useState(false);
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(new Set());

  const posted = rows.filter((row) => !row.void_reason);
  const documentOf = useMemo(
    () => new Map(saleDocuments.map((doc) => [doc.income_id, doc])),
    [saleDocuments],
  );
  /** Incomes whose goods are still in the book of the stock. */
  const toTake = useMemo(
    () =>
      new Set(
        stock
          ? rows.flatMap((row) =>
              !row.void_reason &&
              saleState(row, stock, documentOf.get(row.id)) === "pending"
                ? [row.id]
                : [],
            )
          : [],
      ),
    [rows, stock, documentOf],
  );
  const [taking, startTaking] = useTransition();
  function take(ids: string[]) {
    startTaking(async () => {
      try {
        setNotice((await takeStock(ids)).message);
      } catch {
        setNotice(
          "Mất kết nối khi đang trừ kho. Hãy bấm lại, kho không bị trừ hai lần.",
        );
      }
    });
  }
  const sources = chipOptions(
    posted,
    (row) => row.category_id,
    (row) => row.category,
    amountOf,
  );
  const methods = chipOptions(
    posted,
    (row) => row.payment_method_id,
    (row) => row.payment_method,
    amountOf,
  );
  const sourceId = chosenOption(sources, source);
  const methodId = chosenOption(methods, method);

  const shown = rows.filter(
    (row) =>
      (showVoid || !row.void_reason) &&
      (!sourceId || row.category_id === sourceId) &&
      (!methodId || row.payment_method_id === methodId) &&
      (!search || matches(row, search)),
  );
  const { groups, visible, more, foldAll, dayCount } = useDayGroups({
    rows: shown,
    dateOf: (row) => row.income_date,
    today,
    searching: search !== "",
    amountOf,
    valueOf: (list) => (
      <span className="font-semibold">{formatVND(totalOf(list))}</span>
    ),
    barClassName: BAR,
  });
  const selection = useRowSelection(visible);
  const voidCount = rows.length - posted.length;

  function edit(defaults: IncomeDefaults) {
    editor.load();
    setEditing(defaults);
  }
  const newIncome = () => ({
    income_date: defaultDate,
    category_id: onlyOne(catalogs.incomeCategories),
    ...cashDefaults(catalogs),
  });
  useNewParam((what) => {
    if (!canEdit) return;
    if (what === "source") setSourcesOpen(true);
    else setEditing(newIncome());
  }, editor.load);

  // "?source=Nhà hàng" shows the incomes of that source and nothing else.
  useOnceParam("source", (name) => {
    setSource(name);
    setMethod("");
    setQuery("");
  });

  function toggleItems(id: string) {
    setOpenIds((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  return (
    <div className={cn("space-y-3", canEdit && LIST_ABOVE_BUTTON)}>
      <div className="-mt-1 mb-2">
        <FilterChips
          label="Lọc theo nguồn thu"
          all="Mọi nguồn thu"
          options={sources}
          value={sourceId}
          onValueChange={setSource}
        >
          {canEdit ? (
            <ChipButton onClick={() => setSourcesOpen(true)}>
              <Settings2 aria-hidden className="size-3.5" />
              Thêm, sửa nguồn thu
            </ChipButton>
          ) : null}
          {canEdit && stock ? (
            <ChipButton
              onMouseEnter={saleItems.load}
              onClick={() => {
                saleItems.load();
                setSaleItemsOpen(true);
              }}
            >
              <PackageMinus aria-hidden className="size-3.5" />
              Món trừ kho
            </ChipButton>
          ) : null}
        </FilterChips>
        <FilterChips
          label="Lọc theo phương thức"
          all="Mọi phương thức"
          options={methods}
          value={methodId}
          onValueChange={setMethod}
        />
      </div>
      <div className="flex flex-wrap items-center gap-x-1 gap-y-1 sm:gap-x-2">
        <div className="flex basis-full sm:flex-1 sm:basis-0">
          <SearchInput
            label="Tìm khoản thu"
            placeholder="Tìm nội dung, tên món, số tiền"
            value={query}
            onValueChange={setQuery}
          />
        </div>
        {voidCount > 0 ? (
          <label className="flex items-center gap-2 text-sm whitespace-nowrap max-sm:basis-full pointer-coarse:min-h-11 [&_input]:size-4">
            <input
              type="checkbox"
              checked={showVoid}
              onChange={(event) => setShowVoid(event.target.checked)}
            />
            Hiện {voidCount} khoản đã hủy
          </label>
        ) : null}
        <span className="flex-1 text-sm text-muted-foreground sm:hidden">
          {dayCount} ngày có thu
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
            onClick={() => edit(newIncome())}
          >
            <Plus aria-hidden />
            Ghi khoản thu
          </Button>
        ) : null}
      </div>
      <Notice message={notice} />
      {canEdit && toTake.size > 0 ? (
        <StockToTake
          count={toTake.size}
          pending={taking}
          onTake={() => take([...toTake])}
        />
      ) : null}
      <SelectionBar
        rows={selection.selected}
        onClear={selection.clear}
        onDelete={() => setDeleting(selection.selected)}
      />

      <DataTable<IncomeRow>
        groups={groups}
        rowKey={(row) => row.id}
        detail={(row) =>
          openIds.has(row.id) && row.items.length > 0 ? (
            <div className="max-w-2xl py-1 pr-2 sm:pl-8">
              <ItemsTable items={row.items} />
              <StockTakenLine
                document={documentOf.get(row.id)}
                items={stock?.items ?? []}
              />
            </div>
          ) : null
        }
        empty="Không có khoản thu nào phù hợp."
        footer={
          <div className="flex justify-between">
            <span className="text-muted-foreground">
              {shown.length} khoản thu
            </span>
            <span className="font-medium tabular-nums">
              Tổng {formatVND(totalOf(shown))}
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
              <span className="whitespace-nowrap">
                <span className="font-mono text-xs text-muted-foreground">
                  {row.number}
                </span>
                {row.id === editedId ? (
                  <span className="text-xs font-medium stacked:ml-2 unstacked:block">
                    Vừa sửa
                  </span>
                ) : null}
              </span>
            ),
          },
          {
            key: "description",
            phone: "title",
            header: "Diễn giải",
            // A long text on one line would push the actions off the screen.
            className: "unstacked:min-w-48 unstacked:whitespace-normal",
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
                <span className="flex items-center gap-3 empty:hidden">
                  {row.items.length > 0 ? (
                    <ItemsToggle
                      items={row.items}
                      number={row.number}
                      open={openIds.has(row.id)}
                      onToggle={() => toggleItems(row.id)}
                    />
                  ) : null}
                  {pictures.badge(billOf(row))}
                </span>
                {toTake.has(row.id) ? (
                  <StatusBadge
                    tone="warning"
                    label="Chưa trừ kho"
                    className="self-start"
                  />
                ) : null}
                {row.void_reason ? (
                  <span className="text-xs text-muted-foreground">
                    Lý do hủy: {row.void_reason}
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
            key: "method",
            phone: "meta",
            header: hasFunds ? "Phương thức · Quỹ" : "Phương thức",
            cell: (row) => (
              <span>
                <span className="block stacked:inline">
                  {row.payment_method}
                </span>
                {hasFunds ? (
                  <span className="text-xs text-muted-foreground stacked:before:whitespace-pre stacked:before:content-['_·_']">
                    {row.account}
                  </span>
                ) : null}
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
                    pictures.action(billOf(row)),
                    ...(toTake.has(row.id)
                      ? [{ label: "Trừ kho", onSelect: () => take([row.id]) }]
                      : []),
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
          wide
          catalogs={{
            ...catalogs,
            known,
            stock,
            saleDocument: editing.id ? documentOf.get(editing.id) : undefined,
          }}
          defaults={editing}
          onClose={() => setEditing(null)}
          onPictures={pictures.keep}
          onDone={(message) => {
            setEditedId(editing.id);
            setEditing(null);
            setNotice(message);
          }}
        />
      ) : null}

      {pictures.dialog}

      {sourcesOpen ? (
        <IncomeSources {...catalogs} onClose={() => setSourcesOpen(false)} />
      ) : null}

      {saleItemsOpen && stock ? (
        <EditorPart
          editor={saleItems}
          stock={stock}
          sold={posted.flatMap((row) => row.items)}
          onClose={() => setSaleItemsOpen(false)}
          onDone={(message) => {
            setSaleItemsOpen(false);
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
            selection.clear();
            setNotice(state.message);
          }}
        />
      ) : null}
    </div>
  );
}
