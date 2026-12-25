"use client";

import { useState, type FormEvent } from "react";

import { Field, MoneyInput } from "@/components/finance/fields";
import { BoxRuleFields } from "@/components/fish/weigh-dialogs";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { fullPrice, MAX_PRICE, upTo } from "@/lib/fish/money";
import type { Lot, LotPatch } from "@/lib/fish/types";

/**
 * Who buys, from which pond, and when a box is full (FR-W01). Everything may stay empty:
 * the fish does not wait for a form.
 */
export function LotForm({
  lot,
  isNew = false,
  buyers = [],
  onSave,
  onClose,
}: {
  lot: Lot;
  isNew?: boolean;
  /** Names used before. */
  buyers?: string[];
  onSave: (patch: LotPatch) => void;
  onClose: () => void;
}) {
  const [values, setValues] = useState<LotPatch>({});
  const now = { ...lot, ...values };
  const change = (patch: LotPatch) =>
    setValues((before) => ({ ...before, ...patch }));
  const [main, ...rest] = now.pricing.grades;

  const text = (name: "buyer_name" | "buyer_phone" | "vehicle" | "pond") => (
    <Input
      id={name}
      value={now[name] ?? ""}
      maxLength={40}
      autoComplete="off"
      inputMode={name === "buyer_phone" ? "tel" : undefined}
      list={name === "buyer_name" ? "fish-buyers" : undefined}
      onChange={(event) => change({ [name]: event.target.value || null })}
    />
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    onSave(values);
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isNew ? "Đợt cân mới" : "Thông tin đợt cân"}
          </DialogTitle>
          <DialogDescription>
            Điền sau cũng được, không ô nào bắt buộc.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-2 gap-x-3 gap-y-4 tiny:grid-cols-1">
            <div className="col-span-2 tiny:col-span-1">
              <Field id="buyer_name" label="Thương lái">
                {text("buyer_name")}
              </Field>
            </div>
            <Field id="lot_date" label="Ngày">
              <Input
                id="lot_date"
                type="date"
                required
                value={now.lot_date}
                onChange={(event) => change({ lot_date: event.target.value })}
              />
            </Field>
            {isNew && now.pricing.mode !== "lump" ? (
              <Field id="price" label={`Giá ${main.name.toLowerCase()} (1 kg)`}>
                <MoneyInput
                  id="price"
                  value={main.price}
                  onValueChange={(price) =>
                    change({
                      pricing: {
                        ...now.pricing,
                        grades: [
                          { ...main, price: upTo(MAX_PRICE, price) },
                          ...rest,
                        ],
                      },
                    })
                  }
                  onBlur={() =>
                    main.price === null
                      ? undefined
                      : change({
                          pricing: {
                            ...now.pricing,
                            grades: [
                              { ...main, price: fullPrice(main.price) },
                              ...rest,
                            ],
                          },
                        })
                  }
                />
              </Field>
            ) : null}
            <Field id="vehicle" label="Xe">
              {text("vehicle")}
            </Field>
            <Field id="pond" label="Ao">
              {text("pond")}
            </Field>
            <Field id="buyer_phone" label="Số điện thoại">
              {text("buyer_phone")}
            </Field>
          </div>
          <datalist id="fish-buyers">
            {buyers.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          <BoxRuleFields
            rule={now.box_rule}
            size={now.box_size}
            onChange={change}
          />
          {isNew ? null : (
            <Field id="note" label="Ghi chú">
              <Textarea
                id="note"
                maxLength={1000}
                value={now.note ?? ""}
                onChange={(event) =>
                  change({ note: event.target.value || null })
                }
              />
            </Field>
          )}
          <Button type="submit" size="lg" className="w-full">
            {isNew ? "Bắt đầu cân" : "Lưu"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
