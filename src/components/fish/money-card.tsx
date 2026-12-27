"use client";

import { Plus, X } from "lucide-react";
import { useState } from "react";

import { Toggle } from "@/components/fish/weigh-dialogs";
import {
  Field,
  MoneyInput,
  NativeSelect,
  PriceInput,
} from "@/components/finance/fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatKg } from "@/lib/fish/kg";
import {
  deductionText,
  fullPrice,
  MAX_PRICE,
  MAX_SUM,
  MAX_WEIGHT,
  upTo,
  type Money,
} from "@/lib/fish/money";
import type {
  Grade,
  Lot,
  LotPatch,
  PriceMode,
  Pricing,
} from "@/lib/fish/types";
import { formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

const MODES: { value: PriceMode; label: string }[] = [
  { value: "grade", label: "Theo loại cá của từng hộp" },
  { value: "ratio", label: "Theo tỉ lệ cá loại 2 (%)" },
  { value: "split", label: "Theo số kg cá loại 2" },
  { value: "lump", label: "Bán mão, một giá cả đợt" },
];

const MAX_GRADES = 8;
const LETTERS = "abcdefghijklmnopqrstuvwxyz";

/** What the lot comes to (FR-W06): how it is worked out, and every step of it. */
export function MoneyCard({
  lot,
  money,
  locked,
  onLot,
  className,
}: {
  lot: Lot;
  money: Money;
  /** Closed, or the reader is no manager: figures only. */
  locked: boolean;
  onLot: (patch: LotPatch) => void;
  className?: string;
}) {
  const [editing, setEditing] = useState(false);
  const open = editing && !locked;
  const deduction = deductionText(money, lot);
  return (
    <section
      aria-labelledby="money-title"
      className={cn("panel p-4 sm:p-5", className)}
    >
      <header className="flex items-center justify-between gap-2">
        <h2 id="money-title" className="font-semibold">
          Tiền cá
        </h2>
        {locked ? null : (
          <Button
            variant="outline"
            size="sm"
            aria-expanded={open}
            onClick={() => setEditing(!editing)}
          >
            {open ? "Xong" : "Giá và trừ hao"}
          </Button>
        )}
      </header>

      <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">
        {money.total === null ? "Chưa có giá" : formatVND(money.total)}
      </p>
      {deduction ? (
        <p className="mt-1 text-sm text-muted-foreground tabular-nums">
          {deduction}
        </p>
      ) : null}

      {open ? <Terms lot={lot} onLot={onLot} /> : null}

      {money.lines.length > 0 ? (
        <dl className="mt-3 divide-y text-sm tabular-nums">
          {money.lines.map((line) => (
            <Row
              key={line.key}
              label={
                line.price === null
                  ? `${line.name} · ${formatKg(line.kg)} kg`
                  : `${line.name} · ${formatKg(line.kg)} kg × ${formatVND(line.price)}`
              }
              value={
                line.amount === null ? "chưa có giá" : formatVND(line.amount)
              }
            />
          ))}
          {money.average !== null && money.lines.length > 1 ? (
            <Row
              label="Bình quân 1 kg"
              value={formatVND(Math.round(money.average))}
              quiet
            />
          ) : null}
          {lot.advance > 0 && money.left !== null ? (
            <>
              <Row label="Đã đặt cọc" value={`−${formatVND(lot.advance)}`} />
              <Row label="Còn phải thu" value={formatVND(money.left)} strong />
            </>
          ) : null}
          {money.profit !== null ? (
            <>
              <Row label="Chi phí" value={`−${formatVND(lot.cost)}`} />
              <Row label="Còn lời" value={formatVND(money.profit)} strong />
            </>
          ) : null}
        </dl>
      ) : null}
    </section>
  );
}

function Row({
  label,
  value,
  strong = false,
  quiet = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
  quiet?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-baseline justify-between gap-x-4 py-2",
        strong && "font-semibold",
        quiet && "text-muted-foreground",
      )}
    >
      <dt className="min-w-0">{label}</dt>
      <dd className="ml-auto text-right">{value}</dd>
    </div>
  );
}

function Terms({ lot, onLot }: { lot: Lot; onLot: (patch: LotPatch) => void }) {
  const { pricing } = lot;
  const { mode, grades } = pricing;
  const set = (patch: Partial<Pricing>) =>
    onLot({ pricing: { ...pricing, ...patch } });
  const setGrade = (id: string, patch: Partial<Grade>) =>
    set({
      grades: grades.map((grade) =>
        grade.id === id ? { ...grade, ...patch } : grade,
      ),
    });

  function changeMode(next: PriceMode) {
    // A share or a weight of the lower grade says nothing without a lower grade.
    const needsSecond =
      (next === "ratio" || next === "split") && grades.length < 2;
    set({
      mode: next,
      grades: needsSecond
        ? [...grades, { id: "b", name: "Cá loại 2", price: null }]
        : grades,
    });
  }

  function addGrade() {
    const id = [...LETTERS].find((l) => !grades.some((g) => g.id === l));
    if (!id) return;
    const name = `Cá loại ${grades.length + 1}`;
    set({ grades: [...grades, { id, name, price: null }] });
  }

  const removeGrade = (id: string) =>
    set({ grades: grades.filter((grade) => grade.id !== id) });

  return (
    <div className="mt-4 space-y-4 rounded-xl border bg-secondary/40 p-3 sm:p-4">
      <Field id="price-mode" label="Cách tính tiền">
        <NativeSelect
          id="price-mode"
          value={mode}
          options={MODES}
          onChange={(event) => changeMode(event.target.value as PriceMode)}
        />
      </Field>

      {mode === "lump" ? (
        <Field id="lump" label="Giá cả đợt">
          <MoneyInput
            id="lump"
            value={pricing.lump ?? null}
            onValueChange={(lump) => set({ lump: upTo(MAX_SUM, lump) })}
          />
        </Field>
      ) : (
        <div className="space-y-2">
          {grades.map((grade, index) => {
            const shared = mode !== "grade" && index > 0;
            return (
              <div
                key={grade.id}
                role="group"
                aria-label={grade.name}
                className={cn(
                  "grid grid-cols-[minmax(0,1fr)_7.5rem_2.75rem] gap-2 tiny:grid-cols-[minmax(0,1fr)_6.5rem_2.75rem]",
                  // Name and cross above, share and price below.
                  shared && "pt-2",
                )}
              >
                {/* Kept when the field is left: a name is never empty on the way. */}
                <Input
                  key={grade.name}
                  aria-label="Tên loại cá"
                  defaultValue={grade.name}
                  maxLength={40}
                  className={cn(shared && "col-span-2")}
                  onBlur={(event) => {
                    const name = event.target.value.trim();
                    if (name === "") event.target.value = grade.name;
                    else if (name !== grade.name) setGrade(grade.id, { name });
                  }}
                />
                {shared ? (
                  <>
                    <RemoveGrade
                      name={grade.name}
                      onRemove={() => removeGrade(grade.id)}
                    />
                    <PriceInput
                      aria-label={
                        mode === "ratio"
                          ? `${grade.name}, phần trăm`
                          : `${grade.name}, số kg`
                      }
                      unit={mode === "ratio" ? "%" : "kg"}
                      value={(mode === "ratio" ? grade.pct : grade.kg) ?? null}
                      onValueChange={(value) =>
                        setGrade(
                          grade.id,
                          mode === "ratio"
                            ? { pct: upTo(100, value) }
                            : { kg: upTo(MAX_WEIGHT, value) },
                        )
                      }
                    />
                  </>
                ) : null}
                <MoneyInput
                  aria-label={`${grade.name}, giá 1 kg`}
                  value={grade.price}
                  onValueChange={(price) =>
                    setGrade(grade.id, { price: upTo(MAX_PRICE, price) })
                  }
                  onBlur={() =>
                    grade.price !== null &&
                    grade.price !== fullPrice(grade.price) &&
                    setGrade(grade.id, { price: fullPrice(grade.price) })
                  }
                />
                {index > 0 && !shared ? (
                  <RemoveGrade
                    name={grade.name}
                    onRemove={() => removeGrade(grade.id)}
                  />
                ) : null}
              </div>
            );
          })}
          {grades.length < MAX_GRADES ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addGrade}
            >
              <Plus aria-hidden />
              Thêm loại cá
            </Button>
          ) : null}
          {mode === "grade" && grades.length > 1 ? (
            <p className="text-xs text-muted-foreground">
              Mỗi hộp là một loại: chọn loại ngay trên màn hình cân.
            </p>
          ) : null}
        </div>
      )}

      {mode === "lump" ? null : (
        <Toggle
          checked={!pricing.exact}
          onChange={(whole) => set({ exact: whole ? undefined : true })}
          title="Bỏ số lẻ kg"
        >
          Chỉ tính tiền số kg tròn, như khi chốt với lái.
        </Toggle>
      )}

      <div className="grid grid-cols-2 gap-x-3 gap-y-4 tiny:grid-cols-1">
        <Field id="tare" label="Trừ bì (1 rổ)">
          <PriceInput
            id="tare"
            unit="kg"
            value={lot.tare_kg || null}
            onValueChange={(value) => onLot({ tare_kg: upTo(100, value ?? 0) })}
          />
        </Field>
        <Field id="shrink" label="Trừ hao">
          <PriceInput
            id="shrink"
            unit="%"
            value={lot.shrink_pct || null}
            onValueChange={(value) =>
              onLot({ shrink_pct: upTo(100, value ?? 0) })
            }
          />
        </Field>
        <Field id="advance" label="Lái đã đặt cọc">
          <MoneyInput
            id="advance"
            value={lot.advance || null}
            onValueChange={(value) =>
              onLot({ advance: upTo(MAX_SUM, value ?? 0) })
            }
          />
        </Field>
        <Field id="cost" label="Chi phí của mình">
          <MoneyInput
            id="cost"
            value={lot.cost || null}
            onValueChange={(value) =>
              onLot({ cost: upTo(MAX_SUM, value ?? 0) })
            }
          />
        </Field>
      </div>
    </div>
  );
}

function RemoveGrade({
  name,
  onRemove,
}: {
  name: string;
  onRemove: () => void;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={`Bỏ ${name}`}
      onClick={onRemove}
    >
      <X aria-hidden />
    </Button>
  );
}
