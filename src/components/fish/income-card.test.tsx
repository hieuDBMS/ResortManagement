import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { IncomeCard } from "@/components/fish/income-card";
import { moneyOf } from "@/lib/fish/money";
import { readFishIncomes, type FoundIncome } from "@/lib/fish/send";
import type { LotState, LotStore } from "@/lib/fish/store";
import type { FinanceCatalogs } from "@/lib/finance/types";
import { baskets, book, box } from "@/test/fish-fixtures";

/** The money of a lot must not reach the income book twice (FR-W11). */

vi.mock("@/lib/fish/send", () => ({
  readFishIncomes: vi.fn(),
  failureText: () => "Chưa có mạng.",
}));
vi.mock("@/components/finance/income-editor", () => ({ IncomeEditor: null }));
vi.mock("@/components/finance/editor-part", () => ({
  EditorPart: ({ defaults }: { defaults: unknown }) => (
    <output>{JSON.stringify(defaults)}</output>
  ),
}));

const catalogs = {
  incomeCategories: [
    { id: "food", name: "Nhà hàng" },
    { id: "fish", name: "Bán cá tra" },
  ],
  paymentMethods: [],
} as unknown as FinanceCatalogs;

const pricing = {
  mode: "grade" as const,
  grades: [{ id: "a", name: "Cá đạt", price: 30_000 }],
};
const lot = book([box("a", 1)], baskets("a", [250, 250.5]), { pricing });
const money = moneyOf(lot.lot, [
  { grade: "a", price: null, count: 2, kg: 500.5 },
]);
const written: FoundIncome = {
  id: "income",
  number: "PT-2611-0009",
  income_date: "2026-11-04",
  amount: 14_990_000,
  description: "Bán cá",
  taken: false,
};

const apply = vi.fn();
function show(incomes: FoundIncome[]) {
  vi.mocked(readFishIncomes).mockResolvedValue({ incomes });
  render(
    <IncomeCard
      state={{ ...lot, canWrite: true } as unknown as LotState}
      store={{ apply, sync: vi.fn() } as unknown as LotStore}
      money={money}
      catalogs={catalogs}
      onDone={vi.fn()}
    />,
  );
}
const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => apply.mockClear());

describe("the income of a lot (FR-W11)", () => {
  it("offers the income that was written down by hand before a new one", async () => {
    show([written]);
    expect(await screen.findByText("PT-2611-0009")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Ghi khoản thu" })).toBeNull();
    press("Đúng, gắn vào đợt");
    expect(apply).toHaveBeenCalledWith({ lot: { income_id: "income" } });
  });

  it("writes a new one when that is another sale", async () => {
    show([written]);
    await screen.findByText("PT-2611-0009");
    press("Không phải");
    press("Ghi khoản thu");
    expect(JSON.parse(screen.getByRole("status").textContent)).toMatchObject({
      request_id: "lot",
      category_id: "fish",
      items: [{ name: "Cá đạt", quantity: 500, unit_price: 30_000 }],
    });
    expect(apply).not.toHaveBeenCalled();
  });

  it("does not take an income of another lot for its own", async () => {
    show([{ ...written, taken: true }]);
    expect(
      await screen.findByRole("button", { name: "Ghi khoản thu" }),
    ).toBeEnabled();
    expect(screen.queryByText("PT-2611-0009")).toBeNull();
  });

  it("waits with a new income until it knows, and goes on without a network", async () => {
    const { promise, resolve } =
      Promise.withResolvers<Awaited<ReturnType<typeof readFishIncomes>>>();
    vi.mocked(readFishIncomes).mockReturnValue(promise);
    render(
      <IncomeCard
        state={{ ...lot, canWrite: true } as unknown as LotState}
        store={null}
        money={money}
        catalogs={catalogs}
        onDone={vi.fn()}
      />,
    );
    const button = screen.getByRole("button", { name: "Ghi khoản thu" });
    expect(button).toBeDisabled();
    resolve({ failure: "unanswered" });
    await vi.waitFor(() => expect(button).toBeEnabled());
  });
});
