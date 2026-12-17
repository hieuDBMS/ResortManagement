import type {
  ExpenseStatus,
  InvoiceLineKind,
  InvoiceStatus,
  MoneyAccountKind,
  PaymentMethodKind,
} from "@/lib/domain";

/**
 * Rows of the finance tables (migration 20261217020000_finance_core.sql),
 * shaped the way the screens read them. Replace with the generated types
 * once `npm run db:types` has run against a database with this migration.
 */

export type Option = { id: string; name: string };

export type PaymentMethodOption = Option & {
  kind: PaymentMethodKind;
  default_account_id: string | null;
};

export type AccountOption = Option & { kind: MoneyAccountKind };

/** Drop-down lists shared by the invoice, income and expense forms. */
export type FinanceCatalogs = {
  incomeCategories: Option[];
  expenseCategories: Option[];
  departments: Option[];
  paymentMethods: PaymentMethodOption[];
  accounts: AccountOption[];
  approvalThreshold: number;
};

export type InvoiceRow = {
  id: string;
  number: string;
  issued_on: string;
  guest_name: string;
  booking_code: string | null;
  note: string | null;
  total: number;
  paid: number;
  status: InvoiceStatus;
  void_reason: string | null;
};

export type InvoiceLine = {
  id: string;
  position: number;
  kind: InvoiceLineKind;
  description: string;
  quantity: number;
  unit_price: number;
  amount: number;
};

export type IncomeRow = {
  id: string;
  number: string;
  income_date: string;
  amount: number;
  description: string;
  category_id: string;
  payment_method_id: string;
  account_id: string;
  invoice_id: string | null;
  void_reason: string | null;
  category: string;
  payment_method: string;
  account: string;
  invoice_number: string | null;
};

export type InvoiceDetail = InvoiceRow & {
  lines: InvoiceLine[];
  payments: IncomeRow[];
};

export type ExpenseRow = {
  id: string;
  number: string;
  expense_date: string;
  amount: number;
  description: string;
  supplier_name: string | null;
  status: ExpenseStatus;
  category_id: string;
  department_id: string;
  account_id: string | null;
  payment_method_id: string | null;
  reject_reason: string | null;
  void_reason: string | null;
  approved_at: string | null;
  category: string;
  department: string;
  account: string | null;
  created_by_name: string | null;
  approved_by_name: string | null;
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
  balance: number;
};
