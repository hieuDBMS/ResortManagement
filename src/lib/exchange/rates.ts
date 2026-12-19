/**
 * Exchange rates against VND (FR-F21): reading the sources' answers and
 * converting. No network here, so both the server and the browser use it.
 */

/** Currencies shown, those of the resort's usual guests first. */
export const CURRENCIES = [
  { code: "USD", name: "Đô la Mỹ", decimals: 2 },
  { code: "KRW", name: "Won Hàn Quốc", decimals: 0 },
  { code: "JPY", name: "Yên Nhật", decimals: 0 },
  { code: "CNY", name: "Nhân dân tệ", decimals: 2 },
  { code: "EUR", name: "Euro", decimals: 2 },
  { code: "GBP", name: "Bảng Anh", decimals: 2 },
  { code: "AUD", name: "Đô la Úc", decimals: 2 },
  { code: "CAD", name: "Đô la Canada", decimals: 2 },
  { code: "SGD", name: "Đô la Singapore", decimals: 2 },
  { code: "THB", name: "Baht Thái Lan", decimals: 2 },
  { code: "MYR", name: "Ringgit Malaysia", decimals: 2 },
  { code: "HKD", name: "Đô la Hồng Kông", decimals: 2 },
  { code: "RUB", name: "Rúp Nga", decimals: 2 },
  { code: "INR", name: "Rupee Ấn Độ", decimals: 2 },
  { code: "CHF", name: "Franc Thụy Sĩ", decimals: 2 },
  { code: "SEK", name: "Krona Thụy Điển", decimals: 2 },
  { code: "NOK", name: "Krone Na Uy", decimals: 2 },
  { code: "DKK", name: "Krone Đan Mạch", decimals: 2 },
] as const;

export type CurrencyCode = (typeof CURRENCIES)[number]["code"];

/** VND for one unit of the currency; null when the bank does not trade it so. */
export type Rate = {
  code: CurrencyCode;
  /** The bank buys notes. */
  cash: number | null;
  /** The bank buys a transfer; the middle rate when the source is "reference". */
  transfer: number;
  /** The bank sells. */
  sell: number | null;
};

export type ExchangeRates = {
  /** "reference": one middle rate per day, used while the bank does not answer. */
  source: "vietcombank" | "reference";
  /** When the source set these rates, ISO. */
  quotedAt: string;
  /** When our server read them, ISO. */
  fetchedAt: string;
  rates: Rate[];
};

const positive = (value: number) =>
  Number.isFinite(value) && value > 0 ? value : null;

/** "25,840.00" → 25840; "-" (not traded) → null. */
const bankNumber = (text: string | undefined) =>
  text ? positive(Number(text.replaceAll(",", ""))) : null;

/** "12/19/2026 10:04:39 AM", Vietnam time → ISO, or null. */
function bankTime(text: string | undefined): string | null {
  const match = text?.match(
    /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d{2}):(\d{2}) ([AP])M\s*$/,
  );
  if (!match) return null;
  const [month, day, year, hour, minute, second] = match
    .slice(1, 7)
    .map(Number);
  const hours = (hour % 12) + (match[7] === "P" ? 12 : 0);
  // Vietnam is UTC+7 all year.
  const time = new Date(
    Date.UTC(year, month - 1, day, hours - 7, minute, second),
  );
  return Number.isNaN(time.getTime()) ? null : time.toISOString();
}

/** Vietcombank's XML price list, or null when it is not what we expect. */
export function parseVietcombank(
  xml: string,
  fetchedAt: string,
): ExchangeRates | null {
  const quotedAt = bankTime(xml.match(/<DateTime>([^<]*)<\/DateTime>/)?.[1]);
  const listed = new Map<string, Omit<Rate, "code">>();
  for (const [, attributes] of xml.matchAll(/<Exrate\s([^>]*)>/g)) {
    const read = (name: string) =>
      attributes.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];
    const code = read("CurrencyCode");
    const transfer = bankNumber(read("Transfer"));
    if (!code || transfer === null) continue;
    listed.set(code, {
      cash: bankNumber(read("Buy")),
      transfer,
      sell: bankNumber(read("Sell")),
    });
  }
  // A list without the dollar is a broken answer, not a short list.
  if (!quotedAt || !listed.has("USD")) return null;
  const rates = CURRENCIES.flatMap(({ code }) => {
    const rate = listed.get(code);
    return rate ? [{ code, ...rate }] : [];
  });
  return { source: "vietcombank", quotedAt, fetchedAt, rates };
}

/** ExchangeRate-API's answer for base USD, or null when it is not usable. */
export function parseReference(
  body: unknown,
  fetchedAt: string,
): ExchangeRates | null {
  const { result, time_last_update_unix, rates } = (body ?? {}) as {
    result?: unknown;
    time_last_update_unix?: unknown;
    rates?: Record<string, unknown>;
  };
  const perDollar = (code: string) => positive(Number(rates?.[code]));
  const vnd = perDollar("VND");
  const updated = positive(Number(time_last_update_unix));
  if (result !== "success" || vnd === null || updated === null) return null;
  return {
    source: "reference",
    quotedAt: new Date(updated * 1000).toISOString(),
    fetchedAt,
    rates: CURRENCIES.flatMap(({ code }) => {
      const units = perDollar(code);
      if (units === null) return [];
      const transfer = Math.round((vnd / units) * 100) / 100;
      return [{ code, cash: null, transfer, sell: null }];
    }),
  };
}

// ---------------------------------------------------------------- Converting

/** Which of the bank's prices applies. */
export type RateKind = "cash" | "transfer" | "sell";

/**
 * VND for one unit. Falls back to the transfer price when the bank has no
 * price of that kind; `exact` is false then, so that the screen says so.
 */
export function priceOf(
  rate: Rate,
  kind: RateKind,
): { price: number; exact: boolean } {
  const price = rate[kind];
  return price === null
    ? { price: rate.transfer, exact: false }
    : { price, exact: true };
}

export const toVND = (amount: number, price: number): number =>
  Math.round(amount * price);

/** Rounded to what the currency uses: cents for USD, whole won and yen. */
export function fromVND(
  vnd: number,
  price: number,
  code: CurrencyCode,
): number {
  const { decimals } = CURRENCIES.find((c) => c.code === code)!;
  const unit = 10 ** decimals;
  return Math.round((vnd / price) * unit) / unit;
}
