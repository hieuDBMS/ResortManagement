import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GuestMenu } from "@/components/menu/guest-menu";
import type { MenuItem, PublicMenu } from "@/lib/menu/types";

const { rpc, refresh } = vi.hoisted(() => ({ rpc: vi.fn(), refresh: vi.fn() }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ rpc }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const item = (id: string, vi: string, en: string, more = {}): MenuItem => ({
  id,
  category_id: "beer",
  name: { vi, en },
  description: {},
  price: 20_000,
  image_path: null,
  tags: [],
  options: [],
  is_available: true,
  is_active: true,
  sort_order: 1,
  updated_at: "2026-12-22T00:00:00Z",
  ...more,
});
const MENU = {
  categories: [
    { id: "beer", name: { vi: "Bia", en: "Beer" } },
    { id: "egg", name: { vi: "Trứng", en: "Eggs" } },
  ],
  items: [
    item("a", "Tiger lon", "Tiger (can)"),
    item("b", "Trứng chiên", "Omelette", { category_id: "egg" }),
  ],
} as unknown as PublicMenu;

function menu(data = MENU) {
  return (
    <GuestMenu
      token="0123456789abcdef0123456789abcdef"
      place={{ kind: "table", label: "1", ordering_open: true }}
      menu={data}
      rates={null}
      initialLanguage="en"
      initialCurrency={null}
      languageChosen
    />
  );
}

type Answer = { data: unknown; error: unknown };
/** Answers the order; the questions about earlier orders get nothing new. */
function answer(order: (signal: AbortSignal) => Promise<Answer>) {
  rpc.mockImplementation((name: string) =>
    name === "place_menu_order"
      ? { abortSignal: order }
      : Promise.resolve({ data: null, error: null }),
  );
}
const add = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name: `Add: ${name}` }));
const openCart = () =>
  fireEvent.click(screen.getByRole("button", { name: /View order/ }));
const send = async () =>
  act(async () =>
    fireEvent.click(screen.getByRole("button", { name: /Send to kitchen/ })),
  );

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  window.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
  answer(async () => ({ data: null, error: null }));
});
afterEach(() => vi.useRealTimers());

describe("the guest's menu", () => {
  it("keeps the + where it is when − n joins it", () => {
    render(menu());
    const plus = screen.getByRole("button", { name: "Add: Tiger (can)" });
    fireEvent.click(plus);
    expect(screen.getByRole("button", { name: "Add: Tiger (can)" })).toBe(plus);
    expect(
      within(
        screen.getByRole("group", { name: "Quantity: Tiger (can)" }),
      ).getByText("1"),
    ).toBeInTheDocument();
  });

  it("closes the cart with 'back' and stays on the menu", async () => {
    render(menu());
    add("Omelette");
    openCart();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    window.history.back();
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("button", { name: /View order/ })).toBeVisible();
  });

  it("finds a dish by the name of its category", () => {
    render(menu());
    fireEvent.click(
      screen.getAllByRole("button", { name: "Search dishes" })[0],
    );
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "beer" },
    });
    expect(screen.getByText("Tiger (can)")).toBeInTheDocument();
    expect(screen.queryByText("Omelette")).not.toBeInTheDocument();
  });

  it("does not let a guest wait forever for an answer", async () => {
    vi.useFakeTimers();
    answer(
      (signal) =>
        new Promise((resolve) =>
          signal.addEventListener("abort", () =>
            resolve({ data: null, error: { code: "20", message: "aborted" } }),
          ),
        ),
    );
    render(menu());
    add("Omelette");
    openCart();
    await send();
    expect(screen.getByRole("button", { name: /Sending/ })).toBeDisabled();
    await act(async () => vi.advanceTimersByTimeAsync(21_000));
    expect(screen.getByText(/the order will not be doubled/)).toBeVisible();
    expect(
      screen.getByRole("button", { name: /Send to kitchen/ }),
    ).toBeEnabled();
  });

  it("says which dish has just sold out", async () => {
    answer(async () => ({
      data: null,
      error: { code: "P0001", hint: "item_unavailable", message: "x" },
    }));
    const { rerender } = render(menu());
    add("Omelette");
    add("Tiger (can)");
    openCart();
    await send();
    expect(refresh).toHaveBeenCalled();
    rerender(
      menu({
        ...MENU,
        items: MENU.items.map((dish) =>
          dish.id === "b" ? { ...dish, is_available: false } : dish,
        ),
      }),
    );
    const alert = within(screen.getByRole("dialog")).getByRole("alert");
    expect(alert).toHaveTextContent(/sold out/);
    expect(alert).toHaveTextContent("Omelette");
    expect(alert).not.toHaveTextContent("Tiger");
  });

  it("opens the order that was just sent", async () => {
    answer(async () => ({
      data: [{ id: "o1", number: 7, status: "new", total: 20_000 }],
      error: null,
    }));
    render(menu());
    add("Omelette");
    openCart();
    await send();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Order #7 is in the kitchen." }),
    );
    expect(
      within(screen.getByRole("dialog")).getByText("Order #7"),
    ).toBeInTheDocument();
  });
});
