import {
  byDepartment,
  cellText,
  codesById,
  formatDays,
  formatHours,
  monthDays,
  totalsOf,
  valuesOf,
} from "@/lib/attendance/days";
import { type AttendanceSheet } from "@/lib/attendance/types";
import { SIGNERS } from "@/lib/attendance/workbook";
import { WEEKDAYS } from "@/lib/calendar";
import { monthPeriod } from "@/lib/finance/period";
import { formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

const CELL = "border border-foreground/40 px-0.5 py-1 text-center";

/** The timesheet on A4 landscape, to print and sign (FR-H09). */
export function PrintSheet({ sheet }: { sheet: AttendanceSheet }) {
  const days = monthDays(sheet.month, sheet.holidays);
  const codes = codesById(sheet.codes);
  const groups = byDepartment(sheet.people);
  const numbers = new Map(
    groups.flatMap((g) => g.people).map(({ id }, i) => [id, i + 1]),
  );
  return (
    <div className="overflow-x-auto panel p-4 print:overflow-visible print:rounded-none print:border-0 print:p-0">
      <div className="min-w-[60rem] space-y-3 text-[0.65rem] print:min-w-0">
        <div className="text-center">
          <h2 className="text-base font-semibold">
            BẢNG CHẤM CÔNG {monthPeriod(sheet.month).label.toUpperCase()}
          </h2>
          <p>
            {sheet.closed_at
              ? `Đã chốt bởi ${sheet.closed_by_name}, ${formatDateTime(sheet.closed_at)}`
              : `Chưa chốt, số liệu đến ngày ${formatDate(sheet.today)}`}
          </p>
        </div>
        <table className="w-full table-fixed border-collapse tabular-nums">
          {/* Fixed widths: empty days must be as wide as the others. */}
          <colgroup>
            <col className="w-7" />
            <col className="w-36" />
            {days.map((day) => (
              <col key={day.day} />
            ))}
            {[1, 2, 3, 4, 5].map((i) => (
              <col key={i} className="w-10" />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th className={CELL}>STT</th>
              <th className={cn(CELL, "text-left")}>Họ và tên</th>
              {days.map((day) => (
                <th
                  key={day.day}
                  className={cn(
                    CELL,
                    "px-0 font-medium",
                    (day.weekday === 0 || day.holiday) && "bg-muted",
                  )}
                >
                  {day.day}
                  <span className="block font-normal">
                    {day.holiday ? "Lễ" : WEEKDAYS[day.weekday]}
                  </span>
                </th>
              ))}
              {["Công", "Có lương", "Ốm", "K.lương", "T.ca"].map((title) => (
                <th key={title} className={cn(CELL, "font-medium")}>
                  {title}
                </th>
              ))}
            </tr>
          </thead>
          {groups.map((group) => (
            <tbody key={group.id}>
              <tr>
                <th
                  colSpan={days.length + 7}
                  className={cn(CELL, "bg-muted px-1.5 text-left")}
                >
                  {group.name}
                </th>
              </tr>
              {group.people.map((person) => {
                const values = valuesOf(sheet, person.id);
                const totals = totalsOf(
                  person,
                  values,
                  days,
                  codes,
                  sheet.today,
                );
                return (
                  <tr key={person.id} className="break-inside-avoid">
                    <td className={CELL}>{numbers.get(person.id)}</td>
                    <td className={cn(CELL, "min-w-28 px-1.5 text-left")}>
                      {person.full_name}
                    </td>
                    {days.map((day) => (
                      <td
                        key={day.day}
                        className={cn(
                          CELL,
                          "px-0",
                          (day.weekday === 0 || day.holiday) && "bg-muted",
                        )}
                      >
                        {cellText(values[day.day], codes)}
                      </td>
                    ))}
                    <td className={cn(CELL, "font-semibold")}>
                      {formatDays(totals.work)}
                    </td>
                    <td className={CELL}>
                      {formatDays(totals.leave + totals.holiday)}
                    </td>
                    <td className={CELL}>{totals.sick}</td>
                    <td className={CELL}>{totals.unpaid + totals.absent}</td>
                    <td className={CELL}>
                      {formatHours(totals.overtimeTotal)}h
                    </td>
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
        <p>
          {sheet.codes
            .filter((code) => code.is_active)
            .map((code) => `${code.code}: ${code.name}`)
            .join(" · ")}{" "}
          · X+2: thêm 2 giờ tăng ca
        </p>
        <div className="grid break-inside-avoid grid-cols-3 pt-2 pb-16 text-center">
          {SIGNERS.map((signer) => (
            <div key={signer}>
              <p className="font-semibold">{signer}</p>
              <p>(Ký, ghi rõ họ tên)</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
