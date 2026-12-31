import type { ReactNode } from "react";

import { ReadingChart } from "@/components/charts/reading-chart";
import { StatusBadge } from "@/components/manager/status-badge";
import { PondPanel } from "@/components/ponds/parts";
import { Button } from "@/components/ui/button";
import { formatKg } from "@/lib/fish/kg";
import { resultText } from "@/lib/finance/result";
import { formatDate, formatVND } from "@/lib/format";
import { daysFrom } from "@/lib/ponds/growth";
import { growthLines } from "@/lib/ponds/lines";
import { gramsText } from "@/lib/ponds/log";
import type { CropView } from "@/lib/ponds/view";
import { cn } from "@/lib/utils";

/** More than this in a square metre of still water, and the fish run out of air at night. */
const HEAVY_LOAD = 1;

const wholeKg = (kg: number) => `${formatKg(Math.round(kg))} kg`;

/** How the fish grow, and when it pays to sell them (FR-N07, FR-N09). */
export function FishCard({
  view: { board, state, outlook },
  until,
  onSample,
}: {
  view: CropView;
  until: string;
  /** Left out for people who only read. */
  onSample?: () => void;
}) {
  const { target_grams, sale_price } = board.crop;
  const target = outlook?.target;
  const lines = growthLines(board, target?.day ?? until);
  const load = target?.load ?? state.load;
  if (!lines && !outlook) return null;
  // Nobody sells fingerlings: what a sale would bring is said from half the size on.
  const nearly = state.nearSize;
  const free = state.withdrawal?.until;
  return (
    <PondPanel
      id="fish-title"
      title="Cá lớn tới đâu"
      aside={
        onSample ? (
          <Button size="sm" variant="outline" onClick={onSample}>
            Cân mẫu
          </Button>
        ) : null
      }
    >
      {lines ? (
        <ReadingChart
          title="Cỡ cá (gam một con)"
          {...lines}
          band={[target_grams, null]}
          bandName={`Đủ cỡ bán: ${gramsText(target_grams)}`}
          format={gramsText}
          shown={Math.min(daysFrom(lines.from, until), lines.days - 1)}
        />
      ) : null}

      {state.slow ? (
        <p className="mt-4 flex items-start gap-2 text-sm text-pretty">
          <StatusBadge label="Lớn chậm" tone="warning" className="mt-px" />
          <span className="text-muted-foreground">
            Thường do pH, kiềm thấp hoặc thiếu ăn. Xem lại nước ao và lượng thức
            ăn mỗi ngày.
          </span>
        </p>
      ) : null}

      {outlook ? (
        <dl className="mt-4 divide-y border-t text-sm">
          <Line label="Lớn thêm mỗi ngày">
            {gramsText(state.gain)}
            {state.measured ? "" : " (mức thường, chưa cân mẫu)"}
          </Line>
          {target ? (
            <>
              <Line label={`Đạt cỡ ${gramsText(target_grams)}`}>
                {formatDate(target.day)}, còn {target.days} ngày
              </Line>
              <Line label="Khi đó trong ao có">
                khoảng {wholeKg(target.kg)}
              </Line>
              <Line label="Cần thêm thức ăn">
                khoảng {wholeKg(target.feed)}
              </Line>
              {target.result !== null ? (
                <Line label="Lãi lỗ dự kiến khi đó" strong>
                  {resultText(target.result)}
                </Line>
              ) : null}
            </>
          ) : (
            <Line label={`Cỡ bán ${gramsText(target_grams)}`}>
              {outlook.reached
                ? free
                  ? "Đã đạt"
                  : "Đã đạt, bán được"
                : "Cá gần như chưa lớn"}
            </Line>
          )}
          {free && outlook.sellOn === free ? (
            <Line label="Bán được từ" strong>
              {formatDate(free)}, chờ hết ngày ngưng thuốc
            </Line>
          ) : null}
          {nearly && !free && outlook.now.result !== null ? (
            <Line label="Nếu bán hết hôm nay">
              {resultText(outlook.now.result)}
            </Line>
          ) : null}
          {nearly ? (
            <Line label="Nuôi thêm 1 ngày">
              thêm {wholeKg(outlook.nextDay.kg)} cá, ăn{" "}
              {wholeKg(outlook.nextDay.feed)}
              {outlook.nextDay.money === null
                ? ""
                : outlook.nextDay.money >= 0
                  ? `, lời ${formatVND(outlook.nextDay.money)}`
                  : `, lỗ ${formatVND(-outlook.nextDay.money)}`}
            </Line>
          ) : null}
        </dl>
      ) : null}
      {outlook ? (
        <p className="mt-3 text-xs text-pretty text-muted-foreground">
          Số ước tính, đúng dần sau mỗi lần cân mẫu.
          {sale_price === null
            ? " Ghi giá bán dự kiến trong “Cá giống và kế hoạch” để thấy lãi lỗ."
            : ` Tính theo giá bán ${formatVND(sale_price)} một kg.`}
          {load > HEAVY_LOAD
            ? ` Ao sẽ có ${formatKg(Math.round(load * 10) / 10)} kg cá mỗi m²: cần quạt nước chạy đêm.`
            : ""}
        </p>
      ) : null}
    </PondPanel>
  );
}

export const Line = ({
  label,
  strong = false,
  children,
}: {
  label: string;
  strong?: boolean;
  children: ReactNode;
}) => (
  <div
    className={cn(
      "flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2",
      strong && "font-semibold",
    )}
  >
    <dt className={cn(!strong && "text-muted-foreground")}>{label}</dt>
    <dd className="ml-auto text-right tabular-nums">{children}</dd>
  </div>
);
