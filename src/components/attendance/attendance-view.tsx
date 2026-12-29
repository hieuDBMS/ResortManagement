"use client";

import {
  CalendarDays,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Lock,
  LockOpen,
  Settings2,
  Table2,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useDeferredValue,
  useMemo,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";

import { DayView } from "@/components/attendance/day-view";
import { MonthFiles } from "@/components/attendance/month-files";
import { MonthGrid, MonthList } from "@/components/attendance/month-grid";
import {
  CloseDialog,
  ReopenDialog,
} from "@/components/attendance/close-dialogs";
import { Legend, SaveBar } from "@/components/attendance/parts";
import { PersonSheet } from "@/components/attendance/person-sheet";
import { SetupSheet } from "@/components/attendance/setup-sheet";
import { useMarks } from "@/components/attendance/use-marks";
import { NativeSelect } from "@/components/finance/fields";
import { PeriodNav } from "@/components/finance/period-nav";
import { NavLink } from "@/components/manager/nav-link";
import { SearchInput } from "@/components/manager/search-input";
import { StatusBadge } from "@/components/manager/status-badge";
import { Button } from "@/components/ui/button";
import {
  byDepartment,
  dateOf,
  monthDays,
  usualValue,
} from "@/lib/attendance/days";
import type { Edit } from "@/lib/attendance/draft";
import { isPaidByDay } from "@/lib/attendance/payroll";
import { type AttendanceSheet } from "@/lib/attendance/types";
import { WEEKDAY_NAMES } from "@/lib/calendar";
import { monthPeriod } from "@/lib/finance/period";
import { formatDate, formatDateTime } from "@/lib/format";
import { matchesSearch } from "@/lib/search";
import { cn } from "@/lib/utils";

const PHONE = "(max-width: 47.99rem)";
const subscribe = (notify: () => void) => {
  const query = window.matchMedia?.(PHONE);
  query?.addEventListener("change", notify);
  return () => query?.removeEventListener("change", notify);
};
/** Only one of the two month views is built: the grid is heavy for a phone. */
const useIsPhone = () =>
  useSyncExternalStore(
    subscribe,
    () => window.matchMedia?.(PHONE).matches ?? false,
    () => false,
  );

/** Attendance of a month, by day or as a whole (FR-H03, FR-H04, FR-H08). */
export function AttendanceView({
  sheet,
  canEdit,
}: {
  sheet: AttendanceSheet;
  /** False for a director, who sees the same without the buttons (FR-A09). */
  canEdit: boolean;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [moving, startMoving] = useTransition();
  const marks = useMarks(sheet, canEdit);
  const phone = useIsPhone();
  const [query, setQuery] = useState("");
  const search = useDeferredValue(query);
  const [department, setDepartment] = useState("");
  const [opened, setOpened] = useState<{ person: string; day: number }>();
  const [dialog, setDialog] = useState<"setup" | "close" | "reopen">();

  const days = useMemo(
    () => monthDays(sheet.month, sheet.holidays),
    [sheet.month, sheet.holidays],
  );
  const byMonth = params.get("view") === "month";
  const asked = params.get("day") ?? sheet.today;
  const dayNumber = asked.startsWith(`${sheet.month}-`)
    ? Math.min(Math.max(Number(asked.slice(8)) || 1, 1), days.length)
    : 1;
  const day = days[dayNumber - 1];

  const departments = useMemo(() => byDepartment(sheet.people), [sheet.people]);
  const people = useMemo(
    () =>
      sheet.people.filter(
        (person) =>
          (!department || person.department_id === department) &&
          (!search ||
            matchesSearch(
              `${person.full_name} ${person.code} ${person.job_title ?? ""}`,
              search,
            )),
      ),
    [sheet.people, department, search],
  );

  /** Changes the address without asking the server: the month is here already. */
  function show(next: Record<string, string>) {
    const url = new URLSearchParams(params);
    for (const [name, value] of Object.entries(next)) url.set(name, value);
    window.history.replaceState(null, "", `?${url}`);
  }
  function goTo(date: string) {
    if (date.startsWith(`${sheet.month}-`)) show({ day: date });
    else {
      startMoving(() =>
        router.push(`/attendance?month=${date.slice(0, 7)}&day=${date}`),
      );
    }
  }
  const { prev, next } = monthPeriod(sheet.month);
  const before =
    dayNumber > 1 ? days[dayNumber - 2].date : monthPeriod(prev).to;
  const after =
    dayNumber < days.length ? days[dayNumber].date : dateOf(next, 1);

  const onOpen = useCallback(
    (person: string, day: number) => setOpened({ person, day }),
    [],
  );
  const openedPerson =
    opened && sheet.people.find((person) => person.id === opened.person);

  const closed = sheet.closed_at !== null;
  const { locked, values, mark } = marks;
  const empty: Edit[] = useMemo(
    () =>
      byMonth && !locked
        ? people.flatMap((person) =>
            days.flatMap((item) => {
              if (values[person.id]?.[item.day]) return [];
              const value = usualValue(
                item,
                person,
                sheet.codes,
                sheet.today,
                isPaidByDay(sheet.payroll, person.id),
              );
              return value ? [{ person: person.id, day: item.day, value }] : [];
            }),
          )
        : [],
    [byMonth, locked, people, days, values, sheet],
  );

  return (
    <div className={cn("space-y-4", marks.count > 0 && "pb-32")}>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div
          role="group"
          aria-label="Cách xem"
          className="grid grid-cols-2 rounded-xl bg-muted p-1 lg:w-56"
        >
          {[
            { view: "day", title: "Theo ngày", icon: CalendarDays },
            { view: "month", title: "Cả tháng", icon: Table2 },
          ].map(({ view, title, icon: Icon }) => {
            const pressed = byMonth === (view === "month");
            return (
              <button
                key={view}
                type="button"
                aria-pressed={pressed}
                onClick={() => show({ view })}
                className={cn(
                  "flex h-8 items-center justify-center gap-2 rounded-lg text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 pointer-coarse:h-10",
                  pressed
                    ? "bg-card shadow-sm dark:bg-input"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon aria-hidden className="size-4" />
                {title}
              </button>
            );
          })}
        </div>
        {byMonth ? (
          <PeriodNav basePath="/attendance" keep={["view"]} />
        ) : (
          <nav
            aria-label="Chọn ngày"
            aria-busy={moving}
            className="flex items-center gap-1"
          >
            <Button
              variant="outline"
              size="icon"
              aria-label="Ngày trước"
              disabled={moving}
              onClick={() => goTo(before)}
            >
              <ChevronLeft aria-hidden />
            </Button>
            <label className="relative min-w-0 flex-1 text-center text-sm font-medium sm:min-w-48">
              <span aria-hidden>
                {WEEKDAY_NAMES[day.weekday]}, {formatDate(day.date)}
              </span>
              <span className="sr-only">Ngày</span>
              <input
                type="date"
                value={day.date}
                onClick={(event) => {
                  // Not every browser opens the calendar from the text.
                  try {
                    event.currentTarget.showPicker();
                  } catch {}
                }}
                onChange={(event) =>
                  event.target.value && goTo(event.target.value)
                }
                className="absolute inset-0 w-full cursor-pointer opacity-0"
              />
            </label>
            <Button
              variant="outline"
              size="icon"
              aria-label="Ngày sau"
              disabled={moving}
              onClick={() => goTo(after)}
            >
              <ChevronRight aria-hidden />
            </Button>
            {day.date !== sheet.today ? (
              <Button
                variant="ghost"
                size="sm"
                className="max-sm:px-2"
                disabled={moving}
                onClick={() => goTo(sheet.today)}
              >
                Hôm nay
              </Button>
            ) : null}
          </nav>
        )}
        <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
          <StatusBadge
            label={closed ? "Đã chốt công" : "Đang mở"}
            tone={closed ? "good" : "info"}
          />
          <Button variant="outline" onClick={() => setDialog("setup")}>
            <Settings2 aria-hidden />
            Ký hiệu, ngày lễ
          </Button>
        </div>
      </div>

      {closed && sheet.closed_at ? (
        <p className="text-sm text-muted-foreground">
          {sheet.closed_by_name} đã chốt lúc {formatDateTime(sheet.closed_at)}.
          {canEdit ? " Mở lại tháng ở mục Cả tháng nếu cần sửa." : null}
        </p>
      ) : sheet.reopened_at ? (
        <p className="text-sm text-muted-foreground">
          Đã mở lại lúc {formatDateTime(sheet.reopened_at)}:{" "}
          {sheet.reopen_reason}
        </p>
      ) : null}

      {sheet.people.length === 0 ? (
        <div className="space-y-3 panel px-4 py-12 text-center">
          <p className="font-medium">
            {monthPeriod(sheet.month).label} chưa có nhân viên nào
          </p>
          {canEdit ? (
            <>
              <p className="text-sm text-muted-foreground">
                Thêm hồ sơ nhân viên trước, sau đó chấm công tại đây.
              </p>
              <Button asChild>
                <NavLink href="/attendance/employees">Thêm nhân viên</NavLink>
              </Button>
            </>
          ) : null}
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-2 sm:flex-row">
            <SearchInput
              label="Tìm nhân viên"
              placeholder="Tìm tên, mã, chức danh"
              value={query}
              onValueChange={setQuery}
            />
            {departments.length > 1 ? (
              <NativeSelect
                aria-label="Bộ phận"
                className="sm:w-52"
                value={department}
                onChange={(event) => setDepartment(event.target.value)}
                placeholder="Tất cả bộ phận"
                options={departments.map(({ id, name }) => ({
                  value: id,
                  label: name,
                }))}
              />
            ) : null}
          </div>
          {marks.count === 0 && marks.state.message ? (
            <p
              role={marks.state.ok ? "status" : "alert"}
              className={cn(
                "text-sm",
                marks.state.ok ? "text-muted-foreground" : "text-destructive",
              )}
            >
              {marks.state.message}
            </p>
          ) : null}

          {byMonth ? (
            <>
              <div className="flex flex-wrap gap-2">
                {!canEdit ? null : closed ? (
                  <Button variant="outline" onClick={() => setDialog("reopen")}>
                    <LockOpen aria-hidden />
                    Mở lại tháng
                  </Button>
                ) : (
                  <>
                    <Button
                      variant="outline"
                      disabled={empty.length === 0}
                      onClick={() => mark(empty)}
                    >
                      <CheckCheck aria-hidden />
                      {empty.length > 0
                        ? `Điền ${empty.length} ô trống`
                        : "Không còn ô trống"}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => setDialog("close")}
                    >
                      <Lock aria-hidden />
                      Chốt công
                    </Button>
                  </>
                )}
                <MonthFiles month={sheet.month} unsaved={marks.count} />
              </div>
              {people.length === 0 ? (
                <p className="panel px-4 py-10 text-center text-sm text-muted-foreground">
                  Không có nhân viên nào phù hợp.
                </p>
              ) : phone ? (
                <MonthList {...{ sheet, days, people, marks, onOpen }} />
              ) : (
                <MonthGrid {...{ sheet, days, people, marks, onOpen }} />
              )}
              <Legend codes={sheet.codes.filter((code) => code.is_active)} />
            </>
          ) : (
            <DayView {...{ sheet, day, people, marks, onOpen }} />
          )}
        </>
      )}

      {opened && openedPerson ? (
        <PersonSheet
          sheet={sheet}
          person={openedPerson}
          days={days}
          day={opened.day}
          marks={marks}
          onDay={(day) => setOpened({ ...opened, day })}
          onClose={() => setOpened(undefined)}
        />
      ) : null}
      {dialog === "setup" ? (
        <SetupSheet
          codes={sheet.codes}
          holidays={sheet.holidays}
          year={sheet.month.slice(0, 4)}
          canEdit={canEdit}
          onClose={() => setDialog(undefined)}
        />
      ) : null}
      {dialog === "close" ? (
        <CloseDialog
          sheet={sheet}
          days={days}
          marks={marks}
          onClose={() => setDialog(undefined)}
        />
      ) : null}
      {dialog === "reopen" ? (
        <ReopenDialog
          month={sheet.month}
          onClose={() => setDialog(undefined)}
        />
      ) : null}
      <SaveBar marks={marks} />
    </div>
  );
}
