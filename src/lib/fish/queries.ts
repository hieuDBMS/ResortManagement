import "server-only";

import { FISH_SETUP_MESSAGE } from "@/lib/fish/errors";
import type { LotSummary, SyncAnswer } from "@/lib/fish/types";
import { failed, type Loaded } from "@/lib/finance/queries";
import type { createClient } from "@/lib/supabase/server";

/**
 * What the weighing book shows first, read with the user's own session. After that the
 * browser keeps it up to date by itself (`store.ts`). Screens use `data.ts`.
 */

type Client = Awaited<ReturnType<typeof createClient>>;

export async function loadFishBook(
  supabase: Client,
): Promise<Loaded<LotSummary[]>> {
  const { data, error } = await supabase.rpc("fish_book", undefined, {
    get: true,
  });
  if (error) {
    // PGRST202: the API does not know the function: the migration has not run.
    return error.code === "PGRST202"
      ? { data: null, error: FISH_SETUP_MESSAGE }
      : failed(error, FISH_SETUP_MESSAGE);
  }
  return { data: data as unknown as LotSummary[], error: null };
}

/** All of one lot; `lot` is null when there is none with this id. */
export async function loadFishLot(
  supabase: Client,
  id: string,
): Promise<Loaded<SyncAnswer>> {
  const { data, error } = await supabase.rpc("sync_fish_lot", { p_lot_id: id });
  if (error) {
    return error.code === "PGRST202"
      ? { data: null, error: FISH_SETUP_MESSAGE }
      : failed(error, FISH_SETUP_MESSAGE);
  }
  return { data: data as unknown as SyncAnswer, error: null };
}
