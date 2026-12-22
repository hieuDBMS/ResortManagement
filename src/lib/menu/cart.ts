import { knownChoices, type MenuOptionGroup } from "@/lib/menu/options";
import { LINE_OPTIONS, type LineOption } from "@/lib/menu/types";

/**
 * The guest's order before it is sent (FR-Q03). Kept in the browser per QR code, so a
 * reload or a closed tab does not lose it (NFR-10). Prices are never sent: the
 * database takes them from the menu.
 */

export type CartLine = {
  itemId: string;
  quantity: number;
  /** The dish's choices, "<group>/<choice>" (FR-Q16). */
  choices: string[];
  /** Requests of the first menu, only in a cart kept from before FR-Q16. */
  options: LineOption[];
  note: string;
};

export type Cart = {
  lines: CartLine[];
  note: string;
  /** The id of the order being sent; kept until it is answered (ADR 0010). */
  requestId: string | null;
};

export const EMPTY_CART: Cart = { lines: [], note: "", requestId: null };

/** As many of one dish as the database takes in one line. */
export const MAX_QUANTITY = 20;
/** Lines in one order, as the database takes them. */
export const MAX_LINES = 30;

/** The same dish with the same choices and note is one line. */
export const lineKey = (line: Omit<CartLine, "quantity">) =>
  [
    line.itemId,
    [...line.choices].sort().join(","),
    [...line.options].sort().join(","),
    line.note.trim(),
  ].join("|");

const clamp = (quantity: number) =>
  Math.max(0, Math.min(MAX_QUANTITY, Math.round(quantity)));

/** Any change of the lines starts a new order: the old request id is for the old one. */
const withLines = (cart: Cart, lines: CartLine[]): Cart => ({
  ...cart,
  lines: lines.filter((line) => line.quantity > 0),
  requestId: null,
});

export function addLine(cart: Cart, line: CartLine): Cart {
  const key = lineKey(line);
  const same = cart.lines.find((other) => lineKey(other) === key);
  if (same) {
    return withLines(
      cart,
      cart.lines.map((other) =>
        other === same
          ? { ...other, quantity: clamp(other.quantity + line.quantity) }
          : other,
      ),
    );
  }
  if (cart.lines.length >= MAX_LINES) return cart;
  return withLines(cart, [
    ...cart.lines,
    { ...line, note: line.note.trim(), quantity: clamp(line.quantity) },
  ]);
}

/**
 * A line changed in the dish's sheet: it keeps its place, or joins a line that already
 * has the same choices and note.
 */
export function replaceLine(cart: Cart, key: string, line: CartLine): Cart {
  const index = cart.lines.findIndex((other) => lineKey(other) === key);
  if (index < 0) return addLine(cart, line);
  const rest = cart.lines.filter((_, i) => i !== index);
  const newKey = lineKey(line);
  const same = rest.find((other) => lineKey(other) === newKey);
  if (same) {
    return withLines(
      cart,
      rest.map((other) =>
        other === same
          ? { ...other, quantity: clamp(other.quantity + line.quantity) }
          : other,
      ),
    );
  }
  const lines = [...rest];
  lines.splice(index, 0, {
    ...line,
    note: line.note.trim(),
    quantity: clamp(line.quantity),
  });
  return withLines(cart, lines);
}

export function setQuantity(cart: Cart, key: string, quantity: number): Cart {
  return withLines(
    cart,
    cart.lines.map((line) =>
      lineKey(line) === key ? { ...line, quantity: clamp(quantity) } : line,
    ),
  );
}

/**
 * One less of a dish, from the list's − button: the line added last loses one, so a
 * plate with its own requests (asked in the dish's sheet) stays when a plain one is there.
 */
export function removeOne(cart: Cart, itemId: string): Cart {
  // A plain loop backwards: findLast is missing on older iPhones.
  const lines = cart.lines.filter((line) => line.itemId === itemId);
  let last = lines[lines.length - 1];
  for (let i = lines.length - 1; i >= 0; i--) {
    const plain =
      lines[i].choices.length === 0 &&
      lines[i].options.length === 0 &&
      !lines[i].note;
    if (plain) {
      last = lines[i];
      break;
    }
  }
  if (!last) return cart;
  return withLines(
    cart,
    cart.lines.map((line) =>
      line === last ? { ...line, quantity: line.quantity - 1 } : line,
    ),
  );
}

/** How many of a dish are in the cart, whatever was asked of it. */
export const countOf = (cart: Cart, itemId: string) =>
  cart.lines
    .filter((line) => line.itemId === itemId)
    .reduce((sum, line) => sum + line.quantity, 0);

export const cartCount = (cart: Cart) =>
  cart.lines.reduce((sum, line) => sum + line.quantity, 0);

/** The sum of the lines, at the price of one plate with its choices (`priceOf`). */
export const cartTotal = (cart: Cart, priceOf: (line: CartLine) => number) =>
  cart.lines.reduce((sum, line) => sum + priceOf(line) * line.quantity, 0);

type Orderable = { is_available: boolean; options: MenuOptionGroup[] };

/**
 * Drops dishes that are no longer on the menu or sold out, and choices a dish no longer
 * has. A required choice the dish has since been given is left for the guest to make.
 */
export function keepAvailable(cart: Cart, items: Map<string, Orderable>): Cart {
  let changed = false;
  const lines: CartLine[] = [];
  for (const line of cart.lines) {
    const item = items.get(line.itemId);
    if (!item?.is_available) {
      changed = true;
      continue;
    }
    const choices = knownChoices(item.options, line.choices);
    if (choices.length !== line.choices.length) {
      changed = true;
      lines.push({ ...line, choices });
    } else {
      lines.push(line);
    }
  }
  return changed ? withLines(cart, lines) : cart;
}

/** What place_menu_order() takes. */
export const orderLines = (cart: Cart) =>
  cart.lines.map((line) => ({
    item_id: line.itemId,
    quantity: line.quantity,
    choices: line.choices,
    ...(line.options.length > 0 ? { options: line.options } : {}),
    note: line.note.trim() || null,
  }));

// ------------------------------------------------------------ In the browser

/** A cart older than this is from an earlier meal. */
const KEEP_MS = 6 * 60 * 60 * 1000;
export const cartKey = (token: string) => `menu-cart:${token}`;
const CHOICE = /^[a-z0-9_-]{1,24}\/[a-z0-9_-]{1,24}$/;

/** Reads what was stored, keeping only what is still a valid cart. */
export function parseCart(text: string | null, now: number): Cart {
  try {
    const stored = JSON.parse(text ?? "") as { at?: number; cart?: Cart };
    if (!stored.at || now - stored.at > KEEP_MS || !stored.cart) {
      return EMPTY_CART;
    }
    const { lines, note, requestId } = stored.cart;
    return {
      lines: (Array.isArray(lines) ? lines : [])
        .filter(
          (line) =>
            typeof line?.itemId === "string" &&
            Number.isInteger(line.quantity) &&
            line.quantity > 0,
        )
        .slice(0, MAX_LINES)
        .map((line) => ({
          itemId: line.itemId,
          quantity: clamp(line.quantity),
          choices: (Array.isArray(line.choices) ? line.choices : [])
            .filter(
              (choice): choice is string =>
                typeof choice === "string" && CHOICE.test(choice),
            )
            .slice(0, 60),
          options: (Array.isArray(line.options) ? line.options : []).filter(
            (option): option is LineOption =>
              LINE_OPTIONS.includes(option as LineOption),
          ),
          note: typeof line.note === "string" ? line.note.slice(0, 200) : "",
        })),
      note: typeof note === "string" ? note.slice(0, 300) : "",
      requestId: typeof requestId === "string" ? requestId : null,
    };
  } catch {
    return EMPTY_CART;
  }
}

/** What to keep in the browser; null when there is nothing to keep. */
export function serializeCart(cart: Cart, now = Date.now()): string | null {
  return cart.lines.length === 0 && !cart.note
    ? null
    : JSON.stringify({ at: now, cart });
}
