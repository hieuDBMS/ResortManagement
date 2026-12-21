import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  decideRequest,
  deleteRequest,
  saveRequest,
} from "@/app/(manager)/purchasing/actions";
import { PURCHASING_TAG } from "@/lib/cache";
import { PURCHASING_NO_PERMISSION } from "@/lib/purchasing/errors";
import {
  argOf,
  fakeClient,
  fakeQuery,
  type FakeClient,
} from "@/test/fake-supabase";
import { uuid } from "@/test/inventory-fixtures";

let server: FakeClient;
vi.mock("@/lib/supabase/server", () => ({ createClient: () => server }));
vi.mock("server-only", () => ({}));
const updateTag = vi.fn();
vi.mock("next/cache", () => ({ updateTag: (tag: string) => updateTag(tag) }));

const ID = uuid(9);

function form(patch: object = {}) {
  const items = [{ name: "Khăn", quantity: "2", unit_price: 5000 }];
  const data = new FormData();
  data.set("request_id", ID);
  data.set("request", JSON.stringify({ items, ...patch }));
  return data;
}
const answer = (result: object, isManager = false) => {
  const query = fakeQuery(result);
  server = fakeClient({ isManager, queries: [query] });
  return query;
};
const SAVED = { data: [{ id: ID }] };

beforeEach(() => updateTag.mockClear());

describe("saveRequest", () => {
  it("adds a request under the id of its form", async () => {
    const query = answer(SAVED);
    expect(await saveRequest(form())).toMatchObject({ ok: true, id: ID });
    expect(argOf(query, "insert")).toMatchObject({ id: ID, title: "Mua Khăn" });
    expect(updateTag).toHaveBeenCalledWith(PURCHASING_TAG);
  });

  it("takes a repeated save for the first one", async () => {
    answer({
      error: { code: "23505", message: 'violates "purchase_requests_pkey"' },
    });
    expect(await saveRequest(form())).toMatchObject({ ok: true, id: ID });
  });

  it("changes only the version that was opened", async () => {
    const query = answer(SAVED);
    const edit = form({ id: ID, version: 3 });
    expect(await saveRequest(edit)).toMatchObject({ ok: true });
    expect(query.calls).toContainEqual(["eq", "version", 3]);
    answer({ data: [] });
    expect((await saveRequest(edit)).message).toMatch(/đã thay đổi/);
  });

  it("names what is wrong without asking the database", async () => {
    server = fakeClient();
    expect((await saveRequest(form({ items: [] }))).errors?.items).toBeTruthy();
    expect(server.from).not.toHaveBeenCalled();
  });
});

describe("decideRequest", () => {
  it("is for managers", async () => {
    server = fakeClient({ isManager: false });
    expect(await decideRequest(ID, 1, "approved")).toEqual({
      message: PURCHASING_NO_PERMISSION,
    });
    expect(server.from).not.toHaveBeenCalled();
  });

  it("approves the version on screen, and no other", async () => {
    const query = answer(SAVED, true);
    expect(await decideRequest(ID, 4, "approved")).toMatchObject({ ok: true });
    expect(query.calls).toContainEqual(["eq", "version", 4]);
    answer({ data: [] }, true);
    const late = await decideRequest(ID, 4, "approved");
    expect(late.ok).toBeUndefined();
    expect(late.message).toMatch(/đã thay đổi/);
  });

  it("rejects with a reason only", async () => {
    const without = await decideRequest(ID, 4, "rejected", " ");
    expect(without.message).toMatch(/lý do/);
    const query = answer(SAVED, true);
    await decideRequest(ID, 4, "rejected", " Đắt ");
    expect(argOf(query, "update")).toEqual({
      status: "rejected",
      decision_note: "Đắt",
    });
  });
});

it("says when nothing was deleted", async () => {
  answer({ data: [] });
  expect((await deleteRequest(ID)).ok).toBeUndefined();
  answer(SAVED);
  expect(await deleteRequest(ID)).toMatchObject({ ok: true });
});
