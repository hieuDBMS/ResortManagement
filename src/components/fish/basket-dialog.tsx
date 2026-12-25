"use client";

import { Scissors, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Field, NativeSelect } from "@/components/finance/fields";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { timeText } from "@/lib/fish/analysis";
import type { BoxView } from "@/lib/fish/boxes";
import { formatKg, parseKg } from "@/lib/fish/kg";
import { changed, corrected, cutBox } from "@/lib/fish/rearrange";
import type { Basket, Changes } from "@/lib/fish/types";
import { newRequestId } from "@/lib/request-id";

/** Corrects one basket: its weight, its box, or takes it out of the count (FR-W04). */
export function BasketDialog({
  basket,
  views,
  onChange,
  onClose,
}: {
  basket: Basket;
  views: BoxView[];
  /** `message` says what was done, beside the button that undoes it. */
  onChange: (changes: Changes, message: string) => void;
  onClose: () => void;
}) {
  const box = views.find((view) => view.id === basket.box_id);
  const place = (box?.baskets.findIndex((b) => b.id === basket.id) ?? 0) + 1;
  const [text, setText] = useState(String(basket.kg).replace(".", ","));
  const [boxId, setBoxId] = useState(basket.box_id);
  const kg = parseKg(text);

  function done(changes: Changes, message: string) {
    onChange(changes, message);
    onClose();
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (kg === null) return;
    const now = Date.now();
    let next = basket;
    if (kg !== basket.kg) next = corrected(next, kg, now);
    if (boxId !== basket.box_id) next = changed(next, { box_id: boxId }, now);
    if (next === basket) return onClose();
    done(
      { baskets: [next] },
      `Đã sửa rổ ${formatKg(basket.kg)} kg${kg === basket.kg ? "" : ` thành ${formatKg(kg)} kg`}.`,
    );
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>
            Rổ {place} · hộp {box?.number}
          </DialogTitle>
          <DialogDescription>
            Cân lúc {timeText(basket.weighed_at)}
            {basket.first_kg !== undefined
              ? `, lúc đầu ghi ${formatKg(basket.first_kg)} kg`
              : ""}
            .
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <Field
            id="basket-kg"
            label="Số kg"
            error={kg === null ? "Nhập số kg, ví dụ 15,5." : undefined}
          >
            <Input
              id="basket-kg"
              inputMode="decimal"
              autoComplete="off"
              autoFocus
              onFocus={(event) => event.target.select()}
              value={text}
              onChange={(event) => setText(event.target.value)}
              className="h-14 text-center text-3xl font-semibold tabular-nums md:text-3xl pointer-coarse:h-14"
            />
          </Field>
          {views.length > 1 ? (
            <Field id="basket-box" label="Hộp">
              <NativeSelect
                id="basket-box"
                value={boxId}
                onChange={(event) => setBoxId(event.target.value)}
                options={views.map((view) => ({
                  value: view.id,
                  label: `Hộp ${view.number} · ${view.baskets.length} rổ, ${formatKg(view.kg)} kg`,
                }))}
              />
            </Field>
          ) : null}
          <Button type="submit" size="lg" className="w-full">
            Lưu
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              className="text-destructive"
              onClick={() =>
                done(
                  {
                    baskets: [
                      changed(basket, { deleted_at: Date.now() }, Date.now()),
                    ],
                  },
                  `Đã bỏ rổ ${formatKg(basket.kg)} kg.`,
                )
              }
            >
              <Trash2 aria-hidden />
              Bỏ rổ này
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!box || place <= 1}
              title="Từ rổ này trở đi sang một hộp mới"
              onClick={() =>
                box &&
                done(
                  cutBox({ views }, box, basket.id, newRequestId(), Date.now()),
                  `Từ rổ ${place} trở đi đã sang hộp ${box.number + 1}.`,
                )
              }
            >
              <Scissors aria-hidden />
              Tách từ đây
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
