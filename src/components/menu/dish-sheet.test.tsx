import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { DishSheet } from "@/components/menu/dish-sheet";
import { GuestContext } from "@/components/menu/guest-parts";
import { MENU_STRINGS } from "@/lib/menu/i18n";
import type { MenuItem } from "@/lib/menu/types";

const HOTPOT: MenuItem = {
  id: "11111111-1111-4111-8111-111111111111",
  category_id: "22222222-2222-4222-8222-222222222222",
  name: { vi: "Lẩu mắm", en: "Fermented fish hot pot" },
  description: {},
  price: 449_000,
  image_path: null,
  tags: ["signature"],
  options: [
    {
      id: "size",
      name: { vi: "Cỡ nồi", en: "Pot size" },
      min: 1,
      max: 1,
      choices: [
        { id: "m", name: { vi: "Vừa", en: "Medium" }, price: 0 },
        { id: "l", name: { vi: "Lớn", en: "Large" }, price: 150_000 },
      ],
    },
    {
      id: "broth",
      name: { vi: "Nước dùng", en: "Broth" },
      min: 1,
      max: 2,
      choices: [
        { id: "a", name: { vi: "Mắm", en: "Fermented fish" }, price: 0 },
        { id: "b", name: { vi: "Chua", en: "Sour" }, price: 0 },
        { id: "c", name: { vi: "Cay", en: "Spicy" }, price: 10_000 },
      ],
    },
  ],
  is_available: true,
  is_active: true,
  sort_order: 10,
  updated_at: "2026-12-22T00:00:00Z",
};

function open(onSubmit = vi.fn()) {
  render(
    <GuestContext.Provider
      value={{
        strings: MENU_STRINGS.en,
        language: "en",
        currency: null,
        rate: null,
      }}
    >
      <DishSheet item={HOTPOT} canOrder onSubmit={onSubmit} onClose={vi.fn()} />
    </GuestContext.Provider>,
  );
  return onSubmit;
}

describe("DishSheet (FR-Q16)", () => {
  it("starts with the usual size and prices the plate as choices are made", () => {
    open();
    expect(screen.getByRole("radio", { name: "Medium" })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: /Large/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Spicy/ }));
    expect(
      screen.getByRole("button", { name: /Add to order/ }),
    ).toHaveTextContent("609,000");
    fireEvent.click(screen.getByRole("button", { name: "One more" }));
    expect(
      screen.getByRole("button", { name: /Add to order/ }),
    ).toHaveTextContent("1,218,000");
  });

  it("says which choice is missing instead of adding the dish", () => {
    const onSubmit = open();
    fireEvent.click(screen.getByRole("button", { name: /Add to order/ }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Please choose: Broth");

    fireEvent.click(screen.getByRole("checkbox", { name: /Sour/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Spicy/ }));
    // Two at most: the third cannot be taken.
    expect(
      screen.getByRole("checkbox", { name: /Fermented fish/ }),
    ).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /Add to order/ }));
    expect(onSubmit).toHaveBeenCalledWith({
      itemId: HOTPOT.id,
      quantity: 1,
      choices: ["size/m", "broth/b", "broth/c"],
      options: [],
      note: "",
    });
  });

  it("marks a required group and an optional one in words", () => {
    open();
    const broth = screen.getByRole("region", { name: "Broth" });
    expect(within(broth).getByText("Required")).toBeInTheDocument();
    expect(within(broth).getByText("Choose 1–2")).toBeInTheDocument();
  });
});
