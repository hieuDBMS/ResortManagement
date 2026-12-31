"use client";

import { useState } from "react";

import { saveExpense, type FormState } from "@/app/(manager)/finance/actions";
import { useBook } from "@/components/finance/book";
import {
  errorProps,
  Field,
  FormFooter,
  FormMessage,
  NativeSelect,
  SaveButton,
  SlowNote,
} from "@/components/finance/fields";
import { AmountFields } from "@/components/finance/items-editor";
import { useSubmit } from "@/components/finance/use-submit";
import { Input } from "@/components/ui/input";
import { EXPENSE_STATUS } from "@/lib/domain";
import {
  amountOf,
  isUnsettled,
  startAmount,
  type SentItem,
} from "@/lib/finance/amount-draft";
import { isOwed, payersFor, paysFromFunds } from "@/lib/finance/boss";
import { BOOKS } from "@/lib/finance/books";
import {
  cashDefaults,
  EDITABLE_EXPENSE_STATUSES,
  onlyOne,
  type EditableExpenseStatus,
} from "@/lib/finance/forms";
import type { ExpenseRow, FinanceCatalogs } from "@/lib/finance/types";
import { newRequestId } from "@/lib/request-id";
import { cn } from "@/lib/utils";

export type ExpenseDefaults = Partial<
  Pick<
    ExpenseRow,
    | "id"
    | "expense_date"
    | "category_id"
    | "department_id"
    | "supplier_name"
    | "description"
    | "amount"
    | "account_id"
    | "payment_method_id"
  >
> & {
  status?: ExpenseRow["status"];
  /** Items of a draft may be half-typed. */
  items?: SentItem[];
  /** Set by a draft, which may have been sent once already (ADR 0010). */
  request_id?: string;
};

/**
 * Create or edit an expense (FR-E02, FR-E05): a list of items with prices that
 * add up to the amount (FR-E06), or only a total, e.g. for salaries.
 */
export function ExpenseForm({
  catalogs,
  defaults,
  onDone,
}: {
  catalogs: FinanceCatalogs;
  defaults: ExpenseDefaults;
  onDone: (state: FormState) => void;
}) {
  const { state, pending, sent, onSubmit, errors } = useSubmit(
    saveExpense,
    onDone,
  );
  const [requestId] = useState(() => defaults.request_id || newRequestId());
  const [money, setMoney] = useState(() => startAmount(defaults));
  const [status, setStatus] = useState<EditableExpenseStatus>(
    EDITABLE_EXPENSE_STATUSES.includes(defaults.status as EditableExpenseStatus)
      ? (defaults.status as EditableExpenseStatus)
      : "draft",
  );
  const [methodId, setMethodId] = useState(defaults.payment_method_id ?? "");
  const { examples, funds, payer } = BOOKS[useBook()];
  /** Nothing to choose from: every expense of the fish is of the ponds (FR-F29). */
  const department = onlyOne(catalogs.departments);
  const owed = catalogs.accounts.find(isOwed)?.id;
  /** The restaurant has funds; the boss pays back the other departments (FR-F30). */
  const payerFor = (departmentId: string, current: string) => {
    const name = catalogs.departments.find((d) => d.id === departmentId)?.name;
    if (!owed || !name) return current;
    if (!paysFromFunds(name)) return owed;
    return current === owed
      ? (cashDefaults(catalogs).account_id ?? "")
      : current;
  };
  const [accountId, setAccountId] = useState(() => {
    const given = defaults.account_id ?? "";
    // A record, and what was left unsaved, keep what somebody chose.
    return defaults.id || defaults.request_id
      ? given
      : payerFor(department ?? defaults.department_id ?? "", given);
  });
  const paying = status === "paid";
  const fromCash =
    catalogs.accounts.find(({ id }) => id === accountId)?.kind === "cash";

  return (
    <form
      onSubmit={onSubmit}
      data-sent={sent || undefined}
      className="space-y-4 px-4"
    >
      <input type="hidden" name="id" value={defaults.id ?? ""} />
      <input type="hidden" name="request_id" value={requestId} />

      <div className="grid gap-4 sm:grid-cols-[11rem_1fr]">
        <Field id="expense_date" label="Ngày chi" error={errors.expense_date}>
          <Input
            id="expense_date"
            name="expense_date"
            type="date"
            defaultValue={defaults.expense_date}
            required
            {...errorProps("expense_date", errors.expense_date)}
          />
        </Field>
        <Field id="description" label="Nội dung chi" error={errors.description}>
          <Input
            id="description"
            name="description"
            defaultValue={defaults.description}
            placeholder={examples.expense}
            required
            {...errorProps("description", errors.description)}
          />
        </Field>
      </div>

      <AmountFields
        money={money}
        setMoney={setMoney}
        legend="Các món mua"
        example={{ name: examples.bought }}
        totalOnly="Chỉ ghi tổng tiền (lương, tiền điện...)"
        errors={errors}
      />

      {department ? (
        <input type="hidden" name="department_id" value={department} />
      ) : null}
      <div className={cn("grid gap-4", !department && "sm:grid-cols-2")}>
        <Field id="category_id" label="Hạng mục" error={errors.category_id}>
          <NativeSelect
            id="category_id"
            name="category_id"
            defaultValue={defaults.category_id ?? ""}
            placeholder="Chọn hạng mục"
            options={catalogs.expenseCategories.map((c) => ({
              value: c.id,
              label: c.name,
            }))}
            required
            {...errorProps("category_id", errors.category_id)}
          />
        </Field>
        {department ? null : (
          <Field
            id="department_id"
            label="Bộ phận"
            error={errors.department_id}
          >
            <NativeSelect
              id="department_id"
              name="department_id"
              defaultValue={defaults.department_id ?? ""}
              onChange={(event) =>
                setAccountId(payerFor(event.target.value, accountId))
              }
              placeholder="Chọn bộ phận"
              options={catalogs.departments.map((d) => ({
                value: d.id,
                label: d.name,
              }))}
              required
              {...errorProps("department_id", errors.department_id)}
            />
          </Field>
        )}
      </div>

      <Field id="supplier_name" label="Nhà cung cấp (không bắt buộc)">
        <Input
          id="supplier_name"
          name="supplier_name"
          defaultValue={defaults.supplier_name ?? ""}
        />
      </Field>

      <Field id="status" label="Trạng thái" error={errors.status}>
        <NativeSelect
          id="status"
          name="status"
          value={status}
          onChange={(event) =>
            setStatus(event.target.value as EditableExpenseStatus)
          }
          options={EDITABLE_EXPENSE_STATUSES.map((s) => ({
            value: s,
            label: EXPENSE_STATUS[s].label,
          }))}
          {...errorProps("status", errors.status)}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id="account_id"
          label={paying ? payer.label : `${payer.label} (khi chi)`}
          error={errors.account_id}
        >
          <NativeSelect
            id="account_id"
            name="account_id"
            value={accountId}
            onChange={(event) => setAccountId(event.target.value)}
            placeholder={funds ? "Chọn quỹ" : "Chọn người trả"}
            options={payersFor(catalogs.accounts, defaults.account_id).map(
              (a) => ({ value: a.id, label: a.name }),
            )}
            required={paying}
            {...errorProps("account_id", errors.account_id)}
          />
          {/* Keeps its place: nothing under it moves when another fund is chosen. */}
          {funds ? (
            <p
              className={cn(
                "text-xs text-muted-foreground",
                !fromCash && "invisible",
              )}
            >
              Tiền mặt không đủ thì khoản này tự tính vào chuyển khoản.
            </p>
          ) : null}
        </Field>
        <Field id="payment_method_id" label="Phương thức (không bắt buộc)">
          <NativeSelect
            id="payment_method_id"
            name="payment_method_id"
            value={methodId}
            onChange={(event) => {
              setMethodId(event.target.value);
              const method = catalogs.paymentMethods.find(
                (m) => m.id === event.target.value,
              );
              // The way of paying says nothing about who pays in the end.
              if (method?.default_account_id && accountId !== owed) {
                setAccountId(method.default_account_id);
              }
            }}
            placeholder="—"
            options={catalogs.paymentMethods.map((m) => ({
              value: m.id,
              label: m.name,
            }))}
          />
        </Field>
      </div>

      <FormFooter>
        <FormMessage ok={state.ok} message={state.message} />
        <SlowNote pending={pending} />
        <SaveButton
          pending={pending}
          disabled={isUnsettled(money)}
          amount={amountOf(money)}
        >
          {defaults.id ? "Lưu thay đổi" : "Tạo khoản chi"}
        </SaveButton>
      </FormFooter>
    </form>
  );
}
