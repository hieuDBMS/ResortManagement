import { cleanUrl, type SentRequest } from "@/lib/purchasing/forms";
import type { PastedLine } from "@/lib/purchasing/paste";
import type { ProductInfo } from "@/lib/purchasing/product-page";
import { titleFor, type PurchaseRequest } from "@/lib/purchasing/types";
import { newRequestId } from "@/lib/request-id";

/** A purchase request while it is filled in; nothing has to be valid yet. */

export type DraftItem = {
  key: number;
  name: string;
  /** As typed: "1,5". */
  quantity: string;
  unit: string;
  unit_price: number | null;
  url: string;
  image_url: string | null;
  note: string;
};

export type RequestDraft = {
  /** Id of a new record, so that saving twice cannot add it twice (ADR 0010). */
  request_id: string;
  id: string | null;
  version: number | null;
  title: string;
  reason: string;
  department_id: string;
  needed_by: string;
  items: DraftItem[];
};

export const newDraft = (): RequestDraft => ({
  request_id: newRequestId(),
  id: null,
  version: null,
  title: "",
  reason: "",
  department_id: "",
  needed_by: "",
  items: [],
});

const quantityInput = (value: number) => String(value).replace(".", ",");

export const draftFrom = (request: PurchaseRequest): RequestDraft => ({
  request_id: newRequestId(),
  id: request.id,
  version: request.version,
  title: request.title,
  reason: request.reason ?? "",
  department_id: request.department_id ?? "",
  needed_by: request.needed_by ?? "",
  items: request.items.map((item, key) => ({
    ...item,
    key,
    quantity: quantityInput(item.quantity),
    url: item.url ?? "",
  })),
});

export const isFilled = (item: DraftItem) =>
  Boolean(item.name.trim() || item.url.trim());

const nextKey = (items: DraftItem[]) =>
  Math.max(-1, ...items.map((item) => item.key)) + 1;

export const addBlank = (items: DraftItem[]): DraftItem[] => [
  ...items,
  {
    key: nextKey(items),
    name: "",
    quantity: "1",
    unit: "",
    unit_price: null,
    url: "",
    image_url: null,
    note: "",
  },
];

/** Adds pasted lines at the end; rows left empty make room for them. */
export function addLines(items: DraftItem[], lines: PastedLine[]): DraftItem[] {
  const first = nextKey(items);
  return [
    ...items.filter(isFilled),
    ...lines.map((line, i) => ({
      ...line,
      key: first + i,
      quantity: quantityInput(line.quantity),
      url: line.url ?? "",
      image_url: null,
    })),
  ];
}

/** What a product page says goes only where nobody typed anything. */
export const withInfo = (item: DraftItem, info: ProductInfo): DraftItem => ({
  ...item,
  name: item.name.trim() ? item.name : (info.name ?? ""),
  unit_price: item.unit_price ?? info.unit_price,
  image_url: info.image_url,
});

export const suggestedTitle = (draft: RequestDraft) =>
  titleFor(draft.items.map((item) => item.name));

export const toSent = (draft: RequestDraft): SentRequest => ({
  id: draft.id,
  version: draft.version,
  title: draft.title,
  reason: draft.reason,
  department_id: draft.department_id,
  needed_by: draft.needed_by,
  items: draft.items.map(({ name, quantity, unit, unit_price, ...item }) => ({
    name,
    quantity,
    unit,
    unit_price,
    url: item.url,
    // The picture belongs to the page.
    image_url: cleanUrl(item.url) ? item.image_url : null,
    note: item.note,
  })),
});

// ------------------------------------------------------- Kept until it is sent

/** Like the drafts of incomes and expenses (NFR-10): for this tab only. */
const KEY = "purchase-draft";
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

/** Storage can be full, or switched off in a private window: work without. */
function tryStorage<T>(run: (storage: Storage) => T): T | null {
  try {
    return run(window.sessionStorage);
  } catch {
    return null;
  }
}

export const readStoredDraft = (): RequestDraft | null =>
  tryStorage((storage) => {
    const stored = JSON.parse(storage.getItem(KEY) ?? "null") as {
      savedAt: number;
      draft: RequestDraft;
    } | null;
    return stored &&
      Array.isArray(stored.draft?.items) &&
      Date.now() - stored.savedAt < MAX_AGE_MS
      ? stored.draft
      : null;
  });

export const storeDraft = (draft: RequestDraft) =>
  tryStorage((storage) =>
    storage.setItem(KEY, JSON.stringify({ savedAt: Date.now(), draft })),
  );

/** Also for the sign-in page: the next person must not see it. */
export const clearPurchaseDraft = () =>
  tryStorage((storage) => storage.removeItem(KEY));
