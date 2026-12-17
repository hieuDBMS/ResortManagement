"use client";

import { useState } from "react";

import { saveIncome, type FormState } from "@/app/(manager)/finance/actions";
import {
  errorProps,
  Field,
  FormMessage,
  MoneyInput,
  NativeSelect,
} from "@/components/finance/fields";
import { useSubmit } from "@/components/finance/use-submit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatVND } from "@/lib/format";
import type { FinanceCatalogs, IncomeRow } from "@/lib/finance/types";

export type IncomeDefaults = Partial<
  Pick<
    IncomeRow,
    | "id"
    | "income_date"
    | "category_id"
    | "amount"
    | "payment_method_id"
    | "account_id"
    | "invoice_id"
    | "description"
  >
>;

/**
 * Create or edit an income (FR-F03, FR-F06). With `invoice` it records a
 * payment for that invoice (FR-BL04): the amount defaults to the balance.
 */
export function IncomeForm({
  catalogs,
  defaults,
  invoice,
  onDone,
}: {
  catalogs: FinanceCatalogs;
  defaults: IncomeDefaults;
  invoice?: { number: string; balance: number };
  onDone: (state: FormState) => void;
}) {
  const { state, pending, onSubmit, errors } = useSubmit(saveIncome, onDone);
  const [methodId, setMethodId] = useState(defaults.payment_method_id ?? "");
  const [accountId, setAccountId] = useState(defaults.account_id ?? "");

  return (
    <form onSubmit={onSubmit} className="space-y-4 px-4 pb-4">
      <input type="hidden" name="id" value={defaults.id ?? ""} />
      <input
        type="hidden"
        name="invoice_id"
        value={defaults.invoice_id ?? ""}
      />

      {invoice ? (
        <p className="rounded-md border bg-muted/40 p-3 text-sm">
          Hóa đơn <span className="font-mono">{invoice.number}</span> còn phải
          thu{" "}
          <span className="font-medium tabular-nums">
            {formatVND(invoice.balance)}
          </span>
          .
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="income_date" label="Ngày thu" error={errors.income_date}>
          <Input
            id="income_date"
            name="income_date"
            type="date"
            defaultValue={defaults.income_date}
            required
            {...errorProps("income_date", errors.income_date)}
          />
        </Field>
        <Field id="amount" label="Số tiền" error={errors.amount}>
          <MoneyInput
            id="amount"
            name="amount"
            defaultValue={defaults.amount}
            required
            {...errorProps("amount", errors.amount)}
          />
        </Field>
      </div>

      <Field id="category_id" label="Nguồn thu" error={errors.category_id}>
        <NativeSelect
          id="category_id"
          name="category_id"
          defaultValue={defaults.category_id ?? ""}
          placeholder="Chọn nguồn thu"
          options={catalogs.incomeCategories.map((c) => ({
            value: c.id,
            label: c.name,
          }))}
          required
          {...errorProps("category_id", errors.category_id)}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id="payment_method_id"
          label="Phương thức"
          error={errors.payment_method_id}
        >
          <NativeSelect
            id="payment_method_id"
            name="payment_method_id"
            value={methodId}
            onChange={(event) => {
              setMethodId(event.target.value);
              // The money lands in the method's usual account unless changed.
              const method = catalogs.paymentMethods.find(
                (m) => m.id === event.target.value,
              );
              if (method?.default_account_id) {
                setAccountId(method.default_account_id);
              }
            }}
            placeholder="Chọn phương thức"
            options={catalogs.paymentMethods.map((m) => ({
              value: m.id,
              label: m.name,
            }))}
            required
            {...errorProps("payment_method_id", errors.payment_method_id)}
          />
        </Field>
        <Field id="account_id" label="Vào quỹ" error={errors.account_id}>
          <NativeSelect
            id="account_id"
            name="account_id"
            value={accountId}
            onChange={(event) => setAccountId(event.target.value)}
            placeholder="Chọn quỹ"
            options={catalogs.accounts.map((a) => ({
              value: a.id,
              label: a.name,
            }))}
            required
            {...errorProps("account_id", errors.account_id)}
          />
        </Field>
      </div>

      <Field id="description" label="Diễn giải" error={errors.description}>
        <Input
          id="description"
          name="description"
          defaultValue={defaults.description}
          placeholder="Ví dụ: Doanh thu nhà hàng ca sáng"
          required
          {...errorProps("description", errors.description)}
        />
      </Field>

      <FormMessage ok={state.ok} message={state.message} />
      <Button type="submit" className="w-full" disabled={pending}>
        {pending
          ? "Đang lưu..."
          : defaults.id
            ? "Lưu thay đổi"
            : "Ghi khoản thu"}
      </Button>
    </form>
  );
}
