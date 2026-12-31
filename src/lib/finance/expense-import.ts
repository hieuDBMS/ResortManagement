import {
  itemAmount,
  itemKey,
  MAX_ITEMS,
  parseQuantity,
  priceFromAmount,
  type LineItem,
} from "@/lib/finance/items";
import type { FinanceBook } from "@/lib/finance/books";
import { cleanName, sameName } from "@/lib/finance/sources";
import type {
  AccountOption,
  Department,
  ExpenseRow,
  Option,
} from "@/lib/finance/types";
import { searchText } from "@/lib/search";

/**
 * Expenses from an Excel file kept by hand (FR-E08), such as the book of the garden, the
 * shrimp ponds, the chickens and the ducks: a sheet for each department with a day, what
 * was bought and the amount on every row. Every day of a sheet becomes one expense that
 * lists its items (FR-E06), in the money book of its area (FR-F29). Nothing is guessed in
 * silence: rows that cannot be read, days with a question mark and lines that are in the
 * books already are all shown first.
 */

export const MAX_IMPORT_LINES = 1000;
/** Expenses saved together: their ids travel in one address (`insertOnce`). */
export const MAX_IMPORT_EXPENSES = 100;

/** The kind of a day in the book of a pond, a garden or animals: it lists a bit of everything. */
export const DAILY_CATEGORY = "Chi hằng ngày";

const AREA_WORDS: Array<[FinanceBook, RegExp]> = [
  ["poultry", /(^| )(gà|vịt|heo|bò|dê|chăn nuôi)( |$)/],
  ["fish", /(^| )(ao|tôm|cá)( |$)/],
  ["field", /(^| )(ruộng|lúa)( |$)/],
  ["garden", /(^| )(vườn|rau|trồng trọt)( |$)/],
];
/** The area that a department which is not on the list yet belongs to, by its name. */
export const areaOf = (department: string): FinanceBook => {
  const name = cleanName(department).toLocaleLowerCase("vi");
  return AREA_WORDS.find(([, words]) => words.test(name))?.[0] ?? "resort";
};

/** What the parts of a file choose from: one file can hold the costs of several areas. */
export type ImportPlaces = {
  departments: Department[];
  categories: Array<Option & { book: FinanceBook }>;
  /** The funds of the resort: no other area has any (FR-F30). */
  funds: AccountOption[];
  /** The fund that cash usually comes from. */
  cash: string | null;
};

export type BookLine = {
  /** Row number in Excel. */
  row: number;
  date: string;
  /** The day has a question mark in the file. */
  unsure: boolean;
  /** As it stands in the file. */
  text: string;
  /** The number of the file: thousands or dong. */
  amount: number;
};

export type BookSheet = {
  sheet: string;
  lines: BookLine[];
  /** Rows that are left out, and why. */
  problems: Array<{ row: number; text: string; problem: string }>;
  /** The total written under the rows, to check against. */
  written: number | null;
};

export type ExpenseBook = {
  sheets: BookSheet[];
  /** The amounts look like thousands: "100" for 100.000 ₫. */
  thousands: boolean;
};

const textOf = (value: unknown) =>
  value === null || value === undefined || value instanceof Date
    ? ""
    : String(value).normalize("NFC").replace(/\s+/g, " ").trim();

// ---------------------------------------------------------------- Reading the file

const TITLES = {
  date: /^ngay/,
  text: /noi dung|mon do|dien giai|mat hang|ten hang|ten mon/,
  amount: /so tien|thanh tien|^gia|^tien/,
  note: /ghi chu/,
};
type Column = keyof typeof TITLES;

/** Finds the row with the titles: these files have a heading above it. */
function findColumns(cells: unknown[][]) {
  for (const [index, row] of cells.slice(0, 20).entries()) {
    const columns: Partial<Record<Column, number>> = {};
    row.forEach((cell, position) => {
      const title = searchText(textOf(cell));
      const column = (Object.keys(TITLES) as Column[]).find(
        (name) => columns[name] === undefined && TITLES[name].test(title),
      );
      if (title && column) columns[column] = position;
    });
    const { date, text, amount, note } = columns;
    if (date !== undefined && text !== undefined && amount !== undefined) {
      return { index, date, text, amount, note };
    }
  }
  return null;
}

/** A real day as "2026-12-02"; null for 31/02. */
function isoDay(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day
    ? date.toISOString().slice(0, 10)
    : null;
}

/**
 * A date cell, "02/12/2026", or "02/12" without a year: then the one closest to today,
 * so that a book of December read in January stays in the old year.
 */
export function readDay(value: unknown, today: string): string | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? null
      : value.toISOString().slice(0, 10);
  }
  const parts = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}|\d{2}))?(?!\d)/.exec(
    textOf(value),
  );
  if (!parts) return null;
  const [day, month] = [Number(parts[1]), Number(parts[2])];
  if (parts[3]) return isoDay((Number(parts[3]) % 100) + 2000, month, day);
  const year = Number(today.slice(0, 4));
  const away = (date: string) => Math.abs(Date.parse(date) - Date.parse(today));
  return (
    [year - 1, year, year + 1]
      .flatMap((candidate) => isoDay(candidate, month, day) ?? [])
      .sort((a, b) => away(a) - away(b))[0] ?? null
  );
}

/** A number, or one typed as text: "1.300", "1,300 đ", "100k"; NaN when it is none. */
function readNumber(value: unknown): number {
  if (typeof value === "number") return value;
  const typed = textOf(value).replace(/\s*(₫|đ|vnđ|vnd|k)$/i, "");
  return /^\d{1,3}([.,\s]\d{3})*$|^\d+$/.test(typed)
    ? Number(typed.replace(/\D/g, ""))
    : NaN;
}

/** "TỔNG CỘNG (theo số tiền ghi)", but not "Tổng vệ sinh". */
const isTotal = (text: string) =>
  /^tong( cong| tien| chi)?\s*($|[:(=])/.test(searchText(text));

function readBookSheet(
  sheet: string,
  cells: unknown[][],
  today: string,
): BookSheet | null {
  const head = findColumns(cells);
  if (!head) return null;
  const result: BookSheet = { sheet, lines: [], problems: [], written: null };
  /** A row without a day belongs to the day above it, as in the paper book. */
  let above = null as Pick<BookLine, "date" | "unsure"> | null;

  for (const [index, row] of cells.entries()) {
    if (index <= head.index) continue;
    const when = row[head.date];
    const note = head.note === undefined ? "" : textOf(row[head.note]);
    const text = textOf(row[head.text]);
    const typed = row[head.amount];
    const empty = textOf(typed) === "";
    if (!text && empty) continue;
    if (isTotal(text) || (!text && isTotal(textOf(when)))) {
      const total = readNumber(typed);
      if (!Number.isNaN(total)) result.written = total;
      continue;
    }

    const bad = (problem: string) =>
      result.problems.push({
        row: index + 1,
        text: text || "(không có nội dung)",
        problem,
      });
    const blank = !(when instanceof Date) && textOf(when) === "";
    const date: string | null = blank
      ? (above?.date ?? null)
      : readDay(when, today);
    if (!date) {
      bad(blank ? "Thiếu ngày." : `Không đọc được ngày “${textOf(when)}”.`);
      continue;
    }
    above = {
      date,
      unsure: blank ? above!.unsure : textOf(when).includes("?"),
    };
    const amount = readNumber(typed);
    if (!text) bad("Thiếu nội dung.");
    else if (empty) bad("Thiếu số tiền.");
    else if (Number.isNaN(amount)) bad("Số tiền không phải là số.");
    else if (amount <= 0) bad("Số tiền phải lớn hơn 0.");
    else {
      result.lines.push({
        row: index + 1,
        ...above,
        text: note ? `${text} (${note})` : text,
        amount,
      });
    }
  }
  return result;
}

/** Reads every sheet that has a table; the others are left out. */
export function readExpenseBook(
  sheets: Array<{ sheet: string; data: unknown[][] }>,
  today: string,
): ExpenseBook | { error: string } {
  const read = sheets.flatMap(
    ({ sheet, data }) => readBookSheet(sheet, data, today) ?? [],
  );
  if (read.length === 0) {
    return {
      error:
        "Không thấy bảng nào có ba cột Ngày, Nội dung và Số tiền trong file này.",
    };
  }
  const filled = read.filter(
    ({ lines, problems }) => lines.length + problems.length > 0,
  );
  const lines = filled.flatMap((sheet) => sheet.lines);
  if (filled.length === 0) return { error: "File chưa có khoản chi nào." };
  if (lines.length > MAX_IMPORT_LINES) {
    return {
      error: `File có ${lines.length} dòng. Mỗi lần nhập tối đa ${MAX_IMPORT_LINES} dòng.`,
    };
  }
  return {
    sheets: filled,
    // Nothing costs less than 1.000 ₫, so a smaller number stands for thousands.
    thousands: lines.some(({ amount }) => amount < 1000),
  };
}

/** Beside a restaurant, "Gà" reads as a dish: the costs are those of keeping them. */
const ANIMALS = /^(gà|vịt|heo|bò|dê|cá|tôm)$/;

/** The department that a sheet is named after: "Nuôi gà" for "gà", "" for "Sheet1". */
export const departmentName = (sheet: string): string => {
  const name = cleanName(sheet);
  if (/^(sheet|trang tính|trang)\s*\d*$/i.test(name)) return "";
  const lower = name.toLocaleLowerCase("vi");
  return ANIMALS.test(lower)
    ? `Nuôi ${lower}`
    : name.charAt(0).toLocaleUpperCase("vi") + name.slice(1);
};

/** "Gà" → "GA", or "GA2" when another department has it. */
export function departmentCode(name: string, taken: string[]): string {
  const code =
    searchText(name)
      .replace(/[^a-z0-9]/g, "")
      .toUpperCase()
      .slice(0, 12) || "BP";
  for (let n = 1; ; n++) {
    const candidate = n === 1 ? code : `${code}${n}`;
    if (!taken.includes(candidate)) return candidate;
  }
}

export const findByName = <T extends Option>(options: T[], name: string) =>
  options.find((option) => sameName(option.name, name));

// ---------------------------------------------------------------- Items

const UNITS =
  "kg|ký|kí|gam|g|lạng|lít|ml|l|m2|m3|m|bao|gói|chai|can|bình|thùng|hộp|bịch|túi|cái|cây|con|đôi|cặp|bộ|tấm|cuộn|lon|viên|bó|quả|trái|ống|vỉ|xô";
const COUNTED = new RegExp(
  `^(\\d+(?:[.,]\\d{1,2})?)\\s*(${UNITS})\\s+([^+]+)$`,
  "iu",
);
const TIMES = /^(.*\S)\s*:?\s+(\d+)\s*[x×]\s*(\d+(?:[.,]\d+)?)$/iu;

const capital = (text: string) =>
  text.charAt(0).toLocaleUpperCase("vi") + text.slice(1);

/**
 * A line as an item with its price: "3 bao phân bò" for 600 is 3 bao of 200, and
 * "Rổ nhựa: 5 x 30" for 150 is 5 of 30. The amount is always the one that was written;
 * what is not said plainly stays one item with the whole text.
 */
export function itemOf(
  { text, amount }: Pick<BookLine, "text" | "amount">,
  factor: number,
): LineItem {
  const total = Math.round(amount * factor);
  const times = TIMES.exec(text);
  if (times) {
    const quantity = parseQuantity(times[2]);
    const price = Number(times[3].replace(",", "."));
    if (quantity && Math.abs(quantity * price - amount) < 1e-6) {
      return {
        name: capital(times[1].replace(/\s*:$/, "")).slice(0, 200),
        quantity,
        unit: "",
        unit_price: priceFromAmount(total, quantity),
      };
    }
  }
  const counted = COUNTED.exec(text);
  const quantity = counted && parseQuantity(counted[1]);
  return counted && quantity
    ? {
        name: capital(counted[3].trim()).slice(0, 200),
        quantity,
        unit: counted[2].toLocaleLowerCase("vi"),
        unit_price: priceFromAmount(total, quantity),
      }
    : {
        name: capital(text).slice(0, 200),
        quantity: 1,
        unit: "",
        unit_price: total,
      };
}

// ---------------------------------------------------------------- Against the books

/** An expense that is in the books already, as far as it is compared. */
export type RecordedExpense = Pick<
  ExpenseRow,
  | "expense_date"
  | "department_id"
  | "department"
  | "description"
  | "amount"
  | "items"
>;

/** One expense to record: a day of a sheet. */
export type PlannedExpense = {
  key: string;
  date: string;
  unsure: boolean;
  items: LineItem[];
  amount: number;
  /** Lines of this day that are in the books already: not recorded again. */
  known: LineItem[];
  /** By the place of a line in `items`: an entry of that day that may be the same one. */
  similar: Record<number, string>;
};

const lineKey = (item: LineItem) =>
  `${itemKey(item.name, item.unit)}|${item.quantity}|${itemAmount(item)}`;

/** Words of three letters and more, without accents. */
const wordsOf = (text: string) =>
  new Set(
    searchText(text)
      .split(/[^\p{L}\p{N}]+/u)
      .filter((word) => word.length > 2),
  );

/**
 * The days of a sheet as expenses. A line that the same department has on the same day,
 * with the same quantity and amount, is taken off: sending a longer version of the same
 * file only adds what is new.
 */
export function planExpenses(
  { sheet, lines }: BookSheet,
  {
    factor,
    departmentId,
    recorded,
  }: {
    factor: number;
    /** Null for a department that is still to be added. */
    departmentId: string | null;
    recorded: RecordedExpense[];
  },
): PlannedExpense[] {
  const days = new Map<string, BookLine[]>();
  for (const line of lines.toSorted((a, b) => a.date.localeCompare(b.date))) {
    days.set(line.date, [...(days.get(line.date) ?? []), line]);
  }
  return [...days].flatMap(([date, list]) => {
    const that = recorded.filter((expense) => expense.expense_date === date);
    const counts = new Map<string, number>();
    for (const { department_id, items } of that) {
      if (department_id !== departmentId) continue;
      for (const item of items) {
        const key = lineKey(item);
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
    const known: LineItem[] = [];
    const items: LineItem[] = [];
    for (const line of list) {
      const item = itemOf(line, factor);
      const left = counts.get(lineKey(item)) ?? 0;
      if (left > 0) counts.set(lineKey(item), left - 1);
      (left > 0 ? known : items).push(item);
    }
    const parts: LineItem[][] = [];
    for (let i = 0; i < Math.max(1, items.length); i += MAX_ITEMS) {
      parts.push(items.slice(i, i + MAX_ITEMS));
    }
    return parts.map((part, i) => ({
      key: `${sheet}|${date}|${i}`,
      date,
      unsure: list.some((line) => line.unsure),
      items: part,
      amount: part.reduce((sum, item) => sum + itemAmount(item), 0),
      known: i === 0 ? known : [],
      similar: similarTo(part, that),
    }));
  });
}

/** The same amount on the same day under a name with a word in common. */
function similarTo(
  items: LineItem[],
  expenses: RecordedExpense[],
): Record<number, string> {
  const there = expenses.flatMap(
    ({ items: list, department, description, amount }) =>
      // An expense that was recorded as a total has only its description.
      (list.length > 0
        ? list.map((item) => ({ name: item.name, amount: itemAmount(item) }))
        : [{ name: description, amount }]
      ).map((one) => ({
        amount: one.amount,
        words: wordsOf(one.name),
        text: `“${one.name}” của ${department}`,
      })),
  );
  return Object.fromEntries(
    items.flatMap((item, i) => {
      const words = [...wordsOf(item.name)];
      const twin = there.find(
        (other) =>
          other.amount === itemAmount(item) &&
          words.some((word) => other.words.has(word)),
      );
      return twin ? [[i, twin.text]] : [];
    }),
  );
}

/** "Chi phí vườn": the items say the rest. */
export const describeExpense = (department: string, unsure: boolean) =>
  `Chi phí ${department.toLocaleLowerCase("vi")}${unsure ? " (ngày trong sổ chưa chắc)" : ""}`;
