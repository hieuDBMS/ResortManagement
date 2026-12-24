import type { SupabaseClient } from "@supabase/supabase-js";

import { failed, readAll, type Loaded } from "@/lib/finance/queries";
import type {
  Dish,
  GuestPlace,
  MenuCategory,
  MenuItem,
  MenuPlace,
  OrderStatus,
  PublicMenu,
} from "@/lib/menu/types";
import type { Database } from "@/types/database";

/** Reads of the menu module. The screens call them through data.ts. */

type Client = SupabaseClient<Database>;

export const MENU_SETUP_MESSAGE =
  "Chưa có bảng thực đơn trong cơ sở dữ liệu. Chạy migration menu_orders (npm run db:push) rồi tải lại trang.";

const ITEM_COLUMNS =
  "id, category_id, name, description, price, image_path, tags, options, is_available, is_active, sort_order, updated_at";

/**
 * Categories and dishes. With `activeOnly`, what guests see: what a manager took off
 * the menu is left out, and so is a dish whose category is off.
 */
export async function loadMenu(
  supabase: Client,
  activeOnly: boolean,
): Promise<Loaded<PublicMenu>> {
  const categoriesQuery = supabase
    .from("menu_categories")
    .select("id, name, sort_order, is_active");
  const [categories, items] = await Promise.all([
    activeOnly ? categoriesQuery.eq("is_active", true) : categoriesQuery,
    readAll((from, to) => {
      const query = supabase
        .from("menu_items")
        .select(ITEM_COLUMNS, { count: "exact" });
      return (activeOnly ? query.eq("is_active", true) : query)
        .order("sort_order")
        .order("id")
        .range(from, to);
    }),
  ]);
  const error = categories.error ?? items.error;
  if (error) return failed(error, MENU_SETUP_MESSAGE);

  const sortedCategories = (categories.data as MenuCategory[]).sort(
    (a, b) =>
      a.sort_order - b.sort_order ||
      (a.name.vi ?? "").localeCompare(b.name.vi ?? "", "vi"),
  );
  const shown = new Set(sortedCategories.map((category) => category.id));
  return {
    data: {
      categories: sortedCategories,
      items: (items.data as MenuItem[]).filter(
        (item) => !activeOnly || shown.has(item.category_id),
      ),
    },
    error: null,
  };
}

/** What the guests can order, by its Vietnamese name. */
export async function loadDishes(supabase: Client): Promise<Loaded<Dish[]>> {
  const dishes = await readAll((from, to) =>
    supabase
      .from("menu_items")
      .select("name:name->>vi, price", { count: "exact" })
      .eq("is_active", true)
      .order("sort_order")
      .order("id")
      .range(from, to),
  );
  if (dishes.error) return failed(dishes.error, MENU_SETUP_MESSAGE);
  return { data: dishes.data as Dish[], error: null };
}

/** The table or room of a QR code, or null for an unknown one. */
export async function loadPlace(
  supabase: Client,
  token: string,
): Promise<Loaded<GuestPlace | null>> {
  const { data, error } = await supabase.rpc(
    "menu_place",
    { p_token: token },
    { get: true },
  );
  if (error) return failed(error, MENU_SETUP_MESSAGE);
  return { data: data?.[0] ?? null, error: null };
}

export async function loadPlaces(
  supabase: Client,
): Promise<Loaded<MenuPlace[]>> {
  const { data, error } = await supabase
    .from("menu_places")
    .select("id, kind, label, token, is_active, sort_order")
    .order("kind")
    .order("sort_order")
    .order("label");
  if (error) return failed(error, MENU_SETUP_MESSAGE);
  // "Bàn 2" before "Bàn 10".
  return {
    data: data.sort(
      (a, b) =>
        a.kind.localeCompare(b.kind) ||
        a.sort_order - b.sort_order ||
        a.label.localeCompare(b.label, "vi", { numeric: true }),
    ),
    error: null,
  };
}

export async function loadOrderingOpen(
  supabase: Client,
): Promise<Loaded<boolean>> {
  const { data, error } = await supabase
    .from("menu_settings")
    .select("ordering_open")
    .eq("id", 1)
    .maybeSingle();
  if (error) return failed(error, MENU_SETUP_MESSAGE);
  return { data: data?.ordering_open ?? true, error: null };
}

/** How many orders came in on `day`, by status, for the overview (FR-D11). */
export async function loadOrderCounts(
  supabase: Client,
  day: string,
): Promise<Loaded<Partial<Record<OrderStatus, number>>>> {
  const orders = await readAll((from, to) =>
    supabase
      .from("menu_orders")
      .select("status", { count: "exact" })
      .eq("order_day", day)
      .order("number")
      .range(from, to),
  );
  if (orders.error) return failed(orders.error, MENU_SETUP_MESSAGE);
  const counts: Partial<Record<OrderStatus, number>> = {};
  for (const { status } of orders.data as Array<{ status: OrderStatus }>) {
    counts[status] = (counts[status] ?? 0) + 1;
  }
  return { data: counts, error: null };
}
