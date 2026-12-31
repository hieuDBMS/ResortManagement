"use client";

import { Check, Circle } from "lucide-react";

import { ResultText } from "@/components/finance/result";
import { NavLink } from "@/components/manager/nav-link";
import { Line } from "@/components/ponds/fish-card";
import { PondPanel } from "@/components/ponds/parts";
import { Button } from "@/components/ui/button";
import { formatKg } from "@/lib/fish/kg";
import { formatDate, formatVND } from "@/lib/format";
import { dayMonth } from "@/lib/calendar";
import { COST_KINDS } from "@/lib/ponds/crop";
import { gramsText, KIND_NAMES } from "@/lib/ponds/log";
import type { Measure } from "@/lib/ponds/types";
import type { CropView } from "@/lib/ponds/view";
import { MEASURES } from "@/lib/ponds/water";
import { cn } from "@/lib/utils";

/** What the crop cost, and what it brought (FR-N10). It writes nothing into the money book. */
export function CostCard({ view: { board, state } }: { view: CropView }) {
  const { cost, sold, sales } = state;
  return (
    <PondPanel id="cost-title" title="Chi phí và giá thành">
      <p className="text-3xl font-semibold tracking-tight tabular-nums">
        {formatVND(cost.total)}
      </p>
      <p className="mt-1 text-sm text-muted-foreground tabular-nums">
        {cost.perKg !== null
          ? `Giá thành 1 kg cá: ${formatVND(cost.perKg)}`
          : state.stage === "ended"
            ? "Chưa ghi bán cá nên chưa có giá thành."
            : `Giá thành 1 kg có khi cá đạt ${gramsText(board.crop.target_grams / 2)}.`}
      </p>
      <dl className="mt-3 divide-y text-sm">
        {cost.seed !== null ? (
          <Line label="Cá giống">{formatVND(cost.seed)}</Line>
        ) : null}
        {COST_KINDS.map((kind) =>
          cost.kinds[kind] ? (
            <Line
              key={kind}
              label={kind === "cost" ? "Điện, công, khác" : NAMES[kind]}
            >
              {formatVND(cost.kinds[kind])}
            </Line>
          ) : null,
        )}
        {sales.length > 0 ? (
          <Line label={`Đã bán ${formatKg(sold.kg)} kg`}>
            {formatVND(sold.money)}
          </Line>
        ) : null}
        {state.stage === "ended" && sales.length > 0 ? (
          <Line label="Kết quả của vụ" strong>
            <ResultText net={state.result} />
          </Line>
        ) : null}
      </dl>
      <p className="mt-3 text-xs text-pretty text-muted-foreground">
        {cost.unpriced > 0
          ? `Còn ${cost.unpriced} dòng chưa ghi giá nên giá thành thật cao hơn. `
          : ""}
        {sold.unpriced > 0 ? `${sold.unpriced} lần bán chưa có giá. ` : ""}
        Chỉ để tính giá thành. Tiền chi thật ghi ở{" "}
        <NavLink
          href="/fish/money"
          className="font-medium text-foreground underline underline-offset-4"
        >
          Thu chi tôm, cá
        </NavLink>
        .
      </p>
    </PondPanel>
  );
}

const NAMES = {
  ...KIND_NAMES,
  feed: "Thức ăn",
  medicine: "Thuốc, vitamin",
  prepare: "Cải tạo ao",
};

const names = (measures: Measure[]) =>
  measures.map((measure) => MEASURES[measure].short).join(", ");

/** The way to water that young fish survive in (FR-N03): what is done, and what comes next. */
export function PreparationCard({
  preparation,
  onStep,
  onStock,
}: {
  preparation: NonNullable<CropView["preparation"]>;
  /** Left out for people who only read. */
  onStep?: (step: string) => void;
  onStock?: () => void;
}) {
  const { steps, water } = preparation;
  const done = steps.filter((step) => step.done).length;
  return (
    <PondPanel
      id="prepare-title"
      title="Cải tạo ao"
      aside={
        <span className="text-sm text-muted-foreground tabular-nums">
          {done}/{steps.length} việc
        </span>
      }
    >
      <ol className="divide-y divide-border/60">
        {steps.map((step) => (
          <li key={step.id} className="flex items-start gap-3 py-3 first:pt-0">
            {step.done ? (
              <Check aria-hidden className="mt-0.5 size-5 shrink-0" />
            ) : (
              <Circle
                aria-hidden
                className="mt-0.5 size-5 shrink-0 text-muted-foreground/60"
              />
            )}
            <div className="min-w-0 flex-1">
              <p
                className={cn(
                  "text-sm font-medium",
                  step.done && "text-muted-foreground",
                )}
              >
                {step.title}
                {step.done ? (
                  <span className="font-normal">
                    {" "}
                    · xong {dayMonth(step.done)}
                  </span>
                ) : null}
              </p>
              {step.done ? null : (
                <p className="mt-1 text-sm text-pretty text-muted-foreground">
                  {step.how}
                </p>
              )}
            </div>
            {onStep && !step.done ? (
              <Button
                size="sm"
                variant="outline"
                aria-label={`Ghi đã làm: ${step.title}`}
                onClick={() => onStep(step.id)}
              >
                Đã làm
              </Button>
            ) : null}
          </li>
        ))}
      </ol>
      <div className="mt-2 space-y-3 border-t pt-4">
        <p className="text-sm text-pretty text-muted-foreground">
          {water.ready
            ? "Nước đã đạt: pH, kiềm và sắt đều trong khoảng tốt."
            : [
                "Thả giống khi pH 7,5–8,5, kiềm 80–130, sắt dưới 0,25.",
                water.missing.length > 0 && `Chưa đo: ${names(water.missing)}.`,
                water.wrong.length > 0 && `Chưa đạt: ${names(water.wrong)}.`,
              ]
                .filter(Boolean)
                .join(" ")}
        </p>
        {onStock ? (
          <Button
            className="w-full"
            variant={water.ready ? "default" : "outline"}
            onClick={onStock}
          >
            Ghi ngày thả cá giống
          </Button>
        ) : null}
      </div>
    </PondPanel>
  );
}

/** What keeps the price up when the trader comes (FR-N09). */
export function SaleCard({
  view: { state, beforeSale },
  onSell,
}: {
  view: CropView;
  onSell?: () => void;
}) {
  return (
    <PondPanel
      id="sale-title"
      title="Trước khi bán"
      aside={
        onSell ? (
          <Button size="sm" variant="outline" onClick={onSell}>
            Ghi bán cá
          </Button>
        ) : null
      }
    >
      <ol className="list-decimal space-y-2 pl-5 text-sm text-pretty text-muted-foreground">
        {beforeSale.map((step, i) => (
          <li
            key={step}
            className={cn(
              i === 0 && state.withdrawal && "font-medium text-foreground",
            )}
          >
            {step}
          </li>
        ))}
      </ol>
    </PondPanel>
  );
}

export function LessonsCard({
  lessons,
  endedOn,
  onEdit,
}: {
  lessons: string | null;
  endedOn: string;
  onEdit?: () => void;
}) {
  return (
    <PondPanel
      id="lessons-title"
      title="Rút kinh nghiệm"
      aside={
        onEdit ? (
          <Button size="sm" variant="outline" onClick={onEdit}>
            {lessons ? "Sửa" : "Viết"}
          </Button>
        ) : null
      }
    >
      <p
        className={cn(
          "text-sm text-pretty whitespace-pre-line",
          !lessons && "text-muted-foreground",
        )}
      >
        {lessons ?? "Chưa viết gì cho vụ sau."}
      </p>
      <p className="mt-3 text-xs text-muted-foreground">
        Kết thúc ngày {formatDate(endedOn)}
      </p>
    </PondPanel>
  );
}
