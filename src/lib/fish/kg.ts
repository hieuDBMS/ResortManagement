/**
 * Weights: adding them up without the errors of decimal numbers, showing them, and typing
 * them on the keypad. A weight has at most two decimals (10 g), as in the database.
 */

/** The heaviest basket the database takes. */
export const MAX_KG = 5000;

export const roundKg = (kg: number): number => Math.round(kg * 100) / 100;

/** 0.1 + 0.2 is 0.3 here: added up in hundredths. */
export const sumKg = (weights: Iterable<number>): number => {
  let hundredths = 0;
  for (const kg of weights) hundredths += Math.round(kg * 100);
  return hundredths / 100;
};

const upToTwo = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });

/** 1234.5 → "1.234,5" */
export const formatKg = (kg: number): string => upToTwo.format(kg);

/** A signed difference: "+1,5", "−0,5", "0". */
export const formatKgDiff = (kg: number): string =>
  kg === 0 ? "0" : `${kg > 0 ? "+" : "−"}${formatKg(Math.abs(kg))}`;

/** "15,5", "15.5" or "15" → 15.5; null for anything that is no weight of a basket. */
export function parseKg(text: string, max = MAX_KG): number | null {
  const value = text.trim().replace(",", ".");
  if (!/^(\d+\.?\d{0,2}|\.\d{1,2})$/.test(value)) return null;
  const kg = Number(value);
  return kg > 0 && kg <= max ? kg : null;
}

/** What the keypad can press. */
export type KeypadKey =
  "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "," | "back";

const MAX_WHOLE_DIGITS = 4;

/** The text on the keypad's display after one more key. A key that fits nowhere does nothing. */
export function pressKey(typed: string, key: KeypadKey): string {
  if (key === "back") return typed.slice(0, -1);
  const [whole, decimals] = typed.split(",");
  if (key === ",") {
    return decimals === undefined ? `${whole || "0"},` : typed;
  }
  if (decimals !== undefined) {
    return decimals.length < 2 ? typed + key : typed;
  }
  return whole.length < MAX_WHOLE_DIGITS ? typed + key : typed;
}

/**
 * With "Lưu nhanh" two digits are a whole weight: "1", "7" is 17 kg, "0", "8" is 8 kg.
 * A comma says that more is to come.
 */
export const isWholeWeight = (typed: string): boolean => /^\d\d$/.test(typed);

/** "15,5 ký", said aloud by the phone. */
export const spokenKg = (kg: number): string =>
  `${String(roundKg(kg)).replace(".", " phẩy ")} ký`;
