import { itemAmount } from "@/lib/finance/items";
import type { PaymentChoice, SentDocument } from "@/lib/inventory/forms";
import { factorOf, parseStockQuantity, round3 } from "@/lib/inventory/stock";
import type {
  Item,
  StockData,
  StockDocument,
  StockDocumentType,
} from "@/lib/inventory/types";

/**
 * A stock document while it is being filled in: nothing has to be valid yet.
 * It is plain data, so that an unsaved one survives a reload (NFR-10).
 */

export type DraftLine = {
  key: number;
  item_id: string;
  unit: string;
  quantity: string;
  unit_price: number | null;
  /** Set when the line total leads and the price follows from it (FR-E07). */
  amount: number | null;
  lot_no: string;
  expiry_date: string;
  /** As written on the photographed receipt (FR-I13). Without an item yet, item_id is "". */
  paper?: { name: string; quantity: number; unit: string };
};

/** The document that is being edited, with what it moved (FR-I11). */
export type ReplacedDocument = Pick<
  StockDocument,
  "id" | "number" | "type" | "warehouse_id" | "to_warehouse_id"
> & {
  expense_number: string | null;
  lines: Array<
    Pick<
      StockDocument["lines"][number],
      "item_id" | "base_quantity" | "lot_no" | "expiry_date"
    >
  >;
};

export type DocumentDraft = {
  id: string;
  replaces?: ReplacedDocument;
  /** What the photographed receipt says about the whole. */
  paper?: { supplier: string; total: number | null; notes: string[] };
  type: StockDocumentType;
  doc_date: string;
  warehouse_id: string;
  to_warehouse_id: string;
  supplier_id: string;
  department_id: string;
  reason: string;
  note: string;
  payment: PaymentChoice;
  /** null until chosen: the form then proposes one. */
  expense_category_id: string | null;
  expense_department_id: string;
  account_id: string;
  payment_method_id: string;
  /** In the order shown. Keys count up, so they are the order of entry. */
  lines: DraftLine[];
  /** What was counted, per item and lot (countKey). */
  counted: Record<string, string>;
  /** Items found in a count that the books do not have in this warehouse. */
  found: string[];
};

export const blankLine = (key: number, item: Item): DraftLine => ({
  key,
  item_id: item.id,
  unit: item.base_unit,
  quantity: "",
  unit_price: null,
  amount: null,
  lot_no: "",
  expiry_date: "",
});

/** Total of a receipt line in VND; null while the price is not known. */
export function lineTotal(line: DraftLine): number | null {
  if (line.amount !== null || line.unit_price === null) return line.amount;
  return itemAmount({
    quantity: parseStockQuantity(line.quantity, 2) ?? 0,
    unit_price: line.unit_price,
  });
}

/** Quantity of a line in the base unit; 0 while nothing valid is typed. */
export const baseQuantity = (line: DraftLine, item: Item): number =>
  round3((parseStockQuantity(line.quantity) ?? 0) * factorOf(item, line.unit));

export type CountRow = {
  key: string;
  item: Item;
  lot_no: string | null;
  expiry_date: string | null;
  booked: number;
  /** Average cost, to show what a difference is worth. */
  cost: number;
};

const countKey = (
  item_id: string,
  lot_no: string | null,
  expiry_date: string | null,
) => [item_id, expiry_date ?? "", lot_no ?? ""].join("|");

/**
 * What to count in a warehouse: one row per item, or per lot when it has any,
 * in the order of the shelves (category, then name).
 */
export function countRows(
  { items, balances, lots }: StockData,
  warehouse: string,
  found: string[] = [],
): CountRow[] {
  const balanceOf = new Map(
    balances
      .filter((b) => b.warehouse_id === warehouse)
      .map((b) => [b.item_id, b]),
  );
  const here = lots.filter((lot) => lot.warehouse_id === warehouse);
  return items
    .flatMap((item): CountRow[] => {
      const balance = balanceOf.get(item.id);
      const quantity = balance?.quantity ?? 0;
      if (quantity <= 0 && !found.includes(item.id)) return [];
      const cost = quantity > 0 ? balance!.value / quantity : 0;
      const own = here.filter((lot) => lot.item_id === item.id);
      const loose = round3(
        quantity - own.reduce((sum, lot) => sum + lot.quantity, 0),
      );
      const row = (
        lot_no: string | null,
        expiry_date: string | null,
        booked: number,
      ): CountRow => ({
        key: countKey(item.id, lot_no, expiry_date),
        item,
        lot_no,
        expiry_date,
        booked,
        cost,
      });
      return [
        ...own.map((lot) => row(lot.lot_no, lot.expiry_date, lot.quantity)),
        ...(loose > 0 || own.length === 0 ? [row(null, null, loose)] : []),
      ];
    })
    .sort(
      (a, b) =>
        a.item.category.localeCompare(b.item.category, "vi") ||
        a.item.name.localeCompare(b.item.name, "vi") ||
        (a.expiry_date ?? "9999").localeCompare(b.expiry_date ?? "9999"),
    );
}

const byEntry = (lines: DraftLine[]) =>
  [...lines].sort((a, b) => a.key - b.key);

/** The key of the next line. */
export const nextKey = (lines: DraftLine[]) =>
  Math.max(-1, ...lines.map((line) => line.key)) + 1;

/** What the server action takes. */
export function toSentDocument(
  draft: DocumentDraft,
  stock: StockData,
  expenseCategory: string,
): SentDocument {
  const nameOf = new Map(stock.items.map((item) => [item.id, item.name]));
  const { lines, counted, found, replaces, paper, ...rest } = draft;
  void paper;
  const fields = { ...rest, ...(replaces ? { replaces: replaces.id } : {}) };
  if (draft.type === "count") {
    return {
      ...fields,
      expense_category_id: undefined,
      lines: countRows(stock, draft.warehouse_id, found)
        .filter((row) => counted[row.key]?.trim())
        .map((row) => ({
          item_id: row.item.id,
          name: row.item.name,
          unit: row.item.base_unit,
          quantity: counted[row.key],
          lot_no: row.lot_no,
          expiry_date: row.expiry_date,
          booked: row.booked,
        })),
    };
  }
  return {
    ...fields,
    expense_category_id: expenseCategory,
    // In the order in which they were entered.
    lines: byEntry(lines).map((line) => ({
      item_id: line.item_id,
      name: nameOf.get(line.item_id) ?? line.paper?.name,
      unit: line.unit,
      quantity: line.quantity,
      amount: lineTotal(line),
      lot_no: line.lot_no,
      expiry_date: line.expiry_date,
    })),
  };
}

/** A new document with the contents of an old one, e.g. after cancelling it. */
export function copyOf(doc: StockDocument): Partial<DocumentDraft> {
  return {
    type: doc.type,
    doc_date: doc.doc_date,
    warehouse_id: doc.warehouse_id,
    to_warehouse_id: doc.to_warehouse_id ?? "",
    supplier_id: doc.supplier_id ?? "",
    department_id: doc.department_id ?? "",
    reason: doc.reason ?? "",
    note: doc.note ?? "",
    lines: doc.lines
      .map((line, key) => ({
        key,
        item_id: line.item_id,
        unit: line.unit,
        quantity: String(line.quantity).replace(".", ","),
        unit_price: null,
        amount: doc.type === "receipt" ? line.value : null,
        lot_no: line.lot_no ?? "",
        expiry_date: line.expiry_date ?? "",
      }))
      .reverse(),
  };
}

/** The same document, to be corrected (FR-I11). */
export function editOf(doc: StockDocument): Partial<DocumentDraft> {
  const { expense } = doc;
  const copy = copyOf(doc);
  return {
    ...copy,
    lines: byEntry(copy.lines!),
    replaces: {
      id: doc.id,
      number: doc.number,
      type: doc.type,
      warehouse_id: doc.warehouse_id,
      to_warehouse_id: doc.to_warehouse_id,
      expense_number: expense?.number ?? null,
      lines: doc.lines.map(
        ({ item_id, base_quantity, lot_no, expiry_date }) => ({
          item_id,
          base_quantity,
          lot_no,
          expiry_date,
        }),
      ),
    },
    ...(expense
      ? {
          payment: expense.status === "paid" ? "paid" : "draft",
          expense_category_id: expense.category_id,
          expense_department_id: expense.department_id,
          account_id: expense.account_id ?? "",
          payment_method_id: expense.payment_method_id ?? "",
        }
      : {}),
  };
}

/**
 * The stock as if a document had never been posted: what its new version has
 * to work with. Quantities only; lots only where the document names them.
 */
export function withoutDocument(
  stock: StockData,
  { type, warehouse_id, to_warehouse_id, lines }: ReplacedDocument,
): StockData {
  const balances = stock.balances.map((row) => ({ ...row }));
  const lots = stock.lots.map((row) => ({ ...row }));
  const add = (
    warehouse: string,
    line: ReplacedDocument["lines"][number],
    quantity: number,
  ) => {
    const { item_id, lot_no, expiry_date } = line;
    const here = (row: { item_id: string; warehouse_id: string }) =>
      row.item_id === item_id && row.warehouse_id === warehouse;
    const place = { item_id, warehouse_id: warehouse };
    const balance = balances.find(here);
    if (balance) balance.quantity = round3(balance.quantity + quantity);
    else balances.push({ ...place, quantity, value: 0 });
    if (!lot_no && !expiry_date) return;
    const lot = lots.find(
      (row) =>
        here(row) && row.lot_no === lot_no && row.expiry_date === expiry_date,
    );
    if (lot) lot.quantity = round3(lot.quantity + quantity);
    else lots.push({ ...place, lot_no, expiry_date, quantity });
  };
  for (const line of lines) {
    add(
      warehouse_id,
      line,
      type === "receipt" ? -line.base_quantity : line.base_quantity,
    );
    if (to_warehouse_id) add(to_warehouse_id, line, -line.base_quantity);
  }
  return { ...stock, balances, lots: lots.filter((lot) => lot.quantity > 0) };
}

// ---------------------------------------------------------------- Unsaved ones

type Stored = { savedAt: number; draft: DocumentDraft };

const KEY = "inventory-draft:";
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

/** Storage can be full, or switched off in a private window: work without. */
function tryStorage<T>(run: (storage: Storage) => T): T | null {
  try {
    return run(window.sessionStorage);
  } catch {
    return null;
  }
}

export const readStored = (type: StockDocumentType): Stored | null =>
  tryStorage((storage) => {
    const stored = JSON.parse(
      storage.getItem(KEY + type) ?? "null",
    ) as Stored | null;
    return stored?.draft?.type === type &&
      Date.now() - stored.savedAt < MAX_AGE_MS
      ? stored
      : null;
  });

export function writeStored(draft: DocumentDraft) {
  tryStorage((storage) =>
    storage.setItem(
      KEY + draft.type,
      JSON.stringify({ savedAt: Date.now(), draft } satisfies Stored),
    ),
  );
}

export function clearStored(type: StockDocumentType) {
  tryStorage((storage) => storage.removeItem(KEY + type));
}

/** For the sign-in page: the next person must not see the last one's drafts. */
export function clearInventoryDrafts() {
  for (const type of ["receipt", "issue", "transfer", "count"] as const) {
    clearStored(type);
  }
}

/** Something was entered that would be a pity to lose. */
export const hasContent = (draft: DocumentDraft) =>
  draft.lines.length > 0 || Object.values(draft.counted).some(Boolean);
