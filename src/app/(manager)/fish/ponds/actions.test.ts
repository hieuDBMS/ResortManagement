import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  deleteEntry,
  endCrop,
  removePond,
  saveEntry,
  savePond,
  startCrop,
} from "@/app/(manager)/fish/ponds/actions";
import { PONDS_TAG } from "@/lib/cache";
import { PONDS_NO_PERMISSION } from "@/lib/ponds/errors";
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
vi.mock("@/lib/finance/period", async (original) => ({
  ...(await original<object>()),
  todayInResort: () => "2027-03-11",
}));

const ID = uuid(9);
const CROP = uuid(1);
const VERSION = "2027-03-10T00:00:00Z";
const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
};
const answers = (...results: object[]) => {
  const queries = results.map((result) => fakeQuery(result));
  server = fakeClient({ isManager: true, queries });
  return queries;
};
const SAVED = { data: [{ id: ID }] };
const feed = {
  kind: "feed",
  crop_id: CROP,
  day: "2027-03-11",
  item: "Cám viên 30%",
  amount: "12,5",
  unit: "kg",
  unit_price: "15000",
};

beforeEach(() => updateTag.mockClear());

describe("the log of a crop (FR-N04)", () => {
  it("adds an entry under the id of its form", async () => {
    const [query] = answers({ data: null });
    expect(await saveEntry(form({ ...feed, request_id: ID }))).toMatchObject({
      ok: true,
    });
    expect(argOf(query, "insert")).toMatchObject({
      id: ID,
      crop_id: CROP,
      amount: 12.5,
      unit_price: 15000,
    });
    expect(updateTag).toHaveBeenCalledWith(PONDS_TAG);
  });

  it("takes a repeated save for the first one", async () => {
    answers({
      error: {
        code: "23505",
        message: 'violates unique constraint "fish_entries_pkey"',
      },
    });
    expect(await saveEntry(form({ ...feed, request_id: ID }))).toMatchObject({
      ok: true,
    });
  });

  it("does not save over a newer version", async () => {
    const [query] = answers({ data: [] });
    const state = await saveEntry(
      form({ ...feed, id: ID, updated_at: VERSION }),
    );
    expect(state.ok).toBeUndefined();
    expect(state.message).toContain("đã thay đổi");
    expect(query.calls).toContainEqual(["eq", "updated_at", VERSION]);
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("refuses a day that has not come, without asking the database", async () => {
    answers();
    const state = await saveEntry(form({ ...feed, day: "2027-03-12" }));
    expect(state.errors?.day).toBeTruthy();
    expect(server.from).not.toHaveBeenCalled();
  });

  it("says so when there is nothing left to delete", async () => {
    answers({ data: [] });
    expect((await deleteEntry(ID)).ok).toBeUndefined();
  });
});

describe("ponds and crops", () => {
  const pond = {
    name: "Ao 1",
    area_m2: "3.000",
    depth_m: "1,5",
    acid: "heavy",
  };

  it("reads the numbers of a pond as they are typed", async () => {
    const [query] = answers({ data: null });
    expect(await savePond(form({ ...pond, request_id: ID }))).toMatchObject({
      ok: true,
    });
    expect(argOf(query, "insert")).toMatchObject({
      id: ID,
      area_m2: 3000,
      depth_m: 1.5,
    });
  });

  it("keeps a pond that has a past, and deletes one that has none", async () => {
    const [, kept] = answers({ count: 2 }, SAVED);
    expect((await removePond(ID)).message).toContain("ngưng dùng");
    expect(argOf(kept, "update")).toEqual({ is_active: false });
    const [, gone] = answers({ count: 0 }, SAVED);
    expect((await removePond(ID)).message).toContain("Đã xóa");
    expect(gone.calls).toContainEqual(["delete"]);
  });

  it("starts a crop and says which one to open", async () => {
    answers(SAVED);
    expect(
      await startCrop(
        form({ request_id: ID, pond_id: CROP, started_on: "2027-03-11" }),
      ),
    ).toMatchObject({ ok: true, id: ID });
  });

  it("ends a crop only over the version on screen", async () => {
    answers({ data: [] });
    const state = await endCrop(
      form({ id: ID, updated_at: VERSION, ended_on: "2027-03-11" }),
    );
    expect(state.message).toContain("đã thay đổi");
  });
});

it("writes nothing for a director", async () => {
  for (const act of [
    () => saveEntry(form(feed)),
    () =>
      savePond(
        form({ name: "Ao 1", area_m2: "3000", depth_m: "1,5", acid: "none" }),
      ),
    () => startCrop(form({ pond_id: CROP, started_on: "2027-03-11" })),
    () => removePond(ID),
    () => deleteEntry(ID),
  ]) {
    server = fakeClient({ isManager: false });
    expect(await act()).toEqual({ message: PONDS_NO_PERMISSION });
    expect(server.from).not.toHaveBeenCalled();
  }
});
