import { Check } from "lucide-react";

import { Button } from "@/components/ui/button";
import { formatDays, formatHours } from "@/lib/attendance/days";
import {
  inTurns,
  OVERTIME_KINDS,
  RATE,
  turnName,
  type PayGroup,
  type Payroll,
  type PayRow,
  type PaySum,
} from "@/lib/attendance/payroll";
import { OVERTIME_KIND } from "@/lib/attendance/types";
import { monthPeriod } from "@/lib/finance/period";
import { formatPercent, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

/** The parts of the payroll screen that only show figures (FR-H14). */

/** What is still needed before pay can be worked out. */
export function SetupSteps({
  payroll,
  onOpen,
}: {
  payroll: Payroll;
  /** Not given to who only looks. */
  onOpen?: (sheet: "rules" | "salaries") => void;
}) {
  const { people, withoutSalary } = payroll.sum;
  const steps = [
    {
      sheet: "rules" as const,
      done: payroll.terms.rules !== null,
      title: "Quy tắc tính lương",
      hint: "Số ngày nghỉ mỗi tháng, hệ số tăng ca",
      action: "Đặt quy tắc",
    },
    {
      sheet: "salaries" as const,
      done: withoutSalary === 0,
      title: "Mức lương",
      hint: `Đã nhập ${people - withoutSalary}/${people} người`,
      action: "Nhập lương",
    },
  ];
  return (
    <section
      aria-labelledby="payroll-setup"
      className="rounded-2xl border border-border/70 bg-muted/50 p-3 sm:p-4"
    >
      <h2 id="payroll-setup" className="text-sm font-semibold">
        Còn thiếu để tính đủ lương
      </h2>
      <ol className="mt-3 grid gap-3 md:grid-cols-2">
        {steps.map((step, i) => (
          <li key={step.sheet} className="flex items-center gap-3 panel p-3">
            <span
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
                step.done ? "bg-status-good/15" : "bg-muted",
              )}
            >
              {step.done ? (
                <Check aria-label="Đã xong" className="size-4" />
              ) : (
                i + 1
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">{step.title}</span>
              <span className="block text-xs text-muted-foreground">
                {step.hint}
              </span>
            </span>
            {step.done || !onOpen ? null : (
              <Button size="sm" onClick={() => onOpen(step.sheet)}>
                {step.action}
              </Button>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

const PARTS = [
  { key: "days", label: "Lương ngày công", color: "bg-chart-1" },
  { key: "overtime", label: "Tăng ca", color: "bg-chart-2" },
] as const;

/** The total, what it is made of, and the attendance behind it. */
export function PayOverview({ payroll }: { payroll: Payroll }) {
  const { sum, terms, finished, closed_at } = payroll;
  const counted = terms.rules ? sum.people - sum.withoutSalary : 0;
  const known = counted > 0;
  const facts: Array<[string, string]> = [
    ["Nhân viên", String(sum.people)],
    ["Ngày công", formatDays(sum.work)],
    ["Tăng ca", `${formatHours(sum.overtimeMinutes)}h`],
    ["Nghỉ quá mức", `${formatDays(sum.over)} ngày`],
  ];
  return (
    <section
      aria-label="Tổng quan lương"
      className="grid gap-3 sm:gap-4 lg:grid-cols-3"
    >
      <div className="flex flex-col justify-between gap-5 panel p-5 lg:col-span-2">
        <div>
          <h2 className="text-sm text-muted-foreground">
            Tổng lương {monthPeriod(payroll.month).label.toLowerCase()}
          </h2>
          <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">
            {known ? formatVND(sum.total) : "Chưa tính được"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Đã tính {counted}/{sum.people} người
            {closed_at
              ? ""
              : finished
                ? " · chưa chốt công"
                : " · tạm tính theo ngày đã chấm"}
          </p>
        </div>
        <div className="space-y-3">
          <div
            aria-hidden
            className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-muted"
          >
            {PARTS.map(({ key, color }) =>
              sum[key] > 0 ? (
                <span
                  key={key}
                  className={color}
                  style={{ width: `${(sum[key] / sum.total) * 100}%` }}
                />
              ) : null,
            )}
          </div>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            {PARTS.map(({ key, label, color }) => (
              <div
                key={key}
                className="flex items-baseline justify-between gap-2 sm:block"
              >
                <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span
                    aria-hidden
                    className={cn("size-2 shrink-0 rounded-full", color)}
                  />
                  {label}
                </dt>
                <dd className="font-medium tabular-nums">
                  {known ? formatVND(sum[key]) : "–"}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border">
        {facts.map(([label, value]) => (
          <div key={label} className="flex flex-col justify-center bg-card p-4">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** A department at a glance; pressing it filters the list below. */
export function DepartmentCard({
  group,
  all,
  hasRules,
  pressed,
  onPress,
}: {
  group: PayGroup;
  all: PaySum;
  hasRules: boolean;
  pressed: boolean;
  onPress: () => void;
}) {
  const { sum } = group;
  const known = hasRules && sum.withoutSalary < sum.people;
  const present = sum.marked > 0 ? sum.work / sum.marked : 0;
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onPress}
      className={cn(
        "flex h-full w-full flex-col gap-3 panel p-4 text-left transition-colors outline-none hover:bg-accent/50 focus-visible:ring-[3px] focus-visible:ring-ring/50",
        pressed && "border-primary ring-1 ring-primary",
      )}
    >
      <span className="flex w-full items-start justify-between gap-3">
        <span>
          <span className="block font-semibold">{group.name}</span>
          <span className="block text-xs text-muted-foreground">
            {sum.people} người
          </span>
        </span>
        <span className="text-right">
          <span className="block font-semibold tabular-nums">
            {known ? formatVND(sum.total) : "Chưa tính"}
          </span>
          {known && all.total > 0 ? (
            <span className="block text-xs text-muted-foreground">
              {formatPercent(sum.total / all.total)} tổng lương
            </span>
          ) : null}
        </span>
      </span>
      <span className="flex w-full justify-between gap-3 border-t border-border/70 pt-3 text-xs">
        <DepartmentFact
          name={`Đi làm ${formatPercent(present)}`}
          value={`${formatDays(sum.work)}/${sum.marked} ngày`}
        />
        <DepartmentFact
          name="Tăng ca"
          value={`${formatHours(sum.overtimeMinutes)}h`}
        />
        <DepartmentFact
          name="Nghỉ quá mức"
          value={`${formatDays(sum.over)} ngày`}
        />
      </span>
    </button>
  );
}

function DepartmentFact({ name, value }: { name: string; value: string }) {
  return (
    <span className="whitespace-nowrap tabular-nums">
      <span className="block text-muted-foreground">{name} </span>
      <span className="mt-0.5 block text-sm font-semibold">{value}</span>
    </span>
  );
}

const vnd = (value: number) => formatVND(Math.round(value));

/** "2026-11" → "tháng 11/2026" */
const monthName = (month: string) => {
  const [year, number] = month.split("-");
  return `tháng ${Number(number)}/${year}`;
};

/** "26 công", or "30 buổi" for who is paid by the session (FR-H19). */
const workDone = (days: number, share: number) =>
  `${inTurns(days, share)} ${share === 1 ? "công" : turnName(share)}`;

/** What one symbol counts for, in words. Days off are named where they can be paid. */
function countsFor(
  { work, paid, off }: { work: number; paid: number; off: number },
  daysOffPaid: boolean,
  share: number,
) {
  const unit = turnName(share);
  const parts = [
    work > 0 ? workDone(work, share) : null,
    paid > work ? `${inTurns(paid - work, share)} ${unit} có lương` : null,
    daysOffPaid && off > 0 ? `${inTurns(off, share)} ${unit} nghỉ` : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" + ") : "Không tính lương";
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      <h4 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
      </h4>
      {children}
    </section>
  );
}

function Step({
  title,
  how,
  amount,
  strong,
}: {
  title: string;
  how?: string;
  amount?: number;
  strong?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt>
        <span className={cn("block", strong ? "font-semibold" : "font-medium")}>
          {title}
        </span>
        {how ? (
          <span className="block text-xs text-muted-foreground tabular-nums">
            {how}
          </span>
        ) : null}
      </dt>
      <dd className={cn("shrink-0 tabular-nums", strong && "font-semibold")}>
        {amount === undefined ? "" : formatVND(amount)}
      </dd>
    </div>
  );
}

/**
 * Each step from the salary to the pay of one person, so that the director can follow
 * it (FR-H14, FR-H16): the days by symbol, the days off, then the sums.
 */
export function HowItAddsUp({
  row,
  payroll,
}: {
  row: PayRow;
  payroll: Payroll;
}) {
  const { salary, daily, byDay, share, leave, pay, totals, marks, person } =
    row;
  const { rules } = payroll.terms;
  if (!rules || daily === null || !pay) {
    return (
      <p className="py-1 text-sm whitespace-normal text-muted-foreground">
        {rules
          ? "Người này chưa có mức lương nên chưa tính được lương."
          : "Chưa có quy tắc tính lương."}
      </p>
    );
  }
  const hourly = daily / rules.hours_per_day;
  const halves = row.off - totals.rest * share;
  const unit = turnName(share);
  /** What one of them is worth: a day, or a session. */
  const each = daily * share;
  /** Days as this person counts them: "2 ngày", or "2 buổi". */
  const turns = (days: number) => `${inTurns(days, share)} ${unit}`;
  const paid = rules.days_off_paid === true && !byDay;
  /** Paid only for the days worked, nothing else counts. */
  const counts = (of: { work: number; paid: number; off: number }) =>
    countsFor(byDay ? { ...of, paid: of.work } : of, paid, share);
  /** What is paid: "26 công", "2 ngày nghỉ có lương". */
  const paidDays = [
    workDone(totals.work, share),
    leave > 0 ? `${turns(leave)} phép, lễ` : null,
    row.paidOff > 0 ? `${turns(row.paidOff)} nghỉ có lương` : null,
  ].filter(Boolean);
  const marked = marks.reduce((n, mark) => n + mark.count, 0);

  const summary = [
    ...paidDays,
    totals.overtimeTotal > 0
      ? `${formatHours(totals.overtimeTotal)} giờ tăng ca`
      : null,
  ].filter(Boolean);

  return (
    <div className="max-w-2xl space-y-5 py-2 text-sm whitespace-normal">
      <p className="rounded-lg bg-muted/60 px-3 py-2">
        Trong {monthName(payroll.month)}, {person.full_name} được tính{" "}
        {summary.join(", ")}. Lương nhận:{" "}
        <strong className="tabular-nums">{formatVND(pay.total)}</strong>.
      </p>

      {totals.missing > 0 ? (
        <p className="text-sm text-muted-foreground">
          Còn {totals.missing} ngày chưa chấm công: lương còn thay đổi khi chấm
          xong.
        </p>
      ) : null}

      <Section title={`1. Chấm công ${monthName(payroll.month)}`}>
        <table className="w-full text-left tabular-nums">
          <thead className="text-xs text-muted-foreground">
            <tr className="border-b">
              <th className="py-1 pr-2 font-medium">Ký hiệu</th>
              <th className="py-1 pr-2 font-medium">Ý nghĩa</th>
              <th className="py-1 pr-2 text-right font-medium">Số ngày</th>
              <th className="py-1 text-right font-medium">Tính</th>
            </tr>
          </thead>
          <tbody>
            {marks.map((mark) => (
              <tr key={mark.code} className="border-b border-dashed">
                <td className="py-1 pr-2 font-medium">{mark.code}</td>
                <td className="py-1 pr-2">{mark.name}</td>
                <td className="py-1 pr-2 text-right">{mark.count}</td>
                <td className="py-1 text-right">{counts(mark)}</td>
              </tr>
            ))}
            {totals.missing > 0 ? (
              <tr className="border-b border-dashed text-muted-foreground">
                <td className="py-1 pr-2">–</td>
                <td className="py-1 pr-2">Chưa chấm</td>
                <td className="py-1 pr-2 text-right">{totals.missing}</td>
                <td className="py-1 text-right">Chưa tính</td>
              </tr>
            ) : null}
          </tbody>
          <tfoot className="font-semibold">
            <tr>
              <td className="pt-1 pr-2" colSpan={2}>
                Cộng
              </td>
              <td className="pt-1 pr-2 text-right">{marked}</td>
              <td className="pt-1 text-right">
                {counts({
                  work: totals.work,
                  paid: totals.work + leave,
                  off: row.off,
                })}
              </td>
            </tr>
          </tfoot>
        </table>
      </Section>

      <Section title="2. Ngày nghỉ">
        {byDay ? (
          <p>
            Tính lương theo {unit} đi làm: {unit} nào không làm thì không có
            lương, và không có ngày phép.
          </p>
        ) : (
          <dl className="space-y-1">
            <Step
              title={`Được nghỉ${paid ? " có lương" : ""}: ${turns(row.allowance)}/tháng${row.carried > 0 ? ` + ${turns(row.carried)} nghỉ bù của tháng trước` : ""}`}
              how={
                paid
                  ? `Nghỉ trong số ${unit} này vẫn đủ lương; nghỉ quá thì trừ theo ${unit}${share === 1 ? ", nửa ngày trừ nửa" : ""}`
                  : "Ngày nghỉ không tính lương: làm đủ tháng thì nhận đủ lương cứng"
              }
            />
            <Step
              title={`Đã nghỉ: ${turns(row.off)}`}
              how={
                halves > 0
                  ? `${formatDays(totals.rest)} ngày nghỉ + ${formatDays(halves)} ngày từ phần nghỉ của các ngày nửa công`
                  : undefined
              }
            />
            {row.over > 0 ? (
              <Step
                title={`Nghỉ quá mức: ${turns(row.over)}`}
                how={
                  paid
                    ? `Trừ lương: ${turns(row.over)} × ${vnd(each)} = ${vnd(row.over * daily)}`
                    : "Nhiều hơn số ngày được nghỉ trong tháng"
                }
              />
            ) : (
              <Step title="Trong số ngày được nghỉ" />
            )}
            {row.saved > 0 ? (
              <Step
                title={`Nghỉ bù cho tháng sau: ${turns(row.saved)}`}
                how="Phép tháng này chưa nghỉ; chỉ dùng trong tháng sau, không cộng dồn, không trả thành tiền"
              />
            ) : null}
          </dl>
        )}
      </Section>

      <Section title="3. Cách tính lương">
        <dl className="space-y-2">
          <Step
            title={`Lương một ${unit}`}
            how={
              salary === null
                ? `Mức đặt cho người này: ${vnd(each)}, ${share === 1 ? "nửa ngày tính nửa" : "làm cả ngày tính hai buổi"}`
                : `Lương cứng ${formatVND(salary)} : ${payroll.days} ngày của tháng = ${vnd(daily)}`
            }
          />
          <Step
            title={share === 1 ? "Tiền ngày công" : "Tiền buổi làm"}
            how={`${paidDays.length > 1 ? `(${paidDays.join(" + ")})` : paidDays[0]} × ${vnd(each)}`}
            amount={pay.days}
          />
          {totals.overtimeTotal > 0 ? (
            <Step
              title="Tăng ca"
              how={[
                `Lương một giờ = ${vnd(daily)} : ${formatDays(rules.hours_per_day)} giờ = ${vnd(hourly)}`,
                ...OVERTIME_KINDS.filter(
                  (kind) => totals.overtime[kind] > 0,
                ).map(
                  (kind) =>
                    `${OVERTIME_KIND[kind]}: ${formatHours(totals.overtime[kind])} giờ × ${vnd(hourly)} × ${formatDays(rules[RATE[kind]])}`,
                ),
              ].join("; ")}
              amount={pay.overtime}
            />
          ) : (
            <Step title="Tăng ca" how="Không có giờ tăng ca" amount={0} />
          )}
          <div className="border-t pt-2">
            <Step title="Tổng lương" amount={pay.total} strong />
          </div>
        </dl>
      </Section>
    </div>
  );
}
