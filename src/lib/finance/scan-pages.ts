import { expenseFieldsFromDraft, type Draft } from "@/lib/finance/drafts";
import { itemAmount, itemsTotal, MAX_ITEMS } from "@/lib/finance/items";
import type { BookSheet, ScanResult } from "@/lib/finance/scan";
import { formatDate, formatVND } from "@/lib/format";

/**
 * Pages of the handwritten purchase book that belong to one day (FR-F22). A
 * day with many items goes on overleaf, where nobody writes the date again:
 * a page without a date continues the day of another page picked with it. The
 * photos are read one by one; which pages go together is decided here, by
 * fixed rules, and a page that fits no day, or several, is left on its own
 * with a warning instead of a guess.
 */

/** One receipt that was read, in the order in which the photos were picked. */
export type Page = {
  id: number;
  /** Equal for receipts from the same photo. */
  file: unknown;
  /** As read, before anything here changed it. */
  result: ScanResult;
  /**
   * Already saved, skipped or open in the form: other pages can learn the date
   * from it but cannot be added to it.
   */
  locked?: boolean;
};

export type Day = {
  /** The pages that make up this record; the first one gives it its place. */
  ids: number[];
  /** For the form, with the notes and warnings about the pages. */
  result: ScanResult;
  /** The pages put together, without those notes. */
  joined: ScanResult;
};

type Book = NonNullable<ScanResult["book"]>;
type Group = {
  ids: number[];
  files: unknown[];
  joined: ScanResult & { book: Book };
  locked: boolean;
  /** Position of the last page in the order of the photos. */
  last: number;
  warnings: string[];
};

const sumOf = (sheet: BookSheet) =>
  sheet.lines.reduce((sum, line) => sum + line.amount, 0);
const groupSum = ({ joined }: Group) =>
  joined.book.sheets.reduce((sum, sheet) => sum + sumOf(sheet), 0);

/**
 * What the pages should add up to according to the totals written on them. A
 * total is either for the day so far or for its own page, whichever is nearer
 * to the items; a page without one counts as the sum of its items.
 */
function writtenTotal(sheets: BookSheet[]): number {
  let items = 0;
  let written = 0;
  for (const sheet of sheets) {
    const page = sumOf(sheet);
    items += page;
    if (sheet.total === undefined) written += page;
    else if (Math.abs(sheet.total - items) <= Math.abs(sheet.total - page)) {
      written = sheet.total;
    } else written += sheet.total;
  }
  return written;
}

/** The same page photographed twice: its items must not be counted twice. */
function isRepeat(a: BookSheet, b: BookSheet): boolean {
  const [short, long] =
    a.lines.length <= b.lines.length ? [a.lines, b.lines] : [b.lines, a.lines];
  if (short.length === 0) return false;
  // Amounts are read more reliably than names; a few alone prove nothing.
  const key = (line: BookSheet["lines"][number]) =>
    long.length < 4
      ? `${line.name.toLowerCase()}|${line.amount}`
      : String(line.amount);
  const left = long.map(key);
  const same = short.filter((line) => {
    const at = left.indexOf(key(line));
    if (at >= 0) left.splice(at, 1);
    return at >= 0;
  }).length;
  return same >= long.length * 0.8;
}

const repeats = (a: Group, b: Group) =>
  a.joined.book.sheets.some((one) =>
    b.joined.book.sheets.some((two) => isRepeat(one, two)),
  );

const earliest = (dates: Array<string | undefined>) =>
  dates.filter((date) => date !== undefined).sort()[0];

const itemCount = ({ joined }: Group) => joined.items?.length ?? 0;

/** Adds the pages of `next` to the day: one date, all items, one total. */
function join(day: Group, next: Group): Group {
  const a = day.joined;
  const b = next.joined;
  // What the manager typed on an open page wins over what was read; otherwise
  // the page with most of the money says best what the day was about.
  const second = a.edited ? false : b.edited || groupSum(next) > groupSum(day);
  const [main, other] = second ? [b, a] : [a, b];
  const first = b.edited && !a.edited ? b : a;
  const paid = first.payment_method_id ? first : first === a ? b : a;
  const warnings = [...a.warnings, ...b.warnings];
  if (
    a.payment_method_id &&
    b.payment_method_id &&
    a.payment_method_id !== b.payment_method_id
  ) {
    warnings.push(
      "Các trang ghi cách thanh toán khác nhau; đã lấy theo một trang. Kiểm tra lại.",
    );
  }
  const items = [...(a.items ?? []), ...(b.items ?? [])];
  const undated = a.book.undated && b.book.undated;
  const total_date = a.book.total_date ?? b.book.total_date;
  const date = undated ? undefined : (a.book.date ?? b.book.date ?? total_date);
  return {
    ids: [...day.ids, ...next.ids],
    files: [...day.files, ...next.files],
    locked: false,
    last: Math.max(day.last, next.last),
    warnings: [...day.warnings, ...next.warnings],
    joined: {
      ...a,
      description: main.description ?? other.description,
      category_id: main.category_id ?? other.category_id,
      department_id: main.department_id ?? other.department_id,
      status: main.status ?? other.status,
      edited: a.edited || b.edited,
      supplier_name: main.supplier_name ?? other.supplier_name,
      payment_method_id: paid.payment_method_id,
      account_id: paid.account_id,
      date: date ?? total_date ?? a.date,
      items,
      amount: itemsTotal(items),
      warnings: [...new Set(warnings)],
      book: {
        undated,
        date,
        total_date,
        next_date: undated
          ? earliest([a.book.next_date, b.book.next_date])
          : undefined,
        sheets: [...a.book.sheets, ...b.book.sheets],
      },
    },
  };
}

const onDay = (date: string | undefined) =>
  date ? ` ngày ${formatDate(date)}` : "";

/**
 * Adds the page to the day, or says why it has to stay on its own. It then
 * still gets the date of that day.
 */
function attach(groups: Group[], day: Group, page: Group, proven: boolean) {
  const date = day.joined.book.date ?? page.joined.book.total_date;
  const reason = day.locked
    ? `Trang này viết tiếp khoản chi${onDay(date)} đã được xử lý riêng, nên là một khoản chi khác cùng ngày.`
    : !proven && repeats(day, page)
      ? `Trang này giống một trang khác${onDay(date)}, có thể là ảnh chụp lại nên chưa gộp. Nếu trùng, hãy bỏ qua hóa đơn này.`
      : itemCount(day) === 0
        ? `Trang này viết tiếp khoản chi${onDay(date)} nhưng khoản đó chỉ có tổng tiền nên không gộp được.`
        : itemCount(day) + itemCount(page) > MAX_ITEMS
          ? `Trang này viết tiếp khoản chi${onDay(date)} nhưng gộp lại quá ${MAX_ITEMS} món, nên là một khoản chi khác cùng ngày.`
          : undefined;
  if (reason) {
    page.warnings.unshift(reason);
    if (date) page.joined = { ...page.joined, date };
    groups.push(page);
  } else {
    groups[groups.indexOf(day)] = join(day, page);
  }
}

/** The day that a page without a date continues, or undefined when unclear. */
function dayOf(
  page: Group,
  days: Group[],
  ordered: boolean,
): { day?: Group; proven?: boolean } {
  // Rows above the first date of a page are older than that date.
  // The sheet that shows beside the page is the next one, so the same holds.
  const below = days
    .filter((day) => day.files.includes(page.files[0]))
    .map((day) => day.joined.book.date)
    .concat(page.joined.book.next_date);
  const limit = earliest(below);
  const others = days.filter((day) => !day.files.includes(page.files[0]));
  const possible = others.filter(
    ({ joined }) => !(limit && joined.book.date && joined.book.date >= limit),
  );

  // The total of the day proves it: the pages together add up to it.
  const { sheets, total_date } = page.joined.book;
  const total = sheets.findLast((sheet) => sheet.total !== undefined)?.total;
  const proven = others.filter(
    (day) =>
      total !== undefined &&
      itemCount(day) > 0 &&
      groupSum(day) + groupSum(page) === total,
  );
  if (proven.length === 1) return { day: proven[0], proven: true };

  // "Tổng chi tiêu 8/12/2026" names the day.
  if (total_date) {
    const named = possible.find((day) => day.joined.book.date === total_date);
    const unclear = possible.filter((day) => !day.joined.book.date);
    if (named) return { day: named };
    return { day: possible.length === 1 ? unclear[0] : undefined };
  }
  // One date on all the photos: it is for all of them, in any order.
  if (possible.length === 1) return { day: possible[0] };
  // Several dates: the page before this one, if the photos are in order.
  if (!ordered) return {};
  return {
    day: possible
      .filter((day) => day.last < page.last)
      .sort((a, b) => b.last - a.last)[0],
  };
}

/** The finished day: its total checked against the paper, notes first. */
function finish({ ids, joined, warnings }: Group): Day {
  const { sheets, date, undated, total_date, next_date } = joined.book;
  const items = joined.items?.length ? itemsTotal(joined.items) : undefined;
  const amount = items === undefined ? joined.amount : writtenTotal(sheets);
  const notes = [...warnings];
  if (sheets.length > 1) {
    notes.unshift(
      `Đã gộp ${sheets.length} phần của sổ thành một khoản chi${onDay(date ?? joined.date)}: ${sheets
        .map((sheet, i) => `phần ${i + 1} ${formatVND(sumOf(sheet))}`)
        .join(", ")}.`,
    );
    // A total for this page alone usually closes a day of its own.
    const closed = sheets.findIndex(
      (sheet, i) => i > 0 && sheet.total === sumOf(sheet),
    );
    if (closed > 0) {
      notes.push(
        `Phần ${closed + 1} có dòng tổng riêng, chỉ bằng các món của phần đó. Nếu đó là ngày khác, hãy tách lại từng trang và sửa ngày.`,
      );
    }
  } else if (undated && warnings.length === 0) {
    notes.unshift(
      total_date
        ? "Trang này không ghi ngày mua; đã lấy ngày ở dòng tổng."
        : next_date
          ? `Ảnh không có ngày mua của trang này (${formatDate(next_date)} là ngày của trang kế bên); đã để ngày hôm nay. Hãy sửa ngày, hoặc chọn thêm ảnh trang có ghi ngày để gộp.`
          : "Trang này không ghi ngày mua và chưa rõ là trang tiếp theo của ngày nào; đã để ngày hôm nay. Hãy sửa ngày, hoặc chọn thêm ảnh trang có ghi ngày để gộp.",
    );
  }
  if (items !== undefined && amount !== undefined && items !== amount) {
    notes.push(
      `Tổng các dòng (${formatVND(items)}) khác tổng tiền ghi trong sổ (${formatVND(amount)}). Kiểm tra lại, có thể đọc nhầm số hoặc thiếu trang.`,
    );
  }
  return {
    ids,
    joined,
    result: {
      ...joined,
      amount,
      warnings: [...new Set([...notes, ...joined.warnings])],
    },
  };
}

/**
 * Puts the pages of the book together, one record per day. Call it when every
 * photo has been read: a date on the last one can change where the others go.
 * Receipts that are not from the book are ignored.
 */
export function joinDays(pages: Page[]): Day[] {
  const days: Group[] = [];
  const undated: Group[] = [];
  let before: { file: unknown; group: Group; undated: boolean } | undefined;

  pages.forEach(({ id, file, result, locked = false }, last) => {
    if (!result.book) {
      before = undefined;
      return;
    }
    let group: Group = {
      ids: [id],
      files: [file],
      joined: { ...result, book: result.book },
      locked,
      last,
      warnings: [],
    };
    const open = result.book.undated;
    // Rows without a date go with the rows above them on the same page.
    if (open && before && before.file === file && !locked) {
      const { group: above } = before;
      const list = before.undated ? undated : days;
      const at = list.indexOf(above);
      if (at >= 0 && !above.locked && itemCount(above) > 0) {
        group = list[at] = join(above, group);
        before = { ...before, group };
        return;
      }
    }
    if (open) {
      undated.push(group);
      before = { file, group, undated: true };
      return;
    }
    const { date } = result.book;
    const same = date
      ? days.find((day) => day.joined.book.date === date)
      : undefined;
    if (same) {
      attach(days, same, group, false);
      group = days.find((day) => day.ids.includes(id))!;
    } else days.push(group);
    before = { file, group, undated: false };
  });

  const dates = days
    .flatMap(({ joined }) => joined.book.date ?? [])
    .filter((date, i, all) => all.indexOf(date) === i);
  const ordered = dates.every((date, i) => i === 0 || dates[i - 1] < date);

  // Days that could take pages; a repeated page has the date of another one.
  const alone: Group[] = [];
  const open = days.filter((day) => day.warnings.length === 0);
  const repeated = days.filter((day) => day.warnings.length > 0);
  for (const page of undated) {
    const { day, proven } = page.locked ? {} : dayOf(page, open, ordered);
    if (!day) alone.push(page);
    else {
      const known = open.length;
      attach(open, day, page, Boolean(proven));
      if (open.length > known) alone.push(open.pop()!);
    }
  }
  return [...open, ...repeated, ...alone]
    .filter((group) => !group.locked)
    .map(finish);
}

/**
 * The receipt as the manager changed it in the form, so that a page added
 * later does not undo the corrections.
 */
export function withTyped(result: ScanResult, draft: Draft): ScanResult {
  const typed = expenseFieldsFromDraft(draft);
  const items = typed.items
    ?.filter((item) => item.name || item.unit_price !== null)
    .map((item) => ({
      ...item,
      quantity: item.quantity ?? 1,
      unit_price: item.unit_price ?? 0,
    }));
  const next: ScanResult = {
    ...result,
    date: typed.expense_date || result.date,
    description: typed.description || undefined,
    supplier_name: typed.supplier_name || undefined,
    category_id: typed.category_id || undefined,
    department_id: typed.department_id || undefined,
    payment_method_id: typed.payment_method_id || undefined,
    account_id: typed.account_id || undefined,
    status: typed.status,
    edited: true,
    items,
    amount: items?.length ? itemsTotal(items) : typed.amount,
  };
  const { book } = result;
  if (!book) return next;
  // The pages must still add up to the items after a correction.
  const sheets = book.sheets.map((sheet) => ({ ...sheet }));
  const change =
    itemsTotal(items ?? []) -
    sheets.reduce((sum, sheet) => sum + sumOf(sheet), 0);
  if (sheets.length === 1 && items) {
    sheets[0].lines = items.map((item) => ({
      name: item.name,
      amount: itemAmount(item),
    }));
  } else if (change !== 0) {
    sheets[0].lines = [...sheets[0].lines, { name: "", amount: change }];
  }
  const dated = !book.undated || next.date !== result.date;
  return {
    ...next,
    book: {
      ...book,
      undated: !dated,
      date: dated ? next.date : undefined,
      sheets,
    },
  };
}
