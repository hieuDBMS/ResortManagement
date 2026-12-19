"use client";

import { Split } from "lucide-react";
import { useState, type MouseEvent } from "react";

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
import { useSubmit } from "@/components/finance/use-submit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ScanPart } from "@/lib/finance/scan";
import { parseVND } from "@/lib/format";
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
  >
> & {
  /** One receipt with several income sources (FR-F09). */
  parts?: ScanPart[];
  /** Set by a draft, which may have been sent once already (ADR 0010). */
  request_id?: string;
};

/**
 * Create or edit an income (FR-F03, FR-F06).
 * A new income can be split into several sources, saved together (FR-F09).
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
  const { state, pending, onSubmit, errors } = useSubmit(saveIncome, onDone);
  const [requestId] = useState(() => defaults.request_id || newRequestId());
  const [methodId, setMethodId] = useState(defaults.payment_method_id ?? "");
  const [accountId, setAccountId] = useState(defaults.account_id ?? "");
  // The fields of an unsplit income, kept while it is split and back.
  const [single, setSingle] = useState({
    amount: defaults.amount,
    category_id: defaults.category_id,
    description: defaults.description,
  });
  const [parts, setParts] = useState<DraftPart[] | null>(() =>
    defaults.parts ? toDraftParts(defaults.parts) : null,
  );

  function split(event: MouseEvent<HTMLButtonElement>) {
    const form = event.currentTarget.form;
    if (!form) return;
    const typed = new FormData(form);
    const value = (name: string) => String(typed.get(name) ?? "");
    const current = {
      amount: parseVND(value("amount")) ?? undefined,
      category_id: value("category_id"),
      description: value("description"),
    };
    setSingle(current);
    setParts(
      toDraftParts([
        { ...current, amount: current.amount ?? 0 },
        { amount: 0, description: current.description },
      ]),
    );
  }

  function merge() {
    if (!parts) return;
    setSingle({
      amount: parts.reduce((sum, part) => sum + (part.amount ?? 0), 0),
      category_id: single.category_id || parts[0]?.category_id,
      description: single.description || parts[0]?.description,
    });
    setParts(null);
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 px-4">
      <input type="hidden" name="id" value={defaults.id ?? ""} />
      <input type="hidden" name="request_id" value={requestId} />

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
        {parts ? null : (
          <Field id="amount" label="Số tiền" error={errors.amount}>
            <MoneyInput
              id="amount"
              name="amount"
              defaultValue={single.amount}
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
          expected={single.amount}
          catalogs={catalogs}
          error={errors.parts}
          onMerge={merge}
        />
      ) : (
        <>
          <Field id="category_id" label="Nguồn thu" error={errors.category_id}>
            <NativeSelect
              id="category_id"
              name="category_id"
              defaultValue={single.category_id ?? ""}
              placeholder="Chọn nguồn thu"
              options={catalogs.incomeCategories.map((c) => ({
                value: c.id,
                label: c.name,
              }))}
              required
              {...errorProps("category_id", errors.category_id)}
            />
          </Field>
          {defaults.id ? null : (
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

      {parts ? null : (
        <Field id="description" label="Diễn giải" error={errors.description}>
          <Input
            id="description"
            name="description"
            defaultValue={single.description}
            placeholder="Ví dụ: Doanh thu nhà hàng ca sáng"
            required
            {...errorProps("description", errors.description)}
          />
        </Field>
      )}

      <FormFooter>
        <FormMessage ok={state.ok} message={state.message} />
        <SlowNote pending={pending} />
        <Button type="submit" className="w-full" disabled={pending}>
          {pending
            ? "Đang lưu..."
            : defaults.id
              ? "Lưu thay đổi"
              : parts
                ? `Ghi ${parts.length} khoản thu`
                : "Ghi khoản thu"}
        </Button>
      </FormFooter>
    </form>
  );
}
