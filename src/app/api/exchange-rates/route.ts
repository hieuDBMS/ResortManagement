import { connection } from "next/server";

import { getExchangeRates } from "@/lib/exchange/data";

/**
 * The current rates for a screen that stays open (FR-F21). Public, as the rates
 * are, and skipped by the proxy: that way the CDN answers nearly every
 * request and no function runs, however many screens are open (ADR 0013).
 */
export async function GET() {
  await connection(); // Not at build time.
  const rates = await getExchangeRates();
  return Response.json(rates, {
    status: rates ? 200 : 503,
    headers: {
      "Cache-Control": rates
        ? "public, max-age=0, s-maxage=60, stale-while-revalidate=300"
        : "no-store",
    },
  });
}
