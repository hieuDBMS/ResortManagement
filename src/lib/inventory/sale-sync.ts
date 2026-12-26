import "server-only";

import type { LineItem } from "@/lib/finance/items";
import { inventoryErrorMessage } from "@/lib/inventory/errors";
import { listSaleDocumentsOf, loadSaleStock } from "@/lib/inventory/queries";
import {
  planSale,
  saleState,
  withLinks,
  type SaleLink,
} from "@/lib/inventory/sales";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

export type SoldIncome = {
  id: string;
  income_date: string;
  items: LineItem[];
};

export type StockTaken = {
  /** Kinds of goods that left the stock, or changed, now. */
  goods: number;
  /** Incomes whose goods are now right. */
  settled: number;
  /** Incomes whose goods could not be taken, and why, as the first one says. */
  failed: number;
  problem: string | null;
};

const NOTHING: StockTaken = { goods: 0, settled: 0, failed: 0, problem: null };

/**
 * Takes the goods of incomes that are saved already out of the stock (FR-I15, ADR 0027).
 * The income is money that came in: it stays whatever the stock says, and what could not
 * be taken is shown in the list until it is. Doing it again writes nothing twice, because
 * `set_income_stock` compares with the document that is there.
 */
export async function takeSoldGoods(
  supabase: Client,
  incomes: SoldIncome[],
  /** Choices made in the form, not remembered yet. */
  choices: SaleLink[] = [],
): Promise<StockTaken> {
  if (incomes.length === 0) return NOTHING;
  const fail = (problem: string): StockTaken => ({
    ...NOTHING,
    failed: incomes.length,
    problem,
  });

  if (choices.length > 0) {
    const { error } = await supabase
      .from("sale_items")
      .upsert(choices, { onConflict: "key" });
    if (error) return fail(inventoryErrorMessage(error));
  }
  const [stock, documents] = await Promise.all([
    loadSaleStock(supabase),
    listSaleDocumentsOf(
      supabase,
      incomes.map(({ id }) => id),
    ),
  ]);
  if (stock.error !== null) return fail(stock.error);
  if (documents.error !== null) return fail(documents.error);
  const rules = {
    ...stock.data,
    links: withLinks(stock.data.links, choices),
  };

  const result = { ...NOTHING };
  // One after the other: they may take the last bottles of the same item.
  for (const income of incomes) {
    const document = documents.data.find((d) => d.income_id === income.id);
    if (saleState(income, rules, document) !== "pending") continue;
    const { lines } = planSale(income.items, rules);
    const { error } = await supabase.rpc("set_income_stock", {
      p_income: income.id,
      p_lines: lines.map(({ item, quantity }) => ({
        item_id: item.id,
        quantity,
      })),
    });
    if (error) {
      result.failed += 1;
      result.problem ??= inventoryErrorMessage(error);
    } else {
      result.settled += 1;
      result.goods += lines.length;
    }
  }
  return result;
}
