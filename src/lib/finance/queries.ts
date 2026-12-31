import "server-only";

import { isBoss, OWED } from "@/lib/finance/boss";
import {
  fundBook,
  type CashEntry,
  type FundBook,
  type FundTotals,
} from "@/lib/finance/cash-first";
import type { FinanceBook } from "@/lib/finance/books";
import type { ImportPlaces } from "@/lib/finance/expense-import";
import type { LineItem } from "@/lib/finance/items";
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
 * these directly: they use the cached versions in `data.ts`. Each names the book
 * that it reads (FR-F29), so that no figure adds up two of them by oversight.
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

/** What the forms of one book choose from. */
export async function loadCatalogs(
  supabase: Client,
  book: FinanceBook,
): Promise<Loaded<FinanceCatalogs>> {
  const [incomeCategories, expenseCategories, departments, methods, funds] =
    await Promise.all([
      supabase
        .from("income_categories")
        .select("id, name, is_active")
        .eq("book", book)
        .order("sort_order")
        .order("name"),
      supabase
        .from("expense_categories")
        .select("id, name")
        .eq("book", book)
        .eq("is_active", true)
        .order("sort_order")
        .order("name"),
      supabase
        .from("departments")
        .select("id, name")
        .eq("book", book)
        .eq("is_active", true)
        .order("name"),
      supabase
        .from("payment_methods")
        .select("id, name, kind, default_account_id")
        .eq("is_active", true)
        .order("sort_order")
        .order("name"),
      supabase
        .from("money_accounts")
        .select("id, name, kind, book")
        .eq("is_active", true)
        .order("sort_order")
        .order("name"),
    ]);

  const error =
    incomeCategories.error ??
    expenseCategories.error ??
    departments.error ??
    methods.error ??
    funds.error;
  if (error) return failed(error);

  // What the boss pays back is of no book, so either may name it (FR-F30).
  const accounts = (funds.data ?? []).flatMap(({ book: of, ...fund }) =>
    of === null || of === book ? [fund] : [],
  );
  const sources = (inUse: boolean): Option[] =>
    (incomeCategories.data ?? []).flatMap(({ id, name, is_active }) =>
      is_active === inUse ? [{ id, name }] : [],
    );
  return {
    data: {
      incomeCategories: sources(true),
      hiddenIncomeCategories: sources(false),
      expenseCategories: expenseCategories.data ?? [],
      departments: departments.data ?? [],
      paymentMethods:
        book === "resort"
          ? (methods.data ?? [])
          : methodsWithout(methods.data ?? [], accounts),
      accounts,
    },
    error: null,
  };
}

/**
 * The ways of paying are shared by the books, their usual funds are the resort's. A book
 * without funds has cash and bank transfer, both of the money that it brings in.
 */
function methodsWithout(
  methods: PaymentMethodOption[],
  accounts: AccountOption[],
): PaymentMethodOption[] {
  const own = accounts.find((account) => !isBoss(account))?.id ?? null;
  return methods
    .filter(({ kind }) => kind === "cash" || kind === "bank")
    .map((method) => ({ ...method, default_account_id: own }));
}

/**
 * The departments of every area. Where people work, what a request is for and who gets goods
 * from the stock has nothing to do with whose money it is.
 */
export async function loadDepartments(
  supabase: Client,
): Promise<Loaded<ImportPlaces["departments"]>> {
  const { data, error } = await supabase
    .from("departments")
    .select("id, name, book")
    .eq("is_active", true)
    .order("name");
  return error ? failed(error) : { data: data ?? [], error: null };
}

/** What a file with the costs of several areas chooses from (FR-E08). */
export async function loadImportPlaces(
  supabase: Client,
): Promise<Loaded<ImportPlaces>> {
  const [departments, categories, accounts, methods] = await Promise.all([
    loadDepartments(supabase),
    supabase
      .from("expense_categories")
      .select("id, name, book")
      .eq("is_active", true)
      .order("sort_order")
      .order("name"),
    supabase
      .from("money_accounts")
      .select("id, name, kind")
      .eq("book", "resort")
      .eq("is_active", true)
      .order("sort_order")
      .order("name"),
    supabase
      .from("payment_methods")
      .select("default_account_id")
      .eq("kind", "cash")
      .eq("is_active", true)
      .order("sort_order")
      .limit(1),
  ]);
  if (departments.error !== null) return departments;
  const error = categories.error ?? accounts.error ?? methods.error;
  if (error) return failed(error);
  return {
    data: {
      departments: departments.data,
      categories: categories.data ?? [],
      funds: accounts.data ?? [],
      cash: methods.data?.[0]?.default_account_id ?? null,
    },
    error: null,
  };
}

// ---------------------------------------------------------------- Incomes

const INCOME_COLUMNS = `id, number, income_date, amount, description, items, category_id,
  payment_method_id, account_id, void_reason, updated_at,
  income_categories!inner (name), payment_methods (name), money_accounts (name)`;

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
  book: FinanceBook,
  period: Period,
): Promise<Loaded<IncomeRow[]>> {
  const { data, error } = await readAll((from, to) =>
    supabase
      .from("incomes")
      .select(INCOME_COLUMNS, { count: "exact" })
      .eq("income_categories.book", book)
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
  book: FinanceBook,
  from: string,
  to: string,
): Promise<Loaded<SoldItems>> {
  const { data, error } = await readAll((first, last) =>
    supabase
      .from("incomes")
      .select("id, items, income_categories!inner (book)", { count: "exact" })
      .eq("income_categories.book", book)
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
  book: FinanceBook,
  from: string,
  to: string,
): Promise<Loaded<SoldTotal[]>> {
  const { data, error } = await readAll((first, last) =>
    supabase
      .rpc(
        "sold_item_totals",
        { p_from: from, p_to: to, p_book: book },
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
  expense_categories!inner (name), departments (name), money_accounts (name),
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
  book: FinanceBook,
  filter:
    { period: Pick<Period, "from" | "to"> } | { status: ExpenseRow["status"] },
): Promise<Loaded<ExpenseRow[]>> {
  const { data, error } = await readAll((from, to) => {
    const all = supabase
      .from("expenses")
      .select(EXPENSE_COLUMNS, { count: "exact" })
      .eq("expense_categories.book", book);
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

/** An expense that is written down but not paid, of whichever area. */
export type UnpaidExpense = Pick<
  ExpenseRow,
  "id" | "expense_date" | "amount" | "description" | "supplier_name"
> & { department: string; book: FinanceBook };

/** What is not paid yet in any area, for one look at the overview (FR-D04). */
export async function listUnpaid(
  supabase: Client,
): Promise<Loaded<UnpaidExpense[]>> {
  const { data, error } = await readAll((first, last) =>
    supabase
      .from("expenses")
      .select(
        `id, expense_date, amount, description, supplier_name,
        expense_categories!inner (book), departments (name)`,
        { count: "exact" },
      )
      .eq("status", "draft")
      .order("expense_date")
      .order("id")
      .range(first, last),
  );
  if (error) return failed(error);
  type Raw = Omit<UnpaidExpense, "department" | "book"> & {
    expense_categories: { book: FinanceBook };
    departments: Named;
  };
  return {
    data: (data as unknown as Raw[]).map(
      ({ expense_categories, departments, ...rest }) => ({
        ...rest,
        amount: Number(rest.amount),
        department: nameOf(departments) ?? "—",
        book: expense_categories.book,
      }),
    ),
    error: null,
  };
}

/** The items that each paid expense lists, of every area, by its id (FR-E06). */
export async function listBought(
  supabase: Client,
  from: string,
  to: string,
): Promise<Loaded<Record<string, LineItem[]>>> {
  const { data, error } = await readAll((first, last) =>
    supabase
      .from("expenses")
      .select("id, items", { count: "exact" })
      .gte("expense_date", from)
      .lte("expense_date", to)
      .eq("status", "paid")
      .neq("items", "[]")
      .order("id")
      .range(first, last),
  );
  if (error) return failed(error);
  const rows = data as Pick<ExpenseRow, "id" | "items">[];
  return {
    data: Object.fromEntries(rows.map(({ id, items }) => [id, items])),
    error: null,
  };
}

// ---------------------------------------------------------------- Reports

/** Non-cancelled incomes and paid expenses dated from `from` to `to`. */
export async function loadEntries(
  supabase: Client,
  book: FinanceBook,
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
      .eq("book", book)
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

/**
 * What the boss has not paid back yet, of every month and area (FR-F30): each row says whose
 * it is, and nobody adds up two areas (FR-F29).
 */
export async function listOwed(supabase: Client): Promise<
  Loaded<
    Array<
      Pick<FinanceEntry, "entry_date" | "department" | "amount"> & {
        book: FinanceBook;
      }
    >
  >
> {
  const { data, error } = await readAll((first, last) =>
    supabase
      .from("finance_entries")
      .select("id, entry_date, department, amount, book", { count: "exact" })
      .eq("kind", "expense")
      .eq("account", OWED)
      .order("entry_date")
      .order("id")
      .range(first, last),
  );
  if (error) return failed(error);
  return {
    data: (data as Array<FinanceEntry & { book: FinanceBook }>).map(
      ({ entry_date, department, amount, book }) => ({
        entry_date,
        department,
        amount: Number(amount),
        book,
      }),
    ),
    error: null,
  };
}

/**
 * The funds as the database adds them up; what the boss pays back is no fund, and only the
 * book of the resort has any (FR-F30).
 */
async function loadFundTotals(supabase: Client): Promise<Loaded<FundTotals[]>> {
  const { data, error } = await supabase
    .from("money_account_balances")
    .select(
      "id, name, kind, bank_name, account_no, opening_balance, is_active, total_in, total_out, balance",
    )
    .eq("book", "resort")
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
