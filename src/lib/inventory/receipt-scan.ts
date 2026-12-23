import { itemAmount } from "@/lib/finance/items";
import type { ScanResult } from "@/lib/finance/scan";
import { formatVND } from "@/lib/format";
import {
  lineTotal,
  type DocumentDraft,
  type DraftLine,
} from "@/lib/inventory/document-draft";
import { quantityInput, unitsOf, type Units } from "@/lib/inventory/stock";
import type { Item, Supplier } from "@/lib/inventory/types";
import { searchText } from "@/lib/search";

/**
 * A photographed purchase receipt as a goods receipt (FR-I13). It is read as an
 * expense is (FR-F08); here its lines find their items. Only a name that is the
 * same, accents included, is taken by itself: "bơ" and "bò" are not. The rest is
 * proposed, and the manager chooses.
 */

const plain = (text: string) =>
  text.normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
const same = (a: string, b: string) => plain(a) === plain(b);

const words = (text: string) =>
  new Set(
    searchText(text)
      .split(/[^a-z0-9]+/)
      .filter(Boolean),
  );

/** Items whose name looks like the one on the paper, the closest first. */
export function similarItems(name: string, items: Item[], max = 3): Item[] {
  const wanted = words(name);
  return items
    .map((item) => {
      const own = words(item.name);
      const common = [...own].filter((word) => wanted.has(word)).length;
      return { item, score: (2 * common) / (own.size + wanted.size || 1) };
    })
    .filter(({ score }) => score >= 0.3)
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map(({ item }) => item);
}

/** The unit as the item spells it; one that it does not have stays as written. */
export const unitFor = (item: Units, written: string): string =>
  written.trim()
    ? (unitsOf(item).find((unit) => same(unit.name, written))?.name ??
      written.trim())
    : item.base_unit;

/**
 * Adds an amount that belongs to no item (delivery, tax, a discount) to the
 * lines, in proportion to their price: that is what the goods really cost.
 * Gives back the same list when that is not possible.
 */
export function spreadAmount(lines: DraftLine[], amount: number): DraftLine[] {
  const totals = lines.map((line) => lineTotal(line) ?? 0);
  const sum = totals.reduce((a, b) => a + b, 0);
  if (sum <= 0 || sum + amount < 0) return lines;
  const shares = totals.map((total) => Math.round((amount * total) / sum));
  // Rounding goes to the dearest line, so nothing is lost.
  shares[totals.indexOf(Math.max(...totals))] +=
    amount - shares.reduce((a, b) => a + b, 0);
  return lines.map((line, index) =>
    totals[index] > 0
      ? { ...line, unit_price: null, amount: totals[index] + shares[index] }
      : line,
  );
}

/** What the form starts with after a photo was read. */
export function draftFromScan(
  scan: ScanResult,
  { items, suppliers }: { items: Item[]; suppliers: Supplier[] },
  today: string,
): Partial<DocumentDraft> {
  const read = scan.items ?? [];
  const active = items.filter((item) => item.is_active);
  const notes: string[] = [];

  let lines = read
    .filter((row) => row.unit_price >= 0)
    .map((row, key): DraftLine => {
      const item = active.find((i) => same(i.name, row.name));
      return {
        key,
        item_id: item?.id ?? "",
        unit: item ? unitFor(item, row.unit) : row.unit,
        quantity: quantityInput(Math.round(row.quantity * 100) / 100),
        unit_price: null,
        // A price that was not read has to be typed: it is not a gift.
        amount: itemAmount(row) || null,
        lot_no: "",
        expiry_date: "",
        paper: { name: row.name, quantity: row.quantity, unit: row.unit },
      };
    });

  const discount = read
    .filter((row) => row.unit_price < 0)
    .reduce((sum, row) => sum + itemAmount(row), 0);
  if (discount < 0) {
    const reduced = spreadAmount(lines, discount);
    notes.push(
      reduced === lines
        ? `Hóa đơn có giảm giá ${formatVND(-discount)} chưa trừ được. Hãy sửa lại thành tiền.`
        : `Đã trừ giảm giá ${formatVND(-discount)} vào giá các mặt hàng.`,
    );
    lines = reduced;
  }
  if (read.length === 0) {
    notes.push("Không đọc được tên hàng. Hãy thêm mặt hàng bằng tay.");
  }

  const supplier = scan.supplier_name ?? "";
  return {
    doc_date: scan.date && scan.date <= today ? scan.date : today,
    supplier_id:
      suppliers.find((s) => s.is_active && same(s.name, supplier))?.id ?? "",
    note: scan.document_number ? `HĐ ${scan.document_number}` : "",
    ...(scan.payment_method_id
      ? {
          payment_method_id: scan.payment_method_id,
          account_id: scan.account_id ?? "",
        }
      : {}),
    lines,
    paper: { supplier, total: scan.amount ?? null, notes },
  };
}
