import "server-only";

import {
  DEFAULT_SCAN_MODEL,
  FAST_MODEL,
  askGemini,
  geminiKey,
} from "@/lib/finance/gemini";
import { TRANSLATED, type LanguageCode } from "@/lib/menu/languages";

/**
 * Translations by Gemini (FR-Q04), the model that already reads receipts (ADR 0004).
 * Only short texts: names and descriptions of dishes, and the guests' notes for the
 * kitchen. A translation is a suggestion: the manager sees it before saving.
 */

const TIMEOUT_MS = 25_000;

export type Translations = Partial<Record<LanguageCode, string>>;

type Answer = Record<string, string[]>;

async function ask(
  instruction: string,
  texts: string[],
  languages: string[],
): Promise<Answer | null> {
  const apiKey = geminiKey();
  if (!apiKey || texts.length === 0) return null;
  const schema = {
    type: "object",
    additionalProperties: false,
    required: languages,
    properties: Object.fromEntries(
      languages.map((code) => [
        code,
        { type: "array", items: { type: "string" } },
      ]),
    ),
  };
  // One model stands in for the other when its quota is used up.
  for (const model of [
    process.env.GEMINI_MODEL || DEFAULT_SCAN_MODEL,
    FAST_MODEL,
  ]) {
    try {
      const answer = await askGemini({
        apiKey,
        model,
        instruction,
        input: [{ type: "text", text: JSON.stringify(texts) }],
        schema,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (answer.text === undefined) {
        console.error(
          `Menu translation: ${model} said ${answer.status}`,
          answer.detail,
        );
        continue;
      }
      const parsed = JSON.parse(answer.text) as Answer;
      const complete = languages.every(
        (code) =>
          Array.isArray(parsed[code]) &&
          parsed[code].length === texts.length &&
          parsed[code].every((text) => typeof text === "string"),
      );
      if (complete) return parsed;
    } catch (error) {
      console.error(`Menu translation: ${model} failed`, error);
    }
  }
  return null;
}

/**
 * The texts of one dish or category in every language of the menu, by language. Null
 * when no translation could be made: the menu then shows English or Vietnamese.
 */
export async function translateMenuTexts(
  texts: string[],
): Promise<Record<LanguageCode, string[]> | null> {
  const languages = TRANSLATED.map(({ code }) => code);
  const answer = await ask(
    [
      "You translate a resort restaurant's menu in Tây Ninh, Vietnam, for foreign guests.",
      'The input is a JSON array of Vietnamese texts: dish or category names and descriptions, and the names of a dish\'s choices (sizes, spice levels, ice, extras); translate a choice as a short menu option, e.g. "Ít cay" → "Less spicy".',
      `Return, for each language code (${languages.join(", ")}), an array with the translation of every input text, in the same order.`,
      "Keep well-known Vietnamese dish names that guests recognise (phở, bánh mì, bún chả, gỏi cuốn) and add a short explanation in brackets only in descriptions, never in names.",
      "Names: short, natural menu style, no quotes, no trailing full stop. Descriptions: one or two appetising sentences, faithful to the input; do not invent ingredients.",
      "An empty input text stays an empty string. zh is Simplified Chinese, km is Khmer.",
    ].join("\n"),
    texts,
    languages,
  );
  return answer as Record<LanguageCode, string[]> | null;
}

/** Guests' notes in Vietnamese for the kitchen, by note; {} when it cannot. */
export async function notesInVietnamese(
  notes: string[],
): Promise<Record<string, string>> {
  const answer = await ask(
    [
      "Guests of a restaurant in Vietnam wrote notes for the kitchen, in any language.",
      'The input is a JSON array of notes. Return under "vi" the Vietnamese translation of each, in the same order: short, plain words a cook understands.',
      "A note already in Vietnamese stays as it is. Never add anything.",
    ].join("\n"),
    notes,
    ["vi"],
  );
  if (!answer) return {};
  return Object.fromEntries(notes.map((note, i) => [note, answer.vi[i] ?? ""]));
}
