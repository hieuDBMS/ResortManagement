import {
  CURRENCIES,
  type CurrencyCode,
  type ExchangeRates,
} from "@/lib/exchange/rates";

/**
 * Prices for the guest (FR-Q06): always in dong, which is what is paid, and about as
 * much in the guest's money at Vietcombank's transfer rate, kept current while the
 * menu is open.
 */

/** The dong price in the guest's language: "65.000 ₫", "₫65,000". */
export function formatDong(vnd: number, language: string): string {
  return new Intl.NumberFormat(language, {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(vnd);
}

/** VND for one unit of the currency, or null when the rates do not have it. */
export function rateOf(
  rates: ExchangeRates | null,
  code: CurrencyCode,
): number | null {
  return rates?.rates.find((rate) => rate.code === code)?.transfer ?? null;
}

/**
 * About how much a dong price is in the guest's money: "≈ US$2.52", or null when
 * there is no rate. Rounded as the currency is: cents, whole won and yen.
 */
export function approximate(
  vnd: number,
  rate: number | null,
  code: CurrencyCode,
  language: string,
): string | null {
  if (!rate || rate <= 0) return null;
  const { decimals } = CURRENCIES.find((c) => c.code === code)!;
  return `≈ ${new Intl.NumberFormat(language, {
    style: "currency",
    currency: code,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(vnd / rate)}`;
}

/** "25,840" for the rate line, in the guest's way of writing numbers. */
export const formatRate = (rate: number, language: string) =>
  new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(rate);

/** "10:04", the time of the rates, in Vietnam. */
export const formatRateTime = (iso: string, language: string) =>
  new Intl.DateTimeFormat(language, {
    hour: "2-digit",
    minute: "2-digit",
    day: "numeric",
    month: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(iso));
