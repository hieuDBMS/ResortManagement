import type { CropBoard, KindTotal, Pond, Reading } from "@/lib/ponds/types";

/** A pond of 3000 m² in heavily acid soil, and a crop in it. Made up. */

export const POND: Pond = {
  id: "00000000-0000-4000-8000-0000000000a1",
  name: "Ao 1",
  area_m2: 3000,
  depth_m: 1.5,
  acid: "heavy",
  note: null,
  is_active: true,
  updated_at: "2027-01-01T00:00:00Z",
};

export const kindTotal = (values: Partial<KindTotal> = {}): KindTotal => ({
  entries: 1,
  kg: 0,
  fish: 0,
  money: 0,
  unpriced: 0,
  last_day: "2027-01-10",
  ...values,
});

export const reading = (
  day: string,
  at: string | null,
  values: Partial<Reading>,
): Reading => ({
  day,
  at,
  ph: null,
  alkalinity: null,
  oxygen: null,
  iron: null,
  ammonia: null,
  nitrite: null,
  temperature: null,
  clarity: null,
  ...values,
});

export const cropBoard = (
  values: Partial<Omit<CropBoard, "crop">> & {
    crop?: Partial<CropBoard["crop"]>;
  } = {},
): CropBoard => ({
  totals: {},
  days: [],
  samples: [],
  harvests: [],
  water: [],
  latest: {},
  care: [],
  ...values,
  crop: {
    id: "00000000-0000-4000-8000-0000000000c1",
    pond_id: POND.id,
    species: "Cá rô phi",
    started_on: "2026-12-20",
    stocked_on: "2027-01-10",
    stocked_count: 6000,
    stocked_grams: 8,
    seed_cost: 3_000_000,
    seed_source: null,
    survival_pct: 90,
    target_grams: 600,
    sale_price: 30_000,
    ended_on: null,
    lessons: null,
    updated_at: "2027-01-10T00:00:00Z",
    ...values.crop,
  },
});
