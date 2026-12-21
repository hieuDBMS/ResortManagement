"use client";

import { useState } from "react";

import { saveSupplier } from "@/app/(manager)/inventory/actions";
import {
  errorProps,
  Field,
  FormFooter,
  FormMessage,
  SlowNote,
} from "@/components/finance/fields";
import { RecordSheet } from "@/components/finance/record-sheet";
import { useSubmit } from "@/components/finance/use-submit";
import { CheckRow } from "@/components/inventory/item-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Supplier } from "@/lib/inventory/types";
import { newRequestId } from "@/lib/request-id";

/** Adds or changes a supplier (FR-I08). Mount it to open it. */
export function SupplierEditor({
  defaults,
  onClose,
  onDone,
  onSaved,
}: {
  defaults: Partial<Supplier>;
  onClose: () => void;
  onDone: (message?: string) => void;
  /** Id of the saved supplier, e.g. to put a new one on the document. */
  onSaved?: (id: string) => void;
}) {
  const { state, pending, onSubmit, errors } = useSubmit(
    saveSupplier,
    (result) => {
      if (result.id) onSaved?.(result.id);
      onDone(result.message);
    },
  );
  const [requestId] = useState(newRequestId);

  /** A one-line field of the supplier. */
  const field = (
    name: keyof Supplier & string,
    label: string,
    props: React.ComponentProps<typeof Input> = {},
  ) => (
    <Field id={name} label={label} error={errors[name]}>
      <Input
        id={name}
        name={name}
        defaultValue={String(defaults[name] ?? "")}
        {...props}
        {...errorProps(name, errors[name])}
      />
    </Field>
  );

  return (
    <RecordSheet
      open
      onOpenChange={(open) => !open && !pending && onClose()}
      title={defaults.id ? "Sửa nhà cung cấp" : "Thêm nhà cung cấp"}
    >
      <form
        onSubmit={onSubmit}
        noValidate
        className="flex flex-1 flex-col gap-4 px-4"
      >
        <input type="hidden" name="id" value={defaults.id ?? ""} />
        <input type="hidden" name="request_id" value={requestId} />
        {field("name", "Tên nhà cung cấp", {
          placeholder: "Ví dụ: Đại lý bia Hải Âu",
          maxLength: 200,
        })}
        <div className="grid grid-cols-2 gap-4">
          {field("contact_name", "Người liên hệ")}
          {field("phone", "Điện thoại", { type: "tel" })}
        </div>
        {field("email", "Email", { type: "email" })}
        {field("address", "Địa chỉ")}
        <div className="grid grid-cols-2 gap-4">
          {field("tax_code", "Mã số thuế", { inputMode: "numeric" })}
          {field("payment_terms_days", "Hạn thanh toán (ngày)", {
            inputMode: "numeric",
            placeholder: "Ví dụ: 30",
          })}
        </div>
        <Field id="note" label="Ghi chú">
          <Textarea
            id="note"
            name="note"
            rows={2}
            defaultValue={defaults.note ?? ""}
          />
        </Field>
        {defaults.id ? (
          <CheckRow
            name="inactive"
            defaultChecked={defaults.is_active === false}
            label="Ngừng giao dịch"
            hint="Không hiện khi lập phiếu mới. Phiếu cũ giữ nguyên."
          />
        ) : null}
        <div aria-hidden className="-mt-4 flex-1" />
        <FormFooter>
          <FormMessage ok={state.ok} message={state.message} />
          <SlowNote pending={pending} />
          <Button type="submit" className="w-full" disabled={pending}>
            {pending
              ? "Đang lưu..."
              : defaults.id
                ? "Lưu thay đổi"
                : "Thêm nhà cung cấp"}
          </Button>
        </FormFooter>
      </form>
    </RecordSheet>
  );
}
