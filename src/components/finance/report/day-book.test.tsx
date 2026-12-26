import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  DayBookProvider,
  OpenDay,
  type DayBook,
} from "@/components/finance/report/day-book";
import { DayCalendar } from "@/components/finance/report/day-calendar";
import { DayLedger } from "@/components/finance/report/day-ledger";
import { OneDay } from "@/components/finance/report/day-sheet";
import {
  bookFacts,
  dayTotals,
  type BookEntry,
  type DayDetails,
} from "@/lib/finance/day-book";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
/** The address decides which day is open, as in the app: Next.js follows the history. */
vi.mock("next/navigation", async () => {
  const { useSyncExternalStore } = await import("react");
  const listeners = new Set<() => void>();
  const tell = () => listeners.forEach((listener) => listener());
  for (const method of ["pushState", "replaceState"] as const) {
    const change = window.history[method].bind(window.history);
    window.history[method] = (...args) => {
      change(...args);
      tell();
    };
  }
  window.addEventListener("popstate", tell);
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  return {
    useRouter: () => router,
    useSearchParams: () =>
      new URLSearchParams(
        useSyncExternalStore(subscribe, () => window.location.search),
      ),
  };
});

const entry = (
  id: string,
  kind: "income" | "expense",
  entry_date: string,
  amount: number,
  category: string,
  description: string,
): BookEntry => ({
  id,
  kind,
  number: id,
  entry_date,
  amount,
  category,
  payment_method: "Tiền mặt",
  description,
});

const ENTRIES = [
  entry("PT-1", "income", "2026-12-01", 2_000_000, "Phòng", "Phòng 101"),
  entry("PT-2", "income", "2026-12-01", 1_000_000, "Phòng", "Phòng 102"),
  entry("PT-3", "income", "2026-12-01", 500_000, "Nhà hàng", "Khách lẻ"),
  entry("PC-1", "expense", "2026-12-01", 800_000, "Thực phẩm", "Đi chợ"),
  entry("PC-2", "expense", "2026-12-03", 300_000, "Sửa chữa", "Thay ổ khóa"),
];
const DETAILS: DayDetails = {
  sold: {
    "PT-3": [
      { name: "Lẩu cá lăng", quantity: 1, unit: "", unit_price: 430_000 },
      { name: "Cà phê sữa", quantity: 2, unit: "", unit_price: 35_000 },
    ],
  },
  bought: {
    "PC-1": {
      supplier: "Chị Hoa",
      items: [
        { name: "Thịt bò", quantity: 2, unit: "kg", unit_price: 250_000 },
        { name: "Rau", quantity: 3, unit: "kg", unit_price: 100_000 },
      ],
    },
  },
  unpaid: [
    {
      id: "PC-9",
      number: "PC-9",
      expense_date: "2026-12-01",
      amount: 900_000,
      category: "Đồ uống",
      description: "Bia",
      supplier: "Đại lý Tư",
    },
  ],
  photos: { "PC-1": 2 },
};

const days = dayTotals(ENTRIES, "2026-12-01", "2026-12-03");
const bookOf = (change: Partial<DayBook> = {}): DayBook => ({
  today: "2026-12-03",
  days,
  average: bookFacts(days).average,
  entries: ENTRIES,
  details: Promise.resolve(DETAILS),
  ...change,
});

const show = (book: DayBook, children: ReactNode) =>
  act(async () =>
    render(<DayBookProvider book={book}>{children}</DayBookProvider>),
  );
const click = (element: HTMLElement) =>
  act(async () => void fireEvent.click(element));

beforeEach(() => {
  window.history.replaceState(null, "", "/finance/reports?month=2026-12");
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("a day of the report", () => {
  it("shows both sides of the day under their sources and categories", async () => {
    await show(bookOf(), <OpenDay date="2026-12-01">Mở</OpenDay>);
    await click(screen.getByRole("button", { name: "Mở" }));

    const sheet = screen.getByRole("dialog");
    expect(sheet).toHaveAccessibleName("Thứ Ba, 01/12/2026");
    expect(window.location.search).toBe("?month=2026-12&day=2026-12-01");

    const income = within(within(sheet).getByRole("region", { name: "Thu" }));
    expect(income.getByRole("heading")).toHaveTextContent("3.500.000");
    // Two entries of one source: their total, then each of them.
    expect(income.getByText("Phòng").parentElement).toHaveTextContent(
      "3.000.000",
    );
    expect(income.getByText("Phòng 101")).toBeInTheDocument();
    // What was sold, with the price of one (FR-F25).
    expect(income.getByText("Cà phê sữa").parentElement).toHaveTextContent(
      /Cà phê sữa 2 × 35\.000\s₫\s*70\.000\s₫/,
    );

    const expense = within(within(sheet).getByRole("region", { name: "Chi" }));
    expect(expense.getByText("PC-1").parentElement).toHaveTextContent(
      "Chị Hoa · Tiền mặt · PC-1",
    );
    expect(expense.getByText("Thịt bò")).toHaveTextContent(
      /2 kg × 250\.000\s₫/,
    );
    // Written down but not paid: beside the expenses, not in their total.
    expect(expense.getByRole("heading")).toHaveTextContent("800.000");
    expect(within(sheet).getByText("Bia")).toBeInTheDocument();
  });

  it("turns to the days beside it and stops at today", async () => {
    window.history.replaceState(null, "", "?month=2026-12&day=2026-12-02");
    await show(bookOf(), null);
    const sheet = screen.getByRole("dialog");
    expect(sheet).toHaveTextContent("Hôm qua · Chưa ghi gì");
    await click(screen.getByRole("button", { name: "Ngày sau" }));
    expect(sheet).toHaveAccessibleName("Thứ Năm, 03/12/2026");
    expect(screen.getByRole("button", { name: "Ngày sau" })).toBeDisabled();
    await act(async () => {
      fireEvent.keyDown(sheet, { key: "ArrowLeft" });
    });
    expect(sheet).toHaveAccessibleName("Thứ Tư, 02/12/2026");
  });

  it("asks for the report of the month before when it runs out of days", async () => {
    window.history.replaceState(null, "", "?month=2026-12&day=2026-12-01");
    await show(bookOf(), null);
    await click(screen.getByRole("button", { name: "Ngày trước" }));
    expect(router.replace).toHaveBeenCalledWith(
      "/finance/reports?month=2026-11&view=ngay&day=2026-11-30",
      { scroll: false },
    );
  });

  it("closes with Back and with its own button", async () => {
    await show(bookOf(), <OpenDay date="2026-12-01">Mở</OpenDay>);
    await click(screen.getByRole("button", { name: "Mở" }));
    act(() => window.history.back());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    await click(screen.getByRole("button", { name: "Mở" }));
    await click(screen.getByRole("button", { name: "Đóng" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(window.location.search).toBe("?month=2026-12");
  });

  it("still lists the day when suppliers and items cannot be read", async () => {
    window.history.replaceState(null, "", "?month=2026-12&day=2026-12-01");
    await show(bookOf({ details: Promise.resolve(null) }), null);
    expect(screen.getByText("Đi chợ")).toBeInTheDocument();
    expect(screen.getByText(/Chưa đọc được từng món/)).toBeInTheDocument();
  });

  it("opens in the report of its month when the period is long", async () => {
    await show(
      bookOf({ entries: null, details: null }),
      <OpenDay date="2026-12-01">Mở</OpenDay>,
    );
    expect(screen.getByRole("link", { name: "Mở" })).toHaveAttribute(
      "href",
      "/finance/reports?month=2026-12&view=ngay&day=2026-12-01",
    );
  });
});

describe("a report of one day (FR-D12)", () => {
  it("lists the entries without an average, which would be the day itself", async () => {
    const days = dayTotals(
      ENTRIES.filter((e) => e.entry_date === "2026-12-01"),
      "2026-12-01",
      "2026-12-01",
    );
    await act(async () => {
      render(<OneDay book={bookOf({ days })} />);
    });
    expect(screen.getByRole("region", { name: "Thu" })).toHaveTextContent(
      "Khách lẻ",
    );
    expect(screen.getByRole("region", { name: "Chi" })).toHaveTextContent(
      "Đi chợ",
    );
    expect(screen.queryByText("Thay ổ khóa")).not.toBeInTheDocument();
    expect(screen.queryByText(/^TB/)).not.toBeInTheDocument();
  });
});

describe("DayCalendar", () => {
  const calendar = (
    <DayCalendar
      range={{ from: "2026-12-01", to: "2026-12-31" }}
      days={days}
      today="2026-12-03"
      small={false}
    />
  );

  it("has one button per day so far, with the figures of the day", async () => {
    await show(bookOf(), calendar);
    const first = screen.getByRole("button", { name: /Thứ Ba 01\/12/ });
    expect(first).toHaveAccessibleName(
      /thu 3\.500\.000\s₫, chi 800\.000\s₫, chênh lệch 2\.700\.000\s₫/,
    );
    expect(first).toHaveTextContent("+2,7");
    expect(screen.queryByRole("button", { name: /04\/12/ })).toBeNull();
    await click(first);
    expect(screen.getByRole("dialog")).toHaveAccessibleName(
      "Thứ Ba, 01/12/2026",
    );
  });

  it("can show one side only", async () => {
    await show(bookOf(), calendar);
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Chi" }), {
      button: 0,
    });
    expect(
      screen.getByRole("button", { name: /Thứ Ba 01\/12/ }),
    ).toHaveTextContent("0,8");
  });
});

describe("DayLedger", () => {
  it("lists every day, the latest first, with a running total", async () => {
    await show(bookOf(), <DayLedger days={days} today="2026-12-03" />);
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows.map((row) => row.querySelector("button")?.textContent)).toEqual(
      [
        "Hôm nay, 03/121 khoản",
        "Hôm qua, 02/12Chưa ghi gì",
        "Thứ Ba, 01/124 khoản",
      ],
    );
    expect(rows[0]).toHaveTextContent("−300.000");
    expect(rows[0]).toHaveTextContent("2.400.000");
    // Anywhere on the line opens the day.
    await click(within(rows[2]).getByText("3.500.000 ₫", { exact: false }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("puts the days of a long period under their months", async () => {
    const long = dayTotals(ENTRIES, "2026-10-01", "2026-12-03");
    await show(bookOf(), <DayLedger days={long} today="2026-12-03" />);
    const december = screen.getByRole("button", { name: /Tháng 12\/2026/ });
    expect(december).toHaveAttribute("aria-expanded", "true");
    expect(december).toHaveTextContent("2 ngày có thu chi");
    const october = screen.getByRole("button", { name: /Tháng 10\/2026/ });
    expect(october).toHaveAttribute("aria-expanded", "false");
  });
});
