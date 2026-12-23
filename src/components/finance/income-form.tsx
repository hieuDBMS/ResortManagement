"use client";

import { RotateCcw, Split } from "lucide-react";
import { useState } from "react";

import { saveIncome, type FormState } from "@/app/(manager)/finance/actions";
import {
  errorProps,
  Field,
  FormFooter,
  FormMessage,
  MoneyInput,
  NativeSelect,
  SlowNote,
} from "@/components/finance/fields";
import {
  IncomeParts,
  toDraftParts,
  type DraftPart,
} from "@/components/finance/income-parts";
import { SourceSelect } from "@/components/finance/source-select";
import { useSubmit } from "@/components/finance/use-submit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { IncomeField } from "@/lib/finance/forms";
import {
  changedFields,
  movedNote,
  withCurrent,
  type IncomeValues,
} from "@/lib/finance/income-changes";
import type { ScanPart } from "@/lib/finance/scan";
import { formatDate, formatVND } from "@/lib/format";
import { newRequestId } from "@/lib/request-id";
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
    | "description"
    // Only for an edit: what is saved now.
    | "number"
    | "updated_at"
    | "category"
    | "payment_method"
    | "account"
  >
> & {
  /** One receipt with several income sources (FR-F09). */
  parts?: ScanPart[];
  /** Set by a draft, which may have been sent once already (ADR 0010). */
  request_id?: string;
};

const LABELS: Record<IncomeField, string> = {
  income_date: "Ngày thu",
  amount: "Số tiền",
  category_id: "Nguồn thu",
  payment_method_id: "Phương thức",
  account_id: "Vào quỹ",
  description: "Diễn giải",
};

/**
 * Create or edit an income (FR-F03, FR-F06).
 * A new income can be split into several sources, saved together (FR-F09), and a source
 * that is missing is added from the drop-down (FR-F24).
 * An edit shows what it changes, with the saved value next to each field.
 */
export function IncomeForm({
  catalogs,
  defaults,
  onDone,
}: {
  catalogs: FinanceCatalogs;
  defaults: IncomeDefaults;
  onDone: (state: FormState) => void;
}) {
  const editing = Boolean(defaults.id);
  const [requestId] = useState(() => defaults.request_id || newRequestId());
  const [saved] = useState<IncomeValues>(() => ({
    income_date: defaults.income_date ?? "",
    amount: defaults.amount ?? null,
    category_id: defaults.category_id ?? "",
    payment_method_id: defaults.payment_method_id ?? "",
    account_id: defaults.account_id ?? "",
    description: defaults.description ?? "",
  }));
  // Amount, source and description are kept while the income is split and back.
  const [values, setValues] = useState(saved);
  const [parts, setParts] = useState<DraftPart[] | null>(() =>
    defaults.parts ? toDraftParts(defaults.parts) : null,
  );
  const { state, pending, onSubmit, errors } = useSubmit(saveIncome, (result) =>
    onDone(
      editing
        ? {
            ...result,
            message:
              `Đã lưu thay đổi của ${defaults.number ?? "khoản thu"}.` +
              movedNote(saved.income_date, values.income_date),
          }
        : result,
    ),
  );

  const change = (next: Partial<IncomeValues>) =>
    setValues((current) => ({ ...current, ...next }));
  const changed = editing ? changedFields(saved, values) : [];
  const was = (name: IncomeField, text: string | undefined) =>
    changed.includes(name) ? text || "chưa có" : undefined;

  function split() {
    const { category_id, description } = values;
    setParts(
      toDraftParts([
        { category_id, description, amount: values.amount ?? 0 },
        { amount: 0, description },
      ]),
    );
  }

  function merge() {
    if (!parts) return;
    change({
      amount: parts.reduce((sum, part) => sum + (part.amount ?? 0), 0),
      category_id: values.category_id || parts[0]?.category_id || "",
      description: values.description || parts[0]?.description || "",
    });
    setParts(null);
  }

  return (
    <form
      onSubmit={onSubmit}
      // Read by RecordEditor before it closes.
      data-changed={changed.length > 0 || undefined}
      className="space-y-4 px-4"
    >
      <input type="hidden" name="id" value={defaults.id ?? ""} />
      <input type="hidden" name="request_id" value={requestId} />
      <input
        type="hidden"
        name="updated_at"
        value={defaults.updated_at ?? ""}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id="income_date"
          label={LABELS.income_date}
          error={errors.income_date}
          was={was(
            "income_date",
            saved.income_date && formatDate(saved.income_date),
          )}
        >
          <Input
            id="income_date"
            name="income_date"
            type="date"
            value={values.income_date}
            onChange={(event) => change({ income_date: event.target.value })}
            required
            {...errorProps("income_date", errors.income_date)}
          />
        </Field>
        {parts ? null : (
          <Field
            id="amount"
            label={LABELS.amount}
            error={errors.amount}
            was={was("amount", formatVND(saved.amount ?? 0))}
          >
            <MoneyInput
              id="amount"
              name="amount"
              value={values.amount}
              onValueChange={(amount) => change({ amount })}
              required
              {...errorProps("amount", errors.amount)}
            />
          </Field>
        )}
      </div>

      {parts ? (
        <IncomeParts
          parts={parts}
          setParts={setParts}
          expected={values.amount ?? undefined}
          catalogs={catalogs}
          error={errors.parts}
          onMerge={merge}
        />
      ) : (
        <>
          <Field
            id="category_id"
            label={LABELS.category_id}
            error={errors.category_id}
            was={was("category_id", defaults.category)}
          >
            <SourceSelect
              id="category_id"
              name="category_id"
              value={values.category_id}
              onValueChange={(category_id) => change({ category_id })}
              placeholder="Chọn nguồn thu"
              options={withCurrent(
                catalogs.incomeCategories,
                defaults.category_id,
                defaults.category,
              )}
              required
              {...errorProps("category_id", errors.category_id)}
            />
          </Field>
          {editing ? null : (
            <Button type="button" variant="outline" size="sm" onClick={split}>
              <Split aria-hidden />
              Tách nhiều nguồn thu
            </Button>
          )}
        </>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id="payment_method_id"
          label={LABELS.payment_method_id}
          error={errors.payment_method_id}
          was={was("payment_method_id", defaults.payment_method)}
        >
          <NativeSelect
            id="payment_method_id"
            name="payment_method_id"
            value={values.payment_method_id}
            onChange={(event) => {
              const id = event.target.value;
              // The money lands in the method's usual account unless changed.
              const usual = catalogs.paymentMethods.find((m) => m.id === id);
              change({
                payment_method_id: id,
                ...(usual?.default_account_id
                  ? { account_id: usual.default_account_id }
                  : {}),
              });
            }}
            placeholder="Chọn phương thức"
            options={withCurrent(
              catalogs.paymentMethods,
              defaults.payment_method_id,
              defaults.payment_method,
            )}
            required
            {...errorProps("payment_method_id", errors.payment_method_id)}
          />
        </Field>
        <Field
          id="account_id"
          label={LABELS.account_id}
          error={errors.account_id}
          was={was("account_id", defaults.account)}
        >
          <NativeSelect
            id="account_id"
            name="account_id"
            value={values.account_id}
            onChange={(event) => change({ account_id: event.target.value })}
            placeholder="Chọn quỹ"
            options={withCurrent(
              catalogs.accounts,
              defaults.account_id,
              defaults.account,
            )}
            required
            {...errorProps("account_id", errors.account_id)}
          />
        </Field>
      </div>

      {parts ? null : (
        <Field
          id="description"
          label={LABELS.description}
          error={errors.description}
          was={was("description", saved.description)}
        >
          <Input
            id="description"
            name="description"
            value={values.description}
            onChange={(event) => change({ description: event.target.value })}
            placeholder="Ví dụ: Doanh thu nhà hàng ca sáng"
            required
            {...errorProps("description", errors.description)}
          />
        </Field>
      )}

      <FormFooter>
        <FormMessage ok={state.ok} message={state.message} />
        <SlowNote pending={pending} />
        {editing ? (
          // Always as high as the button in it, so nothing moves while typing.
          <div className="flex min-h-8 items-center gap-2 pointer-coarse:min-h-10">
            <p
              role="status"
              className="min-w-0 flex-1 truncate text-sm text-muted-foreground"
            >
              {changed.length > 0
                ? `Đã đổi: ${changed.map((name) => LABELS[name]).join(", ")}`
                : "Chưa có thay đổi"}
            </p>
            {changed.length > 0 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={pending}
                onClick={() => setValues(saved)}
              >
                <RotateCcw aria-hidden />
                Hoàn tác
              </Button>
            ) : null}
          </div>
        ) : null}
        <Button
          type="submit"
          className="w-full"
          disabled={pending || (editing && changed.length === 0)}
        >
          {pending
            ? "Đang lưu..."
            : editing
              ? "Lưu thay đổi"
              : parts
                ? `Ghi ${parts.length} khoản thu`
                : "Ghi khoản thu"}
        </Button>
      </FormFooter>
    </form>
  );
}
