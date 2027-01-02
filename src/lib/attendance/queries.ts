import "server-only";

import { dateOf, worksIn } from "@/lib/attendance/days";
import { ATTENDANCE_SETUP_MESSAGE } from "@/lib/attendance/errors";
import type {
  AttendanceCategory,
  AttendanceCode,
  AttendanceMonth,
  AttendanceSheet,
  Employee,
  Holiday,
  PayrollTerms,
  PersonDays,
  SavedDay,
  TodaySummary,
} from "@/lib/attendance/types";
import { weekdayOf } from "@/lib/calendar";
import { monthPeriod } from "@/lib/finance/period";
import { failed, readAll, type Loaded } from "@/lib/finance/queries";
import type { createClient } from "@/lib/supabase/server";

/**
 * Database reads for attendance, with the user's own session: row level security
 * shows it to managers only. Screens use the cached versions in `data.ts`.
 */

type Client = Awaited<ReturnType<typeof createClient>>;

const COLUMNS = `id, code, full_name, department_id, job_title, phone, start_date,
  end_date, usual_day_off, departments (name, book)`;
type RawEmployee = Omit<Employee, "department" | "book"> & {
  departments: Pick<Employee, "book"> & { name: string };
};

/** Everybody, also those who left, in the order of their code. */
export async function listEmployees(
  supabase: Client,
): Promise<Loaded<Employee[]>> {
  const { data, error } = await readAll((from, to) =>
    supabase
      .from("employees")
      .select(COLUMNS, { count: "exact" })
      .order("code")
      .range(from, to),
  );
  if (error) return failed(error, ATTENDANCE_SETUP_MESSAGE);
  return {
    data: (data as RawEmployee[]).map(({ departments, ...person }) => ({
      ...person,
      department: departments.name,
      book: departments.book,
    })),
    error: null,
  };
}

export async function listCodes(
  supabase: Client,
): Promise<Loaded<AttendanceCode[]>> {
  const { data, error } = await supabase
    .from("attendance_codes")
    .select(
      "id, code, name, category, work_days, paid_days, sort_order, is_active",
    )
    .order("sort_order")
    .order("code");
  if (error) return failed(error, ATTENDANCE_SETUP_MESSAGE);
  return { data, error: null };
}

/** The holidays of a year and the days next to it. */
export async function listHolidays(
  supabase: Client,
  year: string,
): Promise<Loaded<Holiday[]>> {
  const { data, error } = await supabase
    .from("holidays")
    .select("id, day, name")
    .gte("day", `${year}-01-01`)
    .lte("day", `${year}-12-31`)
    .order("day");
  if (error) return failed(error, ATTENDANCE_SETUP_MESSAGE);
  return { data, error: null };
}

type RawDay = [
  number,
  string,
  number,
  SavedDay["overtime_kind"],
  string | null,
  string | null,
  string | null,
  number,
];
type RawMonth = Omit<AttendanceMonth, "days"> & {
  people: Employee[] | null;
  days: Record<string, RawDay[]>;
};

/** The marked days of a month, by person. */
export async function loadMonth(
  supabase: Client,
  month: string,
): Promise<Loaded<AttendanceMonth & { people: Employee[] | null }>> {
  const { data, error } = await supabase.rpc(
    "attendance_month",
    { p_month: dateOf(month, 1) },
    { get: true },
  );
  if (error) return failed(error, ATTENDANCE_SETUP_MESSAGE);
  const { days, ...rest } = data as unknown as RawMonth;
  return {
    data: {
      ...rest,
      days: Object.fromEntries(
        Object.entries(days).map(([person, list]) => [person, toDays(list)]),
      ),
    },
    error: null,
  };
}

const toDays = (list: RawDay[]): PersonDays =>
  Object.fromEntries(
    list.map(
      ([day, code_id, minutes, kind, time_in, time_out, note, version]) => [
        day,
        {
          code_id,
          overtime_minutes: minutes,
          overtime_kind: kind,
          time_in,
          time_out,
          note,
          version,
        },
      ],
    ),
  );

/** The rules and salaries that hold in a month (FR-H11, FR-H12). */
export async function loadTerms(
  supabase: Client,
  month: string,
): Promise<Loaded<PayrollTerms>> {
  const { data, error } = await supabase.rpc(
    "payroll_month",
    { p_month: dateOf(month, 1) },
    { get: true },
  );
  if (error) return failed(error, ATTENDANCE_SETUP_MESSAGE);
  return { data: data as unknown as PayrollTerms, error: null };
}

/** A month with everything needed to show and mark it. */
export async function loadSheet(
  supabase: Client,
  month: string,
  today: string,
): Promise<Loaded<AttendanceSheet>> {
  const { data, error } = await loadSheets(supabase, [month], today);
  return error === null ? { data: data[0], error } : { data: null, error };
}

/** Several months: what they share, such as the people, is asked for once. */
export async function loadSheets(
  supabase: Client,
  months: string[],
  today: string,
): Promise<Loaded<AttendanceSheet[]>> {
  const years = [...new Set(months.map((month) => month.slice(0, 4)))];
  const [employees, codes, holidays, saved, terms] = await Promise.all([
    listEmployees(supabase),
    listCodes(supabase),
    Promise.all(years.map((year) => listHolidays(supabase, year))),
    Promise.all(months.map((month) => loadMonth(supabase, month))),
    Promise.all(months.map((month) => loadTerms(supabase, month))),
  ]);
  const error = [employees, codes, ...holidays, ...saved, ...terms].find(
    (read) => read.error !== null,
  )?.error;
  if (error) return { data: null, error };
  return {
    data: months.map((month, i) => {
      const { people, ...rest } = saved[i].data!;
      return {
        ...rest,
        month: monthPeriod(month).key,
        today,
        people:
          people ?? employees.data!.filter((person) => worksIn(person, month)),
        codes: codes.data!,
        holidays: holidays[years.indexOf(month.slice(0, 4))].data!,
        payroll: terms[i].data!,
      };
    }),
    error: null,
  };
}

/** Who is here today, for the overview (FR-H10). */
export async function loadToday(
  supabase: Client,
  today: string,
): Promise<Loaded<TodaySummary>> {
  const [people, days] = await Promise.all([
    readAll((from, to) =>
      supabase
        .from("employees")
        .select("id, usual_day_off", { count: "exact" })
        .lte("start_date", today)
        .or(`end_date.is.null,end_date.gte.${today}`)
        .order("id")
        .range(from, to),
    ),
    readAll((from, to) =>
      supabase
        .from("attendance_days")
        .select("employee_id, attendance_codes (category)", { count: "exact" })
        .eq("work_date", today)
        .order("employee_id")
        .range(from, to),
    ),
  ]);
  const error = people.error ?? days.error;
  if (error) return failed(error, ATTENDANCE_SETUP_MESSAGE);
  const marked = days.data as Array<{
    employee_id: string;
    attendance_codes: { category: AttendanceCategory };
  }>;
  const done = new Set(marked.map((day) => day.employee_id));
  const counts: TodaySummary["counts"] = {};
  for (const { attendance_codes } of marked) {
    counts[attendance_codes.category] =
      (counts[attendance_codes.category] ?? 0) + 1;
  }
  const employed = people.data as Array<Pick<Employee, "id" | "usual_day_off">>;
  return {
    data: {
      employed: employed.length,
      counts,
      marked: marked.length,
      expected: employed.filter(
        ({ id, usual_day_off }) =>
          !done.has(id) && usual_day_off !== weekdayOf(today),
      ).length,
    },
    error: null,
  };
}
