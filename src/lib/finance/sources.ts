import type { FinanceBook } from "@/lib/finance/books";

/**
 * The sources of income (FR-F24): a flat list of each book that managers extend, because the
 * resort lives on more than rooms and meals. A new source needs nothing else: the lists, the
 * report, Excel and the reading of receipts take whatever is on the list.
 */

/** Rules look these up by name: the wording of scanned bills, and the cost of food. */
export const ROOM_SOURCE = "Tiền phòng";
export const RESTAURANT_SOURCE = "Nhà hàng";
export const BAR_SOURCE = "Quầy bar";

const FIXED_NAMES = [ROOM_SOURCE, RESTAURANT_SOURCE, BAR_SOURCE];

/** True for a source whose name must stay. It can still be taken out of use. */
export const hasFixedName = (name: string) => FIXED_NAMES.includes(name);

/** What each area of the farm sells, offered until it is on its list (FR-F29). */
const FARM_SOURCES: Record<FinanceBook, string[]> = {
  resort: [],
  fish: ["Bán cá", "Bán tôm"],
  garden: ["Bán rau, trái cây"],
  field: ["Bán lúa"],
  poultry: ["Bán gà", "Bán vịt", "Bán trứng gà", "Bán trứng vịt"],
};

export const SOURCE_NAME_LENGTH = 60;

/** A name as it is kept: one form of every accent, single spaces. */
export const cleanName = (text: string): string =>
  text
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, SOURCE_NAME_LENGTH);

/** The same name whatever the capitals. Accents count: "Bán cá" is not "Bán cà". */
export const sameName = (a: string, b: string): boolean =>
  cleanName(a).toLocaleLowerCase("vi") === cleanName(b).toLocaleLowerCase("vi");

/**
 * The source that the money of a lot goes to, of those in the book of the ponds: the only one,
 * else "Bán cá", or the only one named after a kind of fish ("Bán cá tra"). Bran ("Bán cám")
 * is none.
 */
export function fishSource<T extends { name: string }>(
  sources: T[],
): T | undefined {
  if (sources.length === 1) return sources[0];
  const fish = sources.filter(({ name }) =>
    /^bán cá( |$)/.test(cleanName(name).toLocaleLowerCase("vi")),
  );
  return (
    fish.find(({ name }) => sameName(name, "Bán cá")) ??
    (fish.length === 1 ? fish[0] : undefined)
  );
}

/** Farm sources that are not among the names in use. */
export const suggestedSources = (
  book: FinanceBook,
  names: string[],
): string[] =>
  FARM_SOURCES[book].filter(
    (farm) => !names.some((name) => sameName(name, farm)),
  );

/** The place of a new source: after the others, before "Khác", which ends the list. */
export const orderOfNew = (
  sources: Array<{ name: string; sort_order: number }>,
): number =>
  Math.max(
    0,
    ...sources
      .filter(({ name }) => name !== "Khác")
      .map(({ sort_order }) => sort_order),
  );
