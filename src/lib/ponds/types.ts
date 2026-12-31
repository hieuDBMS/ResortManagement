import type { Database } from "@/types/database";

/**
 * Raising fish (FR-N01 to FR-N11, ADR 0034): ponds, the crops in them and the log of each
 * crop. The shapes are those of the database; what follows from them is in `crop.ts`.
 */

type Tables = Database["public"]["Tables"];

export type EntryKind = Database["public"]["Enums"]["fish_entry_kind"];
export type PondAcid = Database["public"]["Enums"]["pond_acid"];

export type Pond = Omit<Tables["fish_ponds"]["Row"], "created_at">;
export type Crop = Omit<Tables["fish_crops"]["Row"], "created_at">;

/** What can be read in the water, by the name of its column. */
export type Measure =
  | "ph"
  | "alkalinity"
  | "oxygen"
  | "iron"
  | "ammonia"
  | "nitrite"
  | "temperature"
  | "clarity";

export type Reading = { day: string; at: string | null } & Record<
  Measure,
  number | null
>;

/** One row of the log. What was not written down is left out. */
export type Entry = {
  id: string;
  kind: EntryKind;
  day: string;
  /** "HH:MM" */
  at?: string;
  step?: string;
  item?: string;
  amount?: number;
  unit?: string;
  unit_price?: number;
  fish_count?: number;
  withdrawal_days?: number;
  lot_id?: string;
  note?: string;
  updated_at: string;
} & Partial<Record<Measure, number>>;

/** All entries of one kind in a crop. */
export type KindTotal = {
  entries: number;
  kg: number;
  fish: number;
  /** Of those that have a price. */
  money: number;
  unpriced: number;
  last_day: string;
};

export type Sample = { day: string; fish: number; kg: number };

export type Harvest = {
  id: string;
  day: string;
  /** Null when the fish were weighed in a lot of "Sổ cân cá". */
  kg: number | null;
  price: number | null;
  lot_id: string | null;
};

/** The last time of a job, a medicine or heavy rain. */
export type Care = {
  kind: "prepare" | "medicine" | "treatment" | "rain";
  step: string | null;
  item: string | null;
  day: string;
  withdrawal_days: number | null;
};

/** What the database adds up for a crop: `fish_crop_board()`. */
export type CropBoard = {
  crop: Crop;
  totals: Partial<Record<EntryKind, KindTotal>>;
  /** The last fourteen days with a meal or a dead fish, the oldest first. */
  days: { day: string; feed: number; dead: number }[];
  samples: Sample[];
  harvests: Harvest[];
  /** The oldest first. */
  water: Reading[];
  latest: Partial<
    Record<Measure, { value: number; day: string; at: string | null }>
  >;
  care: Care[];
};

/** Kilos and money of a lot of the weighing book that came out of a pond. */
export type LotSale = {
  id: string;
  label: string;
  day: string;
  kg: number;
  /** Null while a price is missing. */
  money: number | null;
  pond: string | null;
};
