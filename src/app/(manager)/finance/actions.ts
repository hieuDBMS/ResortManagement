"use server";

import { updateTag } from "next/cache";

import { managerClient } from "@/lib/auth";
import { CATALOG_TAG, FINANCE_TAG, INVENTORY_TAG } from "@/lib/cache";
import { BOSS, OWED, owedByMonth, SETTLED } from "@/lib/finance/boss";
import {
  BOOK_ORDER,
  bookOf,
  BOOKS,
  type FinanceBook,
} from "@/lib/finance/books";
import { financeErrorMessage, NO_PERMISSION } from "@/lib/finance/errors";
import {
  areaOf,
  departmentCode,
  MAX_IMPORT_EXPENSES,
  type ImportPlaces,
  type RecordedExpense,
} from "@/lib/finance/expense-import";
import {
  parseExpense,
  parseIncome,
  parseIds,
  parseIncomeParts,
  recordIds,
  requestIdOf,
  type FieldErrors,
  type IncomeInput,
} from "@/lib/finance/forms";
import {
  cleanName,
  hasFixedName,
  orderOfNew,
  sameName,
} from "@/lib/finance/sources";
import type { LineItem } from "@/lib/finance/items";
import {
  elsewhereNote,
  isIsoDate,
  monthPeriod,
  todayInResort,
} from "@/lib/finance/period";
import {
  listExpenses,
  listOwed,
  loadImportPlaces,
  type Loaded,
} from "@/lib/finance/queries";
import { formatVND } from "@/lib/format";
import { takeSoldGoods, type SoldIncome } from "@/lib/inventory/sale-sync";
import { parseSaleLinks } from "@/lib/inventory/sales";
import { dropUnused, picturesOf } from "@/lib/receipts/store";
import type { createClient } from "@/lib/supabase/server";

/**
 * Writes for incomes, their sources and expenses (FR-F03, FR-F06, FR-F24,
 * FR-E02, FR-E05). Each action checks the caller is a manager,
 * validates the form, then writes with the caller's own session, so row
 * level security and the database rules check the write again.
 * "Xóa" deletes records for good; only the audit log keeps them (NFR-07).
 */

export type FormState = {
  ok?: boolean;
  message?: string;
  errors?: FieldErrors<string>;
  /** Id of the saved record. */
  id?: string;
  /** Ids of all records of the form, in its order: one receipt can be several (FR-F09). */
  ids?: string[];
  /** What else was done with the save, such as taking goods from the stock (FR-I15). */
  note?: string;
  /** Saved, but something that goes with it was not done, such as the stock (FR-I15). */
  warning?: string;
  /** The list of another month has it (`elsewhereNote`). */
  elsewhere?: string;
};

type Client = Awaited<ReturnType<typeof createClient>>;

/** Every finance figure (lists, report, dashboard, balances) reads the same rows. */
function refreshFinanceScreens() {
  updateTag(FINANCE_TAG);
}

const NOT_FOUND: FormState = {
  message: "Không tìm thấy chứng từ, hoặc chứng từ đã bị xóa. Tải lại trang.",
};

/** An update that RLS or a filter turned into a no-op returns no rows. */
function savedOne(
  result: { data: unknown; error: Parameters<typeof financeErrorMessage>[0] },
  message: string,
): FormState {
  if (result.error) return { message: financeErrorMessage(result.error) };
  const rows = result.data as Array<{ id: string }> | null;
  if (!rows || rows.length !== 1) return NOT_FOUND;
  refreshFinanceScreens();
  return { ok: true, id: rows[0].id, message };
}

const SAVED_DIFFERENTLY: FormState = {
  message:
    "Khoản này đã được lưu ở lần bấm trước, với nội dung trước khi bạn sửa. Đóng biểu mẫu, rồi mở khoản đó trong danh sách để sửa.",
};

const CHANGED_BY_OTHERS: FormState = {
  message:
    "Khoản này vừa được sửa ở nơi khác nên chưa lưu, để không ghi đè. Đóng biểu mẫu, rồi mở lại khoản đó để xem nội dung mới.",
};

/** Same text for equal values; a jsonb column returns its keys in another order. */
const canonical = (value: unknown) =>
  JSON.stringify(value, (_, inner: unknown) =>
    inner && typeof inner === "object" && !Array.isArray(inner)
      ? Object.fromEntries(
          Object.entries(inner).sort(([a], [b]) => (a < b ? -1 : 1)),
        )
      : inner,
  );

/**
 * Inserts new records in one statement, so all are saved or none, and at most
 * once per form (ADR 0010): when the answer to an earlier save was lost, the
 * records are already there under the same ids. That counts as saved, unless
 * the form was changed in between.
 */
async function insertOnce(
  supabase: Client,
  table: "incomes" | "expenses",
  rows: Array<Record<string, unknown>>,
  requestId: string | null,
  message: string,
): Promise<FormState> {
  const ids = requestId ? recordIds(requestId, rows.length) : [];
  // The parts of one receipt have one date.
  const note = elsewhereNote(
    String(rows[0][table === "incomes" ? "income_date" : "expense_date"]),
    todayInResort(),
  );
  const elsewhere = note ? { elsewhere: note } : {};
  const { data, error } = await supabase
    .from(table)
    // Checked by parseIncome / parseExpense; the two tables share no type.
    .insert(
      rows.map((row, i) => (ids[i] ? { ...row, id: ids[i] } : row)) as never,
    )
    .select("id");
  if (!error) {
    refreshFinanceScreens();
    const saved = ids.length > 0 ? ids : data.map(({ id }) => id);
    return { ok: true, id: saved[0], ids: saved, message, ...elsewhere };
  }
  if (error.code !== "23505" || !requestId) {
    return { message: financeErrorMessage(error) };
  }

  const found = await supabase.from(table).select("*").in("id", ids);
  if (found.error) return { message: financeErrorMessage(found.error) };
  const saved = found.data as Array<Record<string, unknown>>;
  if (saved.length === 0) return { message: financeErrorMessage(error) };
  refreshFinanceScreens();
  const same = rows.every((row, i) => {
    const record = saved.find(({ id }) => id === ids[i]);
    return (
      record &&
      Object.keys(row).every((k) => canonical(record[k]) === canonical(row[k]))
    );
  });
  return same ? { ok: true, id: ids[0], ids, message } : SAVED_DIFFERENTLY;
}

/** Ids per request: they travel in the URL, which has a length limit. */
const ID_BATCH = 100;

/** Incomes whose goods are taken at one tap: each is a statement of its own. */
const STOCK_BATCH = 50;

/** Deletes one or more records for good (FR-F12). */
async function deleteRecords(
  table: "incomes" | "expenses",
  ids: string[],
  noun: string,
): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return { message: NO_PERMISSION };
  const wanted = parseIds(ids);
  if (!wanted) return { message: "Chọn ít nhất một khoản để xóa." };

  let deleted = 0;
  for (let i = 0; i < wanted.length; i += ID_BATCH) {
    const batch = wanted.slice(i, i + ID_BATCH);
    const pictures = await picturesOf(
      supabase,
      table === "incomes" ? "income" : "expense",
      batch,
    );
    const { data, error } = await supabase
      .from(table)
      .delete()
      .in("id", batch)
      .select("id");
    if (error) {
      const message = financeErrorMessage(error);
      if (deleted === 0) return { message };
      refreshFinanceScreens();
      return { message: `Mới xóa được ${deleted} ${noun}. ${message}` };
    }
    deleted += data.length;
    // Their pictures leave the Drive with them (FR-F26).
    await dropUnused(supabase, pictures);
  }

  if (deleted === 0) return NOT_FOUND;
  refreshFinanceScreens();
  // The goods of a deleted income went back into the stock (FR-I15).
  if (table === "incomes") updateTag(INVENTORY_TAG);
  const missing = wanted.length - deleted;
  return {
    ok: true,
    message:
      `Đã xóa ${deleted} ${noun}.` +
      (missing > 0 ? ` ${missing} khoản đã không còn từ trước.` : ""),
  };
}

// ---------------------------------------------------------------- Incomes

/**
 * Records an income (FR-F03), then takes what was sold out of the stock (FR-I15).
 * A new income with "parts" is recorded as one income per source (FR-F09).
 */
export async function saveIncome(formData: FormData): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return { message: NO_PERMISSION };
  if (formData.has("parts") && !formData.get("id")) {
    return saveIncomeParts(supabase, formData);
  }

  const parsed = parseIncome(formData);
  if (parsed.errors) return { errors: parsed.errors };
  const { id, ...values } = parsed.data;

  if (!id) {
    const state = await insertOnce(
      supabase,
      "incomes",
      [values],
      requestIdOf(formData),
      "Đã ghi khoản thu.",
    );
    return withStock(supabase, state, [values], formData);
  }
  const state = await updateIncome(
    supabase,
    id,
    values,
    String(formData.get("updated_at") ?? ""),
  );
  return withStock(supabase, state, [values], formData, true);
}

/**
 * The answer to a saved income, with what happened to the stock. Money comes first: the
 * income stays when the goods cannot be taken, and the list offers it again.
 */
async function withStock(
  supabase: Client,
  state: FormState,
  rows: Array<{ income_date: string; items: LineItem[] }>,
  formData: FormData,
  /** An edit may have taken goods before, also when nothing is listed now. */
  edited = false,
): Promise<FormState> {
  const ids = state.ids ?? (state.id ? [state.id] : []);
  if (!state.ok || ids.length !== rows.length) return state;
  // The stock is the resort's: what the farm sells never came out of it (FR-F29).
  if (!BOOKS[bookOf(formData.get("book"))].stock) return state;
  const incomes = rows
    .map((row, i): SoldIncome => ({
      id: ids[i],
      income_date: row.income_date,
      items: row.items,
    }))
    .filter(({ items }) => edited || items.length > 0);
  if (incomes.length === 0) return state;

  const sent = formData.get("sale_links");
  const taken = await takeSoldGoods(
    supabase,
    incomes,
    (typeof sent === "string" && parseSaleLinks(sent)) || [],
  );
  updateTag(INVENTORY_TAG);
  return {
    ...state,
    ...(taken.goods > 0 ? { note: `Đã trừ kho ${taken.goods} mặt hàng.` } : {}),
    ...(taken.problem ? { warning: `Chưa trừ kho: ${taken.problem}` } : {}),
  };
}

/** Takes the goods of incomes out of the stock that did not leave it yet (FR-I15). */
export async function takeStock(ids: string[]): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return { message: NO_PERMISSION };
  const wanted = parseIds(ids);
  if (!wanted) return { message: "Chọn ít nhất một khoản thu." };
  const { data, error } = await supabase
    .from("incomes")
    .select("id, income_date, items")
    .in("id", wanted.slice(0, STOCK_BATCH))
    .is("voided_at", null)
    // Goods leave in the order in which they were sold.
    .order("income_date")
    .order("number");
  if (error) return { message: financeErrorMessage(error) };
  if (data.length === 0) return NOT_FOUND;
  const taken = await takeSoldGoods(supabase, data as unknown as SoldIncome[]);
  updateTag(INVENTORY_TAG);
  if (taken.problem) {
    return {
      message:
        (taken.settled > 0
          ? `Đã trừ kho ${taken.settled} khoản thu, còn ${taken.failed} khoản chưa trừ được. `
          : "Chưa trừ kho. ") + taken.problem,
    };
  }
  const later = wanted.length - STOCK_BATCH;
  return {
    ok: true,
    message:
      `Đã trừ kho ${taken.settled} khoản thu.` +
      (later > 0 ? ` Còn ${later} khoản, hãy bấm thêm lần nữa.` : ""),
  };
}

/**
 * Saves an edit, but only over the version that was on screen (FR-F06): a list
 * can be a minute old, and saving would undo what somebody else changed.
 */
async function updateIncome(
  supabase: Client,
  id: string,
  values: Omit<IncomeInput, "id">,
  seen: string,
): Promise<FormState> {
  const message = "Đã lưu khoản thu.";
  const update = supabase
    .from("incomes")
    .update(values)
    .eq("id", id)
    .is("voided_at", null);
  // A page opened before this check existed does not send the version.
  const result = await (seen ? update.eq("updated_at", seen) : update).select(
    "id",
  );
  if (result.error || result.data.length > 0 || !seen) {
    return savedOne(result, message);
  }

  const found = await supabase
    .from("incomes")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (found.error) return { message: financeErrorMessage(found.error) };
  // Whatever happened, the list on screen is out of date.
  refreshFinanceScreens();
  const record = found.data;
  if (!record || record.voided_at) return NOT_FOUND;
  // The answer to an earlier save of this form was lost (ADR 0010).
  const names = Object.keys(values) as Array<keyof typeof values>;
  return names.every(
    (name) => canonical(record[name]) === canonical(values[name]),
  )
    ? { ok: true, id, message }
    : CHANGED_BY_OTHERS;
}

/** One INSERT statement, so either every part is saved or none is. */
async function saveIncomeParts(
  supabase: Client,
  formData: FormData,
): Promise<FormState> {
  const parsed = parseIncomeParts(formData);
  if (parsed.errors) return { errors: parsed.errors };
  const state = await insertOnce(
    supabase,
    "incomes",
    parsed.data,
    requestIdOf(formData),
    `Đã ghi ${parsed.data.length} khoản thu.`,
  );
  return withStock(supabase, state, parsed.data, formData);
}

export async function deleteIncomes(ids: string[]): Promise<FormState> {
  return deleteRecords("incomes", ids, "khoản thu");
}

// ---------------------------------------------------------------- Income sources

/**
 * Adds, renames, hides or brings back a source of income (FR-F24) of one book (FR-F29).
 * Adding a name that is on its list already gives that one, brought back if it was
 * hidden: a second tap, or another manager who was faster, never makes two.
 */
export async function saveIncomeSource(source: {
  book: FinanceBook;
  id?: string;
  name: string;
  is_active: boolean;
}): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return { message: NO_PERMISSION };
  const name = cleanName(String(source.name ?? ""));
  if (!name) return { message: "Nhập tên nguồn thu." };

  const { data: sources, error } = await supabase
    .from("income_categories")
    .select("id, name, is_active, sort_order")
    .eq("book", source.book);
  if (error) return { message: financeErrorMessage(error) };
  const current = sources.find(({ id }) => id === source.id);
  const namesake = sources.find(
    (other) => other !== current && sameName(other.name, name),
  );

  if (!source.id) {
    if (namesake?.is_active) {
      return {
        ok: true,
        id: namesake.id,
        message: `"${namesake.name}" đã có trong danh sách.`,
      };
    }
    return namesake
      ? writeSource(
          supabase,
          namesake.id,
          { is_active: true },
          `Đã dùng lại "${namesake.name}".`,
        )
      : writeSource(
          supabase,
          null,
          { name, book: source.book, sort_order: orderOfNew(sources) },
          `Đã thêm nguồn thu "${name}".`,
        );
  }

  if (!current) return SOURCE_GONE;
  if (name !== current.name) {
    if (hasFixedName(current.name)) {
      return {
        message: `"${current.name}" giữ nguyên tên, vì máy dùng tên này để đọc hóa đơn và tính giá vốn.`,
      };
    }
    if (namesake) {
      return {
        message: `Đã có nguồn thu "${namesake.name}"${namesake.is_active ? "" : " (đang ẩn)"}. Hãy chọn tên khác.`,
      };
    }
  }
  const is_active = source.is_active !== false;
  return writeSource(
    supabase,
    current.id,
    { name, is_active },
    name !== current.name
      ? `Đã đổi tên "${current.name}" thành "${name}".`
      : is_active
        ? `Đã dùng lại "${name}".`
        : `Đã ẩn "${name}". Các khoản thu cũ giữ nguyên.`,
  );
}

const SOURCE_GONE: FormState = {
  message: "Không tìm thấy nguồn thu này. Tải lại trang rồi thử lại.",
};

async function writeSource(
  supabase: Client,
  id: string | null,
  values: {
    name?: string;
    book?: FinanceBook;
    is_active?: boolean;
    sort_order?: number;
  },
  message: string,
): Promise<FormState> {
  const table = supabase.from("income_categories");
  const { data, error } = await (
    id
      ? table.update(values).eq("id", id)
      : // Only a new source has no id, and it always has a name.
        table.insert({ ...values, name: values.name ?? "" })
  ).select("id");
  if (error?.code === "23505") {
    return { message: "Tên này vừa có người thêm. Tải lại trang để thấy nó." };
  }
  if (error) return { message: financeErrorMessage(error) };
  if (data.length !== 1) return SOURCE_GONE;
  updateTag(CATALOG_TAG);
  // The lists and the report show the names.
  refreshFinanceScreens();
  return { ok: true, id: data[0].id, message };
}

// ---------------------------------------------------------------- Expenses

export async function saveExpense(formData: FormData): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return { message: NO_PERMISSION };

  const parsed = parseExpense(formData);
  if (parsed.errors) return { errors: parsed.errors };
  const { id, supplier_name, ...rest } = parsed.data;
  const values = { ...rest, supplier_name: supplier_name || null };

  if (!id) {
    return insertOnce(
      supabase,
      "expenses",
      [values],
      requestIdOf(formData),
      "Đã tạo khoản chi.",
    );
  }
  const result = await supabase
    .from("expenses")
    .update(values)
    .eq("id", id)
    .neq("status", "void")
    .select("id");
  return savedOne(result, "Đã lưu khoản chi.");
}

export async function deleteExpenses(ids: string[]): Promise<FormState> {
  return deleteRecords("expenses", ids, "khoản chi");
}

/**
 * Changes where the money of several expenses came from (FR-F30): a fund, or BOSS for what the
 * boss pays back at the end of the month. Trying again after a lost answer changes nothing.
 */
export async function moveExpenses(
  ids: string[],
  payer: string,
): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return { message: NO_PERMISSION };
  const wanted = parseIds(ids);
  if (!wanted) return { message: "Chọn ít nhất một khoản để đổi quỹ." };
  const account = await payerId(supabase, payer);
  if (account.error !== undefined) return { message: account.error };

  let moved = 0;
  for (let i = 0; i < wanted.length; i += ID_BATCH) {
    const { data, error } = await supabase
      .from("expenses")
      .update({ account_id: account.id })
      .in("id", wanted.slice(i, i + ID_BATCH))
      // A cancelled one never changes again.
      .neq("status", "void")
      .select("id");
    if (error) {
      const message = financeErrorMessage(error);
      if (moved === 0) return { message };
      refreshFinanceScreens();
      return {
        message: `Mới chuyển được ${moved} khoản, hãy bấm lại. ${message}`,
      };
    }
    moved += data.length;
  }
  if (moved === 0) return NOT_FOUND;
  refreshFinanceScreens();
  const missing = wanted.length - moved;
  return {
    ok: true,
    message:
      `Đã chuyển ${moved} khoản chi.` +
      (missing > 0 ? ` ${missing} khoản không còn hoặc đã hủy.` : ""),
  };
}

/**
 * The boss paid back what one area spent in a month (FR-F30, FR-F29). `total` is the amount that
 * was on screen: when it is another one by now, nothing is marked and the manager looks again.
 */
export async function settleMonth(
  asked: FinanceBook,
  month: string,
  total: number,
): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return { message: NO_PERMISSION };
  if (!isIsoDate(`${month}-01`)) return { message: "Tháng không hợp lệ." };
  const book = bookOf(asked);
  const area = BOOKS[book].name;
  const { from, to, label } = monthPeriod(month);
  const [{ data: waiting, error }, kinds] = await Promise.all([
    listOwed(supabase),
    supabase.from("expense_categories").select("id").eq("book", book),
  ]);
  if (error !== null) return { message: error };
  if (kinds.error) return { message: financeErrorMessage(kinds.error) };
  const now = owedByMonth(waiting).find(
    (owes) => owes.month === month && owes.book === book,
  );
  if (!now) {
    refreshFinanceScreens();
    return {
      message: `${area} ${label.toLowerCase()} không còn khoản nào chờ sếp trả. Hãy tải lại trang.`,
    };
  }
  if (now.total !== total) {
    refreshFinanceScreens();
    return {
      message: `Số tiền chờ trả vừa đổi thành ${formatVND(now.total)}. Hãy xem lại rồi bấm lần nữa.`,
    };
  }
  const [owed, settled] = await Promise.all([
    accountCalled(supabase, OWED),
    accountCalled(supabase, SETTLED),
  ]);
  const failure = owed.error ?? settled.error;
  if (failure !== undefined) return { message: failure };
  // One statement: a month is marked as a whole or not at all.
  const saved = await supabase
    .from("expenses")
    .update({ account_id: settled.id! })
    .eq("account_id", owed.id!)
    .eq("status", "paid")
    .in(
      "category_id",
      (kinds.data ?? []).map(({ id }) => id),
    )
    .gte("expense_date", from)
    .lte("expense_date", to)
    .select("amount");
  if (saved.error) return { message: financeErrorMessage(saved.error) };
  const paid = saved.data.reduce((sum, { amount }) => sum + Number(amount), 0);
  refreshFinanceScreens();
  return {
    ok: true,
    message: `Đã ghi sếp trả ${formatVND(paid)}: ${area}, ${label.toLowerCase()}.`,
  };
}

type Found =
  { id: string; error?: undefined } | { id?: undefined; error: string };

/** The id of a fund chosen in a form, or of what the boss pays back. */
async function payerId(supabase: Client, payer: string): Promise<Found> {
  if (payer === BOSS) return accountCalled(supabase, OWED);
  const id = parseIds([payer])?.[0];
  return id ? { id } : { error: "Chọn tiền lấy từ đâu." };
}

/** One of the two entries of the boss, added the first time it is needed. */
async function accountCalled(
  supabase: Client,
  name: typeof OWED | typeof SETTLED,
): Promise<Found> {
  const there = await supabase
    .from("money_accounts")
    .select("id")
    .eq("name", name)
    .maybeSingle();
  if (there.error) return { error: financeErrorMessage(there.error) };
  if (there.data) return { id: there.data.id };
  const added = await supabase
    .from("money_accounts")
    // Of no book: every area may name it.
    .insert({
      name,
      kind: "clearing",
      book: null,
      sort_order: name === OWED ? 90 : 91,
    })
    .select("id");
  if (added.error) return { error: financeErrorMessage(added.error) };
  if (added.data.length !== 1) return { error: NO_PERMISSION };
  updateTag(CATALOG_TAG);
  return { id: added.data[0].id };
}

// ---------------------------------------------------------------- Expenses from Excel

/**
 * What a file is laid beside before anything is saved (FR-E08): what every area has written
 * down on its days, to leave that out, and the departments and kinds of all of them.
 */
export async function importContext(
  from: string,
  to: string,
): Promise<Loaded<{ recorded: RecordedExpense[]; places: ImportPlaces }>> {
  const supabase = await managerClient();
  if (!supabase) return { data: null, error: NO_PERMISSION };
  if (!isIsoDate(from) || !isIsoDate(to)) {
    return { data: null, error: "Ngày trong file không hợp lệ." };
  }
  const [places, ...books] = await Promise.all([
    loadImportPlaces(supabase),
    ...BOOK_ORDER.map((book) =>
      listExpenses(supabase, book, { period: { from, to } }),
    ),
  ]);
  if (places.error !== null) return places;
  const unread = books.find(({ error }) => error !== null);
  if (unread) return { data: null, error: unread.error! };
  return {
    data: {
      places: places.data,
      recorded: books
        .flatMap(({ data }) => data ?? [])
        .filter(({ status }) => status !== "void")
        .map((row) => ({
          expense_date: row.expense_date,
          department_id: row.department_id,
          department: row.department,
          description: row.description,
          amount: row.amount,
          items: row.items,
        })),
    },
    error: null,
  };
}

/** One from the list, or the name of one that is still to be added. */
export type Named = { id: string } | { name: string };

export type ExpenseImport = {
  /** Chosen once for a file, so that saving twice records nothing twice (ADR 0010). */
  request_id: string;
  /**
   * What paid the expenses of the resort: a fund, or BOSS for what the boss pays back. The
   * other areas have no fund: there it is always the boss (FR-F30).
   */
  account_id: string;
  payment_method_id: string;
  expenses: Array<{
    expense_date: string;
    department: Named;
    /** Of the same area as the department. */
    category: Named;
    description: string;
    items: LineItem[];
  }>;
};

/**
 * Records the expenses of an Excel file (FR-E08) that the manager has looked through: all
 * in one statement, already paid, each in the book of its area (FR-F29). Departments and
 * kinds that are not on the list yet are added first.
 */
export async function importExpenses(input: ExpenseImport): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return { message: NO_PERMISSION };
  const count = input.expenses?.length ?? 0;
  if (count === 0) return { message: "Chọn ít nhất một khoản để ghi." };
  if (count > MAX_IMPORT_EXPENSES) {
    return {
      message: `Mỗi lần ghi tối đa ${MAX_IMPORT_EXPENSES} khoản chi. Hãy bỏ chọn bớt, rồi nhập tiếp phần còn lại.`,
    };
  }

  const placed = await placesOf(supabase, input.expenses);
  if (placed.error !== undefined) return { message: placed.error };
  const byBoss =
    input.account_id === BOSS ||
    placed.places.some(({ book }) => !BOOKS[book].funds);
  const boss = byBoss ? await payerId(supabase, BOSS) : null;
  if (boss?.error !== undefined) return { message: boss.error };

  const rows = [];
  const totals = new Map<FinanceBook, number>();
  for (const [i, expense] of input.expenses.entries()) {
    const { book, department_id, category_id } = placed.places[i];
    const paidByBoss = !BOOKS[book].funds || input.account_id === BOSS;
    const form = new FormData();
    form.set("expense_date", String(expense.expense_date));
    form.set("category_id", category_id);
    form.set("department_id", department_id);
    form.set("description", String(expense.description ?? ""));
    form.set("items", JSON.stringify(expense.items ?? []));
    form.set("status", "paid");
    form.set("account_id", paidByBoss ? boss!.id! : String(input.account_id));
    form.set("payment_method_id", String(input.payment_method_id));
    const { data, errors } = parseExpense(form);
    if (errors) {
      const problem = Object.values(errors).find(Boolean);
      return { message: `Khoản ${i + 1}: ${problem}` };
    }
    const { id: _id, supplier_name: _supplier, ...values } = data;
    void _id;
    void _supplier;
    rows.push({ ...values, supplier_name: null });
    totals.set(book, (totals.get(book) ?? 0) + values.amount);
  }
  const amounts = BOOK_ORDER.filter((book) => totals.has(book)).map(
    (book) => `${BOOKS[book].name} ${formatVND(totals.get(book)!)}`,
  );
  return insertOnce(
    supabase,
    "expenses",
    rows,
    parseIds([input.request_id])?.[0] ?? null,
    `Đã ghi ${rows.length} khoản chi từ file Excel: ${amounts.join("; ")}.`,
  );
}

type Place = { book: FinanceBook; department_id: string; category_id: string };
type Entry = {
  id: string;
  name: string;
  is_active: boolean;
  book: FinanceBook;
  code?: string;
  sort_order?: number;
};

/**
 * Where each expense of a file goes: its department says the area, and its kind is one of that
 * area. What only has a name is added; a name that is on the list already gives that one,
 * brought back if it was hidden, as in `saveIncomeSource`.
 */
async function placesOf(
  supabase: Client,
  expenses: ExpenseImport["expenses"],
): Promise<{ places: Place[]; error?: undefined } | { error: string }> {
  const [departments, categories] = await Promise.all([
    supabase.from("departments").select("id, name, is_active, book, code"),
    supabase
      .from("expense_categories")
      .select("id, name, is_active, book, sort_order"),
  ]);
  const error = departments.error ?? categories.error;
  if (error) return { error: financeErrorMessage(error) };
  const allDepartments: Entry[] = departments.data ?? [];
  const allKinds: Entry[] = categories.data ?? [];

  let changed = false;
  async function entryOf(
    wanted: Named,
    /** Those it may be: an entry that is added goes on the list of all, too. */
    known: Entry[],
    all: Entry[],
    table: "departments" | "expense_categories",
    add: (name: string) => PromiseLike<{
      data: Array<{ id: string }> | null;
      error: Parameters<typeof financeErrorMessage>[0] | null;
    }>,
    book: FinanceBook,
  ): Promise<{ entry: Entry; error?: undefined } | { error: string }> {
    const name = "name" in wanted ? cleanName(String(wanted.name ?? "")) : "";
    const there = known.find((entry) =>
      "id" in wanted ? entry.id === wanted.id : sameName(entry.name, name),
    );
    if (there?.is_active) return { entry: there };
    if ("id" in wanted) {
      return {
        error:
          "Bộ phận hoặc hạng mục vừa được đổi. Hãy chọn lại file rồi thử lại.",
      };
    }
    if (!name) return { error: "Nhập tên bộ phận và hạng mục." };
    const saved = await (there
      ? supabase
          .from(table)
          .update({ is_active: true })
          .eq("id", there.id)
          .select("id")
      : add(name));
    if (saved.error) return { error: financeErrorMessage(saved.error) };
    if (saved.data?.length !== 1) return { error: NO_PERMISSION };
    changed = true;
    if (there) there.is_active = true;
    const entry = there ?? {
      id: saved.data[0].id,
      name,
      is_active: true,
      book,
    };
    if (!there) all.push(entry);
    return { entry };
  }

  const places: Place[] = [];
  for (const expense of expenses) {
    const area =
      "name" in expense.department ? areaOf(expense.department.name) : "resort";
    const department = await entryOf(
      expense.department,
      allDepartments,
      allDepartments,
      "departments",
      (name) =>
        supabase
          .from("departments")
          .insert({
            name,
            book: area,
            code: departmentCode(
              name,
              allDepartments.map(({ code }) => code ?? ""),
            ),
          })
          .select("id"),
      area,
    );
    if (department.error !== undefined) return department;
    const { book } = department.entry;
    const own = allKinds.filter((kind) => kind.book === book);
    const category = await entryOf(
      expense.category,
      own,
      allKinds,
      "expense_categories",
      (name) =>
        supabase
          .from("expense_categories")
          .insert({
            name,
            book,
            sort_order: orderOfNew(
              own.map(({ name, sort_order = 0 }) => ({ name, sort_order })),
            ),
          })
          .select("id"),
      book,
    );
    if (category.error !== undefined) return category;
    places.push({
      book,
      department_id: department.entry.id,
      category_id: category.entry.id,
    });
  }
  if (changed) updateTag(CATALOG_TAG);
  return { places };
}
