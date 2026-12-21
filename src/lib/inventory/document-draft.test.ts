import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  blankLine,
  clearInventoryDrafts,
  copyOf,
  countRows,
  lineTotal,
  readStored,
  toSentDocument,
  writeStored,
  type DocumentDraft,
} from "@/lib/inventory/document-draft";
import {
  BEER,
  KITCHEN,
  MAIN,
  MILK,
  RECEIPT,
  STOCK,
  TODAY,
  TOWEL,
  uuid,
} from "@/test/inventory-fixtures";

const draft = (patch: Partial<DocumentDraft>): DocumentDraft => ({
  id: uuid(99),
  type: "receipt",
  doc_date: TODAY,
  warehouse_id: MAIN,
  to_warehouse_id: "",
  supplier_id: "",
  department_id: "",
  reason: "purchase",
  note: "",
  payment: "none",
  expense_category_id: null,
  expense_department_id: "",
  account_id: "",
  payment_method_id: "",
  lines: [],
  counted: {},
  found: [],
  ...patch,
});

beforeEach(() => sessionStorage.clear());

it("works out the total of a line, or keeps the one that was typed", () => {
  const line = { ...blankLine(0, BEER), quantity: "2,5" };
  expect(lineTotal(line)).toBeNull();
  expect(lineTotal({ ...line, unit_price: 100_001 })).toBe(250_003);
  expect(lineTotal({ ...line, amount: 99 })).toBe(99);
});

describe("countRows", () => {
  it("lists what the books have in the warehouse, one row per lot", () => {
    expect(
      countRows(STOCK, MAIN).map((r) => [r.item.name, r.lot_no, r.booked]),
    ).toEqual([
      ["Bia Huda", null, 30],
      ["Sữa tươi", "A1", 7],
      ["Sữa tươi", "B2", 5],
    ]);
    expect(countRows(STOCK, KITCHEN)).toHaveLength(1);
  });

  it("has a row for goods without a lot next to the lots", () => {
    const stock = {
      ...STOCK,
      lots: STOCK.lots.filter((lot) => lot.lot_no === "A1"),
    };
    expect(
      countRows(stock, MAIN)
        .filter((r) => r.item === MILK)
        .map((r) => [r.lot_no, r.booked]),
    ).toEqual([
      ["A1", 7],
      [null, 5],
    ]);
  });

  it("adds an item that was found though the books have none", () => {
    expect(countRows(STOCK, KITCHEN, [TOWEL.id])).toContainEqual(
      expect.objectContaining({ item: TOWEL, booked: 0, cost: 0 }),
    );
  });
});

describe("toSentDocument", () => {
  it("sends the lines in the order in which they were entered", () => {
    const sent = toSentDocument(
      draft({ lines: [blankLine(1, MILK), blankLine(0, BEER)] }),
      STOCK,
      uuid(51),
    );
    expect(sent.lines.map((line) => line.name)).toEqual([
      "Bia Huda",
      "Sữa tươi",
    ]);
    expect(sent.expense_category_id).toBe(uuid(51));
  });

  it("sends only the shelves that were counted, with what the books said", () => {
    const [beer] = countRows(STOCK, MAIN);
    const sent = toSentDocument(
      draft({ type: "count", counted: { [beer.key]: "28", other: "1" } }),
      STOCK,
      "",
    );
    expect(sent.lines).toEqual([
      expect.objectContaining({ item_id: BEER.id, quantity: "28", booked: 30 }),
    ]);
  });
});

it("copies a document with its amounts but not its number or expense", () => {
  const copy = copyOf(RECEIPT);
  expect(copy).not.toHaveProperty("id");
  expect(copy).not.toHaveProperty("payment");
  expect(copy.lines?.map((l) => [l.quantity, l.amount, l.expiry_date])).toEqual(
    [
      ["12", 360_000, "2026-12-31"],
      ["2,5", 600_000, ""],
    ],
  );
});

describe("unsaved documents", () => {
  it("are kept per type, for 12 hours, until someone signs in", () => {
    writeStored(draft({ note: "đang ghi" }));
    expect(readStored("receipt")?.draft.note).toBe("đang ghi");
    expect(readStored("issue")).toBeNull();

    const later = Date.now() + 13 * 60 * 60 * 1000;
    const clock = vi.spyOn(Date, "now").mockReturnValue(later);
    expect(readStored("receipt")).toBeNull();
    clock.mockRestore();

    clearInventoryDrafts();
    expect(readStored("receipt")).toBeNull();
  });

  it("are ignored when they cannot be read", () => {
    sessionStorage.setItem("inventory-draft:receipt", "{");
    expect(readStored("receipt")).toBeNull();
  });
});
