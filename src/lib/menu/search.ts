/**
 * Finding a dish in the guest's menu (FR-Q02): 81 dishes are a long list on a phone.
 * The guest types without accents, in their language, in Vietnamese or in English.
 */

/** Lower case without accents: "pho" finds "Phở", "ga" finds "Gà". */
export function searchText(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase();
}
export const searchWords = (query: string) =>
  searchText(query).split(/\s+/).filter(Boolean);

/**
 * Every word asked for starts a word of the dish: "ga" finds "Gà", not "sugar". Thai,
 * Khmer, Lao, Chinese and Japanese put no spaces between words: there it may be anywhere.
 */
export function matches(text: string, words: string[]) {
  const parts = text.split(/[^\p{L}\p{N}]+/u);
  return words.every((word) =>
    /^[a-z0-9]+$/.test(word)
      ? parts.some((part) => part.startsWith(word))
      : text.includes(word),
  );
}
