"use client";

import { useState } from "react";

import { voidIncome, voidInvoice } from "@/app/(manager)/finance/actions";
import { IncomeForm } from "@/components/finance/income-form";
import { InvoiceForm } from "@/components/finance/invoice-form";
import { ReasonDialog } from "@/components/finance/reason-dialog";
import { Notice, RecordSheet } from "@/components/finance/record-sheet";
import { Button } from "@/components/ui/button";
import type {
  FinanceCatalogs,
  IncomeRow,
  InvoiceDetail,
  InvoiceRow,
} from "@/lib/finance/types";
import { formatVND } from "@/lib/format";

/** What a payment of `invoice` looks like before the person changes it. */
export function paymentDefaults(
  invoice: Pick<InvoiceRow, "id" | "number" | "guest_name" | "total" | "paid">,
  catalogs: FinanceCatalogs,
  today: string,
) {
  const roomCategory =
    catalogs.incomeCategories.find((c) => c.name === "Tiền phòng") ??
    catalogs.incomeCategories[0];
  const method = catalogs.paymentMethods[0];
  return {
    income_date: today,
    invoice_id: invoice.id,
    amount: invoice.total - invoice.paid,
    category_id: roomCategory?.id,
    payment_method_id: method?.id,
    account_id: method?.default_account_id ?? undefined,
    description: `Thu ${invoice.number} · ${invoice.guest_name}`,
  };
}

/** Record a payment for an invoice (FR-BL04). */
export function PaymentSheet({
  invoice,
  catalogs,
  today,
  onClose,
  onDone,
}: {
  invoice: InvoiceRow;
  catalogs: FinanceCatalogs;
  today: string;
  onClose: () => void;
  onDone: (message?: string) => void;
}) {
  return (
    <RecordSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Thu tiền hóa đơn ${invoice.number}`}
      description="Khoản thu được ghi vào sổ thu và cộng vào số đã thu của hóa đơn."
    >
      <IncomeForm
        catalogs={catalogs}
        defaults={paymentDefaults(invoice, catalogs, today)}
        invoice={{
          number: invoice.number,
          balance: invoice.total - invoice.paid,
        }}
        onDone={(state) => {
          onClose();
          onDone(state.message);
        }}
      />
    </RecordSheet>
  );
}

/** Buttons on the invoice page: edit, collect payment, cancel. */
export function InvoiceActions({
  invoice,
  catalogs,
  today,
}: {
  invoice: InvoiceDetail;
  catalogs: FinanceCatalogs;
  today: string;
}) {
  const [open, setOpen] = useState<"edit" | "pay" | "void" | null>(null);
  const [notice, setNotice] = useState<string>();
  if (invoice.status === "void") return null;
  const balance = invoice.total - invoice.paid;

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap justify-end gap-2">
        {balance > 0 ? (
          <Button onClick={() => setOpen("pay")}>
            Thu tiền ({formatVND(balance)})
          </Button>
        ) : null}
        <Button variant="outline" onClick={() => setOpen("edit")}>
          Sửa hóa đơn
        </Button>
        <Button variant="outline" onClick={() => setOpen("void")}>
          Xóa (hủy)
        </Button>
      </div>
      <Notice message={notice} />

      <RecordSheet
        open={open === "edit"}
        onOpenChange={(value) => !value && setOpen(null)}
        title={`Sửa hóa đơn ${invoice.number}`}
        description="Tổng mới không được nhỏ hơn số đã thu."
        wide
      >
        <InvoiceForm
          invoice={invoice}
          today={today}
          onDone={(state) => {
            setOpen(null);
            setNotice(state.message);
          }}
        />
      </RecordSheet>

      {open === "pay" ? (
        <PaymentSheet
          invoice={invoice}
          catalogs={catalogs}
          today={today}
          onClose={() => setOpen(null)}
          onDone={setNotice}
        />
      ) : null}

      <ReasonDialog
        open={open === "void"}
        onOpenChange={(value) => !value && setOpen(null)}
        id={invoice.id}
        action={voidInvoice}
        title={`Hủy hóa đơn ${invoice.number}?`}
        description={
          invoice.paid > 0
            ? `Hóa đơn đã thu ${formatVND(invoice.paid)}. Hãy hủy các khoản thu của hóa đơn trước, rồi mới hủy hóa đơn.`
            : "Hóa đơn được giữ lại với lý do hủy để đối chiếu, nhưng không còn tính vào doanh thu hay công nợ."
        }
        confirmLabel="Hủy hóa đơn"
        onDone={(state) => setNotice(state.message)}
      />
    </div>
  );
}

/** "Hủy" button on one payment of the invoice page. */
export function VoidPaymentButton({ payment }: { payment: IncomeRow }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        Hủy
      </Button>
      <ReasonDialog
        open={open}
        onOpenChange={setOpen}
        id={payment.id}
        action={voidIncome}
        title={`Hủy khoản thu ${payment.number}?`}
        description={`${formatVND(payment.amount)}. Số đã thu của hóa đơn sẽ giảm tương ứng.`}
        confirmLabel="Hủy khoản thu"
      />
    </>
  );
}
