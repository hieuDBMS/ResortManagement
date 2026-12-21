import { Check } from "lucide-react";

import { Button } from "@/components/ui/button";
import { formatDays, formatHours } from "@/lib/attendance/days";
import {
  OVERTIME_KINDS,
  RATE,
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
      title: "Lương cứng",
      hint: `Đã nhập ${people - withoutSalary}/${people} người`,
      action: "Nhập lương",
    },
  ];
  return (
    <section
      aria-labelledby="payroll-setup"
      className="rounded-2xl border border-status-info/40 bg-status-info/5 p-4"
    >
      <h2 id="payroll-setup" className="text-sm font-semibold">
        Còn thiếu để tính đủ lương
      </h2>
      <ol className="mt-3 grid gap-3 md:grid-cols-2">
        {steps.map((step, i) => (
          <li
            key={step.sheet}
            className="flex items-center gap-3 rounded-xl border bg-card p-3"
          >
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
  { key: "unused", label: "Ngày nghỉ không dùng", color: "bg-status-neutral" },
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
      <div className="flex flex-col justify-between gap-5 rounded-2xl border bg-card p-5 lg:col-span-2">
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
          <dl className="grid gap-2 text-sm sm:grid-cols-3">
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
        "flex h-full w-full flex-col gap-4 rounded-2xl border bg-card p-4 text-left transition-colors outline-none hover:bg-accent/50 focus-visible:ring-[3px] focus-visible:ring-ring/50",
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
      <span className="block w-full space-y-1.5">
        <span className="flex justify-between text-xs">
          <span className="text-muted-foreground">Tỷ lệ đi làm</span>
          <span className="font-medium tabular-nums">
            {formatDays(sum.work)}/{sum.marked} ngày · {formatPercent(present)}
          </span>
        </span>
        <span
          aria-hidden
          className="block h-1.5 overflow-hidden rounded-full bg-muted"
        >
          <span
            className="block h-full rounded-full bg-chart-1"
            style={{ width: `${present * 100}%` }}
          />
        </span>
      </span>
      <span className="text-xs text-muted-foreground tabular-nums">
        Tăng ca {formatHours(sum.overtimeMinutes)}h · nghỉ quá mức{" "}
        {formatDays(sum.over)} ngày
      </span>
    </button>
  );
}

const vnd = (value: number) => formatVND(Math.round(value));

/** Each step from the salary to the pay of one person, so that it can be checked. */
export function HowItAddsUp({
  row,
  payroll,
}: {
  row: PayRow;
  payroll: Payroll;
}) {
  const { salary, pay, totals } = row;
  const { rules } = payroll.terms;
  if (!rules || salary === null || !pay) {
    return (
      <p className="py-1 text-sm whitespace-normal text-muted-foreground">
        {rules
          ? "Người này chưa có lương cứng nên chưa tính được lương."
          : "Chưa có quy tắc tính lương."}
      </p>
    );
  }
  const daily = salary / payroll.days;
  const hourly = daily / rules.hours_per_day;
  const leave = totals.leave + totals.holiday;
  const counted = [
    `${formatDays(totals.work)} công`,
    leave > 0 ? `${formatDays(leave)} phép, lễ` : null,
    row.paidOff > 0 ? `${formatDays(row.paidOff)} nghỉ trong mức` : null,
  ].filter(Boolean);
  const lines: Array<{ title: string; how: string; amount?: number }> = [
    {
      title: "Lương một ngày",
      how: `${formatVND(salary)} : ${payroll.days} ngày = ${vnd(daily)}`,
    },
    {
      title: "Lương ngày công",
      how: `(${counted.join(" + ")}) × ${vnd(daily)}`,
      amount: pay.days,
    },
  ];
  if (totals.overtimeTotal > 0) {
    lines.push({
      title: "Tăng ca",
      how: OVERTIME_KINDS.filter((kind) => totals.overtime[kind] > 0)
        .map(
          (kind) =>
            `${OVERTIME_KIND[kind]}: ${formatHours(totals.overtime[kind])} giờ × ${vnd(hourly)} × ${formatDays(rules[RATE[kind]])}`,
        )
        .join("; "),
      amount: pay.overtime,
    });
  }
  if (pay.unused > 0) {
    lines.push({
      title: "Ngày nghỉ không dùng",
      how: `${formatDays(row.unused)} ngày × ${vnd(daily)} × ${formatDays(rules.unused_day_off_rate)}`,
      amount: pay.unused,
    });
  }
  return (
    <dl className="max-w-2xl space-y-2 py-1 text-sm whitespace-normal">
      {lines.map(({ title, how, amount }) => (
        <div key={title} className="flex items-baseline justify-between gap-4">
          <dt>
            <span className="block font-medium">{title}</span>
            <span className="block text-xs text-muted-foreground tabular-nums">
              {how}
            </span>
          </dt>
          <dd className="shrink-0 tabular-nums">
            {amount === undefined ? "" : formatVND(amount)}
          </dd>
        </div>
      ))}
      <div className="flex justify-between gap-4 border-t pt-2 font-semibold">
        <dt>Tổng lương</dt>
        <dd className="tabular-nums">{formatVND(pay.total)}</dd>
      </div>
    </dl>
  );
}
