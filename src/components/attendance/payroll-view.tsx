"use client";

import {
  ChevronDown,
  FileSpreadsheet,
  Loader2,
  SlidersHorizontal,
  Wallet,
} from "lucide-react";
import { useDeferredValue, useState } from "react";

import {
  DepartmentCard,
  HowItAddsUp,
  PayOverview,
  SetupSteps,
} from "@/components/attendance/payroll-overview";
import {
  RulesSheet,
  SalarySheet,
} from "@/components/attendance/payroll-sheets";
import { PeriodNav } from "@/components/finance/period-nav";
import { DataTable } from "@/components/manager/data-table";
import { NavLink } from "@/components/manager/nav-link";
import { SearchInput } from "@/components/manager/search-input";
import { StatusBadge } from "@/components/manager/status-badge";
import { useRowLimit } from "@/components/manager/use-row-limit";
import { Button } from "@/components/ui/button";
import { formatHours } from "@/lib/attendance/days";
import {
  inTurns,
  turnName,
  type Payroll,
  type PayRow,
} from "@/lib/attendance/payroll";
import { downloadFile } from "@/lib/finance/export-client";
import { monthPeriod } from "@/lib/finance/period";
import { formatDateTime, formatVND } from "@/lib/format";
import { matchesSearch } from "@/lib/search";
import { cn } from "@/lib/utils";

/** The payroll of a month: the overview first, then every person (FR-H14). */
export function PayrollView({
  payroll,
  canEdit,
}: {
  payroll: Payroll;
  canEdit: boolean;
}) {
  const { groups, sum, terms, closed_at } = payroll;
  const [sheet, setSheet] = useState<"rules" | "salaries">();
  const [notice, setNotice] = useState<string>();
  const [department, setDepartment] = useState("");
  const [query, setQuery] = useState("");
  const search = useDeferredValue(query);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());

  const closed = closed_at !== null;
  const ready = terms.rules !== null && sum.withoutSalary === 0;
  const chosen = groups.find(({ id }) => id === department);
  const rows = (chosen ? [chosen] : groups)
    .flatMap((group) => group.rows)
    .filter(
      ({ person }) =>
        !search ||
        matchesSearch(
          `${person.full_name} ${person.code} ${person.department}`,
          search,
        ),
    );
  const { visible, more } = useRowLimit(rows);

  const toggle = (id: string) =>
    setOpen((before) => {
      const next = new Set(before);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const sheetProps = {
    payroll,
    onClose: () => setSheet(undefined),
    onDone: (message?: string) => {
      setSheet(undefined);
      setNotice(message);
    },
  };

  if (sum.people === 0) {
    return (
      <div className="space-y-4">
        <PeriodNav basePath="/attendance/payroll" />
        <div className="space-y-3 panel px-4 py-12 text-center">
          <p className="font-medium">
            {monthPeriod(payroll.month).label} chưa có nhân viên nào
          </p>
          {canEdit ? (
            <Button asChild>
              <NavLink href="/attendance/employees">Thêm nhân viên</NavLink>
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <PeriodNav basePath="/attendance/payroll" />
        {/* On a phone the buttons share one row; the text below says the status. */}
        <div className="flex flex-wrap items-center gap-2 lg:ml-auto max-sm:[&_svg:not(.animate-spin)]:hidden max-sm:[&>button]:flex-1 max-sm:[&>button]:px-2">
          <span className="max-sm:hidden">
            <StatusBadge
              label={closed ? "Đã chốt" : "Tạm tính"}
              tone={closed ? "good" : "info"}
            />
          </span>
          {canEdit ? (
            <>
              <Button
                variant="outline"
                disabled={closed}
                onClick={() => setSheet("rules")}
              >
                <SlidersHorizontal aria-hidden />
                Quy tắc
              </Button>
              <Button
                variant="outline"
                disabled={closed}
                onClick={() => setSheet("salaries")}
              >
                <Wallet aria-hidden />
                Mức lương
              </Button>
            </>
          ) : null}
          <ExportButton month={payroll.month} />
        </div>
      </div>
      {closed ? (
        <p className="text-sm text-muted-foreground">
          {payroll.closed_by_name} đã chốt lúc {formatDateTime(closed_at)}.
          {canEdit
            ? " Mở lại tháng ở màn hình Chấm công nếu cần sửa lương hay quy tắc."
            : null}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="text-sm text-muted-foreground">
          {notice}
        </p>
      ) : null}

      {ready || closed ? null : (
        <SetupSteps payroll={payroll} onOpen={canEdit ? setSheet : undefined} />
      )}
      <PayOverview payroll={payroll} />
      <ul
        aria-label="Theo bộ phận"
        className="grid gap-3 sm:gap-4 md:grid-cols-2 xl:grid-cols-3"
      >
        {groups.map((group) => (
          <li key={group.id}>
            <DepartmentCard
              group={group}
              all={sum}
              hasRules={terms.rules !== null}
              pressed={group.id === department}
              onPress={() =>
                setDepartment(group.id === department ? "" : group.id)
              }
            />
          </li>
        ))}
      </ul>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <SearchInput
          label="Tìm nhân viên"
          placeholder="Tìm tên, mã"
          value={query}
          onValueChange={setQuery}
        />
        {chosen ? (
          <Button variant="outline" onClick={() => setDepartment("")}>
            Đang xem {chosen.name}, xem tất cả
          </Button>
        ) : null}
      </div>
      <DataTable<PayRow>
        rows={visible}
        rowKey={({ person }) => person.id}
        empty="Không có nhân viên nào phù hợp."
        detail={(row) =>
          open.has(row.person.id) ? (
            <HowItAddsUp row={row} payroll={payroll} />
          ) : null
        }
        footer={
          <span className="flex justify-between gap-3">
            <span className="text-muted-foreground">{rows.length} người</span>
            <strong className="tabular-nums">
              {rows.some(({ pay }) => pay)
                ? formatVND(
                    rows.reduce((n, { pay }) => n + (pay?.total ?? 0), 0),
                  )
                : "Chưa tính"}
            </strong>
          </span>
        }
        columns={[
          {
            key: "name",
            header: "Nhân viên",
            phone: "title",
            cell: ({ person }) => (
              <span className="block">
                <span className="block font-medium">{person.full_name}</span>
                <span className="block text-xs text-muted-foreground">
                  {person.code} · {person.department}
                </span>
              </span>
            ),
          },
          {
            key: "salary",
            header: "Mức lương",
            align: "right",
            cell: ({ salary, wage, share }) =>
              wage !== null ? (
                `${formatVND(wage)}/${turnName(share)}`
              ) : salary !== null ? (
                formatVND(salary)
              ) : (
                <span className="text-muted-foreground">Chưa nhập</span>
              ),
          },
          {
            key: "work",
            header: "Ngày công",
            align: "right",
            cell: ({ totals, share }) => {
              const work = `${inTurns(totals.work, share)}${share < 1 ? ` ${turnName(share)}` : ""}`;
              return totals.missing > 0
                ? `${work} (thiếu ${totals.missing})`
                : work;
            },
          },
          {
            key: "off",
            header: "Đã nghỉ",
            cell: ({ off, allowance, carried, over, byDay, share }) =>
              byDay ? (
                <span className="text-muted-foreground">Không tính</span>
              ) : (
                <span className="inline-flex flex-wrap items-center gap-2 tabular-nums">
                  {inTurns(off, share)}/{inTurns(allowance + carried, share)}{" "}
                  {turnName(share)}
                  {over > 0 ? (
                    <StatusBadge
                      label={`Quá ${inTurns(over, share)}`}
                      tone="warning"
                    />
                  ) : null}
                </span>
              ),
          },
          ...(terms.rules?.days_off_paid
            ? [
                {
                  key: "saved",
                  header: "Nghỉ bù tháng sau",
                  align: "right" as const,
                  cell: ({ saved, share }: PayRow) =>
                    saved > 0 ? (
                      `${inTurns(saved, share)} ${turnName(share)}`
                    ) : (
                      <span className="stacked:hidden">–</span>
                    ),
                },
              ]
            : []),
          {
            key: "overtime",
            header: "Tăng ca",
            align: "right",
            cell: ({ totals }) => `${formatHours(totals.overtimeTotal)}h`,
          },
          {
            key: "total",
            header: "Tổng lương",
            align: "right",
            phone: "value",
            cell: ({ pay }) =>
              pay ? (
                <span className="font-semibold">{formatVND(pay.total)}</span>
              ) : (
                <span className="font-normal text-muted-foreground">
                  Chưa tính
                </span>
              ),
          },
          {
            key: "detail",
            header: "",
            align: "right",
            className: "w-10",
            phone: "action",
            cell: ({ person }) => (
              <Button
                variant="ghost"
                size="icon"
                aria-expanded={open.has(person.id)}
                aria-label={`Cách tính lương của ${person.full_name}`}
                onClick={() => toggle(person.id)}
              >
                <ChevronDown
                  aria-hidden
                  className={cn(
                    "transition-transform",
                    open.has(person.id) && "rotate-180",
                  )}
                />
              </Button>
            ),
          },
        ]}
      />
      {more}

      {sheet === "rules" ? <RulesSheet {...sheetProps} /> : null}
      {sheet === "salaries" ? <SalarySheet {...sheetProps} /> : null}
    </div>
  );
}

function ExportButton({ month }: { month: string }) {
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  return (
    <>
      <Button
        variant="outline"
        disabled={pending}
        onClick={async () => {
          setPending(true);
          setError(undefined);
          setError(
            await downloadFile(
              `/attendance/payroll/export?month=${month}`,
              `bang-luong_${month}.xlsx`,
            ),
          );
          setPending(false);
        }}
      >
        {pending ? (
          <Loader2 aria-hidden className="animate-spin" />
        ) : (
          <FileSpreadsheet aria-hidden />
        )}
        Xuất Excel
      </Button>
      {error ? (
        <p role="alert" className="basis-full text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </>
  );
}
