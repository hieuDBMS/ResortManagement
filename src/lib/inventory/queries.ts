import "server-only";

import { failed, readAll, type Loaded } from "@/lib/finance/queries";
import { INVENTORY_SETUP_MESSAGE } from "@/lib/inventory/errors";
import type { StockMove } from "@/lib/inventory/report";
import type {
  SaleDocument,
  SaleItem,
  SaleLink,
  SaleStock,
} from "@/lib/inventory/sales";
import type {
  Balance,
  CatalogEntry,
  DocumentLine,
  HistoryEntry,
  InventoryCatalogs,
  Item,
  ItemCategory,
  Lot,
  ReportRow,
  StockData,
  StockDocument,
  Supplier,
  UsageRow,
} from "@/lib/inventory/types";
import type { createClient } from "@/lib/supabase/server";

/**
 * Database reads for the inventory, with the user's own session. Screens use the
 * cached versions in `data.ts`.
 */

type Client = Awaited<ReturnType<typeof createClient>>;
type Named = { name: string } | null;

const fail = (error: Parameters<typeof failed>[0]) =>
  failed(error, INVENTORY_SETUP_MESSAGE);

/** Items with what is in stock of them, and the lots that carry a date. */
export async function loadStock(supabase: Client): Promise<Loaded<StockData>> {
  const [items, balances, lots] = await Promise.all([
    readAll((from, to) =>
      supabase
        .from("items")
        .select(
          "id, sku, name, category_id, base_unit, units, min_stock, track_expiry, note, is_active, item_categories (name)",
          { count: "exact" },
        )
        .order("name")
        .order("id")
        .range(from, to),
    ),
    readAll((from, to) =>
      supabase
        .from("stock_balances")
        .select("item_id, warehouse_id, quantity, value", { count: "exact" })
        .order("item_id")
        .order("warehouse_id")
        .range(from, to),
    ),
    readAll((from, to) =>
      supabase
        .from("stock_lots")
        .select("item_id, warehouse_id, lot_no, expiry_date, quantity", {
          count: "exact",
        })
        .order("item_id")
        .order("warehouse_id")
        .order("expiry_date")
        .order("lot_no")
        .range(from, to),
    ),
  ]);
  const error = items.error ?? balances.error ?? lots.error;
  if (error) return fail(error);
  type RawItem = Omit<Item, "category"> & { item_categories: Named };
  return {
    data: {
      items: (items.data as RawItem[]).map(({ item_categories, ...item }) => ({
        ...item,
        category: item_categories?.name ?? "—",
      })),
      balances: balances.data as Balance[],
      lots: lots.data as Lot[],
    },
    error: null,
  };
}

/** Warehouses and item categories, also those out of use. */
export async function loadInventoryCatalogs(
  supabase: Client,
): Promise<Loaded<InventoryCatalogs>> {
  const [warehouses, categories] = await Promise.all([
    supabase
      .from("warehouses")
      .select("id, name, is_active")
      .order("sort_order")
      .order("name"),
    supabase
      .from("item_categories")
      .select("id, name, is_active, expense_category_id")
      .order("sort_order")
      .order("name"),
  ]);
  const error = warehouses.error ?? categories.error;
  if (error) return fail(error);
  return {
    data: {
      warehouses: warehouses.data as CatalogEntry[],
      categories: categories.data as ItemCategory[],
    },
    error: null,
  };
}

export async function loadSuppliers(
  supabase: Client,
): Promise<Loaded<Supplier[]>> {
  const [suppliers, totals] = await Promise.all([
    readAll((from, to) =>
      supabase
        .from("suppliers")
        .select(
          "id, name, tax_code, contact_name, phone, email, address, payment_terms_days, note, is_active",
          { count: "exact" },
        )
        .order("name")
        .order("id")
        .range(from, to),
    ),
    readAll((from, to) =>
      supabase
        .from("supplier_totals")
        .select("supplier_id, purchased, owed, oldest_unpaid", {
          count: "exact",
        })
        .order("supplier_id")
        .range(from, to),
    ),
  ]);
  const error = suppliers.error ?? totals.error;
  if (error) return fail(error);
  type Totals = Pick<Supplier, "purchased" | "owed" | "oldest_unpaid">;
  const byId = new Map(
    (totals.data as Array<Totals & { supplier_id: string }>).map(
      ({ supplier_id, ...rest }) => [supplier_id, rest],
    ),
  );
  const none: Totals = { purchased: 0, owed: 0, oldest_unpaid: null };
  return {
    data: (suppliers.data as Supplier[]).map((supplier) => ({
      ...supplier,
      ...(byId.get(supplier.id) ?? none),
    })),
    error: null,
  };
}

const DOCUMENT_COLUMNS = `id, number, type, doc_date, reason, note, total_value, void_reason,
  warehouse_id, to_warehouse_id, supplier_id, department_id,
  source:warehouses!stock_documents_warehouse_id_fkey (name),
  target:warehouses!stock_documents_to_warehouse_id_fkey (name),
  suppliers (name), departments (name),
  creator:profiles!stock_documents_created_by_fkey (full_name),
  expenses (number, amount, status, category_id, department_id, account_id, payment_method_id),
  stock_document_lines (position, item_id, unit, factor, quantity, base_quantity,
    booked_quantity, value, lot_no, expiry_date, items (name, sku, base_unit))`;

type RawLine = Omit<DocumentLine, "item" | "sku" | "base_unit"> & {
  items: { name: string; sku: string; base_unit: string } | null;
};
type RawDocument = Omit<
  StockDocument,
  | "warehouse"
  | "to_warehouse"
  | "supplier"
  | "department"
  | "created_by_name"
  | "expense"
  | "lines"
> & {
  source: Named;
  target: Named;
  suppliers: Named;
  departments: Named;
  creator: { full_name: string } | null;
  expenses: Array<NonNullable<StockDocument["expense"]>>;
  stock_document_lines: RawLine[];
};

function toDocument(raw: RawDocument): StockDocument {
  const {
    source,
    target,
    suppliers,
    departments,
    creator,
    expenses,
    stock_document_lines,
    ...rest
  } = raw;
  return {
    ...rest,
    warehouse: source?.name ?? "—",
    to_warehouse: target?.name ?? null,
    supplier: suppliers?.name ?? null,
    department: departments?.name ?? null,
    created_by_name: creator?.full_name || null,
    expense: expenses[0] ?? null,
    lines: stock_document_lines
      .map(({ items, ...line }) => ({
        ...line,
        item: items?.name ?? "—",
        sku: items?.sku ?? "",
        base_unit: items?.base_unit ?? line.unit,
      }))
      .sort((a, b) => a.position - b.position),
  };
}

export async function listDocuments(
  supabase: Client,
  period: { from: string; to: string },
): Promise<Loaded<StockDocument[]>> {
  const { data, error } = await readAll((from, to) =>
    supabase
      .from("stock_documents")
      .select(DOCUMENT_COLUMNS, { count: "exact" })
      .gte("doc_date", period.from)
      .lte("doc_date", period.to)
      .order("doc_date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to),
  );
  if (error) return fail(error);
  return { data: (data as RawDocument[]).map(toDocument), error: null };
}

/** What decides which goods a bill takes (FR-I15): items, choices, warehouse, start day. */
export async function loadSaleStock(
  supabase: Client,
): Promise<Loaded<SaleStock>> {
  const [items, balances, links, settings, warehouses] = await Promise.all([
    readAll((from, to) =>
      supabase
        .from("items")
        .select("id, name, sku, base_unit, units, is_active", {
          count: "exact",
        })
        .order("name")
        .order("id")
        .range(from, to),
    ),
    readAll((from, to) =>
      supabase
        .from("stock_balances")
        .select("item_id, warehouse_id, quantity, value", { count: "exact" })
        .order("item_id")
        .order("warehouse_id")
        .range(from, to),
    ),
    readAll((from, to) =>
      supabase
        .from("sale_items")
        .select("key, name, unit, item_id, quantity", { count: "exact" })
        .order("key")
        .range(from, to),
    ),
    supabase
      .from("app_settings")
      .select("sale_warehouse_id, sale_stock_from")
      .eq("id", 1)
      .single(),
    supabase
      .from("warehouses")
      .select("id, name")
      .eq("is_active", true)
      .order("sort_order")
      .order("name"),
  ]);
  const error =
    items.error ??
    balances.error ??
    links.error ??
    settings.error ??
    warehouses.error;
  if (error) return fail(error);
  const chosen = settings.data!.sale_warehouse_id;
  const active = warehouses.data ?? [];
  return {
    data: {
      items: items.data as SaleItem[],
      balances: balances.data as Balance[],
      links: links.data as SaleLink[],
      // The same choice as set_income_stock().
      warehouses: active,
      warehouse: active.find(({ id }) => id === chosen) ?? active[0] ?? null,
      from: settings.data!.sale_stock_from,
    },
    error: null,
  };
}

const SALE_DOCUMENT_COLUMNS =
  "id, number, income_id, doc_date, lines:stock_document_lines (item_id, quantity:base_quantity)";

/** The goods issues that belong to incomes, by the days they were sold. */
export async function listSaleDocuments(
  supabase: Client,
  period: { from: string; to: string },
): Promise<Loaded<SaleDocument[]>> {
  const { data, error } = await readAll((from, to) =>
    supabase
      .from("stock_documents")
      .select(SALE_DOCUMENT_COLUMNS, { count: "exact" })
      .not("income_id", "is", null)
      .is("voided_at", null)
      .gte("doc_date", period.from)
      .lte("doc_date", period.to)
      .order("id")
      .range(from, to),
  );
  if (error) return fail(error);
  return { data: data as SaleDocument[], error: null };
}

/** The goods issues of some incomes: ids travel in the address, so 100 at a time. */
export async function listSaleDocumentsOf(
  supabase: Client,
  incomeIds: string[],
): Promise<Loaded<SaleDocument[]>> {
  const batches = Array.from(
    { length: Math.ceil(incomeIds.length / 100) },
    (_, i) => incomeIds.slice(i * 100, (i + 1) * 100),
  );
  const results = await Promise.all(
    batches.map((ids) =>
      supabase
        .from("stock_documents")
        .select(SALE_DOCUMENT_COLUMNS)
        .in("income_id", ids)
        .is("voided_at", null),
    ),
  );
  const error = results.find((result) => result.error)?.error;
  if (error) return fail(error);
  return {
    data: results.flatMap((result) => (result.data ?? []) as SaleDocument[]),
    error: null,
  };
}

/** Movements shown on the stock card of an item. */
export const HISTORY_LIMIT = 60;

/** The last movements of an item, newest first; cancelled documents left out. */
export async function loadHistory(
  supabase: Client,
  itemId: string,
): Promise<Loaded<HistoryEntry[]>> {
  const { data, error } = await supabase
    .from("stock_movements")
    .select(
      `id, movement_date, quantity, value, expiry_date, warehouses (name),
      stock_documents!inner (number, type, reason, voided_at, departments (name), suppliers (name))`,
    )
    .eq("item_id", itemId)
    .is("stock_documents.voided_at", null)
    .order("movement_date", { ascending: false })
    .order("id", { ascending: false })
    .range(0, HISTORY_LIMIT - 1);
  if (error) return fail(error);
  type Raw = {
    id: number;
    movement_date: string;
    quantity: number;
    value: number;
    expiry_date: string | null;
    warehouses: Named;
    stock_documents: {
      number: string;
      type: HistoryEntry["type"];
      reason: string | null;
      departments: Named;
      suppliers: Named;
    };
  };
  return {
    data: (data as unknown as Raw[]).map((row) => ({
      id: row.id,
      date: row.movement_date,
      quantity: row.quantity,
      value: row.value,
      warehouse: row.warehouses?.name ?? "—",
      number: row.stock_documents.number,
      type: row.stock_documents.type,
      reason: row.stock_documents.reason,
      party:
        row.stock_documents.departments?.name ??
        row.stock_documents.suppliers?.name ??
        null,
      expiry_date: row.expiry_date,
    })),
    error: null,
  };
}

/**
 * Every movement of a period, deleted documents left out, and the first day with any
 * (FR-D12).
 */
export async function loadStockMoves(
  supabase: Client,
  from: string,
  to: string,
): Promise<Loaded<{ moves: StockMove[]; start: string | null }>> {
  const [moves, first] = await Promise.all([
    readAll((start, end) =>
      supabase
        .from("stock_movements")
        .select(
          "id, item_id, movement_date, quantity, stock_documents!inner (type, reason, voided_at)",
          { count: "exact" },
        )
        .is("stock_documents.voided_at", null)
        .neq("stock_documents.type", "transfer")
        .gte("movement_date", from)
        .lte("movement_date", to)
        .order("id")
        .range(start, end),
    ),
    supabase
      .from("stock_movements")
      .select("movement_date, stock_documents!inner (voided_at)")
      .is("stock_documents.voided_at", null)
      .order("movement_date")
      .range(0, 0),
  ]);
  const error = moves.error ?? first.error;
  if (error) return fail(error);
  type Raw = {
    item_id: string;
    movement_date: string;
    quantity: number;
    stock_documents: Pick<StockMove, "type" | "reason">;
  };
  return {
    data: {
      moves: (moves.data as unknown as Raw[]).map((row) => ({
        item_id: row.item_id,
        date: row.movement_date,
        quantity: row.quantity,
        type: row.stock_documents.type,
        reason: row.stock_documents.reason,
      })),
      start: first.data?.[0]?.movement_date ?? null,
    },
    error: null,
  };
}

export type StockReport = { rows: ReportRow[]; usage: UsageRow[] };

/** Opening stock, in, out and closing stock of a period (FR-I09). */
export async function loadStockReport(
  supabase: Client,
  from: string,
  to: string,
  warehouse: string | null,
): Promise<Loaded<StockReport>> {
  const args = {
    p_from: from,
    p_to: to,
    ...(warehouse ? { p_warehouse: warehouse } : {}),
  };
  const [rows, usage] = await Promise.all([
    readAll((first, last) =>
      supabase
        .rpc("stock_report", args, { get: true, count: "exact" })
        .order("item_id")
        .range(first, last),
    ),
    supabase.rpc("stock_usage", args, { get: true }),
  ]);
  const error = rows.error ?? usage.error;
  if (error) return fail(error);
  return {
    data: {
      rows: rows.data as ReportRow[],
      usage: (usage.data ?? []) as UsageRow[],
    },
    error: null,
  };
}
