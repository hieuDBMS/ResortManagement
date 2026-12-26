// @vitest-environment node
import { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";

import { GET } from "@/app/(manager)/finance/reports/export/route";
import { getExpensesBetween } from "@/lib/finance/data";
import { loadReportParts } from "@/lib/finance/period-sheet-data";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({
  getCurrentUser: async () => ({ id: "u", name: "Hoa", role: "housekeeping" }),
}));
vi.mock("@/lib/finance/data", () => ({
  getExpensesBetween: vi.fn(),
}));
vi.mock("@/lib/finance/period-sheet-data", () => ({
  loadReportParts: vi.fn(),
}));

it("gives no file full of zeros to who may not read incomes and expenses (FR-A02)", async () => {
  const answer = await GET(
    new NextRequest("http://localhost/finance/reports/export?month=2026-12"),
  );
  expect(answer.status).toBe(403);
  expect(loadReportParts).not.toHaveBeenCalled();
  expect(getExpensesBetween).not.toHaveBeenCalled();
});
