import type { SentItem } from "@/lib/finance/amount-draft";
import { BOOK_ORDER, type FinanceBook } from "@/lib/finance/books";
import type { ScanKind } from "@/lib/finance/scan";
import { parseVND } from "@/lib/format";

/**
 * What was typed in a new income or expense and not saved yet (NFR-10). Phones
 * close a background tab to free memory, for example while the camera is open,
 * and a bad connection makes people reload. Kept in sessionStorage: only this
 * tab can read it, and it is gone when the tab is closed for good.
 */
export type Draft = { savedAt: number; fields: Record<string, string> };

/** Each form of each book keeps its own: an income of the ponds is offered nowhere else. */
export type DraftKey = ScanKind | `${FinanceBook}:${ScanKind}`;
export const draftKey = (book: FinanceBook, kind: ScanKind): DraftKey =>
  book === "resort" ? kind : `${book}:${kind}`;

const KEY = "finance-draft:";
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

/** Storage can be full, or switched off in a private window: work without. */
function tryStorage<T>(run: (storage: Storage) => T): T | null {
  try {
    return run(window.sessionStorage);
  } catch {
    return null;
  }
}

export function readDraft(key: DraftKey): Draft | null {
  return tryStorage((storage) => {
    const draft = JSON.parse(
      storage.getItem(KEY + key) ?? "null",
    ) as Draft | null;
    return draft?.fields && Date.now() - draft.savedAt < MAX_AGE_MS
      ? draft
      : null;
  });
}

/** What is in the form now. */
export function draftOf(form: HTMLFormElement): Draft {
  const fields: Record<string, string> = {};
  new FormData(form).forEach((value, name) => {
    if (typeof value === "string") fields[name] = value;
  });
  return { savedAt: Date.now(), fields };
}

export function writeDraft(key: DraftKey, form: HTMLFormElement) {
  const draft = draftOf(form);
  tryStorage((storage) => storage.setItem(KEY + key, JSON.stringify(draft)));
}

export function clearDraft(key: DraftKey) {
  tryStorage((storage) => storage.removeItem(KEY + key));
}

/** For the sign-in page: the next person must not see the last one's draft. */
export function clearAllDrafts() {
  for (const kind of ["income", "expense"] as const) {
    for (const book of BOOK_ORDER) clearDraft(draftKey(book, kind));
  }
}

type Row = Record<string, unknown>;

function readList(json: string | undefined): Row[] | undefined {
  if (json === undefined) return undefined;
  try {
    const list: unknown = JSON.parse(json);
    return Array.isArray(list) ? (list as Row[]) : undefined;
  } catch {
    return undefined;
  }
}

const numberOrNull = (value: unknown) =>
  typeof value === "number" ? value : null;

/** Half-typed items come back half-typed, not as a price of 0. */
const readItems = (list: Row[] | undefined): SentItem[] | undefined =>
  list?.map((item) => ({
    name: String(item.name ?? ""),
    quantity: numberOrNull(item.quantity),
    unit: String(item.unit ?? ""),
    unit_price: numberOrNull(item.unit_price),
  }));

/** Values every form has; the request id keeps a second save safe (ADR 0010). */
const shared = ({ fields }: Draft) => ({
  request_id: fields.request_id,
  amount: parseVND(fields.amount ?? "") || undefined,
  items: readItems(readList(fields.items)),
  description: fields.description,
  category_id: fields.category_id,
  payment_method_id: fields.payment_method_id,
  account_id: fields.account_id,
});

export function incomeFieldsFromDraft(draft: Draft) {
  return {
    ...shared(draft),
    income_date: draft.fields.income_date,
    parts: readList(draft.fields.parts)?.map((part) => ({
      category_id: String(part.category_id ?? ""),
      amount: numberOrNull(part.amount) ?? undefined,
      description: String(part.description ?? ""),
      items: Array.isArray(part.items)
        ? readItems(part.items as Row[])
        : undefined,
    })),
  };
}

export function expenseFieldsFromDraft(draft: Draft) {
  const { fields } = draft;
  return {
    ...shared(draft),
    expense_date: fields.expense_date,
    department_id: fields.department_id,
    supplier_name: fields.supplier_name,
    status: fields.status === "draft" ? ("draft" as const) : ("paid" as const),
  };
}
