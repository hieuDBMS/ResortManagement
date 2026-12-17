import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import {
  InvoiceActions,
  VoidPaymentButton,
} from "@/components/finance/invoice-actions";
import { LoadError, TableSkeleton } from "@/components/finance/load-error";
import { StatusBadge } from "@/components/manager/status-badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { INCOME_STATUS, INVOICE_LINE_KIND, INVOICE_STATUS } from "@/lib/domain";
import {
  financeContext,
  getInvoice,
  loadCatalogs,
} from "@/lib/finance/queries";
import { formatDate, formatNumber, formatVND } from "@/lib/format";

export const metadata: Metadata = { title: "Hóa đơn · ResortManagement" };

type Props = { params: Promise<{ id: string }> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function InvoicePage({ params }: Props) {
  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-4">
        <Link href="/invoices">
          <ArrowLeft aria-hidden />
          Danh sách hóa đơn
        </Link>
      </Button>
      <Suspense fallback={<TableSkeleton />}>
        <InvoiceContent params={params} />
      </Suspense>
    </>
  );
}

async function InvoiceContent({ params }: Props) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase, isManager, today } = await financeContext();
  const [invoice, catalogs] = await Promise.all([
    getInvoice(supabase, id),
    loadCatalogs(supabase),
  ]);
  const error = invoice.error ?? catalogs.error;
  if (error) return <LoadError message={error} />;
  if (!invoice.data) notFound();
  const inv = invoice.data;
  const balance = inv.status === "void" ? 0 : inv.total - inv.paid;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold tracking-tight">
            Hóa đơn <span className="font-mono">{inv.number}</span>
            <StatusBadge {...INVOICE_STATUS[inv.status]} />
          </h1>
          <p className="text-sm text-muted-foreground">
            {inv.guest_name}
            {inv.booking_code ? ` · ${inv.booking_code}` : ""} · lập ngày{" "}
            {formatDate(inv.issued_on)}
          </p>
          {inv.void_reason ? (
            <p className="text-sm text-destructive">
              Lý do hủy: {inv.void_reason}
            </p>
          ) : null}
        </div>
        {isManager ? (
          <InvoiceActions
            invoice={inv}
            catalogs={catalogs.data!}
            today={today}
          />
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Figure label="Tổng hóa đơn" value={formatVND(inv.total)} />
        <Figure label="Đã thu" value={formatVND(inv.paid)} />
        <Figure
          label="Còn phải thu"
          value={formatVND(balance)}
          strong={balance > 0}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Chi tiết</CardTitle>
          {inv.note ? <CardDescription>{inv.note}</CardDescription> : null}
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Loại</TableHead>
                <TableHead>Nội dung</TableHead>
                <TableHead className="text-right">SL</TableHead>
                <TableHead className="text-right">Đơn giá</TableHead>
                <TableHead className="text-right">Thành tiền</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="tabular-nums">
              {inv.lines.map((line) => (
                <TableRow key={line.id}>
                  <TableCell>{INVOICE_LINE_KIND[line.kind]}</TableCell>
                  <TableCell>{line.description}</TableCell>
                  <TableCell className="text-right">
                    {formatNumber(line.quantity)}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatVND(line.unit_price)}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatVND(line.amount)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell colSpan={4}>Tổng cộng</TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatVND(inv.total)}
                </TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Thanh toán</CardTitle>
          <CardDescription>
            Mỗi lần thu là một khoản thu trong sổ thu. Hủy một khoản thu sẽ trừ
            lại số đã thu.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {inv.payments.length === 0 ? (
            <p className="text-sm text-muted-foreground">Chưa thu lần nào.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Phiếu thu</TableHead>
                  <TableHead>Ngày</TableHead>
                  <TableHead>Phương thức · Quỹ</TableHead>
                  <TableHead className="text-right">Số tiền</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {inv.payments.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono text-xs">
                      {p.number}
                    </TableCell>
                    <TableCell>{formatDate(p.income_date)}</TableCell>
                    <TableCell>
                      {p.payment_method} · {p.account}
                      {p.void_reason ? (
                        <span className="block text-xs text-muted-foreground">
                          Lý do hủy: {p.void_reason}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {p.void_reason ? (
                        <StatusBadge {...INCOME_STATUS.void} />
                      ) : (
                        formatVND(p.amount)
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {isManager && !p.void_reason ? (
                        <VoidPaymentButton payment={p} />
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Figure({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p
        className={
          strong
            ? "mt-1 text-2xl font-semibold text-destructive"
            : "mt-1 text-2xl font-semibold"
        }
      >
        {value}
      </p>
    </div>
  );
}
