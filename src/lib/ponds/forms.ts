import type { FieldErrors } from "@/lib/finance/forms";
import { isIsoDate } from "@/lib/finance/period";
import type { EntryKind, Measure } from "@/lib/ponds/types";
import { MEASURES, MEASURE_ORDER } from "@/lib/ponds/water";
import type { Database } from "@/types/database";

/**
 * Reads and checks the forms of the ponds. The database checks the same again (migration
 * fish_farming); here the person gets a sentence next to the field.
 */

type Tables = Database["public"]["Tables"];
type EntryInsert = Tables["fish_entries"]["Insert"];
type CropUpdate = Tables["fish_crops"]["Update"];

type Parsed<T> =
  | { data: T; errors?: undefined }
  | { data?: undefined; errors: FieldErrors<string> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const text = (form: FormData, name: string) =>
  String(form.get(name) ?? "").trim();
const optional = (form: FormData, name: string, max: number) =>
  text(form, name).slice(0, max) || null;

/**
 * "7,8" and "7.8" are the same: phones offer one key or the other. A dot before three
 * digits groups thousands, as everywhere else in the app: "1.500" is fifteen hundred.
 */
export function readNumber(typed: string): number | null {
  const value = typed.replace(/\s/g, "");
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(value)) {
    return Number(value.replaceAll(".", "").replace(",", "."));
  }
  const plain = value.replace(",", ".");
  return /^(\d+\.?\d*|\.\d+)$/.test(plain) ? Number(plain) : null;
}

/** A number of a form: null when left empty, undefined when it is none. */
function numberOf(
  form: FormData,
  name: string,
  { max, min = 0, digits = 2 }: { max: number; min?: number; digits?: number },
): number | null | undefined {
  const typed = text(form, name);
  if (!typed) return null;
  const value = readNumber(typed);
  if (value === null || value < min || value > max) return undefined;
  return Math.round(value * 10 ** digits) / 10 ** digits;
}

const checked = <T>(data: T, errors: FieldErrors<string>): Parsed<T> =>
  Object.keys(errors).length > 0 ? { errors } : { data };

export const idOf = (form: FormData, name: string) => {
  const value = text(form, name);
  return UUID.test(value) ? value : null;
};

/** A day of a form that is no later than today. */
function dayOf(
  form: FormData,
  name: string,
  today: string,
  errors: FieldErrors<string>,
): string {
  const day = text(form, name);
  if (!isIsoDate(day)) errors[name] = "Chọn ngày.";
  else if (day > today) errors[name] = "Ngày này chưa tới.";
  return day;
}

// ------------------------------------------------------------------ Ponds

export function parsePond(form: FormData): Parsed<{
  name: string;
  area_m2: number;
  depth_m: number;
  acid: "heavy" | "light";
  note: string | null;
}> {
  const errors: FieldErrors<string> = {};
  const name = text(form, "name").slice(0, 40);
  if (!name) errors.name = "Đặt tên cho ao, ví dụ: Ao 1.";
  const area = numberOf(form, "area_m2", { min: 1, max: 1_000_000, digits: 1 });
  if (!area) errors.area_m2 = "Nhập diện tích mặt nước, tính bằng m².";
  const depth = numberOf(form, "depth_m", { min: 0.3, max: 10 });
  if (!depth) errors.depth_m = "Nhập độ sâu từ 0,3 đến 10 m.";
  return checked(
    {
      name,
      area_m2: area!,
      depth_m: depth!,
      acid: text(form, "acid") === "light" ? "light" : "heavy",
      note: optional(form, "note", 500),
    },
    errors,
  );
}

// ------------------------------------------------------------------ Crops

export function parseStart(
  form: FormData,
  today: string,
): Parsed<{ pond_id: string; species: string; started_on: string }> {
  const errors: FieldErrors<string> = {};
  const pond = idOf(form, "pond_id");
  if (!pond) errors.form = "Chọn ao.";
  return checked(
    {
      pond_id: pond!,
      species: text(form, "species").slice(0, 60) || "Cá rô phi",
      started_on: dayOf(form, "started_on", today, errors),
    },
    errors,
  );
}

/** The young fish and what the forecast goes by. */
export function parseStocking(
  form: FormData,
  today: string,
): Parsed<CropUpdate> {
  const errors: FieldErrors<string> = {};
  const stocked_on = dayOf(form, "stocked_on", today, errors);
  const count = numberOf(form, "stocked_count", {
    min: 1,
    max: 100_000_000,
    digits: 0,
  });
  if (!count) errors.stocked_count = "Nhập số con đã thả.";
  // Young fish are sold by "mẫu": so many in a kilo.
  const size = numberOf(form, "size", { min: 0.01, max: 100_000 });
  const grams =
    text(form, "size_unit") === "per_kg" && size ? 1000 / size : size;
  if (!grams || grams < 0.01 || grams > 10_000) {
    errors.size = "Nhập cỡ cá giống.";
  }
  const seed = numberOf(form, "seed_cost", {
    max: 1_000_000_000_000,
    digits: 0,
  });
  if (seed === undefined) errors.seed_cost = "Số tiền chưa đúng.";
  const survival = numberOf(form, "survival_pct", {
    min: 1,
    max: 100,
    digits: 1,
  });
  if (!survival) errors.survival_pct = "Nhập từ 1 đến 100%.";
  const target = numberOf(form, "target_grams", {
    min: 1,
    max: 20_000,
    digits: 1,
  });
  if (!target) errors.target_grams = "Nhập cỡ cá muốn bán, tính bằng gam.";
  const price = numberOf(form, "sale_price", {
    max: 100_000_000,
    digits: 0,
  });
  if (price === undefined) errors.sale_price = "Giá chưa đúng.";
  return checked(
    {
      species: text(form, "species").slice(0, 60) || "Cá rô phi",
      stocked_on,
      stocked_count: count,
      stocked_grams: grams ? Math.round(grams * 100) / 100 : grams,
      seed_cost: seed,
      seed_source: optional(form, "seed_source", 200),
      survival_pct: survival!,
      target_grams: target!,
      sale_price: price || null,
    },
    errors,
  );
}

export function parseEnd(
  form: FormData,
  today: string,
): Parsed<{ ended_on: string; lessons: string | null }> {
  const errors: FieldErrors<string> = {};
  return checked(
    {
      ended_on: dayOf(form, "ended_on", today, errors),
      lessons: optional(form, "lessons", 4000),
    },
    errors,
  );
}

// ------------------------------------------------------------------ The log

const KINDS: EntryKind[] = [
  "prepare",
  "feed",
  "medicine",
  "treatment",
  "water",
  "loss",
  "sample",
  "rain",
  "harvest",
  "cost",
  "note",
];
const UNITS = ["kg", "g", "lít", "ml", "bao", "gói", "chai", "%", "giờ", "lần"];
export const ENTRY_UNITS = UNITS;

const ITEM_ERROR: Partial<Record<EntryKind, string>> = {
  feed: "Nhập loại thức ăn.",
  medicine: "Nhập tên thuốc.",
  treatment: "Chọn hoặc nhập việc đã làm.",
  prepare: "Nhập việc đã làm.",
  cost: "Nhập khoản đã chi.",
};

const empty = {
  step: null,
  item: null,
  amount: null,
  unit: null,
  unit_price: null,
  fish_count: null,
  withdrawal_days: null,
  lot_id: null,
  ...(Object.fromEntries(MEASURE_ORDER.map((name) => [name, null])) as Record<
    Measure,
    null
  >),
};

/**
 * One row of the log. Every column is set, so that an edit also takes away what the person
 * cleared. `today` is the day in the resort.
 */
export function parseEntry(
  form: FormData,
  today: string,
): Parsed<EntryInsert & { crop_id: string; kind: EntryKind }> {
  const errors: FieldErrors<string> = {};
  const kind = KINDS.find((name) => name === text(form, "kind"));
  const crop = idOf(form, "crop_id");
  if (!kind || !crop) {
    return { errors: { form: "Biểu mẫu thiếu thông tin. Tải lại trang." } };
  }
  const at = text(form, "at");
  const row: EntryInsert & { crop_id: string; kind: EntryKind } = {
    ...empty,
    crop_id: crop,
    kind,
    day: dayOf(form, "day", today, errors),
    at: /^([01]\d|2[0-3]):[0-5]\d$/.test(at) ? at : null,
    note: optional(form, "note", 1000),
  };

  if (ITEM_ERROR[kind]) {
    row.item = optional(form, "item", 120);
    if (!row.item) errors.item = ITEM_ERROR[kind];
    const step = text(form, "step");
    row.step = /^[a-z-]{2,30}$/.test(step) ? step : null;
  }

  // Of a lot of the weighing book, kilos and price are read there.
  const lot = kind === "harvest" ? idOf(form, "lot_id") : null;
  row.lot_id = lot;

  if (!lot && !["water", "loss", "rain", "note"].includes(kind)) {
    const inKg = kind === "feed" || kind === "sample" || kind === "harvest";
    const amount =
      kind === "cost"
        ? 1
        : numberOf(form, "amount", { max: 10_000_000, digits: 3 });
    if (amount === undefined) errors.amount = "Số lượng chưa đúng.";
    else if (inKg && !amount) errors.amount = "Nhập số kg.";
    const unit = text(form, "unit");
    row.amount = amount || null;
    row.unit = !amount
      ? null
      : inKg
        ? "kg"
        : kind === "cost"
          ? "lần"
          : UNITS.includes(unit)
            ? unit
            : "kg";
    if (kind !== "sample") {
      const price = numberOf(form, "unit_price", { max: 1_000_000_000 });
      if (price === undefined) errors.unit_price = "Đơn giá chưa đúng.";
      else if (kind === "cost" && !price) errors.unit_price = "Nhập số tiền.";
      // Nobody gives feed or lime away: an empty price is unknown, not free.
      row.unit_price = (row.amount && price) || null;
    }
  }

  if (kind === "loss" || kind === "sample") {
    const fish = numberOf(form, "fish_count", {
      min: 1,
      max: 100_000_000,
      digits: 0,
    });
    if (!fish) errors.fish_count = "Nhập số con.";
    row.fish_count = fish;
  }

  if (kind === "medicine") {
    const days = numberOf(form, "withdrawal_days", { max: 180, digits: 0 });
    if (days === undefined) errors.withdrawal_days = "Từ 0 đến 180 ngày.";
    row.withdrawal_days = days;
  }

  if (kind === "water") {
    let read = 0;
    for (const name of MEASURE_ORDER) {
      const { max, digits } = MEASURES[name];
      const value = numberOf(form, name, {
        max,
        digits,
        min: name === "temperature" ? 5 : 0,
      });
      if (value === undefined) errors[name] = "Số đo chưa đúng.";
      else if (value !== null) read++;
      row[name] = value;
    }
    if (read === 0 && Object.keys(errors).length === 0) {
      errors.form = "Nhập ít nhất một số đo.";
    }
  }
  if (kind === "note" && !row.note) errors.note = "Viết vài chữ ghi chú.";
  return checked(row, errors);
}
