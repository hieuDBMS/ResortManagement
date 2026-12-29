import "server-only";

import { isBoss, OWED } from "@/lib/finance/boss";
import {
  fundBook,
  type CashEntry,
  type FundBook,
  type FundTotals,
} from "@/lib/finance/cash-first";
import { FINANCE_SETUP_MESSAGE } from "@/lib/finance/errors";
import type { Period } from "@/lib/finance/period";
import type {
  AccountOption,
  ExpenseRow,
  FinanceCatalogs,
  FinanceEntry,
  IncomeRow,
  Option,
  PaymentMethodOption,
  SoldItems,
  SoldTotal,
} from "@/lib/finance/types";
import { isMissingSchema } from "@/lib/staff";
import { isUnanswered } from "@/lib/supabase/unanswered";
import type { createClient } from "@/lib/supabase/server";

/**
 * Database reads for finance. Every read runs with the signed-in user's
 * session, so row level security decides what comes back. Screens do not call
 * these directly: they use the cached versions in `data.ts`.
 */

type Client = Awaited<ReturnType<typeof createClient>>;
type DbError = { code?: string; message: string } | null;

export type Loaded<T> =
  { data: T; error: null } | { data: null; error: string };

const NO_ANSWER =
  "Máy chủ dữ liệu trả lời quá chậm hoặc đang mất kết nối. Dữ liệu đã lưu không bị ảnh hưởng.";

/** A failed read in words; `setup` is for tables that do not exist yet. */
export function failed(
  error: NonNullable<DbError>,
  setup = FINANCE_SETUP_MESSAGE,
): { data: null; error: string } {
  if (isUnanswered(error)) return { data: null, error: NO_ANSWER };
  return {
    data: null,
    error: isMissingSchema(error)
      ? setup
      : `Không đọc được dữ liệu: ${error.message}`,
  };
}

type Page = { data: unknown[] | null; error: DbError; count: number | null };

const PAGE_SIZE = 1000;

/**
 * Reads every row of a query. Supabase returns at most 1000 rows per request
 * and says nothing about the rest, which would make totals silently wrong.
 * `page` must select with `count: "exact"` and sort by a unique column last.
 */
export async function readAll(
  page: (from: number, to: number) => PromiseLike<Page>,
): Promise<{ data: unknown[]; error: DbError }> {
  const first = await page(0, PAGE_SIZE - 1);
  const rows = first.data ?? [];
  // The project may allow fewer rows per request than we ask for.
  const size = rows.length;
  const total = first.count ?? 0;
  if (first.error || size === 0 || total <= size) {
    return { data: rows, error: first.error };
  }
  const rest = await Promise.all(
    Array.from({ length: Math.ceil(total / size) - 1 }, (_, i) =>
      page((i + 1) * size, (i + 2) * size - 1),
    ),
  );
  return {
    data: [...rows, ...rest.flatMap((next) => next.data ?? [])],
    error: rest.find((next) => next.error)?.error ?? null,
  };
}

type Named = { name: string } | null;
const nameOf = (value: Named | Named[]) =>
  (Array.isArray(value) ? value[0] : value)?.name ?? null;

// ---------------------------------------------------------------- Catalogues

export async function loadCatalogs(
  supabase: Client,
): Promise<Loaded<FinanceCatalogs>> {
  const active = (
    table: "expense_categories" | "payment_methods" | "money_accounts",
    columns = "id, name",
  ) =>
    supabase
      .from(table)
      .select(columns)
      .eq("is_active", true)
      .order("sort_order")
      .order("name");

  const [incomeCategories, expenseCategories, departments, methods, accounts] =
    await Promise.all([
      supabase
        .from("income_categories")
        .select("id, name, is_active")
        .order("sort_order")
        .order("name"),
      active("expense_categories"),
      supabase
        .from("departments")
        .select("id, name")
        .eq("is_active", true)
        .order("name"),
      active("payment_methods", "id, name, kind, default_account_id"),
      active("money_accounts", "id, name, kind"),
    ]);

  const error =
    incomeCategories.error ??
    expenseCategories.error ??
    departments.error ??
    methods.error ??
    accounts.error;
  if (error) return failed(error);

  const sources = (inUse: boolean): Option[] =>
    (incomeCategories.data ?? []).flatMap(({ id, name, is_active }) =>
      is_active === inUse ? [{ id, name }] : [],
    );
  return {
    data: {
      incomeCategories: sources(true),
      hiddenIncomeCategories: sources(false),
      expenseCategories: (expenseCategories.data ?? []) as unknown as Option[],
      departments: (departments.data ?? []) as unknown as Option[],
      paymentMethods: (methods.data ?? []) as unknown as PaymentMethodOption[],
      accounts: (accounts.data ?? []) as unknown as AccountOption[],
    },
    error: null,
  };
}

// ---------------------------------------------------------------- Incomes

const INCOME_COLUMNS = `id, number, income_date, amount, description, items, category_id,
  payment_method_id, account_id, void_reason, updated_at,
  income_categories (name), payment_methods (name), money_accounts (name)`;

type RawIncome = Omit<IncomeRow, "category" | "payment_method" | "account"> & {
  income_categories: Named;
  payment_methods: Named;
  money_accounts: Named;
};

function toIncome(raw: RawIncome): IncomeRow {
  const { income_categories, payment_methods, money_accounts, ...rest } = raw;
  return {
    ...rest,
    category: nameOf(income_categories) ?? "—",
    payment_method: nameOf(payment_methods) ?? "—",
    account: nameOf(money_accounts) ?? "—",
  };
}

export async function listIncomes(
  supabase: Client,
  period: Period,
): Promise<Loaded<IncomeRow[]>> {
  const { data, error } = await readAll((from, to) =>
    supabase
      .from("incomes")
      .select(INCOME_COLUMNS, { count: "exact" })
      .gte("income_date", period.from)
      .lte("income_date", period.to)
      .order("income_date", { ascending: false })
      .order("number", { ascending: false })
      .range(from, to),
  );
  if (error) return failed(error);
  return {
    data: (data as RawIncome[]).map(toIncome),
    error: null,
  };
}

/** What was sold with the incomes of some days (FR-F25), by the id of the income. */
export async function listSoldItems(
  supabase: Client,
  from: string,
  to: string,
): Promise<Loaded<SoldItems>> {
  const { data, error } = await readAll((first, last) =>
    supabase
      .from("incomes")
      .select("id, items", { count: "exact" })
      .gte("income_date", from)
      .lte("income_date", to)
      .is("voided_at", null)
      .neq("items", "[]")
      .order("id")
      .range(first, last),
  );
  if (error) return failed(error);
  const rows = data as Pick<IncomeRow, "id" | "items">[];
  return {
    data: Object.fromEntries(rows.map(({ id, items }) => [id, items])),
    error: null,
  };
}

/** The same added up by source, item and unit: a year holds too many lines to send. */
export async function loadSoldTotals(
  supabase: Client,
  from: string,
  to: string,
): Promise<Loaded<SoldTotal[]>> {
  const { data, error } = await readAll((first, last) =>
    supabase
      .rpc(
        "sold_item_totals",
        { p_from: from, p_to: to },
        { get: true, count: "exact" },
      )
      .order("source")
      .order("name")
      .order("unit")
      .order("amount")
      .range(first, last),
  );
  if (error) return failed(error);
  return {
    data: (data as SoldTotal[]).map((row) => ({
      ...row,
      quantity: Number(row.quantity),
      amount: Number(row.amount),
      times: Number(row.times),
    })),
    error: null,
  };
}

// ---------------------------------------------------------------- Expenses

const EXPENSE_COLUMNS = `id, number, expense_date, amount, description, items, supplier_name,
  status, category_id, department_id, account_id, payment_method_id,
  void_reason,
  expense_categories (name), departments (name), money_accounts (name),
  creator:profiles!expenses_created_by_fkey (full_name)`;

type RawExpense = Omit<
  ExpenseRow,
  "category" | "department" | "account" | "created_by_name"
> & {
  expense_categories: Named;
  departments: Named;
  money_accounts: Named;
  creator: { full_name: string } | null;
};

function toExpense(raw: RawExpense): ExpenseRow {
  const { expense_categories, departments, money_accounts, creator, ...rest } =
    raw;
  return {
    ...rest,
    category: nameOf(expense_categories) ?? "—",
    department: nameOf(departments) ?? "—",
    account: nameOf(money_accounts),
    created_by_name: creator?.full_name || null,
  };
}

export async function listExpenses(
  supabase: Client,
  filter:
    { period: Pick<Period, "from" | "to"> } | { status: ExpenseRow["status"] },
): Promise<Loaded<ExpenseRow[]>> {
  const { data, error } = await readAll((from, to) => {
    const all = supabase
      .from("expenses")
      .select(EXPENSE_COLUMNS, { count: "exact" });
    const query =
      "period" in filter
        ? all
            .gte("expense_date", filter.period.from)
            .lte("expense_date", filter.period.to)
        : all.eq("status", filter.status);
    return query
      .order("expense_date", { ascending: false })
      .order("number", { ascending: false })
      .range(from, to);
  });
  if (error) return failed(error);
  return {
    data: (data as RawExpense[]).map(toExpense),
    error: null,
  };
}

// ---------------------------------------------------------------- Reports

/** Non-cancelled incomes and paid expenses dated from `from` to `to`. */
export async function loadEntries(
  supabase: Client,
  from: string,
  to: string,
): Promise<Loaded<FinanceEntry[]>> {
  const { data, error } = await readAll((first, last) =>
    supabase
      .from("finance_entries")
      .select(
        "id, kind, number, entry_date, amount, category, department, payment_method, account_id, account, description",
        { count: "exact" },
      )
      .gte("entry_date", from)
      .lte("entry_date", to)
      .order("entry_date")
      .order("id")
      .range(first, last),
  );
  if (error) return failed(error);
  return {
    data: (data as FinanceEntry[]).map((e) => ({
      ...e,
      amount: Number(e.amount),
    })),
    error: null,
  };
}

/** What the boss has not paid back yet, of every month (FR-F30). */
export async function listOwed(
  supabase: Client,
): Promise<
  Loaded<Array<Pick<FinanceEntry, "entry_date" | "department" | "amount">>>
> {
  const { data, error } = await readAll((first, last) =>
    supabase
      .from("finance_entries")
      .select("id, entry_date, department, amount", { count: "exact" })
      .eq("kind", "expense")
      .eq("account", OWED)
      .order("entry_date")
      .order("id")
      .range(first, last),
  );
  if (error) return failed(error);
  return {
    data: (data as FinanceEntry[]).map(
      ({ entry_date, department, amount }) => ({
        entry_date,
        department,
        amount: Number(amount),
      }),
    ),
    error: null,
  };
}

/** The funds as the database adds them up; what the boss pays back is no fund (FR-F30). */
async function loadFundTotals(supabase: Client): Promise<Loaded<FundTotals[]>> {
  const { data, error } = await supabase
    .from("money_account_balances")
    .select(
      "id, name, kind, bank_name, account_no, opening_balance, is_active, total_in, total_out, balance",
    )
    .order("sort_order")
    .order("name");
  if (error) return failed(error);
  const all = (data ?? []) as unknown as FundTotals[];
  return { data: all.filter((account) => !isBoss(account)), error: null };
}

/**
 * What is in every fund, and which cash expenses the bank paid because the cash was short
 * (FR-F31). That depends on every day since the books began, so all cash entries are read:
 * a few columns of some hundred rows a month.
 */
export async function loadFundBook(
  supabase: Client,
): Promise<Loaded<FundBook>> {
  const [funds, methods] = await Promise.all([
    loadFundTotals(supabase),
    supabase
      .from("payment_methods")
      .select("name, default_account_id")
      .eq("kind", "bank")
      .order("sort_order"),
  ]);
  if (funds.error !== null) return funds;
  if (methods.error) return failed(methods.error);
  const cash = funds.data
    .filter(({ kind }) => kind === "cash")
    .map(({ id }) => id);
  const { data, error } = await readAll((first, last) =>
    supabase
      .from("finance_entries")
      .select("id, kind, number, entry_date, amount, account_id", {
        count: "exact",
      })
      .in("account_id", cash)
      .order("entry_date")
      .order("id")
      .range(first, last),
  );
  if (error) return failed(error);
  const entries = (data as CashEntry[]).map((entry) => ({
    ...entry,
    amount: Number(entry.amount),
  }));
  return { data: fundBook(funds.data, entries, methods.data), error: null };
}
