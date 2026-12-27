"use client";

import { useState } from "react";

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
import type { BoxView } from "@/lib/fish/boxes";
import { formatKg, parseKg, sumKg } from "@/lib/fish/kg";
import { splitBoxes, splitGroups, type SplitRule } from "@/lib/fish/rearrange";
import { DEFAULT_BOX_SIZE, type Changes, type Lot } from "@/lib/fish/types";
import { newRequestId } from "@/lib/request-id";

type By = SplitRule["by"];
const LABEL: Record<By, string> = {
  kg: "Mỗi hộp đủ (kg)",
  baskets: "Mỗi hộp đủ (rổ)",
  pause: "Hộp mới khi nghỉ quá (phút)",
};
const SIZES: Record<By, string> = {
  kg: String(DEFAULT_BOX_SIZE.kg),
  baskets: String(DEFAULT_BOX_SIZE.baskets),
  pause: "10",
};

/**
 * Splits baskets into boxes after the fact (FR-W04): for a night when nobody tapped "new
 * box", or when the size of a box was wrong. Shows the boxes before anything changes.
 */
export function SplitDialog({
  lot,
  views,
  scope: initialScope,
  onChange,
  onClose,
}: {
  lot: Lot;
  views: BoxView[];
  /** A box, or "all". */
  scope: string;
  onChange: (changes: Changes, message: string) => void;
  onClose: () => void;
}) {
  const [scope, setScope] = useState(initialScope);
  const [by, setBy] = useState<By>(lot.box_rule === "kg" ? "kg" : "baskets");
  const [text, setText] = useState(
    lot.box_rule === "manual" ? SIZES.baskets : String(lot.box_size),
  );
  const size = parseKg(text, 100_000);
  const rule: SplitRule | null =
    size === null
      ? null
      : by === "pause"
        ? { by, minutes: size }
        : { by, size };
  const groups = rule ? splitGroups(views, scope, rule) : [];
  const total = (scope === "all" ? 0 : views.length - 1) + groups.length;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Chia lại hộp</DialogTitle>
          <DialogDescription>
            Chia theo đúng thứ tự đã cân. Số kg từng rổ không đổi, và có thể
            hoàn tác.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-x-3 gap-y-4 tiny:grid-cols-1">
          <Field id="split-scope" label="Chia">
            <NativeSelect
              id="split-scope"
              value={scope}
              onChange={(event) => setScope(event.target.value)}
              options={[
                { value: "all", label: "Cả đợt" },
                ...views.map((box) => ({
                  value: box.id,
                  label: `Chỉ hộp ${box.number} (${box.baskets.length} rổ)`,
                })),
              ]}
            />
          </Field>
          <Field id="split-by" label="Theo">
            <NativeSelect
              id="split-by"
              value={by}
              onChange={(event) => {
                const next = event.target.value as By;
                setBy(next);
                setText(SIZES[next]);
              }}
              options={[
                { value: "baskets", label: "Số rổ" },
                { value: "kg", label: "Số kg" },
                { value: "pause", label: "Lúc nghỉ giữa chừng" },
              ]}
            />
          </Field>
          <Field
            id="split-size"
            label={LABEL[by]}
            error={size === null ? "Nhập số lớn hơn 0." : undefined}
          >
            <Input
              id="split-size"
              inputMode="decimal"
              autoComplete="off"
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
          </Field>
        </div>
        <ol
          aria-label="Các hộp sau khi chia"
          className="grid max-h-56 grid-cols-3 gap-1.5 overflow-y-auto text-xs tabular-nums sm:grid-cols-4"
        >
          {groups.map(({ baskets }, index) => (
            <li
              key={baskets[0].id}
              className="rounded-lg border bg-card px-2 py-1.5"
            >
              <span className="text-muted-foreground">
                {scope === "all" ? `Hộp ${index + 1}` : `Phần ${index + 1}`}
              </span>
              <span className="block text-sm font-semibold">
                {formatKg(sumKg(baskets.map((b) => b.kg)))} kg
              </span>
              {baskets.length} rổ
            </li>
          ))}
        </ol>
        <Button
          size="lg"
          disabled={!rule || groups.length === 0}
          onClick={() => {
            if (!rule) return;
            onChange(
              splitBoxes({ views }, scope, rule, newRequestId, Date.now()),
              `Đã chia lại, giờ có ${total} hộp.`,
            );
            onClose();
          }}
        >
          Chia lại, cả đợt có {total} hộp
        </Button>
      </DialogContent>
    </Dialog>
  );
}
