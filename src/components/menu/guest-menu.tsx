"use client";

import { CheckCircle2, Plus, ShoppingBag } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { CartSheet } from "@/components/menu/cart-sheet";
import { DishSheet } from "@/components/menu/dish-sheet";
import {
  DishImage,
  GuestContext,
  OrderStatusBadge,
  Price,
  TagList,
  type GuestContextValue,
  useGuest,
} from "@/components/menu/guest-parts";
import { GuestHeader } from "@/components/menu/guest-header";
import { LanguageSheet } from "@/components/menu/language-sheet";
import { useGuestOrders } from "@/components/menu/use-guest-orders";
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
  orderLines,
  parseCart,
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
  formatDong,
  formatRate,
  formatRateTime,
  rateOf,
} from "@/lib/menu/money";
import type { GuestPlace, MenuItem, PublicMenu } from "@/lib/menu/types";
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
  const [dish, setDish] = useState<MenuItem | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [sent, setSent] = useState<number | null>(null);
  const { orders, add: addOrder } = useGuestOrders(token);

  const strings = MENU_STRINGS[language];
  const items = useMemo(
    () => new Map(menu.items.map((item) => [item.id, item])),
    [menu.items],
  );
  // A dish sold out or taken off since the cart was filled leaves the cart.
  const cart = useMemo(
    () =>
      keepAvailable(
        parseCart(storedCart, openedAt),
        new Set(
          menu.items.filter((item) => item.is_available).map((item) => item.id),
        ),
      ),
    [storedCart, menu.items, openedAt],
  );
  const rate = currency ? rateOf(rates, currency) : null;
  const guest: GuestContextValue = { strings, language, currency, rate };
  const canOrder = place.ordering_open;

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    if (sent === null) return;
    const timer = setTimeout(() => setSent(null), 8000);
    return () => clearTimeout(timer);
  }, [sent]);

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
        if (hint === "item_unavailable" || hint === "ordering_closed") {
          router.refresh();
        }
        return;
      }
      addOrder({
        id: placed.id,
        number: placed.number,
        status: placed.status,
        created_at: new Date().toISOString(),
      });
      setCart(EMPTY_CART);
      setCartOpen(false);
      setSent(placed.number);
    } catch {
      setMessage(strings.noAnswer);
    } finally {
      setSending(false);
    }
  }

  const count = cartCount(cart);
  const total = cartTotal(cart, (id) => items.get(id)?.price ?? 0);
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
  const quote = currency
    ? rates?.rates.find((r) => r.code === currency)
    : undefined;

  return (
    <GuestContext.Provider value={guest}>
      {!languageChosen && storedLanguage === null ? (
        <LanguageSheet guessed={initialLanguage} onChoose={chooseLanguage} />
      ) : null}
      <div className="flex min-h-svh flex-1 flex-col pb-32">
        <GuestHeader
          place={place}
          onLanguage={chooseLanguage}
          onCurrency={(code) => {
            setStoredCurrency(code ?? "");
            rememberChoice(CURRENCY_COOKIE, code ?? NO_CURRENCY);
          }}
          rates={rates}
        />

        <main className="mx-auto w-full max-w-5xl flex-1 px-4">
          {!canOrder ? (
            <p
              role="status"
              className="mt-4 rounded-xl border border-status-warning/40 bg-status-warning/10 p-4 text-sm"
            >
              {strings.closed}
            </p>
          ) : null}

          {orders.length > 0 ? (
            <section
              aria-labelledby="guest-orders"
              className="mt-4 rounded-xl border bg-card p-4"
            >
              <h2 id="guest-orders" className="mb-2 font-medium">
                {strings.yourOrders}
              </h2>
              <ul className="space-y-1.5">
                {orders.map((order) => (
                  <li
                    key={order.id}
                    className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1"
                  >
                    <span className="font-medium tabular-nums">
                      #{order.number}
                      <span className="ml-2 text-sm font-normal text-muted-foreground">
                        {new Intl.DateTimeFormat(language, {
                          hour: "2-digit",
                          minute: "2-digit",
                        }).format(new Date(order.created_at))}
                      </span>
                    </span>
                    <OrderStatusBadge status={order.status} />
                  </li>
                ))}
              </ul>
            </section>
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
            />
          )}

          {sections.map(({ category, items: dishes }, index) => (
            <section
              key={category.id}
              id={`c-${category.id}`}
              aria-labelledby={`h-${category.id}`}
              className="scroll-mt-16 pt-7"
            >
              <h2
                id={`h-${category.id}`}
                className="mb-2 flex items-baseline gap-2 font-display text-2xl font-semibold"
              >
                {textIn(category.name, language)}
                <span className="font-sans text-sm font-normal text-muted-foreground tabular-nums">
                  {dishes.length}
                </span>
              </h2>
              <ul className="rounded-2xl border bg-card px-4 shadow-xs md:grid md:grid-cols-2 md:gap-x-8">
                {dishes.map((item, i) => (
                  <li
                    key={item.id}
                    className="border-t first:border-t-0 md:[&:nth-child(2)]:border-t-0"
                  >
                    <DishRow
                      item={item}
                      count={countOf(cart, item.id)}
                      canOrder={canOrder}
                      priority={index === 0 && i < 4}
                      onOpen={() => setDish(item)}
                      onAdd={() =>
                        add({
                          itemId: item.id,
                          quantity: 1,
                          options: [],
                          note: "",
                        })
                      }
                    />
                  </li>
                ))}
              </ul>
            </section>
          ))}

          <footer className="mt-10 space-y-1 border-t pt-4 text-xs text-muted-foreground">
            <p>{strings.pricesNote}</p>
            {quote && rates ? (
              <p>
                {fill(
                  rates.source === "vietcombank"
                    ? strings.rate
                    : strings.rateReference,
                  {
                    code: quote.code,
                    rate: formatRate(quote.transfer, language),
                    time: formatRateTime(rates.quotedAt, language),
                  },
                )}
              </p>
            ) : null}
            <p>{strings.allergy}</p>
          </footer>
        </main>

        <CartBar
          count={count}
          total={total}
          sent={sent}
          onOpen={() => setCartOpen(true)}
        />
      </div>

      {dish ? (
        <DishSheet
          item={dish}
          canOrder={canOrder}
          onAdd={add}
          onClose={() => setDish(null)}
        />
      ) : null}
      {cartOpen ? (
        <CartSheet
          cart={cart}
          items={items}
          onCartChange={setCart}
          onSend={send}
          sending={sending}
          message={message}
          canOrder={canOrder}
          guestName={guestName}
          onGuestName={(name) => setStoredName(name.slice(0, 40))}
          onClose={() => setCartOpen(false)}
        />
      ) : null}
    </GuestContext.Provider>
  );
}

/**
 * One dish as a row of the list: its whole name (a "regular" and a "large" differ only
 * at the end), a line of what it is, the price, and its picture on the right when it
 * has one. A phone shows six or more dishes at once instead of two empty pictures.
 */
function DishRow({
  item,
  count,
  canOrder,
  priority,
  onOpen,
  onAdd,
}: {
  item: MenuItem;
  count: number;
  canOrder: boolean;
  priority: boolean;
  onOpen: () => void;
  onAdd: () => void;
}) {
  const { strings, language } = useGuest();
  const name = textIn(item.name, language);
  const description = textIn(item.description, language);
  const orderable = canOrder && item.is_available;
  return (
    <article className="relative">
      <button
        type="button"
        onClick={onOpen}
        className="-mx-2 flex w-[calc(100%+1rem)] items-start gap-3 rounded-xl px-2 py-3.5 text-left outline-none select-none [-webkit-tap-highlight-color:transparent] focus-visible:ring-2 focus-visible:ring-ring active:bg-accent/70 pointer-fine:hover:bg-accent/40"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span
            className={cn(
              "leading-snug font-medium text-pretty",
              !item.is_available && "text-muted-foreground",
            )}
          >
            {count > 0 ? (
              <span className="mr-1 font-semibold text-primary tabular-nums">
                {count}×
              </span>
            ) : null}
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
          <span className="mt-1 flex flex-wrap items-baseline gap-x-2">
            <Price vnd={item.price} inline />
            {!item.is_available ? (
              <span className="text-sm font-semibold text-muted-foreground">
                · {strings.soldOut}
              </span>
            ) : null}
          </span>
        </span>
        {item.image_path ? (
          <DishImage
            item={item}
            priority={priority}
            sizes="112px"
            className="aspect-square size-24 shrink-0 rounded-xl sm:size-28"
          />
        ) : (
          // Room for the + button, so a long name never runs under it.
          <span aria-hidden className="w-11 shrink-0" />
        )}
      </button>
      {orderable ? (
        <button
          type="button"
          onClick={onAdd}
          aria-label={`${strings.add}: ${name}`}
          className={cn(
            "absolute flex size-11 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md transition-transform outline-none [-webkit-tap-highlight-color:transparent] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-90",
            // On the picture's lower corner, or at the foot of the row.
            item.image_path
              ? "top-19 -right-1.5 ring-4 ring-card sm:top-23"
              : "right-0 bottom-3.5",
          )}
        >
          <Plus className="size-5" strokeWidth={2.5} aria-hidden />
        </button>
      ) : null}
    </article>
  );
}

/** The bar at the foot: how many dishes and the total, opens the order. */
function CartBar({
  count,
  total,
  sent,
  onOpen,
}: {
  count: number;
  total: number;
  sent: number | null;
  onOpen: () => void;
}) {
  const { strings, language } = useGuest();
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto max-w-lg space-y-2">
        <p
          role="status"
          className={cn(
            "flex items-center gap-2 rounded-xl border bg-background p-3 text-sm font-medium shadow-lg transition-opacity",
            sent === null && "pointer-events-none opacity-0",
          )}
        >
          <CheckCircle2
            className="size-5 shrink-0 text-status-good"
            aria-hidden
          />
          {sent !== null ? fill(strings.sent, { n: sent }) : null}
        </p>
        {count > 0 ? (
          <button
            type="button"
            onClick={onOpen}
            className="flex h-14 w-full items-center gap-3 rounded-2xl bg-primary px-4 text-primary-foreground shadow-xl transition-transform active:scale-[0.98]"
          >
            <span className="relative">
              <ShoppingBag className="size-6" aria-hidden />
              <span className="absolute -top-2 -right-2 flex size-5 items-center justify-center rounded-full bg-brand-sun text-[0.7rem] font-bold text-brand-deep tabular-nums">
                {count}
              </span>
            </span>
            <span className="flex-1 text-left font-semibold">
              {strings.viewOrder}
            </span>
            <span className="font-semibold tabular-nums">
              {formatDong(total, language)}
            </span>
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** Category names in a row that sticks under the top while scrolling. */
function CategoryNav({
  sections,
}: {
  sections: { id: string; name: string }[];
}) {
  const [active, setActive] = useState(sections[0]?.id);
  const list = useRef<HTMLDivElement>(null);
  const ids = sections.map((s) => s.id).join(",");

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const top = entries
          .filter((entry) => entry.isIntersecting)
          .sort(
            (a, b) => a.boundingClientRect.top - b.boundingClientRect.top,
          )[0];
        if (top) setActive(top.target.id.slice(2));
      },
      { rootMargin: "-64px 0px -60% 0px" },
    );
    for (const id of ids.split(",")) {
      const section = document.getElementById(`c-${id}`);
      if (section) observer.observe(section);
    }
    return () => observer.disconnect();
  }, [ids]);

  // Keeps the chosen name in view in the row.
  useEffect(() => {
    list.current?.querySelector(`[data-id="${active}"]`)?.scrollIntoView({
      block: "nearest",
      inline: "center",
      behavior: "smooth",
    });
  }, [active]);

  return (
    <nav className="sticky top-0 z-20 -mx-4 mt-4 border-b bg-background">
      {/* The edges fade, so a guest sees there are more categories to swipe to. */}
      <div
        ref={list}
        className="flex scroll-px-4 [scrollbar-width:none] gap-1 overflow-x-auto overscroll-x-contain [mask-image:linear-gradient(to_right,transparent,#000_1rem,#000_calc(100%-2rem),transparent)] px-4 py-2"
      >
        {sections.map(({ id, name }) => (
          <a
            key={id}
            data-id={id}
            href={`#c-${id}`}
            aria-current={active === id ? "true" : undefined}
            className={cn(
              "flex min-h-10 shrink-0 items-center rounded-full px-4 text-sm font-medium whitespace-nowrap transition-colors",
              active === id
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-accent",
            )}
          >
            {name}
          </a>
        ))}
      </div>
    </nav>
  );
}
