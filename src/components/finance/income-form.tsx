"use client";

import { RotateCcw, Split } from "lucide-react";
import { useState } from "react";

import { saveIncome, type FormState } from "@/app/(manager)/finance/actions";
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
import {
  IncomeParts,
  mergeMoney,
  splitInTwo,
  toDraftParts,
  type DraftPart,
  type PartDefaults,
} from "@/components/finance/income-parts";
import { AmountFields } from "@/components/finance/items-editor";
import { SaleStockPanel } from "@/components/finance/sale-stock";
import { SourceSelect } from "@/components/finance/source-select";
import { useSubmit } from "@/components/finance/use-submit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  amountOf,
  finishedItems,
  isUnsettled,
  startAmount,
  type SentItem,
} from "@/lib/finance/amount-draft";
import { isBoss } from "@/lib/finance/boss";
import { BOOKS } from "@/lib/finance/books";
import { onlyOne, type IncomeField } from "@/lib/finance/forms";
import {
  changedFields,
  movedNote,
  withCurrent,
  type IncomeValues,
} from "@/lib/finance/income-changes";
import {
  describeSale,
  itemsOfNote,
  saleExample,
  withKnownNames,
  type KnownItem,
} from "@/lib/finance/sales";
import type { FinanceCatalogs, IncomeRow } from "@/lib/finance/types";
import { formatDate, formatVND } from "@/lib/format";
import {
  withLinks,
  type SaleDocument,
  type SaleLink,
  type SaleStock,
} from "@/lib/inventory/sales";
import { newRequestId } from "@/lib/request-id";
import { cn } from "@/lib/utils";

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
  /** What was sold (FR-F25); items of a draft may be half-typed. */
  items?: SentItem[];
  /** One receipt with several income sources (FR-F09). */
  parts?: PartDefaults[];
  /** Set by a draft, which may have been sent once already (ADR 0010). */
  request_id?: string;
};

const LABELS: Record<IncomeField, string> = {
  income_date: "Ngày thu",
  amount: "Số tiền",
  items: "Các món",
  category_id: "Nguồn thu",
  payment_method_id: "Phương thức",
  account_id: "Vào quỹ",
  description: "Diễn giải",
};

/**
 * Create or edit an income (FR-F03, FR-F06): a list of what was sold, each with its
 * price, that adds up to the amount (FR-F25), or only a total.
 * A new income can be split into several sources, saved together (FR-F09), and a source
 * that is missing is added from the drop-down (FR-F24).
 * An edit shows what it changes, with the saved value next to each field.
 */
export function IncomeForm({
  catalogs,
  known = [],
  stock,
  saleDocument,
  defaults,
  onDone,
}: {
  catalogs: FinanceCatalogs;
  /** Dishes and what was sold before, offered with their price. */
  known?: KnownItem[];
  /** What sold goods are taken from (FR-I15); null while there is no stock to read. */
  stock?: SaleStock | null;
  /** What the income that is edited has taken already. */
  saleDocument?: SaleDocument;
  defaults: IncomeDefaults;
  onDone: (state: FormState) => void;
}) {
  const editing = Boolean(defaults.id);
  const book = useBook();
  /** An income goes into a fund, never to what the boss pays back (FR-F30). */
  const funds = catalogs.accounts.filter((account) => !isBoss(account));
  /** Without funds there is one place for the money, and nothing to ask (FR-F29). */
  const place = BOOKS[book].funds ? undefined : onlyOne(funds);
  const [requestId] = useState(() => defaults.request_id || newRequestId());
  /** A photo may have been read with an accent missing; a saved name stays. */
  const named = <T extends Pick<IncomeDefaults, "items">>(from: T): T =>
    from.items && !editing
      ? { ...from, items: withKnownNames(from.items, known) }
      : from;
  const [saved] = useState<IncomeValues>(() => ({
    income_date: defaults.income_date ?? "",
    money: startAmount(named(defaults)),
    category_id: defaults.category_id ?? "",
    payment_method_id: defaults.payment_method_id ?? "",
    account_id: defaults.account_id ?? "",
    description: defaults.description ?? "",
  }));
  // Amount, source and description are kept while the income is split and back.
  const [values, setValues] = useState(saved);
  const [parts, setParts] = useState<DraftPart[] | null>(() =>
    defaults.parts ? toDraftParts(defaults.parts.map(named)) : null,
  );
  /** What a line of the bill is in the stock, as answered in this form. */
  const [choices, setChoices] = useState<SaleLink[]>([]);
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
  const nameOf = (id: string) =>
    catalogs.incomeCategories.find((source) => source.id === id)?.name ??
    (id === defaults.category_id ? defaults.category : undefined) ??
    "";

  const { money } = values;
  const amount = amountOf(money);
  /** What the income is called when nobody describes it: its list tells the rest. */
  const usual = money.itemized
    ? describeSale(nameOf(values.category_id), finishedItems(money.items))
    : "";
  const total = parts
    ? parts.reduce((sum, part) => sum + (amountOf(part.money) ?? 0), 0)
    : amount;
  const sold = parts
    ? parts.flatMap(({ money: part }) =>
        part.itemized ? finishedItems(part.items) : [],
      )
    : money.itemized
      ? finishedItems(money.items)
      : [];
  const answered = editing && choices.length > 0;

  function merge() {
    if (!parts) return;
    change({
      money: mergeMoney(parts, nameOf),
      category_id: values.category_id || parts[0]?.category_id || "",
      description: values.description || parts[0]?.description || "",
    });
    setParts(null);
  }

  return (
    <form
      onSubmit={onSubmit}
      // Read by RecordEditor before it closes.
      data-changed={changed.length > 0 || answered || undefined}
      className="space-y-4 px-4"
    >
      <input type="hidden" name="id" value={defaults.id ?? ""} />
      <input type="hidden" name="request_id" value={requestId} />
      <input type="hidden" name="book" value={book} />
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
        )}
      </div>

      {parts ? (
        <IncomeParts
          parts={parts}
          setParts={setParts}
          expected={money.expected ?? amount ?? undefined}
          catalogs={catalogs}
          known={known}
          nameOf={nameOf}
          error={errors.parts}
          onMerge={merge}
        />
      ) : (
        <AmountFields
          money={money}
          setMoney={(next) =>
            setValues((now) => ({ ...now, money: next(now.money) }))
          }
          example={saleExample(nameOf(values.category_id))}
          known={known}
          named={() => itemsOfNote(values.description, known)}
          was={was("amount", formatVND(amountOf(saved.money) ?? 0))}
          errors={errors}
        >
          {editing || onlyOne(catalogs.incomeCategories) ? null : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setParts(splitInTwo(values))}
            >
              <Split aria-hidden />
              Tách nhiều nguồn thu
            </Button>
          )}
        </AmountFields>
      )}

      <div className={cn("grid gap-4", !place && "sm:grid-cols-2")}>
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
        {place ? (
          <input type="hidden" name="account_id" value={place} />
        ) : (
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
                funds,
                defaults.account_id,
                defaults.account,
              )}
              required
              {...errorProps("account_id", errors.account_id)}
            />
          </Field>
        )}
      </div>

      {parts ? null : (
        <Field
          id="description"
          label={
            usual
              ? `${LABELS.description} (không bắt buộc)`
              : LABELS.description
          }
          error={errors.description}
          was={was("description", saved.description)}
        >
          <Input
            id="description"
            name="description"
            value={values.description}
            onChange={(event) => change({ description: event.target.value })}
            placeholder={usual || BOOKS[book].examples.income}
            required={!usual}
            {...errorProps("description", errors.description)}
          />
          <input type="hidden" name="default_description" value={usual} />
        </Field>
      )}

      {stock ? (
        <SaleStockPanel
          sold={sold}
          stock={stock}
          document={saleDocument}
          date={values.income_date}
          choices={choices}
          onChoose={(link) => setChoices((now) => withLinks(now, [link]))}
        />
      ) : null}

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
              {changed.length > 0 || answered
                ? `Đã đổi: ${[
                    ...changed.map((name) => LABELS[name]),
                    ...(answered ? ["Món trừ kho"] : []),
                  ].join(", ")}`
                : "Chưa có thay đổi"}
            </p>
            {changed.length > 0 || answered ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={pending}
                onClick={() => {
                  setValues(saved);
                  setChoices([]);
                }}
              >
                <RotateCcw aria-hidden />
                Hoàn tác
              </Button>
            ) : null}
          </div>
        ) : null}
        <SaveButton
          pending={pending}
          disabled={
            (editing && changed.length === 0 && !answered) ||
            (!parts && isUnsettled(money))
          }
          amount={total}
        >
          {editing
            ? "Lưu thay đổi"
            : parts
              ? `Ghi ${parts.length} khoản thu`
              : "Ghi khoản thu"}
        </SaveButton>
      </FormFooter>
    </form>
  );
}
