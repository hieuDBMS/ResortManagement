import { expect, it, vi } from "vitest";

import { GET } from "@/app/(manager)/purchasing/waiting/route";
import { argOf, fakeClient, fakeQuery } from "@/test/fake-supabase";
import { REQUEST } from "@/test/purchasing-fixtures";

let server: object;
vi.mock("@/lib/supabase/server", () => ({ createClient: () => server }));
vi.mock("server-only", () => ({}));

function signIn(isManager: boolean, result: object) {
  const query = fakeQuery(result);
  const client = fakeClient({ isManager, queries: [query] });
  server = {
    ...client,
    auth: {
      getClaims: async () => ({ data: { claims: { sub: "boss" } } }),
    },
  };
  return { client, query };
}

it("lists what waits, without the items, for an approver (FR-P07)", async () => {
  const { query } = signIn(true, {
    data: [{ ...REQUEST, departments: { name: "Buồng phòng" } }],
    count: 1,
  });
  const response = await GET();
  expect(response.headers.get("Cache-Control")).toContain("no-store");
  const { requests } = await response.json();
  expect(requests).toMatchObject([
    { id: REQUEST.id, version: 4, count: 2, unknown: 1, own: false },
  ]);
  expect(requests[0]).not.toHaveProperty("items");
  expect(argOf(query, "eq")).toBe("status");
});

it("tells nobody else", async () => {
  const { client } = signIn(false, { data: [] });
  expect((await GET()).status).toBe(403);
  expect(client.from).not.toHaveBeenCalled();
});

it("does not take a failed read for an empty list", async () => {
  signIn(true, { data: null, error: { message: "boom" } });
  expect((await GET()).status).toBe(503);
});
