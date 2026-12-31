import { render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { InBook } from "@/components/finance/book";
import { BookBar } from "@/components/finance/book-bar";
import type { FinanceBook } from "@/lib/finance/books";

/** Whose money is on screen, and the way to the same screen of another area (FR-F29). */

let pathname = "";
let query = "";
vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useSearchParams: () => new URLSearchParams(query),
}));

const show = (book: FinanceBook, at: string, search = "") => {
  pathname = at;
  query = search;
  return render(
    <InBook book={book}>
      <BookBar />
    </InBook>,
  );
};
const links = (name: string) =>
  within(screen.getByRole("navigation", { name }))
    .getAllByRole("link")
    .map((link) => link.getAttribute("href"));

it("leads to the same screen of every area, in the same period", () => {
  show("resort", "/finance/expenses", "month=2026-11&department=Spa&new=1");
  expect(links("Sổ của khu vực")).toEqual([
    "/finance/expenses?month=2026-11",
    "/fish/money/expenses?month=2026-11",
    "/garden/expenses?month=2026-11",
    "/field/expenses?month=2026-11",
    "/poultry/expenses?month=2026-11",
  ]);
  expect(screen.getByRole("link", { current: "page" })).toHaveTextContent(
    "Nhà hàng",
  );
  // The screens of the resort are in the menu already.
  expect(screen.getAllByRole("navigation")).toHaveLength(1);
});

it("has the three screens of an area of the farm beside it", () => {
  show("poultry", "/poultry/expenses");
  expect(links("Thu chi gà vịt")).toEqual([
    "/poultry",
    "/poultry/incomes",
    "/poultry/expenses",
  ]);
  expect(
    screen
      .getAllByRole("link", { current: "page" })
      .map((link) => link.textContent),
  ).toEqual(["Gà vịt", "Chi"]);
});

it("stays off the sheet for paper and what has no book", () => {
  show("fish", "/fish/money/sheet").unmount();
  show("resort", "/finance/accounts");
  expect(screen.queryByRole("navigation")).toBeNull();
});
