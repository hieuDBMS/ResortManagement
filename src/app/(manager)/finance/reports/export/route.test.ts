// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";

import { GET } from "@/app/(manager)/finance/reports/export/route";
import { getExpensesBetween } from "@/lib/finance/data";
import { loadReportParts } from "@/lib/finance/period-sheet-data";

const user = vi.hoisted(() => ({ id: "u", name: "Hoa", role: "" }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({ getCurrentUser: async () => user }));
vi.mock("@/lib/finance/data", () => ({
  getToday: async () => "2027-01-02",
  getExpensesBetween: vi.fn(async () => ({ data: [], error: null })),
  getSoldTotals: async () => ({ data: [], error: null }),
}));
vi.mock("@/lib/finance/period-sheet-data", () => ({
  loadReportParts: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(loadReportParts).mockReset();
  vi.mocked(getExpensesBetween).mockClear();
});

it.each([
  ["manager", true],
  ["director", true],
  ["receptionist", false],
])(
  "gives the pay of the target to a %s: %s (FR-D17, FR-H10)",
  async (role, pay) => {
    user.role = role;
    vi.mocked(loadReportParts).mockResolvedValue({ data: null, error: "Chậm" });
    const answer = await GET(
      new NextRequest("http://localhost/finance/reports/export?month=2026-12"),
    );
    // A part that could not be read: no file that only looks complete.
    expect(answer.status).toBe(503);
    expect(vi.mocked(loadReportParts).mock.calls[0][4]).toBe(pay);
  },
);

it("gives no file full of zeros to who may not read incomes and expenses (FR-A02)", async () => {
  user.role = "housekeeping";
  const answer = await GET(
    new NextRequest("http://localhost/finance/reports/export?month=2026-12"),
  );
  expect(answer.status).toBe(403);
  expect(loadReportParts).not.toHaveBeenCalled();
  expect(getExpensesBetween).not.toHaveBeenCalled();
});
