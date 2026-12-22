import type { FieldErrors } from "@/lib/finance/forms";
import { parseVND } from "@/lib/format";
import { TRANSLATED } from "@/lib/menu/languages";
import { readOptions, type MenuOptionGroup } from "@/lib/menu/options";
import {
  MENU_TAGS,
  type MenuTag,
  type MenuText,
  type PlaceKind,
} from "@/lib/menu/types";

/**
 * Reads and checks the menu's forms (FR-Q01, FR-Q02, FR-Q07). The database checks the
 * same rules again; these put a message next to the field first.
 */

type Parsed<T, K extends string> =
  | { data: T; errors?: undefined }
  | { data?: undefined; errors: FieldErrors<K> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The highest price a dish may have: anything above is a typo. */
const MAX_PRICE = 100_000_000;
const IMAGE_PATH = /^[0-9a-f-]{36}\/[0-9]{10,16}$/;

const text = (formData: FormData, name: string, max = 600) =>
  String(formData.get(name) ?? "")
    .trim()
    .slice(0, max);

const idOf = (formData: FormData, name: string) => {
  const value = text(formData, name);
  return UUID.test(value) ? value : null;
};

function result<T, K extends string>(
  data: T,
  errors: FieldErrors<K>,
): Parsed<T, K> {
  return Object.keys(errors).length > 0 ? { errors } : { data };
}

/** `name_vi`, `name_en`, ... as {"vi": ..., "en": ...}, leaving out empty ones. */
export function readTexts(
  formData: FormData,
  field: string,
  max: number,
): MenuText {
  const out: MenuText = {};
  for (const code of ["vi", ...TRANSLATED.map((l) => l.code)]) {
    const value = text(formData, `${field}_${code}`, max);
    if (value) out[code] = value;
  }
  return out;
}

/** The sort order: a whole number, 100 when left empty. */
function sortOrder(formData: FormData): number {
  const typed = text(formData, "sort_order");
  const value = Number(typed);
  return typed && Number.isInteger(value) && Math.abs(value) < 100_000
    ? value
    : 100;
}

export type MenuItemInput = {
  id: string | null;
  category_id: string;
  name: MenuText;
  description: MenuText;
  price: number;
  tags: MenuTag[];
  options: MenuOptionGroup[];
  image_path: string | null;
  is_available: boolean;
  is_active: boolean;
  sort_order: number;
};
export type MenuItemField =
  "name_vi" | "category_id" | "price" | "image" | "options";

/** The groups of choices as the form sends them; null when they break a rule. */
function readOptionsField(formData: FormData): MenuOptionGroup[] | null {
  const text = String(formData.get("options") ?? "").trim();
  if (!text) return [];
  try {
    return readOptions(JSON.parse(text));
  } catch {
    return null;
  }
}

export function parseMenuItem(
  formData: FormData,
): Parsed<MenuItemInput, MenuItemField> {
  const errors: FieldErrors<MenuItemField> = {};
  const name = readTexts(formData, "name", 120);
  const description = readTexts(formData, "description", 600);
  const category_id = idOf(formData, "category_id");
  const price = parseVND(text(formData, "price"));
  const image = text(formData, "image_path");
  const options = readOptionsField(formData);

  if (!name.vi) errors.name_vi = "Nhập tên món bằng tiếng Việt.";
  if (!category_id) errors.category_id = "Chọn nhóm món.";
  if (price === null || price < 0 || price > MAX_PRICE) {
    errors.price = "Nhập giá bằng đồng, ví dụ 65000.";
  }
  if (image && !IMAGE_PATH.test(image)) errors.image = "Ảnh chưa hợp lệ.";
  if (!options) {
    errors.options =
      "Mỗi nhóm cần tên và ít nhất một lựa chọn có tên; giá thêm từ 0 đến 10 triệu đồng.";
  }

  return result(
    {
      id: idOf(formData, "id"),
      category_id: category_id ?? "",
      name,
      description,
      price: price ?? 0,
      tags: formData
        .getAll("tags")
        .filter((tag): tag is MenuTag => MENU_TAGS.includes(tag as MenuTag)),
      options: options ?? [],
      image_path: image || null,
      is_available: formData.get("sold_out") !== "on",
      is_active: formData.get("hidden") !== "on",
      sort_order: sortOrder(formData),
    },
    errors,
  );
}

export type MenuCategoryInput = {
  id: string | null;
  name: MenuText;
  is_active: boolean;
  sort_order: number;
};

export function parseMenuCategory(
  formData: FormData,
): Parsed<MenuCategoryInput, "name_vi"> {
  const name = readTexts(formData, "name", 80);
  return result(
    {
      id: idOf(formData, "id"),
      name,
      is_active: formData.get("hidden") !== "on",
      sort_order: sortOrder(formData),
    },
    name.vi ? {} : { name_vi: "Nhập tên nhóm bằng tiếng Việt." },
  );
}

/** Most tables or rooms added at once. */
export const MAX_NEW_PLACES = 100;

/**
 * "1-12", "1, 2, 5", "A1-A4", "VIP": the labels of the tables or rooms to add. A range
 * keeps a prefix and the width of its numbers ("01-03" → 01, 02, 03).
 */
export function expandLabels(input: string): string[] | null {
  const labels: string[] = [];
  for (const part of input.split(/[,;\n]/).map((p) => p.trim())) {
    if (!part) continue;
    const range = part.match(/^(.*?)(\d+)\s*[-–]\s*\1?(\d+)$/);
    if (range) {
      const [, prefix, first, last] = range;
      const from = Number(first);
      const to = Number(last);
      if (to < from || to - from >= MAX_NEW_PLACES) return null;
      for (let n = from; n <= to; n++) {
        labels.push(prefix + String(n).padStart(first.length, "0"));
      }
    } else {
      labels.push(part);
    }
  }
  const unique = [...new Set(labels)];
  if (
    unique.length === 0 ||
    unique.length > MAX_NEW_PLACES ||
    unique.some((label) => label.length > 40)
  ) {
    return null;
  }
  return unique;
}

export type NewPlaces = { kind: PlaceKind; labels: string[] };

export function parseNewPlaces(
  formData: FormData,
): Parsed<NewPlaces, "labels" | "kind"> {
  const kind = text(formData, "kind");
  const labels = expandLabels(text(formData, "labels", 2000));
  const errors: FieldErrors<"labels" | "kind"> = {};
  if (kind !== "table" && kind !== "room") errors.kind = "Chọn bàn hoặc phòng.";
  if (!labels) {
    errors.labels = `Nhập số bàn hoặc phòng, ví dụ 1-12 hoặc 101, 102, VIP (tối đa ${MAX_NEW_PLACES}).`;
  }
  return result({ kind: kind as PlaceKind, labels: labels ?? [] }, errors);
}
