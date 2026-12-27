"use client";

import { addDays } from "@/lib/finance/range";
import { fishErrorMessage } from "@/lib/fish/errors";
import type {
  Basket,
  BoxPatch,
  LotPatch,
  LotSummary,
  SyncAnswer,
} from "@/lib/fish/types";
import { createClient } from "@/lib/supabase/client";

/**
 * The weighing book talks to the database straight from the browser, as the kitchen's
 * screen does: a night of weighing costs the app's server nothing (NFR-12), and a phone
 * that lost its network needs no page of ours to go on.
 */

export type Failure =
  /** No network, no answer in time, or the server is in trouble: send it again. */
  | { failure: "unanswered" }
  | { failure: "signed-out" }
  /** The database looked at it and said no. */
  | { failure: "refused"; message: string };

export type SendLot = (
  id: string,
  since: string | null,
  rows: {
    lot: LotPatch | null;
    boxes: Map<string, BoxPatch>;
    baskets: Map<string, Basket>;
  },
) => Promise<{ answer: SyncAnswer } | Failure>;

/** At the edge of a pond's network a request can hang for minutes. */
const TIME_LIMIT_MS = 20_000;

type Call = (
  supabase: ReturnType<typeof createClient>,
  signal: AbortSignal,
) => PromiseLike<{
  data: unknown;
  error: { code?: string; message: string; hint?: string | null } | null;
  status: number;
}>;

async function ask(call: Call): Promise<{ data: unknown } | Failure> {
  try {
    const supabase = createClient();
    const { data: auth, error: noAuth } = await supabase.auth.getSession();
    if (!auth.session) {
      return { failure: noAuth ? "unanswered" : "signed-out" };
    }
    const { data, error, status } = await call(
      supabase,
      AbortSignal.timeout(TIME_LIMIT_MS),
    );
    if (!error) return { data };
    if (status === 401) return { failure: "signed-out" };
    // A refusal always has a code; the rest never reached the book.
    if (!error.code || status === 0 || status >= 500 || status === 429) {
      return { failure: "unanswered" };
    }
    return { failure: "refused", message: fishErrorMessage(error) };
  } catch {
    return { failure: "unanswered" };
  }
}

export const sendLot: SendLot = async (id, since, { lot, boxes, baskets }) => {
  const result = await ask((supabase, signal) =>
    supabase
      .rpc("sync_fish_lot", {
        p_lot_id: id,
        p_since: since ?? undefined,
        p_lot: lot ?? undefined,
        p_boxes:
          boxes.size > 0
            ? [...boxes].map(([boxId, patch]) => ({ ...patch, id: boxId }))
            : undefined,
        p_baskets: baskets.size > 0 ? [...baskets.values()] : undefined,
      })
      .abortSignal(signal),
  );
  return "data" in result
    ? { answer: result.data as unknown as SyncAnswer }
    : result;
};

/** Every lot with its totals. */
export async function readBook(): Promise<{ lots: LotSummary[] } | Failure> {
  const result = await ask((supabase, signal) =>
    supabase.rpc("fish_book").abortSignal(signal),
  );
  return "data" in result
    ? { lots: result.data as unknown as LotSummary[] }
    : result;
}

/** Boxes into a new lot. Needs a network: both lots change as one. */
export const splitLot = (lot: string, boxIds: string[], newLot: string) =>
  ask((supabase, signal) =>
    supabase
      .rpc("split_fish_lot", {
        p_lot_id: lot,
        p_box_ids: boxIds,
        p_new_lot_id: newLot,
      })
      .abortSignal(signal),
  );

export const mergeLots = (from: string, into: string) =>
  ask((supabase, signal) =>
    supabase
      .rpc("merge_fish_lots", { p_from: from, p_into: into })
      .abortSignal(signal),
  );

export type FoundIncome = {
  id: string;
  number: string;
  income_date: string;
  amount: number;
  description: string;
  /** Tied to a lot already. */
  taken: boolean;
};

/** Fish that was sold, as written down by hand around the day of a lot (FR-W11). */
export async function readFishIncomes(
  day: string,
): Promise<{ incomes: FoundIncome[] } | Failure> {
  const result = await ask((supabase, signal) =>
    supabase
      .from("incomes")
      .select(
        "id, number, income_date, amount, description, income_categories!inner(name), fish_lots(deleted_at)",
      )
      .ilike("income_categories.name", "%cá%")
      .is("voided_at", null)
      .gte("income_date", addDays(day, -3))
      .lte("income_date", addDays(day, 30))
      .order("income_date")
      .limit(30)
      .abortSignal(signal),
  );
  if (!("data" in result)) return result;
  const rows = result.data as (Omit<FoundIncome, "taken"> & {
    fish_lots: { deleted_at: string | null }[];
  })[];
  return {
    incomes: rows.map(({ fish_lots, ...income }) => ({
      ...income,
      taken: fish_lots.some((lot) => !lot.deleted_at),
    })),
  };
}

/** A failed call in words, for a button that needs a network. */
export const failureText = (failure: Failure): string =>
  failure.failure === "refused"
    ? failure.message
    : failure.failure === "signed-out"
      ? "Phiên đăng nhập đã hết. Hãy đăng nhập lại."
      : "Chưa có mạng nên chưa làm được. Hãy thử lại khi có mạng.";
