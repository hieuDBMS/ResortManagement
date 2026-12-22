import { textIn, type LanguageCode } from "@/lib/menu/languages";
import type { MenuText } from "@/lib/menu/types";

/**
 * A dish's own choices (FR-Q16, ADR 0022): groups such as size, spice level or extras,
 * each required or optional, taking from `min` to `max` choices; a choice may add to
 * the price. The database checks the same rules (is_menu_options, menu_line_choices)
 * and prices the order itself: what is worked out here is only shown.
 */

export type MenuChoice = {
  id: string;
  name: MenuText;
  /** Added to the dish's price, in đồng, 0 or more. */
  price: number;
};

export type MenuOptionGroup = {
  id: string;
  name: MenuText;
  min: number;
  max: number;
  choices: MenuChoice[];
};

/** What the database takes. */
export const MAX_GROUPS = 8;
export const MAX_CHOICES = 20;
export const MAX_CHOICE_PRICE = 10_000_000;
const ID = /^[a-z0-9_-]{1,24}$/;

/** "size/large": how a cart line and an order name a choice. */
export const choiceKey = (groupId: string, choiceId: string) =>
  `${groupId}/${choiceId}`;

export const isRequired = (group: MenuOptionGroup) => group.min > 0;

/** A dish that cannot go in the order with one tap: a group needs the guest's choice. */
export const needsChoice = (options: MenuOptionGroup[]) =>
  options.some(isRequired);

/**
 * What the dish's sheet starts with: the first choice of every group where exactly one
 * must be chosen (the manager puts the usual one first).
 */
export function defaultChoices(options: MenuOptionGroup[]): string[] {
  return options
    .filter((group) => group.min === 1 && group.max === 1)
    .map((group) => choiceKey(group.id, group.choices[0].id));
}

/** Only the choices the dish still has, in the order of its groups. */
export function knownChoices(
  options: MenuOptionGroup[],
  chosen: readonly string[],
): string[] {
  const wanted = new Set(chosen);
  return options.flatMap((group) =>
    group.choices
      .map((choice) => choiceKey(group.id, choice.id))
      .filter((key) => wanted.has(key)),
  );
}

/** How many choices of a group are taken. */
export const takenIn = (group: MenuOptionGroup, chosen: readonly string[]) =>
  group.choices.filter((choice) =>
    chosen.includes(choiceKey(group.id, choice.id)),
  ).length;

/** The groups whose rule the choices do not meet yet: too few, or too many. */
export function unmetGroups(
  options: MenuOptionGroup[],
  chosen: readonly string[],
): MenuOptionGroup[] {
  return options.filter((group) => {
    const taken = takenIn(group, chosen);
    return taken < group.min || taken > group.max;
  });
}

/**
 * Picks or drops a choice. In a group of one, picking another replaces it; in a larger
 * group a choice is not added past `max`.
 */
export function toggleChoice(
  options: MenuOptionGroup[],
  chosen: readonly string[],
  groupId: string,
  choiceId: string,
): string[] {
  const group = options.find((g) => g.id === groupId);
  if (!group) return [...chosen];
  const key = choiceKey(groupId, choiceId);
  if (chosen.includes(key)) {
    // A required single choice stays: there is nothing to fall back on.
    if (group.min === 1 && group.max === 1) return [...chosen];
    return chosen.filter((other) => other !== key);
  }
  if (group.max === 1) {
    const prefix = `${groupId}/`;
    return knownChoices(options, [
      ...chosen.filter((other) => !other.startsWith(prefix)),
      key,
    ]);
  }
  if (takenIn(group, chosen) >= group.max) return [...chosen];
  return knownChoices(options, [...chosen, key]);
}

/** The price of one plate with its choices. */
export function unitPrice(
  item: { price: number; options: MenuOptionGroup[] },
  chosen: readonly string[],
): number {
  let price = item.price;
  for (const group of item.options) {
    for (const choice of group.choices) {
      if (chosen.includes(choiceKey(group.id, choice.id)))
        price += choice.price;
    }
  }
  return price;
}

export type ChosenLabel = { group: string; name: string; price: number };

/** The chosen choices in words, in the guest's language, in the order of the groups. */
export function chosenLabels(
  options: MenuOptionGroup[],
  chosen: readonly string[],
  language: LanguageCode,
): ChosenLabel[] {
  return options.flatMap((group) =>
    group.choices
      .filter((choice) => chosen.includes(choiceKey(group.id, choice.id)))
      .map((choice) => ({
        group: textIn(group.name, language),
        name: textIn(choice.name, language),
        price: choice.price,
      })),
  );
}

/** How the rule of a group reads: "Choose 1", "Choose up to 3", "Choose 1–2". */
export type GroupRule =
  | { kind: "exactly"; n: number }
  | { kind: "upTo"; n: number }
  | { kind: "between"; min: number; max: number };

export function groupRule(group: MenuOptionGroup): GroupRule {
  if (group.min === group.max) return { kind: "exactly", n: group.max };
  if (group.min === 0) return { kind: "upTo", n: group.max };
  return { kind: "between", min: group.min, max: group.max };
}

// ------------------------------------------------------------ The manager's form

const isText = (value: unknown, required: boolean): value is MenuText =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  Object.entries(value).every(
    ([code, text]) =>
      /^[a-z]{2}$/.test(code) && typeof text === "string" && text.length <= 600,
  ) &&
  (!required || Boolean((value as MenuText).vi?.trim()));

const isCount = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= 0 &&
  value < 100;

/**
 * The groups of a dish as the form sends them (JSON), checked by the database's rules;
 * null when they break one. Names are trimmed and empty translations left out.
 */
export function readOptions(input: unknown): MenuOptionGroup[] | null {
  if (!Array.isArray(input) || input.length > MAX_GROUPS) return null;
  const groups: MenuOptionGroup[] = [];
  for (const raw of input as Record<string, unknown>[]) {
    if (typeof raw !== "object" || raw === null) return null;
    const { id, name, min, max, choices } = raw;
    if (
      typeof id !== "string" ||
      !ID.test(id) ||
      groups.some((g) => g.id === id) ||
      !isText(name, true) ||
      !isCount(min) ||
      !isCount(max) ||
      !Array.isArray(choices) ||
      choices.length === 0 ||
      choices.length > MAX_CHOICES ||
      max < 1 ||
      min > max ||
      max > choices.length
    ) {
      return null;
    }
    const read: MenuChoice[] = [];
    for (const choice of choices as Record<string, unknown>[]) {
      if (
        typeof choice !== "object" ||
        choice === null ||
        typeof choice.id !== "string" ||
        !ID.test(choice.id) ||
        read.some((c) => c.id === choice.id) ||
        !isText(choice.name, true) ||
        typeof choice.price !== "number" ||
        !Number.isInteger(choice.price) ||
        choice.price < 0 ||
        choice.price > MAX_CHOICE_PRICE
      ) {
        return null;
      }
      read.push({
        id: choice.id,
        name: cleanText(choice.name as MenuText),
        price: choice.price,
      });
    }
    groups.push({ id, name: cleanText(name), min, max, choices: read });
  }
  return groups;
}

function cleanText(text: MenuText): MenuText {
  const out: MenuText = {};
  for (const [code, value] of Object.entries(text)) {
    const trimmed = value?.trim().slice(0, 600);
    if (trimmed) out[code] = trimmed;
  }
  return out;
}

/** A short id for a new group or choice, unique enough within one dish. */
export const newOptionId = () => Math.random().toString(36).slice(2, 10);
