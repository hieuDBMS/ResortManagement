import "server-only";

import { cacheLife } from "next/cache";

import { NOT_KEPT, RATES_LIFE } from "@/lib/cache";
import {
  parseReference,
  parseVietcombank,
  type ExchangeRates,
} from "@/lib/exchange/rates";

const VIETCOMBANK_URL =
  "https://portal.vietcombank.com.vn/Usercontrols/TVPortal.TyGia/pXML.aspx?b=10";
const REFERENCE_URL = "https://open.er-api.com/v6/latest/USD";

/** Per source, so that both together stay within the 10 s of NFR-10. */
const SOURCE_TIMEOUT_MS = 4000;

async function read<T>(
  url: string,
  parse: (response: Response) => Promise<T | null>,
): Promise<T | null> {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(SOURCE_TIMEOUT_MS),
    });
    const result = response.ok ? await parse(response) : null;
    if (!result) console.error(`Exchange rates: bad answer from ${url}`);
    return result;
  } catch (error) {
    console.error(`Exchange rates: no answer from ${url}`, error);
    return null;
  }
}

/**
 * The latest rates, or null when no source answers. One copy for everybody,
 * also across server instances ("remote"), because Vietcombank allows one
 * request every five minutes (ADR 0012). Rates are public: no check of the caller.
 */
export async function getExchangeRates(): Promise<ExchangeRates | null> {
  "use cache: remote";
  const fetchedAt = new Date().toISOString();
  const rates =
    (await read(VIETCOMBANK_URL, async (response) =>
      parseVietcombank(await response.text(), fetchedAt),
    )) ??
    (await read(REFERENCE_URL, async (response) =>
      parseReference(await response.json(), fetchedAt),
    ));
  cacheLife(rates ? RATES_LIFE : NOT_KEPT);
  return rates;
}
