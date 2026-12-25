"use client";

import {
  ChevronDown,
  Layers,
  Merge,
  RotateCcw,
  SplitSquareHorizontal,
} from "lucide-react";
import { useState } from "react";

import { NativeSelect, PriceInput } from "@/components/finance/fields";
import { SheetGrid } from "@/components/fish/sheet-grid";
import { StatusBadge } from "@/components/manager/status-badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { timeText } from "@/lib/fish/analysis";
import { byTime, sheetsOf, type BoxView } from "@/lib/fish/boxes";
import { compareBox, compareLot } from "@/lib/fish/compare";
import { formatKg, formatKgDiff, roundKg } from "@/lib/fish/kg";
import { fullPrice, MAX_PRICE, MAX_WEIGHT, upTo } from "@/lib/fish/money";
import { changed, mergeBoxes } from "@/lib/fish/rearrange";
import type { LotState } from "@/lib/fish/store";
import type { Basket, BoxPatch, Changes } from "@/lib/fish/types";
import { cn } from "@/lib/utils";

/** The boxes with their 25-basket tables, and the trader's figures beside ours. */
export function BoxesCard({
  state,
  locked,
  onChange,
  onPick,
  onSplit,
  onNewLot,
}: {
  state: LotState;
  /** Nobody may change weights now: closed, or the reader is no manager. */
  locked: boolean;
  onChange: (changes: Changes, message?: string) => void;
  onPick: (basket: Basket) => void;
  /** A box, or "all". */
  onSplit: (scope: string) => void;
  onNewLot: (from: BoxView) => void;
}) {
  const { lot, views, baskets, canWrite } = state;
  const [open, setOpen] = useState<string | null>(null);
  const compared = compareLot(views);
  const removed = baskets.filter((b) => b.deleted_at).sort(byTime);
  const grades = lot.pricing.mode === "grade" ? lot.pricing.grades : [];

  return (
    <section aria-labelledby="boxes-title" className="panel">
      <header className="flex flex-wrap items-center gap-2 px-4 pt-4 pb-3 sm:px-5">
        <h2 id="boxes-title" className="flex-1 font-semibold">
          {views.length} hộp
        </h2>
        {compared.boxes > 0 ? (
          <StatusBadge
            tone={
              compared.kg === 0 && compared.count === 0 ? "good" : "warning"
            }
            label={
              compared.kg === 0 && compared.count === 0
                ? `Khớp lái ${compared.boxes}/${views.length} hộp`
                : `Lệch lái ${formatKgDiff(compared.kg)} kg`
            }
          />
        ) : null}
        {locked || views.length === 0 ? null : (
          <Button variant="outline" size="sm" onClick={() => onSplit("all")}>
            <SplitSquareHorizontal aria-hidden />
            Chia lại hộp
          </Button>
        )}
      </header>
      {views.length === 0 ? (
        <p className="border-t px-4 py-8 text-center text-sm text-muted-foreground">
          Chưa có rổ nào.
        </p>
      ) : null}
      <ul className="divide-y border-t">
        {views.map((box, index) => (
          <li key={box.id}>
            <button
              type="button"
              aria-expanded={open === box.id}
              onClick={() => setOpen(open === box.id ? null : box.id)}
              className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-5"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary font-semibold tabular-nums">
                {box.number}
              </span>
              <span className="min-w-0 flex-1 text-sm">
                <span className="block truncate font-medium">
                  {box.baskets.length} rổ
                  {grades.length > 1
                    ? ` · ${(grades.find((g) => g.id === box.grade) ?? grades[0]).name}`
                    : ""}
                </span>
                <span className="block truncate text-xs text-muted-foreground tabular-nums">
                  TB {formatKg(roundKg(box.kg / box.baskets.length))} kg ·{" "}
                  {timeText(box.baskets[0].weighed_at)}–
                  {timeText(box.baskets.at(-1)!.weighed_at)}
                </span>
              </span>
              <span className="text-right tabular-nums">
                <span className="block font-semibold">
                  {formatKg(box.kg)} kg
                </span>
                {box.trader_kg !== null ? (
                  <span
                    className={cn(
                      "block text-xs",
                      box.trader_kg === box.kg
                        ? "text-muted-foreground"
                        : "font-medium text-destructive",
                    )}
                  >
                    {box.trader_kg === box.kg
                      ? "khớp lái"
                      : `lệch ${formatKgDiff(roundKg(box.kg - box.trader_kg))}`}
                  </span>
                ) : null}
              </span>
              <ChevronDown
                aria-hidden
                className={cn(
                  "size-4 shrink-0 text-muted-foreground transition-transform",
                  open === box.id && "rotate-180",
                )}
              />
            </button>
            {open === box.id ? (
              <div className="space-y-4 px-4 pt-1 pb-5 sm:px-5">
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {sheetsOf(box.baskets).map((sheet) => (
                    <figure key={sheet.start} className="space-y-1.5">
                      <figcaption className="flex justify-between text-xs text-muted-foreground tabular-nums">
                        <span>
                          Rổ {sheet.start + 1}–
                          {Math.min(sheet.start + 25, box.baskets.length)}
                        </span>
                        <span className="font-semibold text-foreground">
                          {formatKg(sheet.kg)} kg
                        </span>
                      </figcaption>
                      <SheetGrid
                        sheet={sheet}
                        onPick={locked ? undefined : onPick}
                      />
                    </figure>
                  ))}
                </div>
                {canWrite ? (
                  <BoxDetails
                    box={box}
                    grades={grades}
                    locked={locked}
                    onChange={(patch) =>
                      onChange({ boxes: { [box.id]: patch } })
                    }
                  />
                ) : null}
                {locked ? null : (
                  <div className="flex flex-wrap gap-2">
                    {index > 0 ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          onChange(
                            mergeBoxes(box, views[index - 1], Date.now()),
                            `Đã gộp hộp ${box.number} vào hộp ${views[index - 1].number}.`,
                          )
                        }
                      >
                        <Merge aria-hidden />
                        Gộp vào hộp {views[index - 1].number}
                      </Button>
                    ) : null}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onSplit(box.id)}
                    >
                      <SplitSquareHorizontal aria-hidden />
                      Chia hộp này
                    </Button>
                    {index > 0 ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onNewLot(box)}
                      >
                        <Layers aria-hidden />
                        Từ hộp này là đợt khác
                      </Button>
                    ) : null}
                  </div>
                )}
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {removed.length > 0 ? (
        <details className="border-t px-4 py-3 text-sm sm:px-5">
          <summary className="cursor-pointer text-muted-foreground">
            Đã bỏ {removed.length} rổ
          </summary>
          <ul className="mt-2 flex flex-wrap gap-2">
            {removed.map((basket) => (
              <li key={basket.id}>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={locked}
                  title={`Cân lúc ${timeText(basket.weighed_at)}. Bấm để lấy lại`}
                  onClick={() =>
                    onChange(
                      {
                        baskets: [
                          changed(basket, { deleted_at: null }, Date.now()),
                        ],
                      },
                      `Đã lấy lại rổ ${formatKg(basket.kg)} kg.`,
                    )
                  }
                >
                  <RotateCcw aria-hidden />
                  {formatKg(basket.kg)} kg
                </Button>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}

function BoxDetails({
  box,
  grades,
  locked,
  onChange,
}: {
  box: BoxView;
  grades: { id: string; name: string; price: number | null }[];
  locked: boolean;
  onChange: (patch: BoxPatch) => void;
}) {
  const { count, kg, hint } = compareBox(box);
  const id = (name: string) => `${name}-${box.id}`;
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor={id("count")}>Lái ghi (rổ)</Label>
          <PriceInput
            id={id("count")}
            unit="rổ"
            value={box.trader_baskets}
            onValueChange={(value) =>
              onChange({
                trader_baskets:
                  value === null ? null : upTo(100_000, Math.round(value)),
              })
            }
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={id("kg")}>Lái ghi (kg)</Label>
          <PriceInput
            id={id("kg")}
            unit="kg"
            value={box.trader_kg}
            onValueChange={(value) =>
              onChange({ trader_kg: upTo(MAX_WEIGHT, value) })
            }
          />
        </div>
        {grades.length > 1 ? (
          <div className="space-y-1.5">
            <Label htmlFor={id("grade")}>Loại cá</Label>
            <NativeSelect
              id={id("grade")}
              disabled={locked}
              value={box.grade}
              onChange={(event) => onChange({ grade: event.target.value })}
              options={grades.map(({ id: value, name }) => ({
                value,
                label: name,
              }))}
            />
          </div>
        ) : null}
        {grades.length > 0 ? (
          <div className="space-y-1.5">
            <Label htmlFor={id("price")}>Giá riêng hộp này</Label>
            <PriceInput
              id={id("price")}
              disabled={locked}
              value={box.price}
              placeholder="Như giá chung"
              onValueChange={(price) =>
                onChange({
                  price:
                    price === null ? null : upTo(MAX_PRICE, Math.round(price)),
                })
              }
              onBlur={() =>
                box.price !== null && box.price !== fullPrice(box.price)
                  ? onChange({ price: fullPrice(box.price) })
                  : undefined
              }
            />
          </div>
        ) : null}
      </div>
      {count || kg ? (
        <p role="status" className="text-sm">
          <span className="font-medium">
            {count
              ? `${count > 0 ? "Mình hơn" : "Mình thiếu"} ${Math.abs(count)} rổ. `
              : ""}
            {kg
              ? `Mình ${kg > 0 ? "hơn" : "thiếu"} ${formatKg(Math.abs(kg))} kg. `
              : ""}
          </span>
          <span className="text-muted-foreground">{hint}</span>
        </p>
      ) : box.trader_kg !== null ? (
        <p role="status" className="text-sm text-muted-foreground">
          Khớp với số của lái.
        </p>
      ) : null}
    </div>
  );
}
