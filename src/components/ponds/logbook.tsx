"use client";

import { ArrowLeft, Printer } from "lucide-react";
import type { ReactNode } from "react";

import { RESORT_NAME } from "@/components/manager/brand";
import { NavLink } from "@/components/manager/nav-link";
import { Button } from "@/components/ui/button";
import { resultText } from "@/lib/finance/result";
import { formatKg } from "@/lib/fish/kg";
import { formatDate, formatVND } from "@/lib/format";
import { gramsText, type Logbook } from "@/lib/ponds/log";
import type { CropView } from "@/lib/ponds/view";
import { cn } from "@/lib/utils";

const CELL = "border border-black/50 px-1.5 py-1 align-top wrap-break-word";
/** Empty rows to go on by hand at the pond. */
const BLANK = 6;

/** On a phone six columns have no room: each row becomes a block that names its cells. */
const PHONE = {
  table: "not-print:max-md:block",
  head: "not-print:max-md:hidden",
  row: "not-print:max-md:block not-print:max-md:border-t not-print:max-md:border-black/20 not-print:max-md:py-2",
  cell: "not-print:max-md:block not-print:max-md:border-0 not-print:max-md:p-0 not-print:max-md:empty:hidden not-print:max-md:first:font-semibold not-print:max-md:not-first:before:text-black/60 not-print:max-md:not-first:before:content-[attr(data-name)]",
};

const whole = (value: number) => formatKg(Math.round(value));

/**
 * The log as the resort's own paper form "Nhật ký nuôi" (FR-N11): the same three parts and
 * the same columns, filled in from the log. White paper in the dark theme too.
 */
export function LogbookPaper({
  view: { board, pond, state },
  book,
}: {
  view: CropView;
  book: Logbook;
}) {
  const { crop } = board;
  const { cost, sold, fcr, feed } = state;
  const ended = state.stage === "ended";
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <NavLink
          href={`/fish/ponds/${crop.id}`}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground pointer-coarse:min-h-11"
        >
          <ArrowLeft aria-hidden className="size-4" />
          {pond.name}
        </NavLink>
        <Button onClick={() => window.print()}>
          <Printer aria-hidden />
          In hoặc lưu PDF
        </Button>
      </div>

      <article className="space-y-5 rounded-2xl bg-white p-4 text-sm text-black [color-scheme:light] shadow-card sm:p-8 print:rounded-none print:p-0 print:text-xs print:shadow-none print:[page:request]">
        <header className="space-y-1 text-center">
          <p>{RESORT_NAME}</p>
          <h1 className="font-display text-xl font-semibold">NHẬT KÝ NUÔI</h1>
          <p className="font-semibold">{pond.name}</p>
        </header>

        <dl className="grid grid-cols-2 border border-black/50 max-sm:grid-cols-1 print:grid-cols-2 [&>div]:border-black/50 [&>div]:px-2 [&>div]:py-1.5 [&>div:not(:first-child)]:border-t sm:[&>div:nth-child(2)]:border-t-0 print:[&>div:nth-child(2)]:border-t-0 sm:[&>div:nth-child(even)]:border-l print:[&>div:nth-child(even)]:border-l">
          <Fact name="Diện tích">{formatKg(pond.area_m2)} m²</Fact>
          <Fact name="Mật độ nuôi">
            {crop.stocked_count
              ? `${formatKg(Math.round(state.density * 10) / 10)} con/m²`
              : "........"}
          </Fact>
          <Fact name="Tổng lượng thả giống">
            {crop.stocked_count
              ? `${formatKg(crop.stocked_count)} con ${crop.species.toLowerCase()}, ${gramsText(crop.stocked_grams!)}/con`
              : "........"}
          </Fact>
          <Fact name="Ngày thả giống">
            {crop.stocked_on ? formatDate(crop.stocked_on) : "........"}
          </Fact>
        </dl>

        <Part title="I. Cải tạo, xử lý ao nuôi">
          <Sheet
            blank={ended ? 0 : BLANK}
            widths={["16%", "40%", "16%", "28%"]}
            head={["Ngày", "Nội dung thực hiện", "Số lượng", "Ghi chú"]}
            rows={book.preparation.map(({ day, what, amount, note }) => [
              day,
              what,
              amount,
              note,
            ])}
          />
        </Part>

        <Part title="Thông số cơ bản">
          <Sheet
            head={["Kiềm", "pH", "DO", "Fe", "NH₃, NO₂"]}
            rows={[["80–130", "7,5–8,5", "> 5 mg/L", "< 0,25", "< 0,5"]]}
            center
          />
        </Part>

        <Part title="II. Hoạt động nuôi">
          <Sheet
            blank={ended ? 0 : BLANK}
            widths={["15%", "17%", "11%", "16%", "22%", "19%"]}
            head={[
              "Ngày",
              "Loại thức ăn",
              "Tổng thức ăn",
              "Thuốc trộn",
              "Xử lý nước",
              "Ghi chú",
            ]}
            rows={book.days.map((day) => [
              <>
                {day.day}
                <span className="font-normal text-black/60 max-md:ml-2 md:block print:ml-0 print:block">
                  ngày {day.nth}
                </span>
              </>,
              day.feeds,
              day.kg,
              day.medicine,
              day.water,
              day.note,
            ])}
          />
        </Part>

        <Part title="III. Tổng kết ao nuôi">
          <Sheet
            widths={["45%", "55%"]}
            rows={[
              ["Tổng lượng thức ăn", `${whole(feed.kg)} kg`],
              [
                "Sản lượng đã bán",
                sold.kg > 0 ? `${whole(sold.kg)} kg` : "Chưa bán",
              ],
              [
                "Thức ăn cho 1 kg cá (FCR)",
                fcr === null ? "" : formatKg(Math.round(fcr * 100) / 100),
              ],
              [
                ended ? "Cỡ cá khi bán" : "Cỡ cá hiện nay (ước tính)",
                state.grams === null ? "" : gramsText(state.grams),
              ],
              ["Số ngày nuôi", state.day > 0 ? `${state.day} ngày` : ""],
              ["Tổng chi phí", formatVND(cost.total)],
              [
                "Giá thành 1 kg cá",
                cost.perKg === null ? "" : formatVND(cost.perKg),
              ],
              ["Tiền bán cá", sold.kg > 0 ? formatVND(sold.money) : ""],
              ["Lãi, lỗ", ended && sold.kg > 0 ? resultText(state.result) : ""],
              ["Rút kinh nghiệm", crop.lessons ?? ""],
            ]}
          />
        </Part>
      </article>
    </div>
  );
}

const Fact = ({ name, children }: { name: string; children: ReactNode }) => (
  <div>
    <dt className="inline font-semibold">{name}: </dt>
    <dd className="inline">{children}</dd>
  </div>
);

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="space-y-2">
    <h2 className="break-after-avoid font-semibold">{title}</h2>
    {children}
  </section>
);

/** A ruled table; on a phone a row with a head is a block of its own. */
function Sheet({
  head,
  rows,
  widths,
  blank = 0,
  center = false,
}: {
  head?: string[];
  rows: ReactNode[][];
  widths?: string[];
  /** Empty lines at the end. */
  blank?: number;
  center?: boolean;
}) {
  const columns = head?.length ?? rows[0].length;
  const phone = head && !center ? PHONE : null;
  return (
    <div>
      <table
        className={cn(
          "w-full table-fixed border-collapse tabular-nums",
          phone?.table,
          center && "text-center",
        )}
      >
        {widths ? (
          <colgroup>
            {widths.map((width, i) => (
              <col key={i} style={{ width }} />
            ))}
          </colgroup>
        ) : null}
        {head ? (
          <thead className={cn("table-header-group", phone?.head)}>
            <tr>
              {head.map((name) => (
                <th key={name} className={cn(CELL, "text-center")}>
                  {name}
                </th>
              ))}
            </tr>
          </thead>
        ) : null}
        <tbody className={phone?.table}>
          {rows.map((row, i) => (
            <tr key={i} className={cn("break-inside-avoid", phone?.row)}>
              {row.map((cell, j) => (
                <td
                  key={j}
                  data-name={head ? `${head[j]}: ` : undefined}
                  className={cn(
                    CELL,
                    j > 0 && "whitespace-pre-line",
                    phone?.cell,
                  )}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
          {Array.from({ length: blank }, (_, i) => (
            <tr key={`blank-${i}`} className="hidden print:table-row">
              {Array.from({ length: columns }, (_, j) => (
                <td key={j} className={cn(CELL, "h-7")} />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
