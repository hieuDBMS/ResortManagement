import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { startTransition } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ResultBoard } from "@/components/dashboard/result-board";
import type { FinanceBook } from "@/lib/finance/books";
import { monthsEndingAt, monthPeriod } from "@/lib/finance/period";

const getBought = vi.fn();
const getBalances = vi.fn();
const getOwed = vi.fn();
const loadFinanceOverview = vi.fn();
const getSheet = vi.fn();
const payGlance = vi.fn();
const user = vi.hoisted(() => ({ role: "manager", isManager: true }));
vi.mock("next/cache", () => ({ prefetch: async () => {} }));
/** The address, as the browser has it: the board reads its period there. */
const address = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  return {
    search: "",
    go: vi.fn(),
    set(search: string) {
      address.search = search;
      listeners.forEach((changed) => changed());
    },
    subscribe(changed: () => void) {
      listeners.add(changed);
      return () => void listeners.delete(changed);
    },
  };
});
vi.mock("next/navigation", async (original) => {
  const { useSyncExternalStore } = await import("react");
  return {
    ...(await original<typeof import("next/navigation")>()),
    useSearchParams: () =>
      new URLSearchParams(
        useSyncExternalStore(address.subscribe, () => address.search),
      ),
    useRouter: () => ({ refresh: () => {}, replace: address.go }),
  };
});
vi.mock("@/lib/auth", () => ({ getCurrentUser: async () => user }));
vi.mock("@/lib/finance/overview", () => ({
  loadFinanceOverview: (...args: unknown[]) => loadFinanceOverview(...args),
}));
/** The day book of the server is not needed here. */
vi.mock("server-only", () => ({}));
vi.mock("@/lib/attendance/data", () => ({
  getSheet: (...args: unknown[]) => getSheet(...args),
}));
vi.mock("@/lib/attendance/pay-glance", () => ({
  monthsToShow: (shown: unknown) => ({ shown, earlier: null }),
  payGlance: (...args: unknown[]) => payGlance(...args),
}));
vi.mock("@/lib/finance/data", () => ({
  getToday: async () => "2026-12-29",
  getBalances: () => getBalances(),
  getBought: (...args: unknown[]) => getBought(...args),
  getOwed: () => getOwed(),
}));

const entry = (more: object) => ({
  id: "hens",
  kind: "expense",
  entry_date: "2026-12-08",
  description: "Chi phí gà",
  category: "Trồng trọt & chăn nuôi",
  department: "Nuôi gà",
  account: "Quỹ tiền mặt",
  amount: 700_000,
  ...more,
});
const HENS = entry({});
const DUCKS = entry({
  id: "ducks",
  entry_date: "2026-12-28",
  department: "Nuôi vịt",
  description: "Lưới",
  amount: 100_000,
});
const GARDEN = entry({
  id: "garden",
  entry_date: "2026-12-28",
  department: "Vườn",
  description: "Tiền công",
  amount: 300_000,
});
const DINNER = entry({
  id: "dinner",
  entry_date: "2026-12-28",
  kind: "income",
  category: "Nhà hàng",
  department: null,
  amount: 5_000_000,
});
const MARKET = entry({
  id: "market",
  entry_date: "2026-12-28",
  category: "Thực phẩm",
  department: "Nhà hàng",
  description: "Đi chợ",
  amount: 1_000_000,
});
const NOVEMBER = entry({
  id: "ponds",
  entry_date: "2026-11-10",
  department: "Ao tôm",
  description: "Thức ăn tôm",
  amount: 2_000_000,
});
const months = monthsEndingAt(monthPeriod("2026-12"), 6);
type Entries = Partial<Record<FinanceBook, ReturnType<typeof entry>[]>>;
const ALL: Entries = {
  resort: [DINNER, MARKET],
  fish: [NOVEMBER],
  garden: [GARDEN],
  poultry: [HENS, DUCKS],
};
const withEntries = (entries: Entries) =>
  loadFinanceOverview.mockResolvedValue({
    data: {
      entries: {
        resort: [],
        fish: [],
        garden: [],
        field: [],
        poultry: [],
        ...entries,
      },
      months,
    },
    error: null,
  });
const plain = (element: Element | null) =>
  element!.textContent!.replace(/\s/g, " ");
const text = () => plain(document.body);
const show = async (query = "") => {
  address.set(query);
  return render(
    await ResultBoard({
      searchParams: Promise.resolve(
        Object.fromEntries(new URLSearchParams(query)),
      ),
    }),
  );
};
const tile = (name: string) =>
  within(screen.getByRole("group", { name: "Chọn khu vực" })).getByRole(
    "button",
    { name: new RegExp(`^${name}: `) },
  );
const said = (name: string) =>
  tile(name).getAttribute("aria-label")!.replace(/\s/g, " ");
const card = (name: string | RegExp) => screen.getByRole("region", { name });
const list = () =>
  screen.getByRole("list", { name: "Thu, chi, lãi lỗ từng bộ phận" });
/** The name of every department, as a wide screen says them. */
const names = () =>
  within(list())
    .getAllByRole("group")
    .map((row) => row.querySelector("summary .font-medium")!.textContent);
const press = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  Object.assign(user, { role: "manager", isManager: true });
  address.go.mockReset().mockImplementation((href: string) => {
    address.set(href.split("?")[1] ?? "");
  });
  getSheet.mockReset().mockResolvedValue({ data: null, error: "Chưa có." });
  payGlance.mockReset();
  getBalances
    .mockReset()
    .mockResolvedValue({ data: [{ balance: 9_000 }, { balance: 1_000 }] });
  getOwed.mockReset().mockResolvedValue({
    data: [
      { book: "garden", amount: 300_000 },
      { book: "poultry", amount: 700_000 },
      { book: "poultry", amount: 100_000 },
    ],
    error: null,
  });
  loadFinanceOverview.mockReset();
  withEntries(ALL);
  getBought.mockReset().mockResolvedValue({
    data: {
      hens: [
        { name: "Cám viên", quantity: 2, unit: "bao", unit_price: 350_000 },
      ],
    },
    error: null,
  });
});

describe("every area by itself (FR-D16, FR-F29)", () => {
  it("says income, expenses and profit or loss of each, and no sum of them", async () => {
    await show();
    expect(said("Resort")).toBe(
      "Resort: thu 5.000.000 ₫, chi 1.000.000 ₫, lãi 4.000.000 ₫",
    );
    expect(said("Tôm, cá")).toBe("Tôm, cá: chưa ghi khoản nào");
    expect(said("Vườn")).toBe("Vườn: thu 0 ₫, chi 300.000 ₫, lỗ 300.000 ₫");
    expect(said("Gà vịt")).toBe("Gà vịt: thu 0 ₫, chi 800.000 ₫, lỗ 800.000 ₫");
    // 5.000.000 less everything that was spent anywhere.
    expect(text()).not.toMatch(/2\.100\.000|2\.900\.000/);
  });

  it("opens with the resort this month, and what lies in its funds", async () => {
    await show();
    expect(tile("Resort")).toHaveAttribute("aria-pressed", "true");
    const resort = card("Thu chi resort, Tháng 12/2026");
    expect(plain(resort)).toMatch(/Thu5\.000\.000 ₫.*Chi1\.000\.000 ₫/);
    expect(plain(resort)).toContain("Lãi4.000.000 ₫");
    expect(plain(resort)).toContain("Số dư các quỹ10.000 ₫");
    expect(
      within(resort).getByRole("link", { name: "Báo cáo" }),
    ).toHaveAttribute("href", "/finance/reports?month=2026-12");
  });

  it("puts the restaurant and the rooms together: one result, by where money came from and went", async () => {
    withEntries({
      resort: [
        DINNER,
        entry({ ...DINNER, id: "room", category: "Tiền phòng", amount: 3e6 }),
        MARKET,
        entry({
          ...MARKET,
          id: "soap",
          department: "Buồng phòng",
          category: "Vật tư buồng phòng",
          amount: 500_000,
        }),
      ],
    });
    await show();
    expect(said("Resort")).toContain("lãi 6.500.000 ₫");
    // No department of it has a profit or loss of its own.
    expect(screen.queryByRole("list", { name: /từng bộ phận/ })).toBeNull();
    const lines = (name: string) =>
      within(card(name))
        .getAllByRole("group")
        .map((line) => plain(line.querySelector("summary")));
    expect(plain(card("Thu từ đâu"))).toMatch(/^Thu từ đâu8\.000\.000 ₫/);
    expect(lines("Thu từ đâu")).toEqual([
      "Nhà hàng5.000.000 ₫62,5%",
      "Tiền phòng3.000.000 ₫37,5%",
    ]);
    expect(lines("Chi vào việc gì")).toEqual([
      "Thực phẩm1.000.000 ₫66,7%",
      "Vật tư buồng phòng500.000 ₫33,3%",
    ]);
    const links = (name: string) =>
      within(card(name))
        .getAllByRole("link", { hidden: true })
        .map((link) => decodeURIComponent(link.getAttribute("href")!));
    expect(links("Thu từ đâu")).toContain(
      "/finance/incomes?month=2026-12&source=Tiền phòng",
    );
    expect(links("Chi vào việc gì")).toEqual([
      "/finance/expenses?month=2026-12&category=Thực phẩm",
      "/finance/reports?month=2026-12&view=ngay&day=2026-12-28",
      "/finance/expenses?month=2026-12&category=Vật tư buồng phòng",
      "/finance/reports?month=2026-12&view=ngay&day=2026-12-28",
    ]);
  });

  it("says which side is empty", async () => {
    withEntries({ resort: [DINNER] });
    await show();
    expect(plain(card("Chi vào việc gì"))).toBe(
      "Chi vào việc gì0 ₫Chưa có khoản chi nào.",
    );
  });

  it("shows the area that is tapped: its figures, departments, records and debt", async () => {
    await show();
    fireEvent.click(tile("Gà vịt"));
    const birds = card("Thu chi gà vịt, Tháng 12/2026");
    expect(plain(birds)).toContain("Lỗ800.000 ₫");
    expect(plain(birds)).toContain("Chờ sếp trả800.000 ₫");
    expect(plain(birds)).not.toContain("quỹ");
    expect(names()).toEqual(["Nuôi vịt", "Nuôi gà"]);

    const bought = within(list()).getByText(/^Cám viên, 2 bao/);
    expect(bought).not.toBeVisible();
    const hens = within(list()).getAllByRole("group")[1];
    fireEvent.click(hens.querySelector("summary")!);
    expect(bought).toBeVisible();
    expect(
      within(hens)
        .getAllByRole("link")
        .map((link) => decodeURIComponent(link.getAttribute("href")!)),
    ).toEqual([
      "/poultry/expenses?month=2026-12&department=Nuôi gà",
      "/poultry?month=2026-12&view=ngay&day=2026-12-08",
    ]);
  });

  it("shows the days at once where an area is not divided", async () => {
    await show();
    fireEvent.click(tile("Vườn"));
    expect(screen.queryByRole("list", { name: /từng bộ phận/ })).toBeNull();
    expect(text()).toContain("Chi tiết vườn");
    expect(text()).toContain("1 ngày có thu, chi");
    expect(screen.getByText("Tiền công: 300.000 ₫")).toBeVisible();
    expect(screen.getByRole("link", { name: "Khoản chi" })).toHaveAttribute(
      "href",
      "/garden/expenses?month=2026-12",
    );
  });

  it("has one period for all areas", async () => {
    await show();
    fireEvent.click(tile("Tôm, cá"));
    press(/^Tháng 11\/2026: thu 0/);
    expect(plain(card("Thu chi tôm, cá, Tháng 11/2026"))).toContain(
      "Lỗ2.000.000 ₫",
    );
    expect(said("Resort")).toBe("Resort: chưa ghi khoản nào");

    // The same time as the month on screen, and back to now in one tap.
    press("Tuần");
    expect(card(/^Thu chi tôm, cá, Tuần 30\/11/)).toBeInTheDocument();
    press("Về tuần này");
    expect(said("Tôm, cá")).toBe("Tôm, cá: chưa ghi khoản nào");
    expect(said("Gà vịt")).toContain("chi 100.000 ₫");

    // Nobody has written anything down today: the day before.
    press("Ngày");
    fireEvent.click(tile("Resort"));
    const day = card("Thu chi resort, Hôm qua, 28/12");
    expect(plain(day)).toContain("Thường ngày 166,7 k");
    expect(plain(day)).toContain("2 khoản thu, chi");
    press(/^Hôm nay, 29\/12/);
    expect(text()).toContain("Hôm nay, 29/12 chưa có khoản thu chi nào.");
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("keeps the period in the address, and the way back to the screen before", async () => {
    await show();
    press(/^Tháng 11\/2026: thu 0/);
    expect(address.go).toHaveBeenLastCalledWith("/dashboard?month=2026-11", {
      scroll: false,
    });
    press("Kỳ sau");
    expect(address.go).toHaveBeenLastCalledWith("/dashboard", {
      scroll: false,
    });
    expect(screen.getByRole("button", { name: "Kỳ sau" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: /^Về / })).toBeNull();
  });

  it("opens with the period in the address, and reads the days that it needs", async () => {
    withEntries({
      resort: [entry({ ...DINNER, entry_date: "2025-03-09" }), DINNER],
    });
    await show("month=2025-03");
    expect(loadFinanceOverview.mock.calls[0][0]).toMatchObject({
      query: "month=2025-03",
    });
    expect(getBought).toHaveBeenCalledWith("2025-03-01", "2025-08-31");
    expect(said("Resort")).toContain("thu 5.000.000 ₫");
    const march = card("Thu chi resort, Tháng 3/2025");
    // What lies in the funds is of today, whatever is on screen.
    expect(plain(march)).toContain("Số dư các quỹ hiện nay10.000 ₫");
    expect(
      within(march).getByRole("link", { name: "Báo cáo" }),
    ).toHaveAttribute("href", "/finance/reports?month=2025-03");
    press("Về tháng này");
    expect(address.go).toHaveBeenLastCalledWith("/dashboard", {
      scroll: false,
    });
  });

  it("finds any day, month or year in the calendar", async () => {
    await show();
    press(/^Tháng 12\/2026$/);
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Năm" }), {
      button: 0,
    });
    press("2025");
    expect(address.go).toHaveBeenLastCalledWith("/dashboard?year=2025", {
      scroll: false,
    });
  });

  it("names the period that is on its way, and keeps the figures until it comes", async () => {
    await show();
    let arrive = () => {};
    address.go.mockImplementation((href: string) =>
      // React waits for a promise in a transition, as Next.js does for the server.
      startTransition(async () => {
        await new Promise<void>((done) => (arrive = done));
        address.set(href.split("?")[1]);
      }),
    );
    press("Năm");
    expect(
      screen.getByRole("button", { name: /^Năm 2026$/ }),
    ).toBeInTheDocument();
    expect(plain(card("Thu chi resort, Tháng 12/2026"))).toContain(
      "Lãi4.000.000 ₫",
    );
    await act(async () => arrive());
  });

  it("shows a year by its areas, beside the year before", async () => {
    withEntries({
      resort: [
        DINNER,
        entry({ ...DINNER, id: "may", entry_date: "2026-05-02" }),
        entry({ ...DINNER, id: "old", entry_date: "2025-05-02" }),
      ],
    });
    await show("year=2026");
    const year = card("Thu chi resort, Năm 2026");
    expect(plain(year)).toContain("So với cùng kỳ năm 2025");
    expect(plain(year)).toMatch(/Thu10\.000\.000 ₫/);
    expect(
      within(year).getByRole("button", { name: /^Năm 2025: thu 5/ }),
    ).toBeInTheDocument();
    // So few columns have room for the unit.
    expect(plain(year)).toContain("2026Lãi 10 tr");
    // The lists of records have one month: the link says which.
    expect(
      within(card("Thu từ đâu")).getAllByRole("link", { hidden: true })[0],
    ).toHaveTextContent("Khoản thu Nhà hàng, tháng 12");
  });

  it("shows dates of one's own without others beside them", async () => {
    await show("from=2026-12-20&to=2026-12-29");
    const dates = card("Thu chi resort, 20/12\u00a0–\u00a029/12");
    expect(plain(dates)).toContain("Thu5.000.000 ₫");
    expect(within(dates).queryByRole("group")).toBeNull();
  });

  it("does without the server while there is no network", async () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    await show();
    press(/^Tháng 11\/2026: thu 0/);
    expect(address.go).not.toHaveBeenCalled();
    expect(window.location.search).toBe("?month=2026-11");
    online.mockRestore();
    window.history.replaceState(null, "", "/");
  });

  it("is not there for a role without finance", async () => {
    user.role = "housekeeping";
    await show();
    expect(text()).toBe("");
    expect(loadFinanceOverview).not.toHaveBeenCalled();
  });

  it("says when it could not be read, and does without the items, funds and debts", async () => {
    loadFinanceOverview.mockResolvedValue({ data: null, error: "Đứt mạng." });
    const { unmount } = await show();
    expect(text()).toContain("Đứt mạng.");
    unmount();
    withEntries(ALL);
    for (const read of [getBought, getBalances, getOwed]) {
      read.mockResolvedValue({ data: null, error: "Đứt mạng." });
    }
    await show();
    expect(text()).not.toContain("Số dư các quỹ");
    fireEvent.click(tile("Gà vịt"));
    expect(text()).toContain("Chi phí gà: 700.000 ₫");
    expect(text()).not.toContain("Chờ sếp trả");
  });
});

describe("the month after the pay (FR-D15)", () => {
  const afterPay = () =>
    screen.queryByRole("region", { name: /sau khi trừ lương$/ });
  const paid = (
    total: number | null,
    ponds: number | null = null,
    hens: number | null = null,
  ) => {
    getSheet.mockImplementation(async (month: string) => ({
      data: { month },
      error: null,
    }));
    payGlance.mockImplementation(({ month }: { month: string }) => ({
      month,
      href: `/attendance/payroll?month=${month}`,
      departments: [
        {
          name: "Resort",
          book: "resort",
          total: total !== null && month === "2026-11" ? 1_000_000 : total,
        },
        { name: "Ao tôm", book: "fish", total: ponds },
        { name: "Nuôi gà", book: "poultry", total: hens },
      ],
      status: { label: month === "2026-12" ? "Tạm tính" : "Đã chốt" },
    }));
  };

  it("takes off the pay that no expense holds, each month its own", async () => {
    paid(9_000_000);
    await show();
    expect(plain(afterPay())).toMatch(
      /Lãi4\.000\.000 ₫Lương \(tạm tính\)9\.000\.000 ₫Sau khi trừ lươngLỗ5\.000\.000 ₫/,
    );
    press(/^Tháng 11\/2026/);
    fireEvent.click(tile("Tôm, cá"));
    expect(afterPay()).toBeNull();
    expect(text()).toContain("Chưa trừ lương nhân viên.");
  });

  it("takes the pay of each area off that area only (FR-F29)", async () => {
    paid(9_000_000, 3_000_000);
    await show();
    fireEvent.click(tile("Tôm, cá"));
    press(/^Tháng 11\/2026/);
    expect(plain(afterPay())).toMatch(
      /Lỗ2\.000\.000 ₫Lương \(đã chốt\)3\.000\.000 ₫Sau khi trừ lươngLỗ5\.000\.000 ₫/,
    );
    // Nobody is on the timesheet for the hens and the ducks.
    press(/^Tháng 12\/2026/);
    fireEvent.click(tile("Gà vịt"));
    expect(text()).not.toMatch(/lương/i);
  });

  it("follows as soon as somebody works in an area that had nobody", async () => {
    paid(9_000_000, null, 200_000);
    await show();
    fireEvent.click(tile("Gà vịt"));
    expect(plain(afterPay())).toMatch(
      /Lỗ800\.000 ₫Lương \(tạm tính\)200\.000 ₫Sau khi trừ lươngLỗ1\.000\.000 ₫/,
    );
  });

  it("takes a month's pay off no day and no week", async () => {
    paid(9_000_000);
    await show();
    press("Tuần");
    expect(afterPay()).toBeNull();
    expect(text()).toContain("Chưa trừ lương nhân viên.");
  });

  it("does not take it off twice once it is written down", async () => {
    paid(9_000_000);
    withEntries({ resort: [DINNER, entry({ category: "Lương & bảo hiểm" })] });
    await show();
    expect(afterPay()).toBeNull();
    expect(text()).toContain("Đã gồm lương ghi trong khoản chi.");
  });

  it("says that the pay is missing while it is not known", async () => {
    paid(null);
    await show();
    expect(afterPay()).toBeNull();
    expect(text()).toContain("Chưa trừ lương nhân viên.");
  });

  it("tells a receptionist nothing about the pay", async () => {
    Object.assign(user, { role: "receptionist", isManager: false });
    paid(9_000_000);
    await show();
    expect(getSheet).not.toHaveBeenCalled();
    expect(afterPay()).toBeNull();
    expect(text()).toContain("Chưa trừ lương nhân viên.");
  });
});
