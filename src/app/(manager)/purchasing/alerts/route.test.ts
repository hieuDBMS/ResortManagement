import { beforeEach, expect, it, vi } from "vitest";

import { GET } from "@/app/(manager)/purchasing/alerts/route";
import type { UserRole } from "@/lib/domain";
import { argOf, fakeClient, fakeQuery } from "@/test/fake-supabase";
import { REQUEST } from "@/test/purchasing-fixtures";

let server: ReturnType<typeof fakeClient>;
let role: UserRole;
vi.mock("@/lib/supabase/server", () => ({ createClient: () => server }));
vi.mock("@/lib/auth", () => ({
  getCurrentUser: async () => ({ id: "me", role }),
}));
vi.mock("server-only", () => ({}));

function signIn(as: UserRole, result: object) {
  role = as;
  const query = fakeQuery(result);
  server = fakeClient({ queries: [query] });
  return query;
}
const row = { ...REQUEST, departments: { name: "Buồng phòng" } };

beforeEach(() => vi.useRealTimers());

it("tells the director what waits, without the items (FR-P07)", async () => {
  const query = signIn("director", { data: [row], count: 1 });
  const response = await GET();
  expect(response.headers.get("Cache-Control")).toContain("no-store");
  const { requests } = await response.json();
  expect(requests).toMatchObject([
    { id: REQUEST.id, version: 4, count: 2, unknown: 1, own: false },
  ]);
  expect(requests[0]).not.toHaveProperty("items");
  expect(query.calls).toContainEqual(["eq", "status", "pending"]);
});

it("tells a manager only what was approved this week (FR-P08)", async () => {
  vi.useFakeTimers({ now: new Date("2026-12-21T03:00:00Z") });
  const approved = { ...row, status: "approved" };
  const query = signIn("manager", {
    data: [
      { ...approved, decided_by: "boss" },
      { ...approved, decided_by: "me" },
    ],
    count: 2,
  });
  const { requests } = await (await GET()).json();
  expect(requests).toMatchObject([{ own: false }, { own: true }]);
  expect(query.calls).toContainEqual(["eq", "status", "approved"]);
  expect(query.calls).toContainEqual([
    "gte",
    "decided_at",
    "2026-12-14T03:00:00.000Z",
  ]);
});

it("tells nobody else", async () => {
  for (const other of ["receptionist", "housekeeping"] as const) {
    signIn(other, { data: [] });
    expect((await GET()).status).toBe(403);
    expect(server.from).not.toHaveBeenCalled();
  }
});

it("does not take a failed read for an empty list", async () => {
  const query = signIn("director", { data: null, error: { message: "boom" } });
  expect((await GET()).status).toBe(503);
  expect(argOf(query, "eq")).toBe("status");
});
