import { BOOKS, type FinanceBook } from "@/lib/finance/books";
import { cleanName, ROOM_SOURCE, sameName } from "@/lib/finance/sources";
import type { FinanceEntry } from "@/lib/finance/types";
import { formatVND } from "@/lib/format";

/**
 * Profit or loss (FR-D15): incomes less paid expenses, for the resort and for each department.
 * Everything that is written down counts, whoever pays it in the end (FR-F30). It is said in
 * words, "Lãi" or "Lỗ", with an amount above zero: a minus sign is easily missed.
 */

/** For a column or a row where both can stand. */
export const RESULT = "Lãi / lỗ";

export const resultName = (net: number): string =>
  net > 0 ? "Lãi" : net < 0 ? "Lỗ" : RESULT;

/** "Lãi 1.250.000 ₫", "Lỗ 300.000 ₫", or "0 ₫". */
export const resultText = (
  net: number,
  format: (amount: number) => string = formatVND,
): string =>
  net === 0 ? format(0) : `${resultName(net)} ${format(Math.abs(net))}`;

/** Pay is worked out from the attendance and no expense by itself (FR-H11). */
export const WAGE_CATEGORY = "Lương & bảo hiểm";

export const hasWages = (
  entries: Pick<FinanceEntry, "kind" | "category">[],
): boolean =>
  entries.some(
    ({ kind, category }) => kind === "expense" && category === WAGE_CATEGORY,
  );

/** What stands for no department, as in the other lists. */
export const NO_DEPARTMENT = "Khác";

/** They serve the whole resort and sell nothing: what they spend is no loss of theirs. */
const SHARED = ["Lễ tân", "Kỹ thuật", "Hành chính", "Kinh doanh"];

/** Sources that have the name of their department. */
const SAME_NAME = ["Nhà hàng", "Quầy bar", "Spa"];

/**
 * What the garden, the fields, the ponds and the animals sell: a source called "Bán …" goes to the first
 * department with one of its words. "Bán trứng vịt" is of the ducks, not of the chickens.
 */
const SELLERS: Array<[department: string, words: string]> = [
  ["Nuôi vịt", "vịt"],
  ["Nuôi gà", "gà"],
  ["Ao tôm", "cá tôm cua ốc ếch lươn"],
  ["Ruộng", "lúa gạo"],
  ["Vườn", "rau củ quả trái cây hoa dừa chuối xoài mít bưởi ổi chanh nấm"],
];

/**
 * The department that an income belongs to. An income has no department of its own, only a
 * source; a source that names none ("Khác", "Tour & hoạt động") belongs to nobody.
 */
export function departmentOf(source: string): string {
  if (sameName(source, ROOM_SOURCE)) return "Buồng phòng";
  const same = SAME_NAME.find((name) => sameName(name, source));
  if (same) return same;
  const [first, ...words] = cleanName(source)
    .toLocaleLowerCase("vi")
    .split(" ");
  if (first !== "bán") return NO_DEPARTMENT;
  return (
    SELLERS.find(([, sold]) =>
      sold.split(" ").some((word) => words.includes(word)),
    )?.[0] ?? NO_DEPARTMENT
  );
}

export type Result = {
  name: string;
  income: number;
  expense: number;
  net: number;
  /** Spent for the whole resort: "Chi chung", neither profit nor loss. */
  shared: boolean;
};

/** One entry of a department: an income through its source. */
export const departmentOfEntry = ({
  kind,
  category,
  department,
}: Pick<FinanceEntry, "kind" | "category" | "department">): string =>
  kind === "income" ? departmentOf(category) : (department ?? NO_DEPARTMENT);

/** What a department comes to: incomes less expenses, or spent for the whole resort. */
export const resultOf = (
  name: string,
  { income, expense }: { income: number; expense: number },
): Result => ({
  name,
  income,
  expense,
  net: income - expense,
  shared: income === 0 && SHARED.some((other) => sameName(other, name)),
});

/** From the largest profit to the largest loss. */
export const bestFirst = (a: Result, b: Result): number =>
  b.net - a.net || a.name.localeCompare(b.name, "vi");

/** The best first. Together they are the result of the book; none where it has one only. */
export function resultsByDepartment({
  book,
  entries,
}: {
  book: FinanceBook;
  entries: Pick<FinanceEntry, "kind" | "category" | "department" | "amount">[];
}): Result[] {
  if (!BOOKS[book].departments) return [];
  const sums = new Map<string, { income: number; expense: number }>();
  for (const entry of entries) {
    const name = departmentOfEntry(entry);
    const sum = sums.get(name) ?? { income: 0, expense: 0 };
    sum[entry.kind] += entry.amount;
    sums.set(name, sum);
  }
  return [...sums].map(([name, sum]) => resultOf(name, sum)).sort(bestFirst);
}
