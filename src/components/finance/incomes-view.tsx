"use client";

import { Plus, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { voidIncome } from "@/app/(manager)/finance/actions";
import { NativeSelect } from "@/components/finance/fields";
import {
  IncomeForm,
  type IncomeDefaults,
} from "@/components/finance/income-form";
import { ReasonDialog } from "@/components/finance/reason-dialog";
import { ScanReceipt } from "@/components/finance/scan-receipt";
import {
  Notice,
  RecordSheet,
  RowActions,
} from "@/components/finance/record-sheet";
import { DataTable } from "@/components/manager/data-table";
import { StatusBadge } from "@/components/manager/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { INCOME_STATUS } from "@/lib/domain";
import { incomeFieldsFromScan } from "@/lib/finance/scan";
import type { FinanceCatalogs, IncomeRow } from "@/lib/finance/types";
import { formatDate, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

const matches = (row: IncomeRow, query: string) =>
  `${row.number} ${row.description} ${row.invoice_number ?? ""}`
    .toLowerCase()
    .includes(query.trim().toLowerCase());

/** Income list with search, filters and create / edit / cancel (FR-F03, FR-F06). */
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
  // Bumped after a scan so the form starts again from the scanned values.
  const [formKey, setFormKey] = useState(0);
  const [voiding, setVoiding] = useState<IncomeRow | null>(null);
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
  const total = shown
    .filter((row) => !row.void_reason)
    .reduce((sum, row) => sum + row.amount, 0);
  const voidCount = rows.filter((row) => row.void_reason).length;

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
                payment_method_id: catalogs.paymentMethods[0]?.id,
                account_id:
                  catalogs.paymentMethods[0]?.default_account_id ?? undefined,
              })
            }
          >
            <Plus aria-hidden />
            Ghi khoản thu
          </Button>
        ) : null}
      </div>
      <Notice message={notice} />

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
                {row.invoice_id ? (
                  <Badge variant="secondary" asChild>
                    <Link href={`/invoices/${row.invoice_id}`}>
                      Thu hóa đơn {row.invoice_number}
                    </Link>
                  </Badge>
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
              canEdit && !row.void_reason ? (
                <RowActions
                  label={row.number}
                  actions={[
                    { label: "Sửa", onSelect: () => setEditing(row) },
                    {
                      label: "Xóa (hủy khoản thu)",
                      destructive: true,
                      onSelect: () => setVoiding(row),
                    },
                  ]}
                />
              ) : null,
          },
        ]}
      />

      <RecordSheet
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        title={editing?.id ? "Sửa khoản thu" : "Ghi khoản thu"}
        description={
          editing?.invoice_id
            ? "Khoản thu này là thanh toán của một hóa đơn; số đã thu của hóa đơn được cập nhật theo."
            : "Thu ngoài hóa đơn: nhà hàng, spa, tour, sự kiện..."
        }
      >
        {editing && !editing.id && !editing.invoice_id ? (
          <ScanReceipt
            kind="income"
            onScanned={(scan) => {
              setEditing((current) => ({
                ...current,
                ...incomeFieldsFromScan(scan),
              }));
              setFormKey((key) => key + 1);
            }}
          />
        ) : null}
        {editing ? (
          <IncomeForm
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

      {voiding ? (
        <ReasonDialog
          open
          onOpenChange={(open) => !open && setVoiding(null)}
          id={voiding.id}
          action={voidIncome}
          title={`Hủy khoản thu ${voiding.number}?`}
          description={`${formatVND(voiding.amount)} · ${voiding.description}. Khoản thu được giữ lại với lý do hủy để đối chiếu, nhưng không còn tính vào tổng thu, số dư quỹ${voiding.invoice_id ? " và số đã thu của hóa đơn" : ""}.`}
          confirmLabel="Hủy khoản thu"
          onDone={(state) => setNotice(state.message)}
        />
      ) : null}
    </div>
  );
}
