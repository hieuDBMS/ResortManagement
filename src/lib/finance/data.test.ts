import { beforeEach, describe, expect, it, vi } from "vitest";

const admin = { name: "admin" };
const own = { name: "own" };
const getCurrentUser = vi.fn();
const loadCatalogs = vi.fn();
const loadEntries = vi.fn();
const listExpenses = vi.fn();
const loadFundBook = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
vi.mock("@/lib/auth", () => ({ getCurrentUser }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => admin }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => own }));
vi.mock("@/lib/finance/queries", () => ({
  loadCatalogs,
  loadEntries,
  listExpenses,
  loadFundBook,
}));

const { getBalances, getCatalogs, getEntries, getExpenses } =
  await import("@/lib/finance/data");

beforeEach(() => {
  vi.unstubAllEnvs();
  getCurrentUser.mockReset().mockResolvedValue({ isManager: false });
  loadCatalogs.mockReset().mockResolvedValue({ data: {}, error: null });
});

it("does not read shared catalogues for someone who is not active staff", async () => {
  vi.stubEnv("SUPABASE_SECRET_KEY", "secret");
  getCurrentUser.mockRejectedValue(new Error("redirect /auth/denied"));
  await expect(getCatalogs("resort")).rejects.toThrow("redirect /auth/denied");
  expect(loadCatalogs).not.toHaveBeenCalled();
});

it("reads the shared copy with the secret key, else with the user's session", async () => {
  vi.stubEnv("SUPABASE_SECRET_KEY", "secret");
  await getCatalogs("resort");
  expect(loadCatalogs).toHaveBeenLastCalledWith(admin, "resort");
  vi.stubEnv("SUPABASE_SECRET_KEY", "");
  await getCatalogs("resort");
  expect(loadCatalogs).toHaveBeenLastCalledWith(own, "resort");
});

describe("the fund that really paid (FR-F31)", () => {
  const ok = (data: unknown) => ({ data, error: null });
  const failed = { data: null, error: "Chưa đọc được." };
  const BOOK = {
    balances: [{ id: "till", balance: 0 }],
    instead: ["a"],
    bank: { id: "bank", name: "Ngân hàng", method: "Chuyển khoản" },
  };

  beforeEach(() => {
    loadEntries.mockReset().mockResolvedValue(
      ok([
        { id: "a", account_id: "till", account: "Quỹ" },
        { id: "b", account_id: "till", account: "Quỹ" },
      ]),
    );
    listExpenses.mockReset().mockResolvedValue(ok([{ id: "a" }, { id: "b" }]));
    loadFundBook.mockReset().mockResolvedValue(ok(BOOK));
  });

  it("is in every entry, every expense and the balances alike", async () => {
    const entries = await getEntries("resort", "2026-12-01", "2026-12-31");
    expect(entries.data!.map((e) => e.account_id)).toEqual(["bank", "till"]);
    const expenses = await getExpenses("resort", "2026-12");
    expect(expenses.data!.map((e) => e.paid_by)).toEqual([
      "Ngân hàng",
      undefined,
    ]);
    expect((await getBalances()).data).toBe(BOOK.balances);
  });

  it("shows no figure when a part of it could not be read", async () => {
    loadFundBook.mockResolvedValue(failed);
    expect(await getEntries("resort", "a", "b")).toEqual(failed);
    expect(await getExpenses("resort", "2026-12")).toEqual(failed);
    expect(await getBalances()).toEqual(failed);
    loadFundBook.mockResolvedValue(ok(BOOK));
    loadEntries.mockResolvedValue(failed);
    listExpenses.mockResolvedValue(failed);
    expect(await getEntries("resort", "a", "b")).toEqual(failed);
    expect(await getExpenses("resort", "2026-12")).toEqual(failed);
  });
});
