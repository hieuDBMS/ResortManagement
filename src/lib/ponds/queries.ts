import "server-only";

import { failed, readAll, type Loaded } from "@/lib/finance/queries";
import { roundKg } from "@/lib/fish/kg";
import { summaryMoney } from "@/lib/fish/status";
import type { LotSummary } from "@/lib/fish/types";
import { PONDS_SETUP_MESSAGE } from "@/lib/ponds/errors";
import type { CropBoard, Entry, LotSale, Pond } from "@/lib/ponds/types";
import { formatDate } from "@/lib/format";
import type { createClient } from "@/lib/supabase/server";

/** Reads of the ponds with the user's own session. Screens use `data.ts`. */

type Client = Awaited<ReturnType<typeof createClient>>;

export type Farm = { ponds: Pond[]; crops: CropBoard[] };

const POND_COLUMNS =
  "id, name, area_m2, depth_m, acid, note, is_active, updated_at" as const;

const refused = (error: Parameters<typeof failed>[0]) =>
  error.code === "PGRST202"
    ? { data: null, error: PONDS_SETUP_MESSAGE }
    : failed(error, PONDS_SETUP_MESSAGE);

/** Every pond and every crop, with what the database adds up for each. */
export async function loadFarm(supabase: Client): Promise<Loaded<Farm>> {
  const [ponds, crops] = await Promise.all([
    supabase.from("fish_ponds").select(POND_COLUMNS).order("name"),
    supabase.rpc("fish_crop_board", {}, { get: true }),
  ]);
  const error = ponds.error ?? crops.error;
  if (error) return refused(error);
  return {
    data: {
      ponds: (ponds.data ?? []).toSorted((a, b) =>
        a.name.localeCompare(b.name, "vi", { numeric: true }),
      ),
      crops: crops.data as unknown as CropBoard[],
    },
    error: null,
  };
}

export type CropRead = {
  board: CropBoard;
  pond: Pond;
  /** The first crop in this pond: its banks have never seen lime. */
  isFirst: boolean;
  /** Lots of the weighing book that belong to a crop already. */
  taken: string[];
};

/** One crop with all its readings; null when there is none with this id. */
export async function loadCrop(
  supabase: Client,
  id: string,
): Promise<Loaded<CropRead | null>> {
  const { data, error } = await supabase.rpc(
    "fish_crop_board",
    { p_crop: id },
    { get: true },
  );
  if (error) return refused(error);
  const [board] = data as unknown as CropBoard[];
  if (!board) return { data: null, error: null };
  const [pond, before, taken] = await Promise.all([
    supabase
      .from("fish_ponds")
      .select(POND_COLUMNS)
      .eq("id", board.crop.pond_id)
      .single(),
    supabase
      .from("fish_crops")
      .select("id", { count: "exact", head: true })
      .eq("pond_id", board.crop.pond_id)
      .lt("started_on", board.crop.started_on),
    readAll((from, to) =>
      supabase
        .from("fish_entries")
        .select("lot_id", { count: "exact" })
        .not("lot_id", "is", null)
        .order("id")
        .range(from, to),
    ),
  ]);
  if (pond.error) return refused(pond.error);
  if (before.error) return refused(before.error);
  if (taken.error) return refused(taken.error);
  return {
    data: {
      board,
      pond: pond.data,
      isFirst: before.count === 0,
      taken: (taken.data as { lot_id: string }[]).map(({ lot_id }) => lot_id),
    },
    error: null,
  };
}

const ENTRY_COLUMNS = `id, kind, day, at, step, item, amount, unit, unit_price, fish_count, ph,
  alkalinity, oxygen, iron, ammonia, nitrite, temperature, clarity, withdrawal_days, lot_id,
  note, updated_at`;

/** The log of a crop, the newest first. Empty columns are left out: most of them are. */
export async function listEntries(
  supabase: Client,
  crop: string,
): Promise<Loaded<Entry[]>> {
  const { data, error } = await readAll((from, to) =>
    supabase
      .from("fish_entries")
      .select(ENTRY_COLUMNS, { count: "exact" })
      .eq("crop_id", crop)
      .order("day", { ascending: false })
      .order("at", { ascending: false, nullsFirst: true })
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to),
  );
  if (error) return refused(error);
  return {
    data: (data as Record<string, unknown>[]).map(
      (row) =>
        Object.fromEntries(
          Object.entries(row)
            .filter(([, value]) => value !== null)
            // "07:30:00" → "07:30"
            .map(([name, value]) =>
              name === "at" ? [name, String(value).slice(0, 5)] : [name, value],
            ),
        ) as Entry,
    ),
    error: null,
  };
}

/** Lots of the weighing book as sales of a pond: what is not deleted and has fish in it. */
export const lotSales = (lots: LotSummary[]): LotSale[] =>
  lots
    .filter((lot) => !lot.deleted_at && lot.boxes.length > 0)
    .map((lot) => {
      const money = summaryMoney(lot);
      return {
        id: lot.id,
        label: [lot.buyer_name, formatDate(lot.lot_date), lot.number]
          .filter(Boolean)
          .join(" · "),
        day: lot.lot_date,
        // The fish themselves: what is taken off for water and loss was sold as well.
        kg: roundKg(money.gross - money.tare),
        money: money.total,
        pond: lot.pond,
      };
    });
