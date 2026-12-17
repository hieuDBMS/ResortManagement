"use client";

import { Plus, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { voidInvoice } from "@/app/(manager)/finance/actions";
import { PaymentSheet } from "@/components/finance/invoice-actions";
import { InvoiceForm } from "@/components/finance/invoice-form";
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
import { INVOICE_STATUS, type InvoiceStatus } from "@/lib/domain";
import {
  invoicePrefillFromScan,
  type InvoicePrefill,
} from "@/lib/finance/scan";
import type { FinanceCatalogs, InvoiceRow } from "@/lib/finance/types";
import { formatDate, formatVND } from "@/lib/format";

const FILTERS: Array<"all" | InvoiceStatus> = [
  "all",
  "unpaid",
  "partial",
  "paid",
  "void",
];

const matches = (row: InvoiceRow, query: string) =>
  `${row.number} ${row.guest_name} ${row.booking_code ?? ""}`
    .toLowerCase()
    .includes(query.trim().toLowerCase());

/** Invoice list with status tabs and create / collect / cancel (FR-BL02, FR-BL03). */
export function InvoicesView({
  rows,
  catalogs,
  canEdit,
  today,
  defaultDate,
}: {
  rows: InvoiceRow[];
  catalogs: FinanceCatalogs;
  canEdit: boolean;
  today: string;
  defaultDate: string;
}) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [prefill, setPrefill] = useState<InvoicePrefill>();
  // Bumped after a scan so the form starts again from the scanned values.
  const [formKey, setFormKey] = useState(0);
  const [paying, setPaying] = useState<InvoiceRow | null>(null);
  const [voiding, setVoiding] = useState<InvoiceRow | null>(null);
  const [notice, setNotice] = useState<string>();
  const [filter, setFilter] = useState<"all" | InvoiceStatus>("all");
  const [query, setQuery] = useState("");

  const count = (status: "all" | InvoiceStatus) =>
    status === "all"
      ? rows.filter((r) => r.status !== "void").length
      : rows.filter((r) => r.status === status).length;
  const shown = rows.filter(
    (row) =>
      (filter === "all" ? row.status !== "void" : row.status === filter) &&
      (!query || matches(row, query)),
  );
  const live = shown.filter((row) => row.status !== "void");
  const billed = live.reduce((sum, row) => sum + row.total, 0);
  const due = live.reduce((sum, row) => sum + row.total - row.paid, 0);

  function actionsFor(row: InvoiceRow): RowAction[] {
    const actions: RowAction[] = [
      {
        label: "Xem chi tiết",
        onSelect: () => router.push(`/invoices/${row.id}`),
      },
    ];
    if (!canEdit || row.status === "void") return actions;
    if (row.total > row.paid) {
      actions.push({ label: "Thu tiền", onSelect: () => setPaying(row) });
    }
    actions.push({
      label: "Sửa",
      onSelect: () => router.push(`/invoices/${row.id}`),
    });
    actions.push({
      label: "Xóa (hủy hóa đơn)",
      destructive: true,
      onSelect: () => setVoiding(row),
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
            aria-label="Tìm hóa đơn"
            placeholder="Tìm theo số hóa đơn, tên khách, mã đặt phòng"
            className="pl-8"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        {canEdit ? (
          <Button onClick={() => setCreating(true)}>
            <Plus aria-hidden />
            Lập hóa đơn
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
              {status === "all" ? "Tất cả" : INVOICE_STATUS[status].label} (
              {count(status)})
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <Notice message={notice} />

      <DataTable<InvoiceRow>
        rows={shown}
        rowKey={(row) => row.id}
        empty="Không có hóa đơn nào."
        footer={
          <div className="flex flex-wrap justify-between gap-2">
            <span className="text-muted-foreground">
              {shown.length} hóa đơn
            </span>
            <span className="tabular-nums">
              Tổng <span className="font-medium">{formatVND(billed)}</span> ·
              Còn phải thu <span className="font-medium">{formatVND(due)}</span>
            </span>
          </div>
        }
        columns={[
          {
            key: "number",
            header: "Số hóa đơn",
            cell: (row) => (
              <Link
                href={`/invoices/${row.id}`}
                className="font-mono text-xs underline-offset-4 hover:underline"
              >
                {row.number}
              </Link>
            ),
          },
          {
            key: "date",
            header: "Ngày",
            cell: (row) => formatDate(row.issued_on),
          },
          {
            key: "guest",
            header: "Khách",
            cell: (row) => (
              <span>
                <span className="block font-medium">{row.guest_name}</span>
                <span className="text-xs text-muted-foreground">
                  {row.booking_code ?? ""}
                </span>
              </span>
            ),
          },
          {
            key: "total",
            header: "Tổng",
            align: "right",
            cell: (row) => (
              <span className="font-medium">{formatVND(row.total)}</span>
            ),
          },
          {
            key: "paid",
            header: "Đã thu",
            align: "right",
            cell: (row) => formatVND(row.paid),
          },
          {
            key: "due",
            header: "Còn lại",
            align: "right",
            cell: (row) =>
              row.status === "void" ? "—" : formatVND(row.total - row.paid),
          },
          {
            key: "status",
            header: "Trạng thái",
            cell: (row) => <StatusBadge {...INVOICE_STATUS[row.status]} />,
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
        open={creating}
        onOpenChange={(open) => {
          setCreating(open);
          if (!open) setPrefill(undefined);
        }}
        title="Lập hóa đơn"
        description="Nhập tay tiền phòng, dịch vụ và giảm giá, hoặc chụp hóa đơn để tự điền. Số hóa đơn được cấp tự động khi lưu."
        wide
      >
        <ScanReceipt
          kind="invoice"
          onScanned={(scan) => {
            setPrefill(invoicePrefillFromScan(scan));
            setFormKey((key) => key + 1);
          }}
        />
        <InvoiceForm
          key={formKey}
          prefill={prefill}
          today={defaultDate}
          onDone={(state) => {
            setCreating(false);
            setPrefill(undefined);
            setNotice(state.message);
            if (state.id) router.push(`/invoices/${state.id}`);
          }}
        />
      </RecordSheet>

      {paying ? (
        <PaymentSheet
          invoice={paying}
          catalogs={catalogs}
          today={today}
          onClose={() => setPaying(null)}
          onDone={setNotice}
        />
      ) : null}

      {voiding ? (
        <ReasonDialog
          open
          onOpenChange={(open) => !open && setVoiding(null)}
          id={voiding.id}
          action={voidInvoice}
          title={`Hủy hóa đơn ${voiding.number}?`}
          description={
            voiding.paid > 0
              ? `Hóa đơn đã thu ${formatVND(voiding.paid)}. Hãy hủy các khoản thu của hóa đơn trước, rồi mới hủy hóa đơn.`
              : "Hóa đơn được giữ lại với lý do hủy để đối chiếu, nhưng không còn tính vào doanh thu hay công nợ."
          }
          confirmLabel="Hủy hóa đơn"
          onDone={(state) => setNotice(state.message)}
        />
      ) : null}
    </div>
  );
}
