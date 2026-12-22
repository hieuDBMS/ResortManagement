import type { CurrencyCode } from "@/lib/exchange/rates";

/**
 * Languages of the guest's menu (FR-Q04). Vietnamese is what the kitchen reads and
 * what a manager types; every other one is a translation. Khmer because Tây Ninh
 * borders Cambodia, Lao for its neighbour. Right-to-left languages (Arabic, Hebrew)
 * would need the page mirrored, so they are not here yet. Add one here, in `i18n.ts`, and the menu translates dishes into it.
 */
export const LANGUAGES = [
  {
    code: "en",
    name: "English",
    english: "English",
    vi: "Tiếng Anh",
    currency: "USD",
  },
  {
    code: "vi",
    name: "Tiếng Việt",
    english: "Vietnamese",
    vi: "Tiếng Việt",
    currency: null,
  },
  {
    code: "ko",
    name: "한국어",
    english: "Korean",
    vi: "Tiếng Hàn",
    currency: "KRW",
  },
  {
    code: "ja",
    name: "日本語",
    english: "Japanese",
    vi: "Tiếng Nhật",
    currency: "JPY",
  },
  {
    code: "zh",
    name: "中文",
    english: "Chinese",
    vi: "Tiếng Trung",
    currency: "CNY",
  },
  {
    code: "km",
    name: "ខ្មែរ",
    english: "Khmer",
    vi: "Tiếng Khmer",
    currency: "USD",
  },
  {
    code: "th",
    name: "ไทย",
    english: "Thai",
    vi: "Tiếng Thái",
    currency: "THB",
  },
  {
    code: "fr",
    name: "Français",
    english: "French",
    vi: "Tiếng Pháp",
    currency: "EUR",
  },
  {
    code: "de",
    name: "Deutsch",
    english: "German",
    vi: "Tiếng Đức",
    currency: "EUR",
  },
  {
    code: "es",
    name: "Español",
    english: "Spanish",
    vi: "Tiếng Tây Ban Nha",
    currency: "EUR",
  },
  {
    code: "it",
    name: "Italiano",
    english: "Italian",
    vi: "Tiếng Ý",
    currency: "EUR",
  },
  {
    code: "ru",
    name: "Русский",
    english: "Russian",
    vi: "Tiếng Nga",
    currency: "RUB",
  },
  {
    code: "id",
    name: "Bahasa Indonesia",
    english: "Indonesian",
    vi: "Tiếng Indonesia",
    currency: "USD",
  },
  {
    code: "ms",
    name: "Bahasa Melayu",
    english: "Malay",
    vi: "Tiếng Mã Lai",
    currency: "MYR",
  },
  { code: "lo", name: "ລາວ", english: "Lao", vi: "Tiếng Lào", currency: "USD" },
  {
    code: "hi",
    name: "हिन्दी",
    english: "Hindi",
    vi: "Tiếng Hindi",
    currency: "INR",
  },
  {
    code: "pt",
    name: "Português",
    english: "Portuguese",
    vi: "Tiếng Bồ Đào Nha",
    currency: "EUR",
  },
  {
    code: "nl",
    name: "Nederlands",
    english: "Dutch",
    vi: "Tiếng Hà Lan",
    currency: "EUR",
  },
  {
    code: "tl",
    name: "Filipino",
    english: "Filipino",
    vi: "Tiếng Philippines",
    currency: "USD",
  },
  {
    code: "tr",
    name: "Türkçe",
    english: "Turkish",
    vi: "Tiếng Thổ Nhĩ Kỳ",
    currency: "EUR",
  },
] as const satisfies ReadonlyArray<{
  code: string;
  name: string;
  english: string;
  vi: string;
  currency: CurrencyCode | null;
}>;

export type LanguageCode = (typeof LANGUAGES)[number]["code"];

/** Cookies with the guest's own choice (`guest-menu.tsx`), read by the page. */
export const LANGUAGE_COOKIE = "menu-language";
export const CURRENCY_COOKIE = "menu-currency";
/** The currency cookie when the guest wants prices in dong only. */
export const NO_CURRENCY = "none";

/** The languages a manager does not type: the menu translates into them. */
export const TRANSLATED = LANGUAGES.filter(({ code }) => code !== "vi");

export function isLanguage(value: unknown): value is LanguageCode {
  return LANGUAGES.some(({ code }) => code === value);
}

/** Browser codes for a language the menu has under another code. */
const ALIASES: Record<string, string> = { fil: "tl", in: "id", zsm: "ms" };

/** The first of the browser's languages that the menu has; English otherwise. */
export function pickLanguage(preferred: readonly string[]): LanguageCode {
  for (const tag of preferred) {
    const base = tag.toLowerCase().split("-")[0];
    const code = ALIASES[base] ?? base;
    if (isLanguage(code)) return code;
  }
  return "en";
}

/** Regions whose money differs from the language's own guess. */
const REGION_CURRENCY: Record<string, CurrencyCode> = {
  GB: "GBP",
  AU: "AUD",
  CA: "CAD",
  SG: "SGD",
  MY: "MYR",
  HK: "HKD",
  IN: "INR",
  CH: "CHF",
  SE: "SEK",
  NO: "NOK",
  DK: "DKK",
  TH: "THB",
  KR: "KRW",
  JP: "JPY",
  CN: "CNY",
  US: "USD",
  RU: "RUB",
  BR: "USD",
  PT: "EUR",
  NL: "EUR",
  BE: "EUR",
  PH: "USD",
  ID: "USD",
  LA: "USD",
};

/**
 * The guest's money, guessed from the browser ("en-AU" → AUD), or null for dong
 * only. The guest can pick another one.
 */
export function guessCurrency(
  preferred: readonly string[],
  language: LanguageCode,
): CurrencyCode | null {
  for (const tag of preferred) {
    const region = tag.split("-")[1]?.toUpperCase();
    if (region === "VN") return null;
    if (region && REGION_CURRENCY[region]) return REGION_CURRENCY[region];
  }
  return LANGUAGES.find(({ code }) => code === language)?.currency ?? null;
}

/** A text in the guest's language: their own, else English, else Vietnamese. */
export function textIn(
  text: Partial<Record<string, string>> | null | undefined,
  language: LanguageCode,
): string {
  return (text?.[language] || text?.en || text?.vi || "").trim();
}
