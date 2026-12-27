"use client";

import { useState, type ReactNode } from "react";

import { Field, NativeSelect } from "@/components/finance/fields";
import type { WeighOptions } from "@/components/fish/weigh-screen";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { usualBoxSize, type BoxView } from "@/lib/fish/boxes";
import { formatKg, parseKg } from "@/lib/fish/kg";
import {
  DEFAULT_BOX_SIZE,
  type BoxRule,
  type Grade,
  type Lot,
  type LotPatch,
} from "@/lib/fish/types";
import { cn } from "@/lib/utils";

/** All boxes, to go on with one of them. */
export function BoxesDialog({
  views,
  grades,
  current,
  onPick,
  onClose,
}: {
  views: BoxView[];
  grades: Grade[];
  current: string;
  onPick: (box: BoxView) => void;
  onClose: () => void;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Chọn hộp để ghi tiếp</DialogTitle>
          <DialogDescription>
            Số hộp tự đánh lại khi thêm, gộp hoặc bỏ hết rổ của một hộp.
          </DialogDescription>
        </DialogHeader>
        {views.length === 0 ? (
          <p className="text-sm text-muted-foreground">Chưa có rổ nào.</p>
        ) : (
          <ul className="space-y-1.5">
            {[...views].reverse().map((box) => (
              <li key={box.id}>
                <button
                  type="button"
                  aria-current={box.id === current || undefined}
                  onClick={() => onPick(box)}
                  className={cn(
                    "flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border bg-card px-4 text-left text-sm tabular-nums outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
                    box.id === current && "border-primary bg-accent",
                  )}
                >
                  <span className="font-semibold">
                    Hộp {box.number}
                    {grades.length > 1 ? (
                      <span className="font-normal text-muted-foreground">
                        {" "}
                        · {grades.find((g) => g.id === box.grade)?.name}
                      </span>
                    ) : null}
                  </span>
                  <span>
                    {box.baskets.length} rổ · {formatKg(box.kg)} kg
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

const RULES: { value: BoxRule; label: string }[] = [
  { value: "baskets", label: "Đủ số rổ thì tự sang hộp mới" },
  { value: "kg", label: "Đủ số kg thì tự sang hộp mới" },
  { value: "manual", label: "Tôi tự bấm sang hộp mới" },
];

/** When a box is full (FR-W03): also part of the form of a lot. */
export function BoxRuleFields({
  rule,
  size,
  views = [],
  onChange,
}: {
  rule: BoxRule;
  size: number;
  views?: BoxView[];
  onChange: (patch: Pick<Lot, "box_rule" | "box_size">) => void;
}) {
  const [text, setText] = useState(formatPlain(size));
  const usual = rule === "manual" ? null : usualBoxSize(views, rule);
  const set = (box_rule: BoxRule, box_size: number) =>
    onChange({ box_rule, box_size });
  return (
    <div className="space-y-3">
      <Field id="box-rule" label="Khi nào sang hộp mới">
        <NativeSelect
          id="box-rule"
          value={rule}
          options={RULES}
          onChange={(event) => {
            const next = event.target.value as BoxRule;
            const usualSize = next === "manual" ? size : DEFAULT_BOX_SIZE[next];
            setText(formatPlain(usualSize));
            set(next, usualSize);
          }}
        />
      </Field>
      {rule === "manual" ? null : (
        <Field
          id="box-size"
          label={rule === "kg" ? "Một hộp đầy ở (kg)" : "Một hộp đầy ở (rổ)"}
          error={
            parseKg(text, 100_000) === null ? "Nhập số lớn hơn 0." : undefined
          }
        >
          <Input
            id="box-size"
            inputMode="decimal"
            autoComplete="off"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              const next = parseKg(event.target.value, 100_000);
              if (next !== null) set(rule, next);
            }}
          />
        </Field>
      )}
      {usual !== null && usual !== size ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setText(formatPlain(usual));
            set(rule, usual);
          }}
        >
          Các hộp trước đầy ở khoảng {formatKg(usual)}{" "}
          {rule === "kg" ? "kg" : "rổ"}: dùng mức này
        </Button>
      ) : null}
    </div>
  );
}

const formatPlain = (value: number) => String(value).replace(".", ",");

/** What the phone does while weighing, and when a box is full. */
export function WeighSettings({
  lot,
  views,
  options,
  locked,
  onLot,
  onOptions,
  onClose,
}: {
  lot: Lot;
  views: BoxView[];
  options: WeighOptions;
  locked: boolean;
  onLot: (patch: LotPatch) => void;
  onOptions: (options: WeighOptions) => void;
  onClose: () => void;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Cài đặt khi cân</DialogTitle>
          <DialogDescription>
            Đổi mức đầy không đổi các hộp đã cân.
          </DialogDescription>
        </DialogHeader>
        {locked ? null : (
          <BoxRuleFields
            rule={lot.box_rule}
            size={lot.box_size}
            views={views}
            onChange={onLot}
          />
        )}
        <div className="space-y-1">
          <Toggle
            checked={options.quick}
            onChange={(quick) => onOptions({ ...options, quick })}
            title="Lưu nhanh"
          >
            Gõ đủ 2 số là ghi luôn, không cần bấm Lưu. Rổ dưới 10 kg gõ 08.
          </Toggle>
          <Toggle
            checked={options.speak}
            onChange={(speak) => onOptions({ ...options, speak })}
            title="Đọc to số kg"
          >
            Để thương lái và người cân cùng nghe số vừa ghi.
          </Toggle>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** A setting that is on or off, with a line about what it does. */
export function Toggle({
  checked,
  onChange,
  title,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  title: string;
  children: ReactNode;
}) {
  return (
    <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl py-2">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 size-5 shrink-0 accent-primary"
      />
      <span className="text-sm">
        <span className="block font-medium">{title}</span>
        <span className="text-muted-foreground">{children}</span>
      </span>
    </label>
  );
}
