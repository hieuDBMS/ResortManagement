"use client";

import { FileSpreadsheet, Plus, Settings2 } from "lucide-react";
import { useDeferredValue, useState, useTransition } from "react";

import { setInUse } from "@/app/(manager)/inventory/actions";
import { LIST_ABOVE_BUTTON } from "@/components/finance/delete-records";
import { NativeSelect } from "@/components/finance/fields";
import { Notice, RowActions } from "@/components/finance/record-sheet";
import { CatalogLists } from "@/components/inventory/catalog-lists";
import {
  DeleteEntryDialog,
  type EntryToDelete,
} from "@/components/inventory/delete-entry";
import type { DocumentCatalogs } from "@/components/inventory/document-editor";
import { ImportSheet } from "@/components/inventory/import-sheet";
import {
  ItemEditor,
  type ItemDefaults,
} from "@/components/inventory/item-editor";
import { FLOATING_BUTTON } from "@/components/inventory/parts";
import { useDocumentEditor } from "@/components/inventory/use-document-editor";
import { DataTable } from "@/components/manager/data-table";
import { SearchInput } from "@/components/manager/search-input";
import { StatusBadge } from "@/components/manager/status-badge";
import { useRowLimit } from "@/components/manager/use-row-limit";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { blankLine } from "@/lib/inventory/document-draft";
import { formatStock } from "@/lib/inventory/stock";
import type { Item } from "@/lib/inventory/types";
import { matchesSearch } from "@/lib/search";
import { cn } from "@/lib/utils";

/** The item catalogue (FR-I01), with the warehouses and categories (FR-I02). */
export function ItemsView({
  catalogs,
  canEdit,
}: {
  catalogs: DocumentCatalogs;
  canEdit: boolean;
}) {
  const { items } = catalogs.stock;
  const [notice, setNotice] = useState<string>();
  const [query, setQuery] = useState("");
  const search = useDeferredValue(query);
  const [category, setCategory] = useState("");
  const [filter, setFilter] = useState<"active" | "inactive">("active");
  const [editing, setEditing] = useState<ItemDefaults | null>(null);
  const [managing, setManaging] = useState(false);
  const [importing, setImporting] = useState(false);
  const [deleting, setDeleting] = useState<EntryToDelete | null>(null);
  const [switching, startSwitch] = useTransition();
  const documents = useDocumentEditor(catalogs, canEdit, setNotice);

  function switchUse(item: Item) {
    startSwitch(async () => {
      try {
        const state = await setInUse("items", item.id, !item.is_active);
        setNotice(`${item.name}: ${state.message}`);
      } catch {
        setNotice("Không kết nối được máy chủ. Hãy thử lại khi có mạng.");
      }
    });
  }

  const found = items.filter(
    (item) =>
      (!category || item.category_id === category) &&
      (!search || matchesSearch(`${item.name} ${item.sku}`, search)),
  );
  const shown = found.filter(
    (item) => item.is_active === (filter === "active"),
  );
  const { visible, more } = useRowLimit(shown);
  const count = (active: boolean) =>
    found.filter((item) => item.is_active === active).length;

  return (
    <div className={cn("space-y-3", canEdit && LIST_ABOVE_BUTTON)}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <SearchInput
          label="Tìm mặt hàng"
          placeholder="Tìm tên hoặc mã hàng"
          value={query}
          onValueChange={setQuery}
        />
        <div className="flex flex-wrap gap-2">
          <NativeSelect
            aria-label="Nhóm hàng"
            className="max-sm:basis-full sm:w-44"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            placeholder="Tất cả nhóm"
            options={catalogs.categories.map((c) => ({
              value: c.id,
              label: c.name,
            }))}
          />
          {canEdit ? (
            <>
              <Button
                variant="outline"
                className="max-sm:flex-1"
                onClick={() => setManaging(true)}
              >
                <Settings2 aria-hidden />
                Kho và nhóm
              </Button>
              <Button
                variant="outline"
                className="max-sm:flex-1"
                onClick={() => setImporting(true)}
              >
                <FileSpreadsheet aria-hidden />
                Nhập từ Excel
              </Button>
            </>
          ) : null}
        </div>
        {canEdit ? (
          <Button className={FLOATING_BUTTON} onClick={() => setEditing({})}>
            <Plus aria-hidden />
            Thêm mặt hàng
          </Button>
        ) : null}
      </div>
      <Tabs
        value={filter}
        onValueChange={(value) => setFilter(value as typeof filter)}
      >
        <TabsList>
          <TabsTrigger value="active">Đang dùng ({count(true)})</TabsTrigger>
          <TabsTrigger value="inactive">
            Ngừng dùng ({count(false)})
          </TabsTrigger>
        </TabsList>
      </Tabs>
      <Notice message={notice} />

      <DataTable<Item>
        rows={visible}
        rowKey={(item) => item.id}
        empty={
          items.length === 0
            ? "Chưa có mặt hàng nào. Thêm mặt hàng đầu tiên để bắt đầu."
            : "Không có mặt hàng nào phù hợp."
        }
        footer={
          <span className="text-muted-foreground">{shown.length} mặt hàng</span>
        }
        columns={[
          {
            key: "name",
            header: "Mặt hàng",
            phone: "title",
            cell: (item) => (
              <span className="block">
                <span className="block font-medium">{item.name}</span>
                <span className="block font-mono text-xs text-muted-foreground">
                  {item.sku}
                </span>
              </span>
            ),
          },
          {
            key: "category",
            header: "Nhóm",
            phone: "meta",
            cell: (item) => item.category,
          },
          {
            key: "unit",
            header: "Đơn vị",
            phone: "meta",
            cell: (item) => (
              <span>
                <span className="unstacked:block">{item.base_unit}</span>
                {item.units.length > 0 ? (
                  <span className="text-xs text-muted-foreground stacked:before:whitespace-pre stacked:before:content-['_·_']">
                    {item.units
                      .map(
                        (unit) =>
                          `1 ${unit.name} = ${formatStock(unit.factor, item.base_unit)}`,
                      )
                      .join(", ")}
                  </span>
                ) : null}
              </span>
            ),
          },
          {
            key: "min",
            header: "Tối thiểu",
            align: "right",
            cell: (item) => (
              <span>
                {item.min_stock > 0
                  ? formatStock(item.min_stock, item.base_unit)
                  : "—"}
              </span>
            ),
          },
          {
            key: "expiry",
            header: "Hạn sử dụng",
            phone: "meta",
            cell: (item) =>
              item.track_expiry ? (
                <StatusBadge label="Theo dõi hạn" tone="info" />
              ) : (
                <span className="stacked:hidden">—</span>
              ),
          },
          ...(canEdit
            ? [
                {
                  key: "actions",
                  header: "",
                  align: "right" as const,
                  className: "w-10",
                  phone: "action" as const,
                  cell: (item: Item) => (
                    <RowActions
                      label={item.name}
                      actions={[
                        { label: "Sửa", onSelect: () => setEditing(item) },
                        ...(item.is_active
                          ? [
                              {
                                label: "Nhập kho",
                                onSelect: () =>
                                  documents.open({
                                    type: "receipt" as const,
                                    lines: [blankLine(0, item)],
                                  }),
                              },
                            ]
                          : []),
                        {
                          label: item.is_active ? "Ngừng dùng" : "Dùng lại",
                          onSelect: () => !switching && switchUse(item),
                        },
                        {
                          label: "Xóa",
                          destructive: true,
                          onSelect: () =>
                            setDeleting({ table: "items", ...item }),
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

      {editing ? (
        <ItemEditor
          catalogs={catalogs}
          defaults={editing}
          onClose={() => setEditing(null)}
          onDone={(message) => {
            setEditing(null);
            setNotice(message);
          }}
        />
      ) : null}
      {managing ? (
        <CatalogLists
          warehouses={catalogs.warehouses}
          categories={catalogs.categories}
          onClose={() => setManaging(false)}
        />
      ) : null}
      {importing ? (
        <ImportSheet
          items={items}
          categories={catalogs.categories}
          onClose={() => setImporting(false)}
          onDone={(message, lines) => {
            setImporting(false);
            setNotice(message);
            if (lines.length > 0) {
              documents.open({ type: "receipt", reason: "opening", lines });
            }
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
      {documents.editor}
    </div>
  );
}
