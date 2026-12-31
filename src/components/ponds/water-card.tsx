"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";

import { ReadingChart } from "@/components/charts/reading-chart";
import { toneDotClass } from "@/components/manager/status-badge";
import { PondPanel } from "@/components/ponds/parts";
import { Button } from "@/components/ui/button";
import { dayMonth } from "@/lib/calendar";
import { daysFrom } from "@/lib/ponds/growth";
import { latestOf, readingLines } from "@/lib/ponds/lines";
import type { CropView } from "@/lib/ponds/view";
import {
  formatReading,
  levelOf,
  MEASURES,
  MEASURE_ORDER,
  type Advice,
} from "@/lib/ponds/water";
import { cn } from "@/lib/utils";

/** After this many days a reading says little about the water of today. */
const OLD = 7;

/** The water against what tilapia need, what to do about it, and its way over time (FR-N05). */
export function WaterCard({
  view: { board, advice, state },
  until,
  onRead,
}: {
  view: CropView;
  /** Today, or the day on which the crop ended. */
  until: string;
  /** Left out for people who only read. */
  onRead?: () => void;
}) {
  const worst = advice.find(({ measure }) => measure in MEASURES)?.measure;
  const [chosen, setChosen] = useState(
    worst && worst !== "swing" && worst !== "rain" ? worst : "ph",
  );
  const lines = readingLines(board.water, chosen, until);
  const { name, unit, good, band } = MEASURES[chosen];
  const title = unit ? `${name} (${unit})` : name;
  const running = state.stage !== "ended";
  const latest = running ? board.latest : latestOf(board.water);

  return (
    <PondPanel
      id="water-title"
      title="Nước ao"
      aside={
        onRead ? (
          <Button size="sm" variant="outline" onClick={onRead}>
            Ghi số đo
          </Button>
        ) : null
      }
    >
      <div
        role="group"
        aria-label="Chọn số đo để xem biểu đồ"
        className="grid grid-cols-2 gap-2 sm:grid-cols-4"
      >
        {MEASURE_ORDER.map((measure) => {
          const info = MEASURES[measure];
          const reading = latest[measure];
          const status = reading ? levelOf(measure, reading.value) : null;
          const old = running && reading && daysFrom(reading.day, until) > OLD;
          return (
            <button
              key={measure}
              type="button"
              aria-pressed={chosen === measure}
              onClick={() => setChosen(measure)}
              className={cn(
                "min-w-0 pressable rounded-xl border px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring",
                "hover:bg-accent/60 aria-pressed:border-primary/50 aria-pressed:bg-accent",
              )}
            >
              <span className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
                <span className="truncate">{info.short}</span>
                {reading ? (
                  <span className="shrink-0 tabular-nums">
                    {reading.day === until && running
                      ? "hôm nay"
                      : dayMonth(reading.day)}
                  </span>
                ) : null}
              </span>
              <span
                className={cn(
                  "block truncate text-lg leading-7 font-semibold tracking-tight tabular-nums",
                  (!reading || old) && "text-muted-foreground",
                )}
              >
                {reading ? formatReading(reading.value) : "—"}
                {reading && info.unit ? (
                  <span className="ml-1 text-xs font-normal text-muted-foreground">
                    {info.unit}
                  </span>
                ) : null}
              </span>
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                {status ? (
                  <>
                    <span
                      aria-hidden
                      className={cn(
                        "size-2 shrink-0 rounded-full",
                        toneDotClass(old ? "neutral" : status.tone),
                      )}
                    />
                    <span className="truncate text-foreground">
                      {old ? "Đo lại" : status.label}
                    </span>
                  </>
                ) : (
                  <span className="truncate">Tốt: {info.good}</span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      {advice.length > 0 ? <AdviceList advice={advice} /> : null}

      <div className="mt-5">
        <h3 className="mb-2 text-sm font-medium">
          {title}
          <span className="font-normal text-muted-foreground">
            {" "}
            · tốt: {good}
          </span>
        </h3>
        {lines ? (
          <ReadingChart
            // Another measure is another chart: what was pointed at belongs to the old one.
            key={chosen}
            title={title}
            {...lines}
            band={band}
            bandName="Khoảng tốt"
            format={formatReading}
          />
        ) : (
          <p className="grid h-44 place-items-center rounded-xl bg-muted/50 px-6 text-center text-sm text-pretty text-muted-foreground">
            Đo {name.toLowerCase() === "ph" ? "pH" : name.toLowerCase()} từ hai
            ngày trở lên thì đường lên xuống hiện ở đây.
          </p>
        )}
      </div>
    </PondPanel>
  );
}

/** What to do, with the amounts for this pond. The dangerous ones are open. */
export const AdviceList = ({ advice }: { advice: Advice[] }) => (
  <div className="mt-4 space-y-2">
    {advice.map(({ measure, level, title, steps }) => (
      <details
        key={measure}
        open={level === "bad"}
        className="group/advice rounded-xl border bg-card"
      >
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
          <span
            aria-hidden
            className={cn(
              "size-2 shrink-0 rounded-full",
              toneDotClass(level === "bad" ? "critical" : "warning"),
            )}
          />
          <span className="min-w-0 flex-1">
            <span className="sr-only">
              {level === "bad" ? "Cần xử lý ngay: " : "Cần để ý: "}
            </span>
            {title}
          </span>
          <ChevronDown
            aria-hidden
            className="size-4 shrink-0 text-muted-foreground transition-transform group-open/advice:rotate-180 motion-reduce:transition-none"
          />
        </summary>
        <ol className="list-decimal space-y-1.5 pr-3 pb-3 pl-8 text-sm text-pretty text-muted-foreground">
          {steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </details>
    ))}
  </div>
);
