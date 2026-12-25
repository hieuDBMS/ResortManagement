import { factsOf, histogram, timeText } from "@/lib/fish/analysis";
import { formatKg } from "@/lib/fish/kg";
import type { Basket } from "@/lib/fish/types";
import { formatDate } from "@/lib/format";

/** "3 giờ 20 phút" */
const lasting = (minutes: number) =>
  [
    minutes >= 60 ? `${Math.floor(minutes / 60)} giờ` : "",
    minutes % 60 || minutes === 0 ? `${minutes % 60} phút` : "",
  ]
    .filter(Boolean)
    .join(" ");

/** The night in figures (FR-W09): how fast it went, and how heavy the baskets were. */
export function NightCard({ baskets }: { baskets: Basket[] }) {
  const facts = factsOf(baskets);
  if (!facts) return null;
  const bars = histogram(baskets);
  const most = Math.max(...bars.map((bar) => bar.count));
  const step = bars[0].to - bars[0].from;
  const lines: [string, string][] = [
    ["Từ lúc", `${timeText(facts.from)} đến ${timeText(facts.to)}`],
    ["Thời gian cân", lasting(facts.minutes)],
    // A handful of baskets says nothing about the speed.
    ...(facts.minutes >= 5
      ? [["Tốc độ", `${facts.perHour} rổ mỗi giờ`] as [string, string]]
      : []),
    ["Rổ trung bình", `${formatKg(facts.average)} kg`],
    [
      "Nhẹ nhất, nặng nhất",
      `${formatKg(facts.lightest)} và ${formatKg(facts.heaviest)} kg`,
    ],
  ];
  return (
    <section aria-labelledby="night-title" className="panel p-4 sm:p-5">
      <h2 id="night-title" className="font-semibold">
        Buổi cân
      </h2>
      <dl className="mt-2 divide-y text-sm tabular-nums">
        {lines.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 py-1.5">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-right">{value}</dd>
          </div>
        ))}
        {facts.days.length > 1
          ? facts.days.map((day) => (
              <div key={day.date} className="flex justify-between gap-4 py-1.5">
                <dt className="text-muted-foreground">
                  Ngày {formatDate(day.date)}
                </dt>
                <dd className="text-right">
                  {day.count} rổ, {formatKg(day.kg)} kg
                </dd>
              </div>
            ))
          : null}
      </dl>
      <h3 className="mt-4 text-sm font-medium">Số rổ theo cân nặng</h3>
      <ul className="mt-2 space-y-1 text-xs tabular-nums">
        {bars.map((bar) => (
          <li key={bar.from} className="flex items-center gap-2">
            <span className="w-16 shrink-0 text-right text-muted-foreground">
              {step === 1 ? bar.from : `${bar.from}–${bar.to - 1}`} kg
            </span>
            <span className="flex h-4 flex-1 items-center">
              <span
                className="h-full rounded-sm bg-primary/70"
                style={{ width: `${(bar.count / most) * 100}%` }}
              />
            </span>
            <span className="w-10 shrink-0">{bar.count} rổ</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
