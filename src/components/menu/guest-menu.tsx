"use client";

import {
  Check,
  ChefHat,
  ChevronRight,
  Clock,
  Minus,
  Plus,
  Search,
  SearchX,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { RESORT_NAME } from "@/components/manager/brand";
import { CartSheet } from "@/components/menu/cart-sheet";
import { DishSheet } from "@/components/menu/dish-sheet";
import {
  DishImage,
  GuestContext,
  OrderProgress,
  OrderStatusBadge,
  Price,
  TagList,
  type GuestContextValue,
  useGuest,
} from "@/components/menu/guest-parts";
import { GuestHeader } from "@/components/menu/guest-header";
import { LanguageSheet } from "@/components/menu/language-sheet";
import { OrderSheet } from "@/components/menu/order-sheet";
import {
  type GuestOrder,
  useGuestOrders,
} from "@/components/menu/use-guest-orders";
import { useGuestRates } from "@/components/menu/use-guest-rates";
import type { CurrencyCode, ExchangeRates } from "@/lib/exchange/rates";
import {
  EMPTY_CART,
  addLine,
  cartCount,
  cartTotal,
  countOf,
  keepAvailable,
  cartKey,
  lineKey,
  orderLines,
  parseCart,
  removeOne,
  replaceLine,
  serializeCart,
  type Cart,
  type CartLine,
} from "@/lib/menu/cart";
import { MENU_STRINGS, fill } from "@/lib/menu/i18n";
import {
  CURRENCY_COOKIE,
  LANGUAGE_COOKIE,
  NO_CURRENCY,
  isLanguage,
  textIn,
  type LanguageCode,
} from "@/lib/menu/languages";
import {
  formatClock,
  formatDong,
  formatRate,
  formatRateTime,
  rateOf,
} from "@/lib/menu/money";
import {
  chosenLabels,
  knownChoices,
  needsChoice,
  unitPrice,
  unmetGroups,
} from "@/lib/menu/options";
import type {
  GuestPlace,
  MenuItem,
  OrderLine,
  PublicMenu,
} from "@/lib/menu/types";
import { matches, searchText, searchWords } from "@/lib/menu/search";
import { newRequestId } from "@/lib/request-id";
import { createClient } from "@/lib/supabase/client";
import { isUnanswered } from "@/lib/supabase/unanswered";
import { useStoredText } from "@/lib/stored";
import { cn } from "@/lib/utils";

const LANGUAGE_KEY = "menu-language";
/**
 * The guest's choice also goes in a cookie, so that the next page comes from the
 * server in that language and money: nothing switches after it shows (NFR-13).
 */
function rememberChoice(name: string, value: string) {
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/m; Max-Age=31536000; SameSite=Lax`;
}
const CURRENCY_KEY = "menu-currency";
/** The guest's name, kept for their next order. */
const NAME_KEY = "menu-name";
const ERROR_HINTS = [
  "place_unknown",
  "ordering_closed",
  "too_many",
  "item_unavailable",
  "options_changed",
] as const;

/**
 * The menu a guest opens from the QR code on a table or in a room (FR-Q01 to FR-Q06).
 * Their language and money come from the browser and can be changed; the order
 * waits in the browser until it is sent.
 */
export function GuestMenu({
  token,
  place,
  menu,
  rates: initialRates,
  initialLanguage,
  initialCurrency,
  languageChosen,
}: {
  token: string;
  place: GuestPlace;
  menu: PublicMenu;
  rates: ExchangeRates | null;
  initialLanguage: LanguageCode;
  initialCurrency: CurrencyCode | null;
  /** The guest picked a language on an earlier visit (its cookie). */
  languageChosen: boolean;
}) {
  const router = useRouter();
  // What the guest chose before wins over what the browser says.
  const [storedLanguage, setStoredLanguage] = useStoredText(LANGUAGE_KEY);
  const [storedCurrency, setStoredCurrency] = useStoredText(CURRENCY_KEY);
  const [storedName, setStoredName] = useStoredText(NAME_KEY);
  const [storedCart, setStoredCart] = useStoredText(cartKey(token));
  const language = isLanguage(storedLanguage)
    ? storedLanguage
    : initialLanguage;
  const currency =
    storedCurrency === null
      ? initialCurrency
      : storedCurrency === ""
        ? null
        : (storedCurrency as CurrencyCode);
  const guestName = storedName ?? "";
  /** A cart older than six hours is from another meal. */
  const [openedAt] = useState(() => Date.now());
  const rates = useGuestRates(initialRates);
  /** The dish open in its sheet, and the cart's line when one is being changed. */
  const [dish, setDish] = useState<{
    item: MenuItem;
    line?: CartLine;
  } | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  /** The sent order the guest is looking at (FR-Q17). */
  const [shownOrder, setShownOrder] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  /** A short word at the foot: the order was sent, dishes were added again. */
  const [notice, setNotice] = useState<string | null>(null);
  /** What the guest is looking for; null when not searching. */
  const [query, setQuery] = useState<string | null>(null);
  const { orders, add: addOrder } = useGuestOrders(token);

  const strings = MENU_STRINGS[language];
  const items = useMemo(
    () => new Map(menu.items.map((item) => [item.id, item])),
    [menu.items],
  );
  // A dish sold out or taken off since the cart was filled leaves the cart, and so
  // does a choice the dish no longer has.
  const cart = useMemo(
    () => keepAvailable(parseCart(storedCart, openedAt), items),
    [storedCart, items, openedAt],
  );
  const priceOf = (line: CartLine) => {
    const item = items.get(line.itemId);
    return item ? unitPrice(item, line.choices) : 0;
  };
  const rate = currency ? rateOf(rates, currency) : null;
  const guest: GuestContextValue = { strings, language, currency, rate };
  const canOrder = place.ordering_open;

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    if (notice === null) return;
    const timer = setTimeout(() => setNotice(null), 8000);
    return () => clearTimeout(timer);
  }, [notice]);

  function chooseLanguage(code: LanguageCode) {
    setStoredLanguage(code);
    rememberChoice(LANGUAGE_COOKIE, code);
  }

  function setCart(next: Cart) {
    setStoredCart(serializeCart(next));
    setMessage(null);
  }

  function add(line: CartLine) {
    setCart(addLine(cart, line));
  }

  /**
   * The dishes of a sent order go in the cart again, with the same choices. A dish that
   * sold out, or whose choices changed so that one is now missing, is left out and the
   * guest is told.
   */
  function orderAgain(lines: OrderLine[]) {
    let next = cart;
    let skipped = false;
    for (const line of lines) {
      const item = items.get(line.item_id);
      const asked = (line.choices ?? []).map((choice) => choice.key);
      const choices = item ? knownChoices(item.options, asked) : [];
      if (
        !item?.is_available ||
        choices.length !== asked.length ||
        unmetGroups(item.options, choices).length > 0
      ) {
        skipped = true;
        continue;
      }
      next = addLine(next, {
        itemId: item.id,
        quantity: line.quantity,
        choices,
        options: line.options ?? [],
        note: line.note ?? "",
      });
    }
    tap();
    setCart(next);
    setShownOrder(null);
    setNotice(skipped ? strings.someUnavailable : strings.addedAgain);
    if (next.lines.length > 0) setCartOpen(true);
  }

  async function send() {
    if (!navigator.onLine) {
      setMessage(strings.offline);
      return;
    }
    // Kept with the cart: sent again after a lost answer, it is the same order.
    const requestId = cart.requestId ?? newRequestId();
    const pinned = { ...cart, requestId };
    setStoredCart(serializeCart(pinned));
    setSending(true);
    setMessage(null);
    try {
      const { data, error } = await createClient().rpc("place_menu_order", {
        p_token: token,
        p_request_id: requestId,
        p_lines: orderLines(pinned),
        p_note: pinned.note.trim() || undefined,
        p_language: language,
        p_currency: currency ?? undefined,
        p_guest_name: guestName.trim() || undefined,
      });
      const placed = data?.[0];
      if (error || !placed) {
        if (isUnanswered(error)) {
          setMessage(strings.noAnswer);
          return;
        }
        const hint = ERROR_HINTS.find((h) => h === error?.hint);
        setMessage(hint ? strings[`error_${hint}`] : strings.error_other);
        // The menu has changed: show it as it is now.
        if (
          hint === "item_unavailable" ||
          hint === "ordering_closed" ||
          hint === "options_changed"
        ) {
          router.refresh();
        }
        return;
      }
      // What was sent, kept at once so that the guest can look back at it (FR-Q17);
      // the kitchen's copy from the database replaces it.
      addOrder({
        id: placed.id,
        number: placed.number,
        status: placed.status,
        created_at: new Date().toISOString(),
        total: placed.total,
        lines: sentLines(pinned),
        note: pinned.note.trim() || null,
        guest_name: guestName.trim() || null,
        cancel_reason: null,
      });
      setCart(EMPTY_CART);
      setCartOpen(false);
      setNotice(fill(strings.sent, { n: placed.number }));
    } catch {
      setMessage(strings.noAnswer);
    } finally {
      setSending(false);
    }
  }

  /** The cart's lines as an order keeps them, in the guest's language. */
  function sentLines(sent: Cart): OrderLine[] {
    return sent.lines.flatMap((line) => {
      const item = items.get(line.itemId);
      if (!item) return [];
      // Both in the order of the dish's groups.
      const keys = knownChoices(item.options, line.choices);
      return [
        {
          item_id: item.id,
          name_vi: item.name.vi ?? "",
          name: textIn(item.name, language),
          quantity: line.quantity,
          price: unitPrice(item, line.choices),
          options: line.options,
          choices: chosenLabels(item.options, line.choices, language).map(
            (label, i) => ({
              key: keys[i],
              group_vi: "",
              name_vi: "",
              name: label.name,
              price: label.price,
            }),
          ),
          note: line.note.trim() || null,
        },
      ];
    });
  }

  const count = cartCount(cart);
  const total = cartTotal(cart, priceOf);
  const sections = useMemo(() => {
    // A plain loop: Map.groupBy is missing on older iPhones.
    const byCategory = new Map<string, MenuItem[]>();
    for (const item of menu.items) {
      const list = byCategory.get(item.category_id);
      if (list) list.push(item);
      else byCategory.set(item.category_id, [item]);
    }
    return menu.categories
      .map((category) => ({
        category,
        items: byCategory.get(category.id) ?? [],
      }))
      .filter((section) => section.items.length > 0);
  }, [menu]);
  // Each dish's words, once per language, not on every key the guest types.
  const index = useMemo(
    () =>
      new Map(
        menu.items.map((item) => [
          item.id,
          searchText(
            [
              textIn(item.name, language),
              item.name.vi,
              // English helps a tourist; a Vietnamese reader would only get noise ("ga" → garlic).
              language === "vi" ? "" : item.name.en,
              textIn(item.description, language),
            ].join(" "),
          ),
        ]),
      ),
    [menu.items, language],
  );
  const shown = useMemo(() => {
    const words = searchWords(query ?? "");
    if (words.length === 0) return sections;
    return sections
      .map(({ category, items: dishes }) => ({
        category,
        items: dishes.filter((item) =>
          matches(index.get(item.id) ?? "", words),
        ),
      }))
      .filter((section) => section.items.length > 0);
  }, [sections, query, index]);
  const quote = currency
    ? rates?.rates.find((r) => r.code === currency)
    : undefined;

  return (
    <GuestContext.Provider value={guest}>
      {!languageChosen && storedLanguage === null ? (
        <LanguageSheet guessed={initialLanguage} onChoose={chooseLanguage} />
      ) : null}
      <div className="flex min-h-svh flex-1 flex-col">
        <GuestHeader
          place={place}
          onLanguage={chooseLanguage}
          onCurrency={(code) => {
            setStoredCurrency(code ?? "");
            rememberChoice(CURRENCY_COOKIE, code ?? NO_CURRENCY);
          }}
          rates={rates}
        />

        {/* The menu rises over the landscape as a sheet with round corners. */}
        <div className="relative z-10 -mt-6 flex flex-1 flex-col rounded-t-[1.75rem] bg-background pb-36 shadow-[0_-8px_24px_-16px_rgb(0_0_0/0.25)]">
          <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-5">
            {!canOrder ? (
              <p
                role="status"
                className="mb-4 flex items-start gap-3 rounded-2xl bg-status-warning/12 p-4 text-sm ring-1 ring-status-warning/40"
              >
                <Clock
                  aria-hidden
                  className="mt-0.5 size-4 shrink-0 text-foreground/70"
                />
                {strings.closed}
              </p>
            ) : null}

            {orders.length > 0 ? (
              <GuestOrders
                orders={orders}
                items={items}
                onOpen={(id) => setShownOrder(id)}
              />
            ) : null}

            {sections.length === 0 ? (
              <p className="mt-10 text-center text-muted-foreground">
                {strings.emptyMenu}
              </p>
            ) : (
              <CategoryNav
                sections={sections.map(({ category }) => ({
                  id: category.id,
                  name: textIn(category.name, language),
                }))}
                query={query}
                onQuery={setQuery}
              />
            )}

            {query?.trim() && shown.length === 0 ? (
              <div
                role="status"
                className="mt-12 flex flex-col items-center gap-3 text-center text-muted-foreground"
              >
                <span className="flex size-14 items-center justify-center rounded-full bg-muted">
                  <SearchX aria-hidden className="size-6" />
                </span>
                <p className="max-w-xs text-balance">
                  {fill(strings.noResults, { q: query.trim() })}
                </p>
              </div>
            ) : null}

            {shown.map(({ category, items: dishes }, index) => (
              <section
                key={category.id}
                id={`c-${category.id}`}
                aria-labelledby={`h-${category.id}`}
                className="scroll-mt-16 pt-8"
              >
                <h2
                  id={`h-${category.id}`}
                  className="mb-3 flex items-center gap-2 px-1 font-display text-[1.375rem] leading-tight font-semibold"
                >
                  {textIn(category.name, language)}
                  <span className="rounded-full bg-muted px-2 py-0.5 font-sans text-xs font-medium text-muted-foreground tabular-nums">
                    {dishes.length}
                  </span>
                </h2>
                <ul className="overflow-hidden rounded-3xl bg-card shadow-xs ring-1 ring-border/70 md:grid md:grid-cols-2">
                  {dishes.map((item, i) => {
                    const count = countOf(cart, item.id);
                    return (
                      <li
                        key={item.id}
                        className={cn(
                          "relative border-t border-border/70 px-4 first:border-t-0 md:odd:border-r md:[&:nth-child(2)]:border-t-0",
                          // A dish in the order: a bar at its edge and a tint, with − n + saying how many.
                          count > 0 &&
                            "bg-primary/[0.045] before:absolute before:inset-y-4 before:left-0 before:w-1 before:rounded-r-full before:bg-primary",
                        )}
                      >
                        <DishRow
                          item={item}
                          count={count}
                          canOrder={canOrder}
                          priority={index === 0 && i < 4}
                          onOpen={() => setDish({ item })}
                          onAdd={() => {
                            // A choice to make first: the dish opens to ask it.
                            if (needsChoice(item.options)) {
                              setDish({ item });
                              return;
                            }
                            tap();
                            add({
                              itemId: item.id,
                              quantity: 1,
                              choices: [],
                              options: [],
                              note: "",
                            });
                          }}
                          onRemove={() => {
                            tap();
                            setCart(removeOne(cart, item.id));
                          }}
                        />
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}

            <footer className="mt-12 space-y-2 px-1 text-center text-xs text-pretty text-muted-foreground">
              <p>{strings.pricesNote}</p>
              {quote && rates ? (
                <p className="tabular-nums">
                  {fill(
                    rates.source === "vietcombank"
                      ? strings.rate
                      : strings.rateReference,
                    {
                      code: quote.code,
                      rate: formatRate(quote.transfer, language),
                      time: formatRateTime(rates.quotedAt),
                    },
                  )}
                </p>
              ) : null}
              <p>{strings.allergy}</p>
              <p className="pt-2 font-display text-sm font-semibold text-foreground/70">
                {RESORT_NAME}
              </p>
            </footer>
          </main>
        </div>

        <CartBar
          count={count}
          total={total}
          notice={notice}
          onOpen={() => setCartOpen(true)}
        />
      </div>

      {dish ? (
        <DishSheet
          key={dish.item.id}
          item={dish.item}
          line={dish.line}
          canOrder={canOrder}
          onSubmit={(line) => {
            tap();
            if (dish.line) {
              setCart(replaceLine(cart, lineKey(dish.line), line));
            } else {
              add(line);
            }
          }}
          onClose={() => {
            setDish(null);
            // A line changed from the cart: back to the cart.
            if (dish.line) setCartOpen(true);
          }}
        />
      ) : null}
      {shownOrder ? (
        <OrderSheetFor
          order={orders.find((order) => order.id === shownOrder)}
          place={place}
          items={items}
          onOrderAgain={canOrder ? orderAgain : null}
          onClose={() => setShownOrder(null)}
        />
      ) : null}
      {cartOpen ? (
        <CartSheet
          cart={cart}
          items={items}
          place={place}
          onCartChange={setCart}
          onSend={send}
          sending={sending}
          message={message}
          canOrder={canOrder}
          guestName={guestName}
          onGuestName={(name) => setStoredName(name.slice(0, 40))}
          onEdit={(line) => {
            const item = items.get(line.itemId);
            if (!item) return;
            // One sheet at a time: the cart comes back when the dish closes.
            setCartOpen(false);
            setDish({ item, line });
          }}
          onClose={() => setCartOpen(false)}
        />
      ) : null}
    </GuestContext.Provider>
  );
}

/** A short buzz under the finger on phones that have one (not iPhones). */
function tap() {
  try {
    navigator.vibrate?.(8);
  } catch {
    // Some browsers refuse it outside a tap: nothing is lost.
  }
}

/** The open order, or nothing once it is no longer kept (a day later). */
function OrderSheetFor({
  order,
  ...props
}: Omit<Parameters<typeof OrderSheet>[0], "order" | "onOrderAgain"> & {
  order: GuestOrder | undefined;
  onOrderAgain: ((lines: OrderLine[]) => void) | null;
}) {
  if (!order) return null;
  const { onOrderAgain, ...rest } = props;
  return (
    <OrderSheet
      {...rest}
      order={order}
      onOrderAgain={
        onOrderAgain && order.lines
          ? () => onOrderAgain(order.lines ?? [])
          : null
      }
    />
  );
}

/**
 * The guest's orders of today (FR-Q05, FR-Q17): how far the kitchen is with each, the
 * dishes in a line, and what they come to so far. Each opens to show everything in it.
 */
function GuestOrders({
  orders,
  items,
  onOpen,
}: {
  orders: GuestOrder[];
  items: Map<string, MenuItem>;
  onOpen: (id: string) => void;
}) {
  const { strings, language } = useGuest();
  const kept = orders.filter((order) => order.status !== "cancelled");
  const known = kept.every((order) => order.total !== undefined);
  const sum = kept.reduce((total, order) => total + (order.total ?? 0), 0);
  return (
    <section
      aria-labelledby="guest-orders"
      className="mb-5 overflow-hidden rounded-3xl bg-card shadow-xs ring-1 ring-border/70"
    >
      <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-2">
        <h2
          id="guest-orders"
          className="flex items-center gap-2 text-sm font-semibold"
        >
          <ChefHat aria-hidden className="size-4 text-muted-foreground" />
          {strings.yourOrders}
        </h2>
        <span className="text-xs text-muted-foreground tabular-nums">
          {orders.length}
        </span>
      </div>
      <ul className="divide-y divide-border/70">
        {orders.map((order) => {
          const names = (order.lines ?? []).map(
            (line) =>
              `${line.quantity}× ${
                items.get(line.item_id)
                  ? textIn(items.get(line.item_id)!.name, language)
                  : line.name
              }`,
          );
          return (
            <li key={order.id}>
              <button
                type="button"
                onClick={() => onOpen(order.id)}
                aria-label={fill(strings.orderTitle, { n: order.number })}
                className="flex w-full items-center gap-3 px-4 py-3 text-left outline-none [-webkit-tap-highlight-color:transparent] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:bg-accent/70 pointer-fine:hover:bg-accent/40"
              >
                <span className="min-w-0 flex-1 space-y-1.5">
                  <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <span className="font-semibold tabular-nums">
                      #{order.number}
                      <span className="ml-2 text-sm font-normal text-muted-foreground">
                        {formatClock(order.created_at)}
                      </span>
                    </span>
                    <OrderStatusBadge status={order.status} />
                  </span>
                  {names.length > 0 ? (
                    <span className="block truncate text-sm text-muted-foreground">
                      {names.join(", ")}
                    </span>
                  ) : null}
                  <OrderProgress status={order.status} />
                </span>
                <ChevronRight
                  aria-hidden
                  className="size-5 shrink-0 text-muted-foreground"
                />
              </button>
            </li>
          );
        })}
      </ul>
      {known && kept.length > 0 ? (
        <div className="flex items-baseline justify-between gap-3 border-t bg-muted/40 px-4 py-3">
          <span className="text-sm text-muted-foreground">
            {strings.todayTotal}
          </span>
          <Price vnd={sum} inline className="justify-end text-right" />
        </div>
      ) : null}
    </section>
  );
}

/**
 * One dish as a row of the list: its whole name (a "regular" and a "large" differ only
 * at the end), a line of what it is, the price, and its picture when it has one. The
 * row opens the dish; + adds one plate, and once there is one it becomes − n + (FR-Q03).
 */
function DishRow({
  item,
  count,
  canOrder,
  priority,
  onOpen,
  onAdd,
  onRemove,
}: {
  item: MenuItem;
  count: number;
  canOrder: boolean;
  priority: boolean;
  onOpen: () => void;
  onAdd: () => void;
  onRemove: () => void;
}) {
  const { strings, language } = useGuest();
  const name = textIn(item.name, language);
  const description = textIn(item.description, language);
  const orderable = canOrder && item.is_available;
  const photo = Boolean(item.image_path);
  return (
    <article data-dish={item.id} className="flex gap-3 py-4">
      <button
        type="button"
        onClick={onOpen}
        className="-mx-2 -my-2 flex min-w-0 flex-1 flex-col items-start gap-1 rounded-xl px-2 py-2 text-left outline-none select-none [-webkit-tap-highlight-color:transparent] focus-visible:ring-2 focus-visible:ring-ring active:bg-accent/70 pointer-fine:hover:bg-accent/40"
      >
        <span
          className={cn(
            "text-[0.975rem] leading-snug font-medium text-pretty",
            !item.is_available && "text-muted-foreground line-through",
          )}
        >
          {name}
        </span>
        {description ? (
          <span className="line-clamp-2 text-sm text-pretty text-muted-foreground">
            {description}
          </span>
        ) : null}
        <TagList
          tags={item.tags.filter((tag) => tag !== "nuts")}
          className="mt-0.5"
        />
        {item.options.length > 0 && orderable ? (
          <span className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
            <SlidersHorizontal aria-hidden className="size-3" />
            {strings.customizable}
          </span>
        ) : null}
        <span className="mt-auto flex flex-wrap items-baseline gap-x-2 pt-1.5">
          <Price vnd={item.price} inline />
          {!item.is_available ? (
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
              {strings.soldOut}
            </span>
          ) : null}
        </span>
      </button>

      <div
        className={cn(
          "flex shrink-0 flex-col items-end",
          !photo && "justify-end",
        )}
      >
        {photo ? (
          // The picture opens the dish too; the row's button already says so.
          <button
            type="button"
            tabIndex={-1}
            aria-hidden
            onClick={onOpen}
            className="overflow-hidden rounded-2xl ring-1 ring-black/5 [-webkit-tap-highlight-color:transparent]"
          >
            <DishImage
              item={item}
              priority={priority}
              sizes="112px"
              className="aspect-square size-24 sm:size-28"
            />
          </button>
        ) : null}
        {orderable ? (
          count > 0 ? (
            <span
              role="group"
              aria-label={`${strings.quantity}: ${name}`}
              className={cn(
                "mt-auto inline-flex items-center rounded-full bg-primary text-primary-foreground shadow-md",
                photo && OVER_PHOTO,
              )}
            >
              <button
                type="button"
                onClick={onRemove}
                aria-label={`${strings.less}: ${name}`}
                className={cn(STEP, "rounded-l-full")}
              >
                <Minus className="size-4" strokeWidth={2.5} aria-hidden />
              </button>
              <span
                key={count}
                aria-live="polite"
                className="min-w-6 animate-pop text-center text-sm font-semibold tabular-nums motion-reduce:animate-none"
              >
                {count}
              </span>
              <button
                type="button"
                onClick={onAdd}
                aria-label={`${strings.add}: ${name}`}
                className={cn(STEP, "rounded-r-full")}
              >
                <Plus className="size-4" strokeWidth={2.5} aria-hidden />
              </button>
            </span>
          ) : (
            // 44 px to touch, a 36 px circle to see.
            <button
              type="button"
              onClick={onAdd}
              aria-label={`${strings.add}: ${name}`}
              className={cn(
                "group mt-auto -mr-1 -mb-1 flex size-11 items-center justify-center rounded-full outline-none [-webkit-tap-highlight-color:transparent] focus-visible:ring-2 focus-visible:ring-ring",
                photo && OVER_PHOTO,
              )}
            >
              <span
                className={cn(
                  "flex size-9 items-center justify-center rounded-full transition-transform group-active:scale-90",
                  photo
                    ? "bg-card text-primary shadow-md ring-1 ring-border"
                    : "bg-primary text-primary-foreground shadow-sm pointer-fine:group-hover:bg-primary/90",
                )}
              >
                <Plus className="size-5" strokeWidth={2.5} aria-hidden />
              </span>
            </button>
          )
        ) : null}
      </div>
    </article>
  );
}

/** A control on a dish's photo sits over its lower edge, as delivery apps do. */
const OVER_PHOTO = "relative -mt-8 mr-1";

/** A button of the − n + in a row: 44 px under a finger. */
const STEP =
  "flex size-10 items-center justify-center outline-none [-webkit-tap-highlight-color:transparent] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:bg-black/15 pointer-coarse:size-11";

/** The bar at the foot: how many dishes and the total, opens the order. */
function CartBar({
  count,
  total,
  notice,
  onOpen,
}: {
  count: number;
  total: number;
  notice: string | null;
  onOpen: () => void;
}) {
  const { strings, language } = useGuest();
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto max-w-lg space-y-2">
        <p
          role="status"
          className={cn(
            "flex items-center gap-3 rounded-2xl bg-foreground py-2.5 pr-4 pl-2.5 text-sm font-medium text-background shadow-xl transition-[opacity,transform] duration-300",
            notice === null ? "translate-y-2 opacity-0" : "pointer-events-auto",
          )}
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-status-good text-white">
            <Check className="size-4" strokeWidth={3} aria-hidden />
          </span>
          {notice}
        </p>
        {count > 0 ? (
          <button
            type="button"
            onClick={onOpen}
            className="pointer-events-auto flex h-14 w-full animate-rise items-center gap-3 rounded-full bg-primary pr-4 pl-2 text-primary-foreground shadow-[0_12px_32px_-8px_color-mix(in_oklch,var(--primary)_70%,transparent)] transition-transform outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-[0.98] motion-reduce:animate-none"
          >
            <span
              key={count}
              className="flex size-10 shrink-0 animate-pop items-center justify-center rounded-full bg-primary-foreground text-base font-bold text-primary tabular-nums motion-reduce:animate-none"
            >
              {count}
            </span>
            <span className="min-w-0 flex-1 truncate text-left font-semibold">
              {strings.viewOrder}
            </span>
            <span className="font-semibold tabular-nums">
              {formatDong(total, language)}
            </span>
            <ChevronRight aria-hidden className="-ml-1 size-5 opacity-80" />
          </button>
        ) : null}
      </div>
    </div>
  );
}

/**
 * A search field that is always in sight, then the row that sticks under the top
 * while scrolling: a search button and the category names. Searching, the row is a
 * search box (81 dishes is a long list).
 */
function CategoryNav({
  sections,
  query,
  onQuery,
}: {
  sections: { id: string; name: string }[];
  query: string | null;
  /** null closes the search. */
  onQuery: (query: string | null) => void;
}) {
  const { strings } = useGuest();
  const [active, setActive] = useState(sections[0]?.id);
  /** The row has reached the top and lies over the dishes: it shows a shadow. */
  const [stuck, setStuck] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const chosenUntil = useRef(0);
  const ids = sections.map((s) => s.id).join(",");
  const searching = query !== null;

  // The category whose heading has passed under the row is the one being read. Worked
  // out from the scroll position once a frame: an observer only reports the sections
  // that changed, and missed a category reached with a jump.
  useEffect(() => {
    if (searching) return;
    const headings = ids
      .split(",")
      .map((id) => document.getElementById(`c-${id}`))
      .filter((el): el is HTMLElement => el !== null);
    let frame = 0;
    const update = () => {
      frame = 0;
      setStuck((top.current?.getBoundingClientRect().top ?? 1) <= 0);
      // A name just tapped stays marked while the page scrolls to it.
      if (Date.now() < chosenUntil.current) return;
      const line =
        (top.current?.nextElementSibling?.getBoundingClientRect().bottom ?? 0) +
        8;
      let current = headings[0];
      for (const heading of headings) {
        if (heading.getBoundingClientRect().top <= line) current = heading;
        else break;
      }
      // At the foot of the page the last categories never reach the top.
      const end = document.documentElement;
      if (window.scrollY + window.innerHeight >= end.scrollHeight - 2) {
        current = headings[headings.length - 1];
      }
      if (current) setActive(current.id.slice(2));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [ids, searching]);

  // Keeps the chosen name in view in the row.
  useEffect(() => {
    list.current?.querySelector(`[data-id="${active}"]`)?.scrollIntoView({
      block: "nearest",
      inline: "center",
      behavior: "smooth",
    });
  }, [active]);

  function startSearch() {
    onQuery("");
    // The results start under the row: bring the row to the top of the screen.
    const y = (top.current?.getBoundingClientRect().top ?? 0) + window.scrollY;
    window.scrollTo({ top: y });
  }

  return (
    <>
      <button
        type="button"
        onClick={startSearch}
        className="flex h-12 w-full items-center gap-3 rounded-full bg-muted px-4 text-left text-muted-foreground ring-1 ring-border/60 transition-colors outline-none [-webkit-tap-highlight-color:transparent] focus-visible:ring-2 focus-visible:ring-ring active:bg-accent md:max-w-md pointer-fine:hover:bg-accent/60"
      >
        <Search aria-hidden className="size-5 shrink-0" />
        <span className="truncate">{strings.search}</span>
      </button>
      <div ref={top} aria-hidden className="mt-2" />
      <nav
        className={cn(
          "sticky top-0 z-20 -mx-4 bg-background transition-shadow",
          stuck || searching
            ? "shadow-[0_8px_16px_-12px_rgb(0_0_0/0.3)]"
            : "shadow-none",
        )}
      >
        {searching ? (
          <div className="flex items-center gap-2 px-4 py-2">
            <label className="relative flex min-w-0 flex-1 items-center">
              <Search
                aria-hidden
                className="pointer-events-none absolute left-3.5 size-4 text-muted-foreground"
              />
              <input
                type="search"
                autoFocus
                enterKeyHint="search"
                aria-label={strings.search}
                placeholder={strings.search}
                value={query}
                onChange={(event) => onQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") onQuery(null);
                  if (event.key === "Enter") event.currentTarget.blur();
                }}
                // 16 px text: an iPhone zooms into anything smaller.
                className="h-10 w-full min-w-0 rounded-full bg-muted pr-3 pl-10 text-base ring-1 ring-border/60 outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-11 [&::-webkit-search-cancel-button]:hidden"
              />
            </label>
            <button
              type="button"
              onClick={() => onQuery(null)}
              aria-label={strings.close}
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted hover:bg-accent pointer-coarse:size-11"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
        ) : (
          <div className="flex items-center">
            <button
              type="button"
              onClick={startSearch}
              aria-label={strings.search}
              className="ml-2 flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent pointer-coarse:size-11"
            >
              <Search className="size-5" aria-hidden />
            </button>
            {/* The edges fade, so a guest sees there are more categories to swipe to. */}
            <div
              ref={list}
              className="flex min-w-0 flex-1 scroll-px-3 [scrollbar-width:none] gap-1.5 overflow-x-auto overscroll-x-contain [mask-image:linear-gradient(to_right,transparent,#000_0.5rem,#000_calc(100%-2rem),transparent)] px-2 py-2"
            >
              {sections.map(({ id, name }) => (
                <a
                  key={id}
                  data-id={id}
                  href={`#c-${id}`}
                  aria-current={active === id ? "true" : undefined}
                  onClick={() => {
                    setActive(id);
                    chosenUntil.current = Date.now() + 1000;
                  }}
                  className={cn(
                    "flex min-h-10 shrink-0 items-center rounded-full px-4 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11",
                    active === id
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "bg-muted/70 text-foreground/75 hover:bg-accent",
                  )}
                >
                  {name}
                </a>
              ))}
              <span aria-hidden className="w-4 shrink-0" />
            </div>
          </div>
        )}
      </nav>
    </>
  );
}
