import { MAX_ITEMS, parseQuantity } from "@/lib/finance/items";
import { isIsoDate } from "@/lib/finance/period";
import { titleFor, type PurchaseItem } from "@/lib/purchasing/types";

/** Reads and checks a purchase request. The database checks the items again. */

export const MAX_PRICE = 100_000_000_000;
const MAX_URL = 2000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A web address as typed or pasted, or null. Only http(s): the address is shown
 * as a link, and "javascript:" would run in the browser of whoever clicks.
 */
export function cleanUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text || /\s/.test(text)) return null;
  try {
    const url = new URL(
      /^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`,
    );
    if (!/^https?:$/.test(url.protocol) || !url.hostname.includes(".")) {
      return null;
    }
    // Marks of the advert or the person who shared it.
    for (const name of [...url.searchParams.keys()]) {
      if (/^(utm_.*|fbclid|gclid)$/i.test(name)) url.searchParams.delete(name);
    }
    return url.href.length <= MAX_URL ? url.href : null;
  } catch {
    return null;
  }
}

const isPrice = (value: unknown): value is number =>
  Number.isInteger(value) &&
  (value as number) >= 0 &&
  (value as number) <= MAX_PRICE;

/** What the form sends: a quantity as typed. */
export type SentRequest = {
  id: string | null;
  version: number | null;
  title: string;
  reason: string;
  department_id: string;
  needed_by: string;
  items: Array<
    Omit<PurchaseItem, "quantity" | "url"> & {
      quantity: string;
      url: string;
    }
  >;
};

export type RequestInput = {
  id: string | null;
  version: number | null;
  title: string;
  reason: string | null;
  department_id: string | null;
  needed_by: string | null;
  items: PurchaseItem[];
};

export type RequestErrors = Partial<
  Record<"title" | "needed_by" | "items", string>
>;

function parseItem(
  value: unknown,
  index: number,
): PurchaseItem | { error: string } {
  const item = (value ?? {}) as Record<string, unknown>;
  const text = (name: string, length: number) =>
    typeof item[name] === "string"
      ? (item[name] as string).trim().slice(0, length)
      : "";
  const name = text("name", 200);
  const row = name ? `"${name}"` : `Dòng ${index + 1}`;
  if (!name) return { error: `${row}: nhập tên hàng.` };
  const quantity = parseQuantity(String(item.quantity ?? ""));
  if (quantity === null) {
    return { error: `${row}: số lượng phải lớn hơn 0, tối đa 2 số lẻ.` };
  }
  const price = item.unit_price ?? null;
  if (price !== null && !isPrice(price)) {
    return { error: `${row}: đơn giá không hợp lệ.` };
  }
  const url = cleanUrl(item.url);
  if (text("url", MAX_URL + 1) && !url) {
    return { error: `${row}: link không hợp lệ.` };
  }
  const image = cleanUrl(item.image_url);
  return {
    name,
    quantity,
    unit: text("unit", 20),
    unit_price: price,
    url,
    image_url: image?.startsWith("https://") ? image : null,
    note: text("note", 300),
  };
}

export function parseRequest(
  json: string,
):
  | { data: RequestInput; errors?: undefined }
  | { data?: undefined; errors: RequestErrors } {
  let raw: Record<string, unknown>;
  try {
    raw = (JSON.parse(json) ?? {}) as Record<string, unknown>;
  } catch {
    raw = {};
  }
  const text = (name: string) =>
    typeof raw[name] === "string" ? (raw[name] as string).trim() : "";
  const id = (name: string) => (UUID.test(text(name)) ? text(name) : null);

  const errors: RequestErrors = {};
  const sent = Array.isArray(raw.items) ? raw.items : [];
  const items: PurchaseItem[] = [];
  if (sent.length === 0) errors.items = "Thêm ít nhất một món cần mua.";
  else if (sent.length > MAX_ITEMS) {
    errors.items = `Tối đa ${MAX_ITEMS} món trong một đề xuất.`;
  } else {
    for (const [index, value] of sent.entries()) {
      const item = parseItem(value, index);
      if ("error" in item) {
        errors.items = item.error;
        break;
      }
      items.push(item);
    }
  }
  const needed_by = text("needed_by") || null;
  if (needed_by && !isIsoDate(needed_by))
    errors.needed_by = "Ngày không hợp lệ.";
  if (Object.keys(errors).length > 0) return { errors };

  return {
    data: {
      id: id("id"),
      version: Number.isInteger(raw.version) ? (raw.version as number) : null,
      title: (text("title") || titleFor(items.map((i) => i.name))).slice(
        0,
        200,
      ),
      reason: text("reason").slice(0, 1000) || null,
      department_id: id("department_id"),
      needed_by,
      items,
    },
  };
}
