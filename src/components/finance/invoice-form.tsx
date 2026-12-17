"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";

import { saveInvoice, type FormState } from "@/app/(manager)/finance/actions";
import {
  errorProps,
  Field,
  FormMessage,
  MoneyInput,
  NativeSelect,
} from "@/components/finance/fields";
import { useSubmit } from "@/components/finance/use-submit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { INVOICE_LINE_KIND, type InvoiceLineKind } from "@/lib/domain";
import { INVOICE_LINE_KINDS, lineAmount } from "@/lib/finance/forms";
import type { InvoicePrefill } from "@/lib/finance/scan";
import type { InvoiceDetail } from "@/lib/finance/types";
import { formatVND } from "@/lib/format";

type DraftLine = {
  key: number;
  kind: InvoiceLineKind;
  description: string;
  quantity: string;
  unit_price: number | null;
};

const blankLine = (key: number, kind: InvoiceLineKind): DraftLine => ({
  key,
  kind,
  description: "",
  quantity: "1",
  unit_price: null,
});

const amountOf = (line: DraftLine) =>
  lineAmount({
    kind: line.kind,
    quantity: Number(line.quantity.replace(",", ".")) || 0,
    unit_price: line.unit_price ?? 0,
  });

/**
 * Create or edit an invoice by hand (FR-BL03): guest, date and lines (room,
 * service, discount, other). The total is computed as you type, with the
 * same formula the database uses.
 */
export function InvoiceForm({
  invoice,
  prefill,
  today,
  onDone,
}: {
  invoice?: InvoiceDetail;
  /** Values read from a photo of an invoice (FR-F08), for a new invoice. */
  prefill?: InvoicePrefill;
  today: string;
  onDone: (state: FormState) => void;
}) {
  const { state, pending, onSubmit, errors } = useSubmit(saveInvoice, onDone);
  const startLines = invoice?.lines ?? prefill?.lines ?? [];
  const [lines, setLines] = useState<DraftLine[]>(() =>
    startLines.length
      ? startLines.map((line, index) => ({
          key: index,
          kind: line.kind,
          description: line.description,
          quantity: String(line.quantity),
          unit_price: line.unit_price,
        }))
      : [blankLine(0, "room")],
  );
  // Keys for lines added later; only read in event handlers.
  const lastKey = useRef(Math.max(1, startLines.length));
  const addLine = (kind: InvoiceLineKind) => {
    const key = ++lastKey.current;
    setLines((current) => [...current, blankLine(key, kind)]);
  };
  const total = lines.reduce((sum, line) => sum + amountOf(line), 0);
  const paid = invoice?.paid ?? 0;

  const update = (key: number, patch: Partial<DraftLine>) =>
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    );

  return (
    <form onSubmit={onSubmit} className="space-y-4 px-4 pb-4">
      <input type="hidden" name="id" value={invoice?.id ?? ""} />
      <input
        type="hidden"
        name="lines"
        value={JSON.stringify(
          lines.map(({ kind, description, quantity, unit_price }) => ({
            kind,
            description,
            quantity: Number(quantity.replace(",", ".")),
            unit_price: unit_price === null ? "" : String(unit_price),
          })),
        )}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="guest_name" label="Tên khách" error={errors.guest_name}>
          <Input
            id="guest_name"
            name="guest_name"
            defaultValue={invoice?.guest_name ?? prefill?.guest_name}
            required
            {...errorProps("guest_name", errors.guest_name)}
          />
        </Field>
        <Field id="issued_on" label="Ngày lập" error={errors.issued_on}>
          <Input
            id="issued_on"
            name="issued_on"
            type="date"
            defaultValue={invoice?.issued_on ?? prefill?.issued_on ?? today}
            required
            {...errorProps("issued_on", errors.issued_on)}
          />
        </Field>
      </div>
      <Field id="booking_code" label="Mã đặt phòng / phòng (không bắt buộc)">
        <Input
          id="booking_code"
          name="booking_code"
          defaultValue={invoice?.booking_code ?? ""}
          placeholder="Ví dụ: BK-2612-004 · P.101"
        />
      </Field>

      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-medium">Các dòng hóa đơn</legend>
        {lines.map((line, index) => (
          <div
            key={line.key}
            className="grid grid-cols-[1fr_auto] gap-2 rounded-md border p-3"
          >
            <div className="grid gap-2 sm:grid-cols-[8rem_1fr]">
              <NativeSelect
                aria-label={`Loại dòng ${index + 1}`}
                value={line.kind}
                onChange={(event) =>
                  update(line.key, {
                    kind: event.target.value as InvoiceLineKind,
                  })
                }
                options={INVOICE_LINE_KINDS.map((kind) => ({
                  value: kind,
                  label: INVOICE_LINE_KIND[kind],
                }))}
              />
              <Input
                aria-label={`Nội dung dòng ${index + 1}`}
                placeholder="Nội dung, ví dụ: Phòng 101, 2 đêm"
                value={line.description}
                onChange={(event) =>
                  update(line.key, { description: event.target.value })
                }
              />
              <div className="grid grid-cols-[5rem_1fr] gap-2 sm:col-span-2">
                <Input
                  aria-label={`Số lượng dòng ${index + 1}`}
                  inputMode="decimal"
                  className="text-right tabular-nums"
                  value={line.quantity}
                  onChange={(event) =>
                    update(line.key, { quantity: event.target.value })
                  }
                />
                <MoneyInput
                  name={`unit_price_${line.key}`}
                  aria-label={`Đơn giá dòng ${index + 1}`}
                  placeholder="Đơn giá"
                  value={line.unit_price}
                  onValueChange={(value) =>
                    update(line.key, { unit_price: value })
                  }
                />
              </div>
              <p className="text-right text-xs text-muted-foreground tabular-nums sm:col-span-2">
                Thành tiền {formatVND(amountOf(line))}
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Xóa dòng ${index + 1}`}
              disabled={lines.length === 1}
              onClick={() =>
                setLines((current) => current.filter((l) => l.key !== line.key))
              }
            >
              <Trash2 aria-hidden />
            </Button>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => addLine("service")}
          >
            <Plus aria-hidden />
            Thêm dòng
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => addLine("discount")}
          >
            <Plus aria-hidden />
            Giảm giá
          </Button>
        </div>
        {errors.lines ? (
          <p role="alert" className="text-sm text-destructive">
            {errors.lines}
          </p>
        ) : null}
      </fieldset>

      <dl className="space-y-1 rounded-md bg-muted/40 p-3 text-sm tabular-nums">
        <div className="flex justify-between font-medium">
          <dt>Tổng cộng</dt>
          <dd>{formatVND(total)}</dd>
        </div>
        {paid > 0 ? (
          <div className="flex justify-between text-muted-foreground">
            <dt>Đã thu (không thể sửa thấp hơn)</dt>
            <dd>{formatVND(paid)}</dd>
          </div>
        ) : null}
      </dl>

      <div className="space-y-2">
        <Label htmlFor="note">Ghi chú</Label>
        <Textarea
          id="note"
          name="note"
          rows={2}
          defaultValue={invoice?.note ?? prefill?.note ?? ""}
        />
      </div>

      <FormMessage ok={state.ok} message={state.message} />
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Đang lưu..." : invoice ? "Lưu hóa đơn" : "Lập hóa đơn"}
      </Button>
    </form>
  );
}
