import "server-only";

import { FINANCE_SETUP_MESSAGE } from "@/lib/finance/errors";
import { todayInResort, type Period } from "@/lib/finance/period";
import type {
  AccountBalance,
  AccountOption,
  ExpenseRow,
  FinanceCatalogs,
  FinanceEntry,
  IncomeRow,
  InvoiceDetail,
  InvoiceLine,
  InvoiceRow,
  Option,
  PaymentMethodOption,
} from "@/lib/finance/types";
import { isMissingSchema } from "@/lib/staff";
import { createClient } from "@/lib/supabase/server";

/**
 * Reads for the finance screens. Every read runs with the signed-in user's
 * session, so row level security decides what comes back.
 */

type Client = Awaited<ReturnType<typeof createClient>>;
type DbError = { code?: string; message: string } | null;

export type Loaded<T> =
  { data: T; error: null } | { data: null; error: string };

function failed(error: NonNullable<DbError>): { data: null; error: string } {
  return {
    data: null,
    error: isMissingSchema(error)
      ? FINANCE_SETUP_MESSAGE
      : `Không đọc được dữ liệu: ${error.message}`,
  };
}

/** The client, whether the user may write, and today's business date. */
export async function financeContext() {
  const supabase = await createClient();
  const { data: role } = await supabase.rpc("current_user_role");
  // Read the clock only after the request data above (Cache Components).
  return { supabase, isManager: role === "manager", today: todayInResort() };
}

type Named = { name: string } | null;
const nameOf = (value: Named | Named[]) =>
  (Array.isArray(value) ? value[0] : value)?.name ?? null;

// ---------------------------------------------------------------- Catalogues

export async function loadCatalogs(
  supabase: Client,
): Promise<Loaded<FinanceCatalogs>> {
  const active = (
    table:
      | "income_categories"
      | "expense_categories"
      | "payment_methods"
      | "money_accounts",
    columns = "id, name",
  ) =>
    supabase
      .from(table)
      .select(columns)
      .eq("is_active", true)
      .order("sort_order")
      .order("name");

  const [
    incomeCategories,
    expenseCategories,
    departments,
    methods,
    accounts,
    settings,
  ] = await Promise.all([
    active("income_categories"),
    active("expense_categories"),
    supabase
      .from("departments")
      .select("id, name")
      .eq("is_active", true)
      .order("name"),
    active("payment_methods", "id, name, kind, default_account_id"),
    active("money_accounts", "id, name, kind"),
    supabase.from("app_settings").select("approval_threshold").maybeSingle(),
  ]);

  const error =
    incomeCategories.error ??
    expenseCategories.error ??
    departments.error ??
    methods.error ??
    accounts.error ??
    settings.error;
  if (error) return failed(error);

  return {
    data: {
      incomeCategories: (incomeCategories.data ?? []) as unknown as Option[],
      expenseCategories: (expenseCategories.data ?? []) as unknown as Option[],
      departments: (departments.data ?? []) as unknown as Option[],
      paymentMethods: (methods.data ?? []) as unknown as PaymentMethodOption[],
      accounts: (accounts.data ?? []) as unknown as AccountOption[],
      approvalThreshold: Number(settings.data?.approval_threshold ?? 5_000_000),
    },
    error: null,
  };
}

// ---------------------------------------------------------------- Invoices

const INVOICE_COLUMNS =
  "id, number, issued_on, guest_name, booking_code, note, total, paid, status, void_reason";

export async function listInvoices(
  supabase: Client,
  period: Period,
): Promise<Loaded<InvoiceRow[]>> {
  const { data, error } = await supabase
    .from("invoices")
    .select(INVOICE_COLUMNS)
    .gte("issued_on", period.from)
    .lte("issued_on", period.to)
    .order("issued_on", { ascending: false })
    .order("number", { ascending: false });
  if (error) return failed(error);
  return { data: (data ?? []) as unknown as InvoiceRow[], error: null };
}

/** Invoices of any month that still have money to collect. */
export async function listOpenInvoices(
  supabase: Client,
): Promise<Loaded<InvoiceRow[]>> {
  const { data, error } = await supabase
    .from("invoices")
    .select(INVOICE_COLUMNS)
    .in("status", ["unpaid", "partial"])
    .order("issued_on");
  if (error) return failed(error);
  return { data: (data ?? []) as unknown as InvoiceRow[], error: null };
}

export async function getInvoice(
  supabase: Client,
  id: string,
): Promise<Loaded<InvoiceDetail | null>> {
  const { data, error } = await supabase
    .from("invoices")
    .select(
      `${INVOICE_COLUMNS},
       invoice_lines (id, position, kind, description, quantity, unit_price, amount),
       incomes (${INCOME_COLUMNS})`,
    )
    .eq("id", id)
    .maybeSingle();
  if (error) return failed(error);
  if (!data) return { data: null, error: null };

  const { invoice_lines, incomes, ...invoice } =
    data as unknown as InvoiceRow & {
      invoice_lines: InvoiceLine[];
      incomes: RawIncome[];
    };
  return {
    data: {
      ...invoice,
      lines: [...invoice_lines]
        .sort((a, b) => a.position - b.position)
        .map((line) => ({ ...line, quantity: Number(line.quantity) })),
      payments: incomes
        .map((raw) =>
          toIncome({ ...raw, invoices: { number: invoice.number } }),
        )
        .sort((a, b) => a.number.localeCompare(b.number)),
    },
    error: null,
  };
}

// ---------------------------------------------------------------- Incomes

const INCOME_COLUMNS = `id, number, income_date, amount, description, category_id,
  payment_method_id, account_id, invoice_id, void_reason,
  income_categories (name), payment_methods (name), money_accounts (name)`;

type RawIncome = Omit<
  IncomeRow,
  "category" | "payment_method" | "account" | "invoice_number"
> & {
  income_categories: Named;
  payment_methods: Named;
  money_accounts: Named;
  invoices?: { number: string } | null;
};

function toIncome(raw: RawIncome): IncomeRow {
  const {
    income_categories,
    payment_methods,
    money_accounts,
    invoices,
    ...rest
  } = raw;
  return {
    ...rest,
    category: nameOf(income_categories) ?? "—",
    payment_method: nameOf(payment_methods) ?? "—",
    account: nameOf(money_accounts) ?? "—",
    invoice_number: invoices?.number ?? null,
  };
}

export async function listIncomes(
  supabase: Client,
  period: Period,
): Promise<Loaded<IncomeRow[]>> {
  const { data, error } = await supabase
    .from("incomes")
    .select(`${INCOME_COLUMNS}, invoices (number)`)
    .gte("income_date", period.from)
    .lte("income_date", period.to)
    .order("income_date", { ascending: false })
    .order("number", { ascending: false });
  if (error) return failed(error);
  return {
    data: ((data ?? []) as unknown as RawIncome[]).map(toIncome),
    error: null,
  };
}

// ---------------------------------------------------------------- Expenses

const EXPENSE_COLUMNS = `id, number, expense_date, amount, description, supplier_name,
  status, category_id, department_id, account_id, payment_method_id,
  reject_reason, void_reason, approved_at,
  expense_categories (name), departments (name), money_accounts (name),
  creator:profiles!expenses_created_by_fkey (full_name),
  approver:profiles!expenses_approved_by_fkey (full_name)`;

type RawExpense = Omit<
  ExpenseRow,
  "category" | "department" | "account" | "created_by_name" | "approved_by_name"
> & {
  expense_categories: Named;
  departments: Named;
  money_accounts: Named;
  creator: { full_name: string } | null;
  approver: { full_name: string } | null;
};

function toExpense(raw: RawExpense): ExpenseRow {
  const {
    expense_categories,
    departments,
    money_accounts,
    creator,
    approver,
    ...rest
  } = raw;
  return {
    ...rest,
    category: nameOf(expense_categories) ?? "—",
    department: nameOf(departments) ?? "—",
    account: nameOf(money_accounts),
    created_by_name: creator?.full_name || null,
    approved_by_name: approver?.full_name || null,
  };
}

export async function listExpenses(
  supabase: Client,
  filter: { period: Period } | { status: ExpenseRow["status"] },
): Promise<Loaded<ExpenseRow[]>> {
  let query = supabase.from("expenses").select(EXPENSE_COLUMNS);
  query =
    "period" in filter
      ? query
          .gte("expense_date", filter.period.from)
          .lte("expense_date", filter.period.to)
      : query.eq("status", filter.status);
  const { data, error } = await query
    .order("expense_date", { ascending: false })
    .order("number", { ascending: false });
  if (error) return failed(error);
  return {
    data: ((data ?? []) as unknown as RawExpense[]).map(toExpense),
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
  const { data, error } = await supabase
    .from("finance_entries")
    .select(
      "id, kind, number, entry_date, amount, category, department, payment_method, account_id, account, description",
    )
    .gte("entry_date", from)
    .lte("entry_date", to)
    .order("entry_date");
  if (error) return failed(error);
  return {
    data: ((data ?? []) as unknown as FinanceEntry[]).map((e) => ({
      ...e,
      amount: Number(e.amount),
    })),
    error: null,
  };
}

export async function loadBalances(
  supabase: Client,
): Promise<Loaded<AccountBalance[]>> {
  const { data, error } = await supabase
    .from("money_account_balances")
    .select(
      "id, name, kind, bank_name, account_no, opening_balance, is_active, total_in, total_out, balance",
    )
    .order("sort_order")
    .order("name");
  if (error) return failed(error);
  return { data: (data ?? []) as unknown as AccountBalance[], error: null };
}
