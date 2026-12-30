import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { InBook } from "@/components/finance/book";
import { BookTabs } from "@/components/finance/book-tabs";

/** The three screens of the money of the fish (FR-F29). */

let pathname = "";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

const show = (at: string) => {
  pathname = at;
  render(
    <InBook book="fish">
      <BookTabs />
    </InBook>,
  );
};

it("lead to the screens of the fish and say which one is open", () => {
  show("/fish/money/expenses");
  expect(
    screen.getAllByRole("link").map((link) => link.getAttribute("href")),
  ).toEqual(["/fish/money", "/fish/money/incomes", "/fish/money/expenses"]);
  expect(screen.getByRole("link", { current: "page" })).toHaveTextContent(
    "Chi",
  );
});

it("stay off the sheet for paper", () => {
  show("/fish/money/sheet");
  expect(screen.queryByRole("navigation")).toBeNull();
});
