import { describe, expect, it, vi } from "vitest";

import { fakeClient, fakeQuery } from "@/test/fake-supabase";

vi.mock("server-only", () => ({}));

const { loadEntries } = await import("@/lib/finance/queries");

const rows = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ id: String(i), amount: "1000" }));

/** Client that answers one page per request, as PostgREST does. */
function client(
  pages: Array<{ rows: number; error?: { code?: string; message: string } }>,
) {
  const count = pages.reduce((sum, page) => sum + page.rows, 0);
  const queries = pages.map((page) =>
    fakeQuery({
      data: page.error ? null : rows(page.rows),
      error: page.error ?? null,
      count,
    }),
  );
  return { queries, client: fakeClient({ queries }) };
}

const load = (fake: ReturnType<typeof client>) =>
  loadEntries(
    fake.client as unknown as Parameters<typeof loadEntries>[0],
    "2026-01-01",
    "2026-12-31",
  );
const ranges = (fake: ReturnType<typeof client>) =>
  fake.queries.map((q) => q.calls.find(([name]) => name === "range")?.slice(1));

describe("reading more rows than one request returns", () => {
  it("asks once when everything fits", async () => {
    const fake = client([{ rows: 3 }]);
    expect((await load(fake)).data).toHaveLength(3);
    expect(fake.client.from).toHaveBeenCalledTimes(1);
  });

  it("reads every page", async () => {
    const fake = client([{ rows: 1000 }, { rows: 1000 }, { rows: 5 }]);
    const result = await load(fake);
    expect(result.data).toHaveLength(2005);
    expect(result.data![0].amount).toBe(1000);
    expect(ranges(fake)).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
  });

  it("follows a lower limit of the project", async () => {
    const fake = client([{ rows: 500 }, { rows: 200 }]);
    expect((await load(fake)).data).toHaveLength(700);
    expect(ranges(fake)[1]).toEqual([500, 999]);
  });

  it("fails as a whole when one page fails", async () => {
    const fake = client([
      { rows: 1000 },
      { rows: 10, error: { code: "57014", message: "timeout" } },
    ]);
    const result = await load(fake);
    expect(result.data).toBeNull();
    expect(result.error).toContain("timeout");
  });
});
