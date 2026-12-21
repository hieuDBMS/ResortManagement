"use client";

import { useDeferredValue, useMemo, useState } from "react";

import { LIST_ABOVE_BUTTON } from "@/components/finance/delete-records";
import { NativeSelect } from "@/components/finance/fields";
import { Notice, RowActions } from "@/components/finance/record-sheet";
import { CreateMenu } from "@/components/inventory/create-menu";
import {
  DeleteEntryDialog,
  type EntryToDelete,
} from "@/components/inventory/delete-entry";
import type { DocumentCatalogs } from "@/components/inventory/document-editor";
import { ItemDetail } from "@/components/inventory/item-detail";
import { ItemEditor } from "@/components/inventory/item-editor";
import { DocumentIcon, StockMeter } from "@/components/inventory/parts";
import { useDocumentEditor } from "@/components/inventory/use-document-editor";
import { DataTable } from "@/components/manager/data-table";
import { NavLink, NavPending } from "@/components/manager/nav-link";
import { SearchInput } from "@/components/manager/search-input";
import { StatTile } from "@/components/manager/stat-tile";
import { StatusBadge } from "@/components/manager/status-badge";
import { useRowLimit } from "@/components/manager/use-row-limit";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDate, formatUnitPrice, formatVND } from "@/lib/format";
import { blankLine } from "@/lib/inventory/document-draft";
import {
  EXPIRY_WARNING_DAYS,
  formatStock,
  inLargestUnit,
  matchesSearch,
  stockRows,
  stockStatus,
  type StockRow,
} from "@/lib/inventory/stock";
import {
  DOCUMENT_LABELS,
  DOCUMENT_TYPES,
  type Item,
  type StockDocumentType,
} from "@/lib/inventory/types";
import { cn } from "@/lib/utils";

const FILTERS = {
  all: { label: "Tất cả", test: () => true },
  short: { label: "Cần mua", test: (row: StockRow) => row.short },
  expiring: {
    label: "Cận hạn, hết hạn",
    test: (row: StockRow) => row.expiry !== null,
  },
} satisfies Record<string, { label: string; test: (row: StockRow) => boolean }>;

type Filter = keyof typeof FILTERS;

const ACTION_HINT: Record<StockDocumentType, string> = {
  receipt: "Chụp hóa đơn hoặc nhập tay",
  issue: "Sử dụng, hư hỏng, hết hạn",
  transfer: "Giữa hai kho",
  count: "So số đếm với sổ",
};

/** What is in stock, what has to be bought and what is about to expire. */
export function StockView({
  catalogs,
  canEdit,
}: {
  catalogs: DocumentCatalogs;
  canEdit: boolean;
}) {
  const { stock, warehouses, categories, today } = catalogs;
  const [notice, setNotice] = useState<string>();
  const [warehouse, setWarehouse] = useState("");
  const [category, setCategory] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  // Typing stays smooth: the list catches up once the browser is free.
  const search = useDeferredValue(query);
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Item | null>(null);
  const [deleting, setDeleting] = useState<EntryToDelete | null>(null);
  const documents = useDocumentEditor(catalogs, canEdit, setNotice);

  const rows = useMemo(
    () => stockRows(stock, today, warehouse || undefined),
    [stock, today, warehouse],
  );
  const inScope = rows.filter(
    (row) =>
      (!category || row.item.category_id === category) &&
      (!search || matchesSearch(`${row.item.name} ${row.item.sku}`, search)),
  );
  const shown = inScope.filter(FILTERS[filter].test);
  const { visible, more } = useRowLimit(shown);
  const value = (list: StockRow[]) =>
    list.reduce((sum, row) => sum + row.value, 0);
  const stocked = rows.filter((row) => row.quantity > 0);
  const short = rows.filter(FILTERS.short.test);
  const expired = rows.filter((row) => row.expiry === "expired").length;
  const expiring = rows.filter((row) => row.expiry === "soon").length;

  const detail = openId
    ? stockRows(stock, today).find((row) => row.item.id === openId)
    : undefined;

  if (stock.items.length === 0) return <FirstSteps canEdit={canEdit} />;

  const create = (type: StockDocumentType) =>
    documents.open({
      type,
      ...(warehouse ? { warehouse_id: warehouse } : {}),
    });

  return (
    <div className={cn("space-y-4", canEdit && LIST_ABOVE_BUTTON)}>
      {canEdit ? (
        // On a phone the round button has the same, and stays while scrolling.
        <div className="grid grid-cols-2 gap-3 max-md:hidden lg:grid-cols-4">
          {DOCUMENT_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              onMouseEnter={documents.load}
              onFocus={documents.load}
              onClick={() => create(type)}
              className="flex items-center gap-3 rounded-xl border bg-card p-3 text-left transition-colors outline-none hover:border-foreground/25 hover:bg-accent/50 focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:p-4"
            >
              <DocumentIcon type={type} className="sm:size-10" />
              <span className="min-w-0">
                <span className="block font-semibold">
                  {DOCUMENT_LABELS[type].create}
                </span>
                <span className="block text-xs text-muted-foreground max-sm:hidden">
                  {ACTION_HINT[type]}
                </span>
              </span>
            </button>
          ))}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatTile
          label="Giá trị tồn kho"
          value={formatVND(value(rows))}
          hint="Theo giá bình quân"
        />
        <StatTile
          label="Mặt hàng còn hàng"
          value={String(stocked.length)}
          hint={`trên ${rows.length} mặt hàng`}
        />
        <StatTile
          label="Cần mua thêm"
          value={String(short.length)}
          hint={short.length > 0 ? "Dưới mức tối thiểu" : "Đủ mức tối thiểu"}
        />
        <StatTile
          label="Cận hạn, hết hạn"
          value={String(expired + expiring)}
          hint={
            expired > 0
              ? `${expired} mặt hàng đã hết hạn`
              : `Trong ${EXPIRY_WARNING_DAYS} ngày tới`
          }
        />
      </div>

      <div className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <SearchInput
            label="Tìm mặt hàng"
            placeholder="Tìm theo tên hoặc mã hàng"
            value={query}
            onValueChange={setQuery}
          />
          <div className="grid grid-cols-2 gap-2 sm:w-96">
            <NativeSelect
              aria-label="Kho"
              value={warehouse}
              onChange={(event) => setWarehouse(event.target.value)}
              placeholder="Tất cả kho"
              options={warehouses.map((w) => ({ value: w.id, label: w.name }))}
            />
            <NativeSelect
              aria-label="Nhóm hàng"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              placeholder="Tất cả nhóm"
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
            />
          </div>
        </div>
        <Tabs
          value={filter}
          onValueChange={(next) => setFilter(next as Filter)}
        >
          <TabsList>
            {(Object.keys(FILTERS) as Filter[]).map((key) => (
              <TabsTrigger key={key} value={key}>
                {FILTERS[key].label} ({inScope.filter(FILTERS[key].test).length}
                )
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <Notice message={notice} />

        <DataTable<StockRow>
          rows={visible}
          rowKey={(row) => row.item.id}
          empty={
            filter === "short"
              ? "Không có mặt hàng nào dưới mức tối thiểu."
              : filter === "expiring"
                ? `Không có hàng nào hết hạn trong ${EXPIRY_WARNING_DAYS} ngày tới.`
                : "Không có mặt hàng nào phù hợp."
          }
          footer={
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                {shown.length} mặt hàng
              </span>
              <span className="font-medium tabular-nums">
                {formatVND(value(shown))}
              </span>
            </div>
          }
          columns={[
            {
              key: "item",
              header: "Mặt hàng",
              phone: "title",
              cell: (row) => (
                <button
                  type="button"
                  aria-label={`Thẻ kho ${row.item.name}`}
                  onClick={() => setOpenId(row.item.id)}
                  className="block w-full rounded-sm text-left outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11"
                >
                  <span className="block font-medium">{row.item.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {row.item.sku} · {row.item.category}
                  </span>
                </button>
              ),
            },
            {
              key: "quantity",
              header: "Tồn",
              align: "right",
              phone: "value",
              cell: (row) => (
                <span className="block text-right">
                  <span className="block font-semibold">
                    {formatStock(row.quantity, row.item.base_unit)}
                  </span>
                  <span className="block text-xs font-normal text-muted-foreground">
                    {inLargestUnit(row.quantity, row.item)}
                  </span>
                </span>
              ),
            },
            {
              key: "level",
              header: "Mức tồn",
              className: "md:w-32",
              phone: "hidden",
              cell: (row) => <StockMeter row={row} />,
            },
            {
              key: "status",
              header: "Tình trạng",
              phone: "meta",
              cell: (row) => (
                <span className="flex flex-wrap items-center gap-x-2">
                  <StatusBadge {...stockStatus(row)} />
                  {row.expiry ? (
                    <span className="text-xs text-muted-foreground tabular-nums">
                      HSD {formatDate(row.lots[0].expiry_date!)}
                    </span>
                  ) : null}
                </span>
              ),
            },
            {
              key: "cost",
              header: "Giá bình quân",
              align: "right",
              phone: "hidden",
              cell: (row) =>
                row.averageCost === null
                  ? "—"
                  : formatUnitPrice(Math.round(row.averageCost)),
            },
            {
              key: "value",
              header: "Giá trị",
              align: "right",
              phone: "meta",
              cell: (row) => formatVND(row.value),
            },
            ...(canEdit
              ? [
                  {
                    key: "actions",
                    header: "",
                    align: "right" as const,
                    className: "w-10",
                    phone: "action" as const,
                    cell: (row: StockRow) => (
                      <RowActions
                        label={row.item.name}
                        actions={[
                          ...(row.item.is_active
                            ? [
                                {
                                  label: "Nhập kho",
                                  onSelect: () =>
                                    documents.open({
                                      type: "receipt" as const,
                                      lines: [blankLine(0, row.item)],
                                      ...(warehouse
                                        ? { warehouse_id: warehouse }
                                        : {}),
                                    }),
                                },
                              ]
                            : []),
                          {
                            label: "Xem thẻ kho",
                            onSelect: () => setOpenId(row.item.id),
                          },
                          {
                            label: "Sửa mặt hàng",
                            onSelect: () => setEditing(row.item),
                          },
                          {
                            label: "Xóa mặt hàng",
                            destructive: true,
                            onSelect: () =>
                              setDeleting({ table: "items", ...row.item }),
                          },
                        ]}
                      />
                    ),
                  },
                ]
              : []),
          ]}
        />
        {more}
      </div>

      {detail ? (
        <ItemDetail
          row={detail}
          warehouses={warehouses}
          today={today}
          canEdit={canEdit}
          onClose={() => setOpenId(null)}
          onEdit={() => {
            setOpenId(null);
            setEditing(detail.item);
          }}
          onDocument={(defaults) => {
            setOpenId(null);
            documents.open(defaults);
          }}
        />
      ) : null}
      {editing ? (
        <ItemEditor
          catalogs={{ categories }}
          defaults={editing}
          onClose={() => setEditing(null)}
          onDone={(message) => {
            setEditing(null);
            setNotice(message);
          }}
        />
      ) : null}
      {deleting ? (
        <DeleteEntryDialog
          entry={deleting}
          onClose={() => setDeleting(null)}
          onDone={(message) => {
            setDeleting(null);
            setNotice(message);
          }}
        />
      ) : null}
      {canEdit ? (
        <CreateMenu
          className="md:hidden"
          onLoad={documents.load}
          onCreate={create}
        />
      ) : null}
      {documents.editor}
    </div>
  );
}

const STEPS = [
  {
    title: "Thêm mặt hàng",
    text: "Nhập tay từng món, hoặc cả danh sách từ file Excel.",
  },
  {
    title: "Nhập tồn đầu kỳ",
    text: "Ghi số hàng đang có trong từng kho.",
  },
  {
    title: "Nhập, xuất hằng ngày",
    text: "Tồn kho và giá trị tự tính lại sau mỗi phiếu.",
  },
];

/** The screen before there is anything to show. */
function FirstSteps({ canEdit }: { canEdit: boolean }) {
  return (
    <div className="rounded-xl border bg-card p-6 sm:p-10">
      <div className="mx-auto max-w-2xl space-y-6 text-center">
        <DocumentIcon
          type="receipt"
          className="mx-auto size-14 [&_svg]:size-7"
        />
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">Bắt đầu quản lý kho</h2>
          <p className="text-sm text-muted-foreground">
            Chưa có mặt hàng nào trong danh mục.
          </p>
        </div>
        <ol className="grid gap-3 text-left sm:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step.title} className="rounded-lg border p-4">
              <span className="text-xs font-medium text-muted-foreground">
                Bước {index + 1}
              </span>
              <p className="font-medium">{step.title}</p>
              <p className="text-sm text-muted-foreground">{step.text}</p>
            </li>
          ))}
        </ol>
        {canEdit ? (
          <Button asChild>
            <NavLink href="/inventory/items">
              Thêm mặt hàng đầu tiên
              <NavPending />
            </NavLink>
          </Button>
        ) : null}
      </div>
    </div>
  );
}
