/**
 * The fish weighing book (FR-W01 to FR-W14, ADR 0025): a lot is one sale to a trader, its
 * baskets are weighed one by one and poured into the boxes of the trader's truck.
 * Shapes as `sync_fish_lot()` and `fish_book()` give them.
 */

export type BoxRule = "kg" | "baskets" | "manual";

export type PriceMode = "grade" | "ratio" | "split" | "lump";

export type Grade = {
  /** "a", "b"... A box says which grade it holds. */
  id: string;
  name: string;
  /** VND for one kilo; null until it is agreed on, never 0. */
  price: number | null;
  /** "ratio": how much of the fish it is, in percent. Not for the first grade. */
  pct?: number | null;
  /** "split": how many kilos of it there are. Not for the first grade. */
  kg?: number | null;
};

export type Pricing = {
  mode: PriceMode;
  /** The first one is the main grade: it takes what the others leave. */
  grades: Grade[];
  /** "lump": the price of all of it. */
  lump?: number | null;
  /** Fractions of a kilo are paid for too. Traders drop them, so that is the rule. */
  exact?: boolean;
};

/** Some empty baskets weighed together. */
export type TareSample = { at: number; baskets: number; kg: number };
/** A known weight on the trader's scale, and what the scale showed. */
export type ScaleCheck = { at: number; real: number; shown: number };
export type Checks = { tare?: TareSample[]; scale?: ScaleCheck[] };

export type LotIncome = {
  id: string;
  number: string;
  income_date: string;
  amount: number;
};

export type Lot = {
  id: string;
  /** "CC-2612-0001"; "" until the server has the lot. */
  number: string;
  lot_date: string;
  buyer_name: string | null;
  buyer_phone: string | null;
  vehicle: string | null;
  pond: string | null;
  note: string | null;
  box_rule: BoxRule;
  /** Kilos or baskets that fill a box, as `box_rule` says. */
  box_size: number;
  pricing: Pricing;
  /** Kilos of an empty basket, taken off each one. */
  tare_kg: number;
  /** Percent taken off for water and loss. */
  shrink_pct: number;
  /** VND; 0 when there is nothing to say. */
  cost: number;
  advance: number;
  checks: Checks;
  closed_at: string | null;
  deleted_at: string | null;
  income_id: string | null;
  income: LotIncome | null;
  created_at: string;
};

export type Box = {
  id: string;
  /** Only the order; the number that people see is worked out (`boxes.ts`). */
  position: number;
  grade: string;
  /** Instead of the price of its grade. */
  price: number | null;
  trader_baskets: number | null;
  trader_kg: number | null;
};

export type Basket = {
  id: string;
  box_id: string;
  kg: number;
  /** What was typed first, when it was corrected later. */
  first_kg?: number;
  /** Times are milliseconds, by the clock of the phone. */
  weighed_at: number;
  deleted_at?: number | null;
  /** Later than the version it replaces: of two versions the later one stays. */
  changed_ms: number;
};

/** What a person may change of a lot; everything else comes from the server. */
export type LotPatch = Partial<
  Omit<Lot, "id" | "number" | "income" | "created_at">
>;
export type BoxPatch = Partial<Omit<Box, "id">>;

/** Some changes made together: sent together, and undone together. */
export type Changes = {
  lot?: LotPatch;
  boxes?: Record<string, BoxPatch>;
  baskets?: Basket[];
};

/** What `sync_fish_lot()` answers. */
export type SyncAnswer = {
  now: string;
  /** All of the lot, not only what is new. */
  full: boolean;
  can_write: boolean;
  lot: Lot | null;
  boxes: Box[];
  baskets: Basket[];
};

/** A box in the list of lots: only its totals. */
export type BoxTotal = Box & {
  baskets: number;
  kg: number;
  first_at: string;
  last_at: string;
};
export type LotSummary = Lot & { boxes: BoxTotal[] };

export const FIRST_GRADE: Grade = { id: "a", name: "Cá đạt", price: null };

/** A box ends with the table of 5 by 5 in the trader's book: that is how both sides count. */
export const DEFAULT_BOX_SIZE = { kg: 500, baskets: 25 };

/** A lot before anything is known about it. */
export const emptyLot = (id: string, lot_date: string): Lot => ({
  id,
  number: "",
  lot_date,
  buyer_name: null,
  buyer_phone: null,
  vehicle: null,
  pond: null,
  note: null,
  box_rule: "baskets",
  box_size: DEFAULT_BOX_SIZE.baskets,
  pricing: { mode: "grade", grades: [FIRST_GRADE] },
  tare_kg: 0,
  shrink_pct: 0,
  cost: 0,
  advance: 0,
  checks: {},
  closed_at: null,
  deleted_at: null,
  income_id: null,
  income: null,
  created_at: "",
});
