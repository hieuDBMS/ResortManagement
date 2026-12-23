"use client";

import { Plus } from "lucide-react";
import { useDeferredValue, useState } from "react";

import { LIST_ABOVE_BUTTON } from "@/components/finance/delete-records";
import { Notice, RowActions } from "@/components/finance/record-sheet";
import {
  DeleteEntryDialog,
  type EntryToDelete,
} from "@/components/inventory/delete-entry";
import { FLOATING_BUTTON } from "@/components/inventory/parts";
import { SupplierEditor } from "@/components/inventory/supplier-editor";
import { DataTable } from "@/components/manager/data-table";
import { SearchInput } from "@/components/manager/search-input";
import { StatTile } from "@/components/manager/stat-tile";
import { StatusBadge } from "@/components/manager/status-badge";
import { useRowLimit } from "@/components/manager/use-row-limit";
import { Button } from "@/components/ui/button";
import type { Labelled } from "@/lib/domain";
import { formatDate, formatVND } from "@/lib/format";
import { daysUntil } from "@/lib/inventory/stock";
import type { Supplier } from "@/lib/inventory/types";
import { matchesSearch } from "@/lib/search";
import { cn } from "@/lib/utils";

/** Whether money is owed, and for longer than was agreed. */
export function debtStatus(supplier: Supplier, today: string): Labelled {
  const { owed, oldest_unpaid, payment_terms_days } = supplier;
  if (!owed || !oldest_unpaid) return { label: "Không nợ", tone: "good" };
  const days = -daysUntil(oldest_unpaid, today);
  return payment_terms_days !== null && days > payment_terms_days
    ? {
        label: `Quá hạn ${days - payment_terms_days} ngày`,
        tone: "critical",
      }
    : { label: "Còn nợ", tone: "warning" };
}

/** Suppliers with what was bought and what is owed (FR-I08). */
export function SuppliersView({
  rows,
  today,
  canEdit,
}: {
  rows: Supplier[];
  today: string;
  canEdit: boolean;
}) {
  const [notice, setNotice] = useState<string>();
  const [query, setQuery] = useState("");
  const search = useDeferredValue(query);
  const [editing, setEditing] = useState<Partial<Supplier> | null>(null);
  const [deleting, setDeleting] = useState<EntryToDelete | null>(null);

  const shown = rows.filter(
    (s) =>
      !search ||
      matchesSearch(
        `${s.name} ${s.contact_name ?? ""} ${s.phone ?? ""} ${s.tax_code ?? ""}`,
        search,
      ),
  );
  const { visible, more } = useRowLimit(shown);
  const owed = rows.reduce((sum, s) => sum + s.owed, 0);
  const late = rows.filter(
    (s) => debtStatus(s, today).tone === "critical",
  ).length;

  return (
    <div className={cn("space-y-4", canEdit && LIST_ABOVE_BUTTON)}>
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <StatTile
          label="Còn nợ nhà cung cấp"
          value={formatVND(owed)}
          hint={
            late > 0
              ? `${late} nhà cung cấp quá hạn`
              : "Từ các phiếu nhập chưa trả tiền"
          }
        />
        <StatTile
          label="Đã mua"
          value={formatVND(rows.reduce((sum, s) => sum + s.purchased, 0))}
          hint={`${rows.filter((s) => s.is_active).length} nhà cung cấp đang giao dịch`}
        />
      </div>
      <div className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <SearchInput
            label="Tìm nhà cung cấp"
            placeholder="Tìm tên, người liên hệ, điện thoại"
            value={query}
            onValueChange={setQuery}
          />
          {canEdit ? (
            <Button className={FLOATING_BUTTON} onClick={() => setEditing({})}>
              <Plus aria-hidden />
              Thêm nhà cung cấp
            </Button>
          ) : null}
        </div>
        <Notice message={notice} />
        <DataTable<Supplier>
          rows={visible}
          rowKey={(s) => s.id}
          empty={
            rows.length === 0
              ? "Chưa có nhà cung cấp nào."
              : "Không có nhà cung cấp nào phù hợp."
          }
          footer={
            <span className="text-muted-foreground">
              {shown.length} nhà cung cấp
            </span>
          }
          columns={[
            {
              key: "name",
              header: "Nhà cung cấp",
              phone: "title",
              cell: (s) => (
                <span className="block">
                  <span
                    className={cn(
                      "block font-medium",
                      !s.is_active && "text-muted-foreground",
                    )}
                  >
                    {s.name}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {[
                      s.is_active ? null : "Ngừng giao dịch",
                      s.tax_code ? `MST ${s.tax_code}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
              ),
            },
            {
              key: "contact",
              header: "Liên hệ",
              phone: "meta",
              cell: (s) => (
                <span>
                  {s.contact_name ? (
                    <span className="mr-2 unstacked:block">
                      {s.contact_name}
                    </span>
                  ) : null}
                  {s.phone ? (
                    <a
                      href={`tel:${s.phone.replace(/[^\d+]/g, "")}`}
                      className="inline-flex items-center underline underline-offset-4 pointer-coarse:min-h-11"
                    >
                      {s.phone}
                    </a>
                  ) : null}
                  {!s.contact_name && !s.phone ? (
                    <span className="stacked:hidden">—</span>
                  ) : null}
                </span>
              ),
            },
            {
              key: "purchased",
              header: "Đã mua",
              align: "right",
              cell: (s) => <span>{formatVND(s.purchased)}</span>,
            },
            {
              key: "owed",
              header: "Còn nợ",
              align: "right",
              phone: "value",
              cell: (s) => (
                <span className="font-medium">{formatVND(s.owed)}</span>
              ),
            },
            {
              key: "status",
              header: "Tình trạng",
              phone: "meta",
              cell: (s) => (
                <span className="flex flex-wrap items-center gap-x-2">
                  <StatusBadge {...debtStatus(s, today)} />
                  {s.oldest_unpaid ? (
                    <span className="text-xs text-muted-foreground tabular-nums">
                      từ {formatDate(s.oldest_unpaid)}
                    </span>
                  ) : null}
                </span>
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
                    cell: (s: Supplier) => (
                      <RowActions
                        label={s.name}
                        actions={[
                          { label: "Sửa", onSelect: () => setEditing(s) },
                          {
                            label: "Xóa",
                            destructive: true,
                            onSelect: () =>
                              setDeleting({ table: "suppliers", ...s }),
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
      {editing ? (
        <SupplierEditor
          defaults={editing}
          onClose={() => setEditing(null)}
          onDone={(message) => {
            setEditing(null);
            setNotice(message);
          }}
        />
      ) : null}
    </div>
  );
}
