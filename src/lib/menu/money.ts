import {
  CURRENCIES,
  type CurrencyCode,
  type ExchangeRates,
} from "@/lib/exchange/rates";

/**
 * Prices for the guest (FR-Q06): always in dong, which is what is paid, and about as
 * much in the guest's money at Vietcombank's transfer rate, kept current while the
 * menu is open.
 *
 * Written by our own rules, never by `Intl`: the server (Node) and each phone (Chrome,
 * Safari) carry different versions of the world's number formats, so "150,000₫" on the
 * server became "₫150,000" in Chrome for Khmer, and React threw the page away and
 * drew it again. Every guest's text is now the same on the server and the phone.
 */

/** Languages that write 65.000,50, and those that write 65 000,50; the rest 65,000.50. */
const DOT_GROUPS = new Set(["vi", "de", "es", "it", "id", "pt", "nl", "tr"]);
const SPACE_GROUPS = new Set(["fr", "ru"]);

function separators(language: string) {
  if (DOT_GROUPS.has(language)) return { group: ".", decimal: "," };
  if (SPACE_GROUPS.has(language)) return { group: "\u00a0", decimal: "," };
  return { group: ",", decimal: "." };
}

/** "65,000.5" with the language's marks; rounded to `decimals`, trailing zeros kept. */
export function formatNumber(
  value: number,
  language: string,
  decimals = 0,
  keepZeros = true,
): string {
  const { group, decimal } = separators(language);
  const [whole, fraction = ""] = Math.abs(value).toFixed(decimals).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, group);
  const shown = keepZeros ? fraction : fraction.replace(/0+$/, "");
  return `${value < 0 ? "-" : ""}${grouped}${shown ? decimal + shown : ""}`;
}

/** The dong price, as it is written in Vietnam whatever the language: "65.000 ₫", "65,000 ₫". */
export const formatDong = (vnd: number, language: string) =>
  `${formatNumber(Math.round(vnd), language)}\u00a0₫`;

/** VND for one unit of the currency, or null when the rates do not have it. */
export function rateOf(
  rates: ExchangeRates | null,
  code: CurrencyCode,
): number | null {
  return rates?.rates.find((rate) => rate.code === code)?.transfer ?? null;
}

/** The sign a guest knows; a dollar says whose when it is not the US one. */
const SYMBOL: Partial<Record<CurrencyCode, string>> = {
  USD: "$",
  KRW: "₩",
  JPY: "¥",
  CNY: "CN¥",
  EUR: "€",
  GBP: "£",
  AUD: "A$",
  CAD: "C$",
  SGD: "S$",
  THB: "฿",
  MYR: "RM\u00a0",
  HKD: "HK$",
  RUB: "₽",
  INR: "₹",
};

/**
 * About how much a dong price is in the guest's money: "≈ $2.52", or null when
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
  const amount = formatNumber(vnd / rate, language, decimals);
  const symbol = SYMBOL[code];
  return symbol ? `≈ ${symbol}${amount}` : `≈ ${amount}\u00a0${code}`;
}

/** "25,840.5" for the rate line, in the guest's way of writing numbers. */
export const formatRate = (rate: number, language: string) =>
  formatNumber(rate, language, 2, false);

const inVietnam = (iso: string) =>
  new Date(Date.parse(iso) + 7 * 60 * 60 * 1000);
const two = (n: number) => String(n).padStart(2, "0");

/** "19:30", the time of an order in Vietnam (UTC+7, no summer time), the same on every phone. */
export function formatClock(iso: string) {
  const time = inVietnam(iso);
  return `${two(time.getUTCHours())}:${two(time.getUTCMinutes())}`;
}

/** "10:04 · 22/12", the time of the rates in Vietnam (UTC+7, no summer time). */
export function formatRateTime(iso: string) {
  const time = inVietnam(iso);
  return `${formatClock(iso)} · ${two(time.getUTCDate())}/${two(time.getUTCMonth() + 1)}`;
}
