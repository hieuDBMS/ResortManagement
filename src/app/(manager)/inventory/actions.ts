"use server";

import { updateTag } from "next/cache";

import type { FormState } from "@/app/(manager)/finance/actions";
import { managerClient } from "@/lib/auth";
import { FINANCE_TAG, INVENTORY_TAG } from "@/lib/cache";
import { parseIds, requestIdOf } from "@/lib/finance/forms";
import { elsewhereNote, isIsoDate, todayInResort } from "@/lib/finance/period";
import {
  INVENTORY_NO_PERMISSION,
  inventoryErrorMessage,
} from "@/lib/inventory/errors";
import { parseDocument, parseItem, parseSupplier } from "@/lib/inventory/forms";
import { MAX_IMPORT_ROWS, type NewItem } from "@/lib/inventory/import";
import { parseSaleLinks, type SaleLink } from "@/lib/inventory/sales";
import { DOCUMENT_LABELS } from "@/lib/inventory/types";

/**
 * Writes of the inventory. Each checks that the caller is a manager and writes
 * with the caller's own session. Stock only changes through the database
 * functions post_stock_document and void_stock_document (ADR 0014).
 */

const NO_PERMISSION: FormState = { message: INVENTORY_NO_PERMISSION };
const NOT_FOUND: FormState = {
  message: "Không tìm thấy bản ghi. Tải lại trang rồi thử lại.",
};

export type InventoryTable =
  "items" | "suppliers" | "warehouses" | "item_categories";
const TABLES: InventoryTable[] = [
  "items",
  "suppliers",
  "warehouses",
  "item_categories",
];

/**
 * Adds or changes one row of a catalogue. A new row takes the id that its form
 * chose, so saving again after a lost answer finds it instead of adding another.
 */
async function saveRow(
  table: InventoryTable,
  id: string | null,
  values: Record<string, unknown>,
  requestId: string | null,
  message: string,
): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return NO_PERMISSION;
  const query = supabase.from(table);
  // Checked by the parsers; the tables share no type.
  const { data, error } = await (
    id
      ? query.update(values as never).eq("id", id)
      : query.insert({
          ...values,
          ...(requestId ? { id: requestId } : {}),
        } as never)
  ).select("id");
  if (error) {
    // Postgres checks the primary key first, so this is our own earlier save.
    const again =
      !id &&
      requestId &&
      error.code === "23505" &&
      error.message.includes(`${table}_pkey`);
    if (!again) return { message: inventoryErrorMessage(error) };
    updateTag(INVENTORY_TAG);
    return { ok: true, id: requestId, message };
  }
  if (data.length !== 1) return NOT_FOUND;
  updateTag(INVENTORY_TAG);
  return { ok: true, id: data[0].id, message };
}

export async function saveItem(formData: FormData): Promise<FormState> {
  const parsed = parseItem(formData);
  if (parsed.errors) return { errors: parsed.errors };
  const { id, ...values } = parsed.data;
  return saveRow(
    "items",
    id,
    values,
    requestIdOf(formData),
    id ? `Đã lưu "${values.name}".` : `Đã thêm "${values.name}".`,
  );
}

export async function saveSupplier(formData: FormData): Promise<FormState> {
  const parsed = parseSupplier(formData);
  if (parsed.errors) return { errors: parsed.errors };
  const { id, ...values } = parsed.data;
  return saveRow(
    "suppliers",
    id,
    values,
    requestIdOf(formData),
    id ? `Đã lưu "${values.name}".` : `Đã thêm "${values.name}".`,
  );
}

/** Adds, renames, or takes in and out of use a warehouse or item category. */
export async function saveCatalogEntry(
  table: "warehouses" | "item_categories",
  entry: { id?: string; name: string; is_active: boolean },
): Promise<FormState> {
  if (table !== "warehouses" && table !== "item_categories") return NOT_FOUND;
  const name = String(entry.name ?? "")
    .trim()
    .slice(0, 100);
  if (!name) return { message: "Nhập tên." };
  return saveRow(
    table,
    entry.id ?? null,
    {
      name,
      is_active: entry.is_active !== false,
      // New ones come after those that are there.
      ...(entry.id ? {} : { sort_order: 100 }),
    },
    null,
    `Đã lưu "${name}".`,
  );
}

/** Takes one entry of a catalogue in or out of use. */
export async function setInUse(
  table: InventoryTable,
  id: string,
  inUse: boolean,
): Promise<FormState> {
  if (!TABLES.includes(table)) return NOT_FOUND;
  return saveRow(
    table,
    id,
    { is_active: inUse === true },
    null,
    inUse ? "Đã dùng lại." : "Đã ngừng dùng. Dữ liệu cũ giữ nguyên.",
  );
}

/**
 * How sold goods leave the stock (FR-I15): what the lines of a bill are, the warehouse,
 * and the day from which bills take goods by themselves.
 */
export async function saveSaleRules(rules: {
  links: SaleLink[];
  warehouse_id: string;
  from: string;
}): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return NO_PERMISSION;
  const links = parseSaleLinks(JSON.stringify(rules.links));
  if (!links) return { message: "Lựa chọn bị lỗi. Tải lại trang." };
  const warehouse = parseIds([rules.warehouse_id])?.[0];
  if (!warehouse) return { message: "Chọn kho." };
  if (!isIsoDate(rules.from)) return { message: "Chọn ngày bắt đầu." };

  const settings = await supabase
    .from("app_settings")
    .update({ sale_warehouse_id: warehouse, sale_stock_from: rules.from })
    .eq("id", 1)
    .select("id");
  if (settings.error) return { message: inventoryErrorMessage(settings.error) };
  if (settings.data.length !== 1) return NOT_FOUND;
  if (links.length > 0) {
    const { error } = await supabase
      .from("sale_items")
      .upsert(links, { onConflict: "key" });
    if (error) return { message: inventoryErrorMessage(error) };
  }
  updateTag(INVENTORY_TAG);
  return { ok: true, message: "Đã lưu món trừ kho." };
}

/**
 * Deletes an entry that nothing refers to (FR-I12). The foreign keys decide:
 * `inUse` says that it can only be taken out of use.
 */
export async function deleteEntry(
  table: InventoryTable,
  id: string,
): Promise<FormState & { inUse?: boolean }> {
  if (!TABLES.includes(table)) return NOT_FOUND;
  const supabase = await managerClient();
  if (!supabase) return NO_PERMISSION;
  const { data, error } = await supabase
    .from(table)
    .delete()
    .eq("id", id)
    .select("id");
  if (error) {
    return {
      message: inventoryErrorMessage(error),
      ...(error.code === "23503" ? { inUse: true } : {}),
    };
  }
  updateTag(INVENTORY_TAG);
  if (data.length !== 1) return NOT_FOUND;
  return { ok: true, message: "Đã xóa." };
}

/**
 * Adds the new items of an Excel file, all or none (FR-I14). The browser chose
 * their ids, so sending them again after a lost answer adds nothing.
 */
export async function importItems(items: NewItem[]): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return NO_PERMISSION;
  if (
    !Array.isArray(items) ||
    items.length === 0 ||
    items.length > MAX_IMPORT_ROWS
  ) {
    return { message: `Mỗi lần thêm từ 1 đến ${MAX_IMPORT_ROWS} mặt hàng.` };
  }
  const rows = [];
  for (const item of items) {
    // The same checks as the form of one item.
    const formData = new FormData();
    for (const name of [
      "id",
      "sku",
      "name",
      "category_id",
      "base_unit",
      "min_stock",
    ] as const) {
      formData.set(name, String(item?.[name] ?? ""));
    }
    formData.set("units", JSON.stringify(item?.units ?? []));
    if (item?.track_expiry === true) formData.set("track_expiry", "on");
    const parsed = parseItem(formData);
    const id = parsed.data?.id;
    if (!parsed.data || !id) {
      const why = Object.values(parsed.errors ?? {})[0] ?? "dữ liệu bị lỗi.";
      return { message: `"${String(item?.name ?? "?")}": ${why}` };
    }
    rows.push({ ...parsed.data, id });
  }
  const { error } = await supabase.from("items").insert(rows);
  const again = error?.code === "23505" && error.message.includes("items_pkey");
  if (error && !again) return { message: inventoryErrorMessage(error) };
  updateTag(INVENTORY_TAG);
  return { ok: true, message: `Đã thêm ${rows.length} mặt hàng.` };
}

/** Records a receipt, issue, transfer or count (FR-I03 to FR-I06, FR-I10). */
export async function postDocument(formData: FormData): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return NO_PERMISSION;
  const parsed = parseDocument(
    String(formData.get("document") ?? ""),
    todayInResort(),
  );
  if (parsed.errors) {
    return { errors: parsed.errors, message: parsed.errors.form };
  }

  const { data, error } = await supabase.rpc("post_stock_document", {
    p: parsed.data,
  });
  if (error) {
    // The stock changed under the form: show the figures of now next to it.
    if (error.code === "P0001") updateTag(INVENTORY_TAG);
    return { message: inventoryErrorMessage(error) };
  }
  updateTag(INVENTORY_TAG);
  const saved = data as {
    id: string;
    number: string;
    expense_number: string | null;
  };
  const edited = parsed.data.replaces !== null;
  const elsewhere = elsewhereNote(parsed.data.doc_date, todayInResort());
  // Editing can also have deleted the expense of the old version.
  if (saved.expense_number || edited) updateTag(FINANCE_TAG);
  return {
    ok: true,
    id: saved.id,
    message:
      `${edited ? "Đã sửa, thay bằng" : "Đã ghi"} ${DOCUMENT_LABELS[parsed.data.type].title.toLowerCase()} ${saved.number}` +
      (saved.expense_number ? ` và khoản chi ${saved.expense_number}.` : "."),
    ...(elsewhere ? { elsewhere } : {}),
  };
}

/**
 * Deletes a document (FR-I10): the goods go back to where they were. It leaves
 * the lists but stays readable under "Đã xóa", with the reason if one is given.
 */
export async function voidDocument(
  id: string,
  reason: string,
  deleteExpense: boolean,
): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return NO_PERMISSION;
  const words = String(reason ?? "").trim() || "Không ghi lý do";
  const { error } = await supabase.rpc("void_stock_document", {
    p_id: id,
    p_reason: words.slice(0, 500),
    p_delete_expense: deleteExpense === true,
  });
  if (error) return { message: inventoryErrorMessage(error) };
  updateTag(INVENTORY_TAG);
  if (deleteExpense) updateTag(FINANCE_TAG);
  return { ok: true, message: "Đã xóa phiếu và tính lại tồn kho." };
}
