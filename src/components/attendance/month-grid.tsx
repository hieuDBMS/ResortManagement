"use client";

import {
  memo,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
  type PointerEvent,
} from "react";

import { describe, TINT, totalsLine } from "@/components/attendance/parts";
import type { Marks } from "@/components/attendance/use-marks";
import { Button } from "@/components/ui/button";
import {
  byDepartment,
  cellText,
  formatDays,
  formatHours,
  isEmployed,
  parseCell,
  totalsOf,
  withCode,
  type CodesById,
  type DayValues,
  type MonthDay,
} from "@/lib/attendance/days";
import { fromKey, type Edit } from "@/lib/attendance/draft";
import {
  WEEKDAYS,
  type AttendanceCode,
  type AttendanceSheet,
  type Employee,
} from "@/lib/attendance/types";
import { cn } from "@/lib/utils";

type Cell = { row: number; col: number };
/** From where the selection began to where it is now. */
type Range = { from: Cell; to: Cell };

const between = (value: number, a: number, b: number) =>
  value >= Math.min(a, b) && value <= Math.max(a, b);

/**
 * A whole month like a spreadsheet (FR-H04): arrows, typing, Shift to select,
 * copy and paste, Ctrl+Z, Ctrl+S. For screens from a tablet up; a phone gets a
 * list of people with a calendar each.
 */
export function MonthGrid({
  sheet,
  days,
  people,
  marks,
  onOpen,
}: {
  sheet: AttendanceSheet;
  days: MonthDay[];
  people: Employee[];
  marks: Marks;
  onOpen: (person: string, day: number) => void;
}) {
  const { values, codes, locked } = marks;
  const groups = useMemo(() => byDepartment(people), [people]);
  const rows = useMemo(() => groups.flatMap((g) => g.people), [groups]);
  const [range, setRange] = useState<Range | null>(null);
  /** What is being typed into the active cell. */
  const [typed, setTyped] = useState<string | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  const changedBy = useMemo(() => {
    const result = new Map<string, Set<number>>();
    for (const key of Object.keys(marks.open)) {
      const { person, day } = fromKey(key);
      const set = result.get(person) ?? new Set();
      result.set(person, set.add(day));
    }
    return result;
  }, [marks.open]);

  // A filter can leave fewer rows than the selection was made on.
  const active = range && rows[range.to.row] ? range.to : null;

  function select(cell: Cell, extend = false) {
    const to = {
      row: Math.max(0, Math.min(rows.length - 1, cell.row)),
      col: Math.max(0, Math.min(days.length - 1, cell.col)),
    };
    setTyped(null);
    setRange((current) => ({
      from: extend && current ? current.from : to,
      to,
    }));
    document
      .getElementById(cellId(to))
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  /** The selected days on which their person works here. */
  function selected(): Array<{ person: Employee; day: MonthDay }> {
    if (!range) return [];
    return rows.flatMap((person, row) =>
      between(row, range.from.row, range.to.row)
        ? days
            .filter(
              (day, col) =>
                between(col, range.from.col, range.to.col) &&
                isEmployed(person, day.date),
            )
            .map((day) => ({ person, day }))
        : [],
    );
  }

  const valueAt = (person: Employee, day: MonthDay) =>
    values[person.id]?.[day.day];

  function fill(code: AttendanceCode | null) {
    marks.mark(
      selected().map(({ person, day }) => ({
        person: person.id,
        day: day.day,
        value: code && withCode(code, valueAt(person, day)),
      })),
    );
    gridRef.current?.focus();
  }

  /** Writes text into cells; nothing at all when one of them cannot be read. */
  function write(
    cells: Array<{ person: Employee; day: MonthDay; text: string }>,
  ) {
    const edits: Edit[] = [];
    for (const { person, day, text } of cells) {
      const value = parseCell(text, sheet.codes, day, person);
      if (typeof value === "string") {
        marks.say(value);
        return false;
      }
      edits.push({
        person: person.id,
        day: day.day,
        value: value && {
          ...value,
          time_in: valueAt(person, day)?.time_in ?? null,
          time_out: valueAt(person, day)?.time_out ?? null,
          note: valueAt(person, day)?.note ?? null,
        },
      });
    }
    marks.mark(edits);
    return true;
  }

  /** Ends typing. False when the text is not a symbol; it then stays. */
  function commit(): boolean {
    if (typed === null) return true;
    const text = typed;
    if (!write(selected().map((cell) => ({ ...cell, text })))) return false;
    setTyped(null);
    return true;
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const { key } = event;
    if (event.ctrlKey || event.metaKey) {
      const letter = key.toLowerCase();
      if (letter === "z" && typed === null) {
        event.preventDefault();
        marks.undo();
      } else if (letter === "s") {
        event.preventDefault();
        if (commit()) marks.save();
      }
      return;
    }
    // Keys on the button with a name belong to that button.
    if (event.target instanceof HTMLButtonElement) return;
    if (!active) {
      if (key.startsWith("Arrow")) {
        event.preventDefault();
        select({ row: 0, col: 0 });
      }
      return;
    }
    const move = (row: number, col: number, extend = false) => {
      event.preventDefault();
      if (commit()) {
        select({ row: active.row + row, col: active.col + col }, extend);
        gridRef.current?.focus();
      }
    };
    if (key === "ArrowUp") move(-1, 0, event.shiftKey);
    else if (key === "ArrowDown") move(1, 0, event.shiftKey);
    else if (key === "ArrowLeft" && !typed) move(0, -1, event.shiftKey);
    else if (key === "ArrowRight" && !typed) move(0, 1, event.shiftKey);
    else if (key === "Home" && !typed) move(0, -active.col, event.shiftKey);
    else if (key === "End" && !typed) move(0, days.length, event.shiftKey);
    else if (key === "Enter" && typed !== null) move(1, 0);
    else if (key === "Enter") {
      event.preventDefault();
      const person = rows[active.row];
      if (isEmployed(person, days[active.col].date)) {
        onOpen(person.id, active.col + 1);
      }
    } else if (key === "Escape") {
      if (typed !== null) {
        setTyped(null);
        gridRef.current?.focus();
      } else setRange(null);
    } else if (typed !== null || locked) {
      return;
    } else if (key === "Delete" || key === "Backspace") {
      event.preventDefault();
      fill(null);
    } else if (key.length === 1 && key !== " " && !event.altKey) {
      event.preventDefault();
      if (selected().length > 0) setTyped(key.toUpperCase());
    }
  }

  const cellAt = (target: EventTarget): Cell | null => {
    const element = (target as Element).closest?.<HTMLElement>("[data-col]");
    return element
      ? { row: Number(element.dataset.row), col: Number(element.dataset.col) }
      : null;
  };

  function onPointerDown(event: PointerEvent) {
    if (event.button !== 0 || event.target instanceof HTMLInputElement) return;
    const cell = cellAt(event.target);
    if (!cell || !commit()) return;
    select(cell, event.shiftKey);
    gridRef.current?.focus({ preventScroll: true });
    // A finger scrolls; only a mouse draws a selection.
    if (event.pointerType === "mouse") event.preventDefault();
  }

  function onPointerOver(event: PointerEvent) {
    if (event.pointerType !== "mouse" || event.buttons !== 1) return;
    const cell = cellAt(event.target);
    if (cell && range) setRange({ from: range.from, to: cell });
  }

  function onCopy(event: ClipboardEvent) {
    if (!range || typed !== null) return;
    event.preventDefault();
    const lines = rows
      .filter((_, row) => between(row, range.from.row, range.to.row))
      .map((person) =>
        days
          .filter((_, col) => between(col, range.from.col, range.to.col))
          .map((day) => cellText(valueAt(person, day), codes))
          .join("\t"),
      );
    event.clipboardData.setData("text/plain", lines.join("\n"));
  }

  function onPaste(event: ClipboardEvent) {
    if (!range || locked || typed !== null) return;
    event.preventDefault();
    const table = event.clipboardData
      .getData("text/plain")
      .replace(/\r?\n$/, "")
      .split(/\r?\n/)
      .map((line) => line.split("\t"));
    if (table.length === 1 && table[0].length === 1) {
      write(selected().map((cell) => ({ ...cell, text: table[0][0] })));
      return;
    }
    const top = Math.min(range.from.row, range.to.row);
    const left = Math.min(range.from.col, range.to.col);
    const cells = table.flatMap((line, r) =>
      line.flatMap((text, c) => {
        const person = rows[top + r];
        const day = days[left + c];
        // Outside the table, or before this person started: nothing to fill.
        return person && day && isEmployed(person, day.date)
          ? [{ person, day, text }]
          : [];
      }),
    );
    write(cells);
  }

  const rowOf = useMemo(
    () => new Map(rows.map((person, i) => [person.id, i])),
    [rows],
  );
  return (
    <div className="space-y-3">
      {locked ? null : (
        <div
          role="toolbar"
          aria-label="Điền ký hiệu vào ô đang chọn"
          className="flex flex-wrap items-center gap-1.5"
        >
          {sheet.codes
            .filter((code) => code.is_active)
            .map((code) => (
              <Button
                key={code.id}
                size="sm"
                variant="outline"
                title={code.name}
                aria-label={`${code.code}: ${code.name}`}
                disabled={!active}
                className={TINT[code.category]}
                onClick={() => fill(code)}
              >
                {code.code}
              </Button>
            ))}
          <Button
            size="sm"
            variant="ghost"
            disabled={!active}
            onClick={() => fill(null)}
          >
            Xóa ô
          </Button>
          <span className="text-xs text-muted-foreground pointer-coarse:hidden">
            Kéo chuột hoặc giữ Shift để chọn nhiều ô, gõ ký hiệu rồi Enter.
          </span>
        </div>
      )}
      <div
        ref={gridRef}
        role="grid"
        tabIndex={0}
        aria-label={`Bảng chấm công tháng ${sheet.month}`}
        aria-readonly={locked}
        aria-multiselectable
        aria-rowcount={rows.length + 1}
        aria-colcount={days.length + 1}
        aria-activedescendant={active ? cellId(active) : undefined}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerOver={onPointerOver}
        onDoubleClick={(event) => {
          const cell = cellAt(event.target);
          const person = cell && rows[cell.row];
          if (person && isEmployed(person, days[cell.col].date)) {
            onOpen(person.id, cell.col + 1);
          }
        }}
        onCopy={onCopy}
        onPaste={onPaste}
        className="max-h-[70dvh] overflow-auto overscroll-contain rounded-xl border bg-card text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <table role="presentation" className="border-separate border-spacing-0">
          <thead>
            <tr role="row">
              <th
                role="columnheader"
                className="sticky top-0 left-0 z-20 min-w-52 border-r border-b bg-card px-3 text-left text-xs font-medium text-muted-foreground"
              >
                Nhân viên
              </th>
              {days.map((day) => (
                <th
                  key={day.day}
                  role="columnheader"
                  title={day.holiday ?? undefined}
                  className={cn(
                    "sticky top-0 z-10 h-11 min-w-10 border-b bg-card px-0.5 text-center text-xs font-normal text-muted-foreground tabular-nums",
                    (day.weekday === 0 || day.holiday) && "bg-muted",
                    day.date === sheet.today &&
                      "border-b-2 border-b-primary font-semibold text-foreground",
                  )}
                >
                  <span className="block">{WEEKDAYS[day.weekday]}</span>
                  <span className="block font-medium text-foreground">
                    {day.day}
                    {day.holiday ? <span className="sr-only"> lễ</span> : null}
                  </span>
                </th>
              ))}
              {["Công", "Có lương", "Ốm", "Không lương", "Tăng ca"].map(
                (title) => (
                  <th
                    key={title}
                    role="columnheader"
                    className="sticky top-0 z-10 border-b border-l bg-card px-2 text-right text-xs font-medium whitespace-nowrap text-muted-foreground"
                  >
                    {title}
                  </th>
                ),
              )}
            </tr>
          </thead>
          {groups.map((group) => (
            <tbody key={group.id}>
              <tr>
                <th
                  colSpan={days.length + 6}
                  className="border-b bg-muted/60 text-left text-xs font-medium text-muted-foreground"
                >
                  <span className="sticky left-0 inline-block px-3 py-1.5">
                    {group.name} · {group.people.length} người
                  </span>
                </th>
              </tr>
              {group.people.map((person) => {
                const row = rowOf.get(person.id)!;
                const inRange =
                  range !== null && between(row, range.from.row, range.to.row);
                return (
                  <GridRow
                    key={person.id}
                    row={row}
                    person={person}
                    days={days}
                    values={values[person.id]}
                    changed={changedBy.get(person.id)}
                    codes={codes}
                    today={sheet.today}
                    from={inRange ? Math.min(range.from.col, range.to.col) : -1}
                    to={inRange ? Math.max(range.from.col, range.to.col) : -1}
                    active={active?.row === row ? active.col : -1}
                    typed={active?.row === row ? typed : null}
                    onTyped={setTyped}
                    onOpen={onOpen}
                  />
                );
              })}
            </tbody>
          ))}
        </table>
      </div>
    </div>
  );
}

const cellId = ({ row, col }: Cell) => `cong-${row}-${col}`;
const NO_VALUES: DayValues = {};

/** Drawn again only when something in this row changes: a month has 1,500 cells. */
const GridRow = memo(function GridRow({
  row,
  person,
  days,
  values = NO_VALUES,
  changed,
  codes,
  today,
  from,
  to,
  active,
  typed,
  onTyped,
  onOpen,
}: {
  row: number;
  person: Employee;
  days: MonthDay[];
  values?: DayValues;
  changed?: Set<number>;
  codes: CodesById;
  today: string;
  /** Selected columns, -1 for none. */
  from: number;
  to: number;
  active: number;
  typed: string | null;
  onTyped: (text: string) => void;
  onOpen: (person: string, day: number) => void;
}) {
  const totals = totalsOf(person, values, days, codes, today);
  const sums = [
    formatDays(totals.work),
    formatDays(totals.leave + totals.holiday),
    totals.sick,
    totals.unpaid + totals.absent,
    `${formatHours(totals.overtimeTotal)}h`,
  ];
  return (
    <tr role="row" className="group">
      <th
        role="rowheader"
        className="sticky left-0 z-10 border-r border-b bg-card p-0 text-left font-normal"
      >
        <button
          type="button"
          onClick={() => onOpen(person.id, Math.max(active, 0) + 1)}
          className="block w-52 px-3 py-1 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        >
          <span className="block truncate font-medium">{person.full_name}</span>
          <span className="block truncate text-xs text-muted-foreground tabular-nums">
            {totalsLine(totals)}
          </span>
        </button>
      </th>
      {days.map((day, col) => {
        const value = values[day.day];
        const code = value && codes.get(value.code_id);
        const works = isEmployed(person, day.date);
        const isActive = col === active;
        return (
          <td
            key={day.day}
            id={cellId({ row, col })}
            role="gridcell"
            data-row={row}
            data-col={col}
            aria-selected={col >= from && col <= to && from >= 0}
            aria-label={
              works
                ? `${person.full_name}, ngày ${day.day}: ${describe(value, codes)}`
                : `${person.full_name}, ngày ${day.day}: không làm việc`
            }
            title={value?.note ?? undefined}
            className={cn(
              "relative h-11 min-w-10 cursor-default scroll-mt-12 scroll-ml-54 border-r border-b px-0.5 text-center text-xs font-medium tabular-nums select-none",
              code
                ? TINT[code.category]
                : works && (day.weekday === 0 || day.holiday)
                  ? "bg-muted/40"
                  : null,
              !works &&
                "bg-[repeating-linear-gradient(135deg,var(--muted)_0_3px,transparent_3px_7px)]",
              from >= 0 &&
                col >= from &&
                col <= to &&
                "shadow-[inset_0_0_0_1px_var(--ring)]",
              isActive && "shadow-[inset_0_0_0_2px_var(--primary)]",
            )}
          >
            {isActive && typed !== null ? (
              <input
                autoFocus
                aria-label="Ký hiệu"
                value={typed}
                maxLength={12}
                onChange={(event) => onTyped(event.target.value)}
                className="absolute inset-0 z-10 w-full min-w-14 border-2 border-primary bg-background text-center text-xs uppercase outline-none"
              />
            ) : (
              cellText(value, codes)
            )}
            {changed?.has(day.day) ? (
              <span
                aria-hidden
                className="absolute top-0 right-0 border-4 border-transparent border-t-primary border-r-primary"
              />
            ) : null}
            {value?.note ? (
              <span
                aria-hidden
                className="absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full bg-foreground/60"
              />
            ) : null}
          </td>
        );
      })}
      {sums.map((sum, i) => (
        <td
          key={i}
          className="border-b border-l px-2 text-right text-xs tabular-nums"
        >
          {sum}
        </td>
      ))}
    </tr>
  );
});

/** The month on a phone: people with their totals; tapping one opens a calendar. */
export function MonthList({
  sheet,
  days,
  people,
  marks,
  onOpen,
}: {
  sheet: AttendanceSheet;
  days: MonthDay[];
  people: Employee[];
  marks: Marks;
  onOpen: (person: string, day: number) => void;
}) {
  const today = sheet.today.startsWith(sheet.month)
    ? Number(sheet.today.slice(8))
    : 1;
  return (
    <div className="space-y-4">
      {byDepartment(people).map((group) => (
        <section key={group.id} aria-label={group.name}>
          <h2 className="mb-2 px-1 text-xs font-medium text-muted-foreground">
            {group.name} · {group.people.length} người
          </h2>
          <ul className="divide-y rounded-xl border bg-card">
            {group.people.map((person) => {
              const values = marks.values[person.id] ?? NO_VALUES;
              const totals = totalsOf(
                person,
                values,
                days,
                marks.codes,
                sheet.today,
              );
              return (
                <li key={person.id}>
                  <button
                    type="button"
                    onClick={() => onOpen(person.id, today)}
                    className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {person.full_name}
                      </span>
                      <span className="block text-xs text-muted-foreground tabular-nums">
                        {totalsLine(totals)}
                      </span>
                    </span>
                    <span className="text-lg font-semibold tabular-nums">
                      {formatDays(totals.work)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
