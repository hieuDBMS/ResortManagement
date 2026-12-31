import { describe, expect, it } from "vitest";

import {
  departmentOptions,
  expensesPath,
  type FinanceBook,
} from "@/lib/finance/books";

describe("departmentOptions (FR-M12)", () => {
  it("puts departments under their area, the resort first", () => {
    const department = (id: string, name: string, book: FinanceBook) => ({
      id,
      name,
      book,
    });
    expect(
      departmentOptions([
        department("1", "Ao tôm", "fish"),
        department("2", "Buồng phòng", "resort"),
        department("3", "Nhà hàng", "resort"),
      ]),
    ).toEqual([
      { value: "2", label: "Buồng phòng", group: "Resort" },
      { value: "3", label: "Nhà hàng", group: "Resort" },
      { value: "1", label: "Ao tôm", group: "Tôm, cá" },
    ]);
  });
});

describe("expensesPath", () => {
  it("leads to the expenses of a month, of a department or a kind", () => {
    expect(expensesPath("resort", "2026-12")).toBe(
      "/finance/expenses?month=2026-12",
    );
    expect(
      decodeURIComponent(
        expensesPath("resort", "2026-12", { category: "Điện, nước & gas" }),
      ),
    ).toBe("/finance/expenses?month=2026-12&category=Điện, nước & gas");
    expect(
      decodeURIComponent(
        expensesPath("poultry", "2026-12", { department: "Nuôi gà" }),
      ),
    ).toBe("/poultry/expenses?month=2026-12&department=Nuôi gà");
    // Every expense of the garden is of the same department.
    expect(expensesPath("garden", "2026-12", { department: "Vườn" })).toBe(
      "/garden/expenses?month=2026-12",
    );
  });
});
