import type {
  ExpenseStatus,
  MoneyAccountKind,
  PaymentMethodKind,
} from "@/lib/domain";
import type { FinanceBook } from "@/lib/finance/books";
import type { LineItem } from "@/lib/finance/items";

/**
 * Rows of the finance tables (migration 20261217020000_finance_core.sql),
 * shaped the way the screens read them. Replace with the generated types
 * once `npm run db:types` has run against a database with this migration.
 */

export type Option = { id: string; name: string };
/** A department, with the area that it is a part of (FR-F29). */
export type Department = Option & { book: FinanceBook };

export type PaymentMethodOption = Option & {
  kind: PaymentMethodKind;
  default_account_id: string | null;
};

export type AccountOption = Option & { kind: MoneyAccountKind };

/** Drop-down lists shared by the income and expense forms. */
export type FinanceCatalogs = {
  incomeCategories: Option[];
  /** Taken out of use; only the list that managers keep shows them (FR-F24). */
  hiddenIncomeCategories: Option[];
  expenseCategories: Option[];
  departments: Option[];
  paymentMethods: PaymentMethodOption[];
  accounts: AccountOption[];
};

export type IncomeRow = {
  id: string;
  number: string;
  income_date: string;
  amount: number;
  description: string;
  /** What was sold; empty when only the total is known (FR-F25). */
  items: LineItem[];
  category_id: string;
  payment_method_id: string;
  account_id: string;
  void_reason: string | null;
  /** Sent back with an edit, so that it never overwrites a newer one (FR-F06). */
  updated_at: string;
  category: string;
  payment_method: string;
  account: string;
};

/** What was sold with incomes that list it, by the id of the income (FR-F25). */
export type SoldItems = Record<string, LineItem[]>;

/** One item of one source of income over some days, as `sold_item_totals()` adds it up. */
export type SoldTotal = {
  source: string;
  name: string;
  unit: string;
  quantity: number;
  /** VND, below zero for a discount. */
  amount: number;
  /** On how many lines of the bills. */
  times: number;
};

export type ExpenseRow = {
  id: string;
  number: string;
  expense_date: string;
  amount: number;
  description: string;
  supplier_name: string | null;
  /** What was bought; empty when only the total is known (FR-E06). */
  items: LineItem[];
  status: ExpenseStatus;
  category_id: string;
  department_id: string;
  account_id: string | null;
  payment_method_id: string | null;
  void_reason: string | null;
  category: string;
  department: string;
  account: string | null;
  /** The bank account that paid because the cash was short (FR-F31). */
  paid_by?: string;
  created_by_name: string | null;
};

/** One row of the finance_entries view: a non-cancelled income or a paid expense. */
export type FinanceEntry = {
  id: string;
  kind: "income" | "expense";
  number: string;
  entry_date: string;
  amount: number;
  category: string;
  department: string | null;
  payment_method: string | null;
  account_id: string;
  account: string;
  description: string;
  /** Written down as cash; the cash was short, so the bank paid (FR-F31). */
  instead_of_cash?: boolean;
};

export type AccountBalance = {
  id: string;
  name: string;
  kind: MoneyAccountKind;
  bank_name: string | null;
  account_no: string | null;
  opening_balance: number;
  is_active: boolean;
  total_in: number;
  total_out: number;
  /** Never below zero (FR-F31). */
  balance: number;
  /** What was spent beyond the money in the books; 0 as a rule. */
  short: number;
};
