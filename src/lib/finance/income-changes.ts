import {
  amountOf,
  isUnsettled,
  itemsOf,
  type AmountDraft,
} from "@/lib/finance/amount-draft";
import type { IncomeField } from "@/lib/finance/forms";
import type { Option } from "@/lib/finance/types";
import { monthPeriod } from "@/lib/finance/period";

/** What the income form holds while it is filled in; ids are "" until chosen. */
export type IncomeValues = Record<
  Exclude<IncomeField, "amount" | "items">,
  string
> & { money: AmountDraft };

const FIELDS: IncomeField[] = [
  "income_date",
  "category_id",
  "amount",
  "items",
  "payment_method_id",
  "account_id",
  "description",
];

function plain({ money, ...values }: IncomeValues, name: IncomeField) {
  if (name === "amount") {
    // Items that do not add up to the saved amount yet are not meant to change it.
    return isUnsettled(money) ? money.expected : amountOf(money);
  }
  if (name === "items") return JSON.stringify(itemsOf(money));
  return values[name].trim();
}

/** The fields that saving would change; spaces around a text do not count. */
export const changedFields = (
  before: IncomeValues,
  now: IncomeValues,
): IncomeField[] =>
  FIELDS.filter((name) => plain(before, name) !== plain(now, name));

/**
 * The choices of a drop-down, with the one the record has now. A source, method
 * or fund that is no longer in use is missing from the catalogue: without this
 * the field would be empty and an edit would have to change it.
 */
export function withCurrent(
  options: Option[],
  id: string | undefined,
  name: string | undefined,
): Array<{ value: string; label: string }> {
  const list = options.map((o) => ({ value: o.id, label: o.name }));
  if (!id || !name || options.some((o) => o.id === id)) return list;
  return [...list, { value: id, label: `${name} (ngừng dùng)` }];
}

/** Says where an income went that left the month on screen with its new date. */
export function movedNote(before: string, now: string): string {
  const month = now.slice(0, 7);
  if (!before || before.slice(0, 7) === month) return "";
  return ` Khoản này đã chuyển sang ${monthPeriod(month).label.toLowerCase()}.`;
}
