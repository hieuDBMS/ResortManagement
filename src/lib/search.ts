/** Lower case without accents, so "nuoc suoi" finds "Nước suối". */
export const searchText = (value: string): string =>
  value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .trim();

/** True when every word of `query` is in the text. */
export function matchesSearch(text: string, query: string): boolean {
  const haystack = searchText(text);
  return searchText(query)
    .split(/\s+/)
    .every((word) => haystack.includes(word));
}

/** An amount typed from its first digits on: "1250" or "1.250" finds 1.250.000 ₫. */
export function matchesAmount(amount: number, query: string): boolean {
  const digits = query.replace(/[\s.₫đ]/g, "");
  return /^\d{2,}$/.test(digits) && String(amount).startsWith(digits);
}
