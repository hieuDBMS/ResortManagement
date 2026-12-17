"use client";

import { useState } from "react";

import { saveExpense, type FormState } from "@/app/(manager)/finance/actions";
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
import { EXPENSE_STATUS } from "@/lib/domain";
import {
  EDITABLE_EXPENSE_STATUSES,
  type EditableExpenseStatus,
} from "@/lib/finance/forms";
import type { ExpenseRow, FinanceCatalogs } from "@/lib/finance/types";
import { formatVND } from "@/lib/format";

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
> & { status?: ExpenseRow["status"] };

/** Create or edit an expense (FR-E02, FR-E05). */
export function ExpenseForm({
  catalogs,
  defaults,
  onDone,
}: {
  catalogs: FinanceCatalogs;
  defaults: ExpenseDefaults;
  onDone: (state: FormState) => void;
}) {
  const { state, pending, onSubmit, errors } = useSubmit(saveExpense, onDone);
  const [amount, setAmount] = useState<number | null>(defaults.amount ?? null);
  const [status, setStatus] = useState<EditableExpenseStatus>(
    EDITABLE_EXPENSE_STATUSES.includes(defaults.status as EditableExpenseStatus)
      ? (defaults.status as EditableExpenseStatus)
      : "draft",
  );
  const [methodId, setMethodId] = useState(defaults.payment_method_id ?? "");
  const [accountId, setAccountId] = useState(defaults.account_id ?? "");
  const needsApproval = (amount ?? 0) >= catalogs.approvalThreshold;
  const paying = status === "paid";

  return (
    <form onSubmit={onSubmit} className="space-y-4 px-4 pb-4">
      <input type="hidden" name="id" value={defaults.id ?? ""} />

      <div className="grid gap-4 sm:grid-cols-2">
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
        <Field id="amount" label="Số tiền" error={errors.amount}>
          <MoneyInput
            id="amount"
            name="amount"
            value={amount}
            onValueChange={setAmount}
            required
            {...errorProps("amount", errors.amount)}
          />
        </Field>
      </div>

      <Field id="description" label="Nội dung chi" error={errors.description}>
        <Input
          id="description"
          name="description"
          defaultValue={defaults.description}
          placeholder="Ví dụ: Hải sản cho BBQ cuối tuần"
          required
          {...errorProps("description", errors.description)}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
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
        <Field id="department_id" label="Bộ phận" error={errors.department_id}>
          <NativeSelect
            id="department_id"
            name="department_id"
            defaultValue={defaults.department_id ?? ""}
            placeholder="Chọn bộ phận"
            options={catalogs.departments.map((d) => ({
              value: d.id,
              label: d.name,
            }))}
            required
            {...errorProps("department_id", errors.department_id)}
          />
        </Field>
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
      {needsApproval && (status === "approved" || status === "paid") ? (
        <p className="rounded-md border bg-muted/40 p-3 text-xs text-muted-foreground">
          Khoản từ {formatVND(catalogs.approvalThreshold)} trở lên cần duyệt.
          Lưu ở trạng thái “{EXPENSE_STATUS[status].label}” nghĩa là bạn (quản
          lý) duyệt khoản này; tên bạn được ghi lại.
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id="account_id"
          label={paying ? "Chi từ quỹ" : "Chi từ quỹ (khi chi)"}
          error={errors.account_id}
        >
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
            required={paying}
            {...errorProps("account_id", errors.account_id)}
          />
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
              if (method?.default_account_id && !accountId) {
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

      <FormMessage ok={state.ok} message={state.message} />
      <Button type="submit" className="w-full" disabled={pending}>
        {pending
          ? "Đang lưu..."
          : defaults.id
            ? "Lưu thay đổi"
            : "Tạo khoản chi"}
      </Button>
    </form>
  );
}
