// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  argOf,
  fakeClient,
  fakeQuery,
  type FakeClient,
} from "@/test/fake-supabase";

let server: FakeClient;
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: () => server }));
/** Runs what the app does once the answer is on its way. */
let later: Array<() => unknown> = [];
vi.mock("next/server", () => ({
  after: (work: () => unknown) => void later.push(work),
}));
const saveToDrive = vi.fn();
const removeFromDrive = vi.fn();
const openOnDrive = vi.fn();
vi.mock("@/lib/drive/drive", async (original) => ({
  ...(await original<typeof import("@/lib/drive/drive")>()),
  saveToDrive: (...a: unknown[]) => saveToDrive(...a),
  removeFromDrive: (...a: unknown[]) => removeFromDrive(...a),
  openOnDrive: (...a: unknown[]) => openOnDrive(...a),
}));

const { dropUnused, keepReceipt, readReceipt, removeReceipt } =
  await import("@/lib/receipts/store");
const { DriveError } = await import("@/lib/drive/drive");

const PICTURE = "6c1f8a52-0d9e-4c7b-9a51-3a8f7e2b1c40";
const RECORD = "0b2e7d14-5f3a-4e61-8c09-1d4a6b7c8e92";
const OTHER = "9d4c1b7e-2f60-4a35-b8d1-7e5a3c2f1b06";
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

const sent = (values: Record<string, string> = {}, bytes = JPEG) => {
  const data = new FormData();
  for (const [key, value] of Object.entries({
    id: PICTURE,
    owner: "income",
    records: RECORD,
    ...values,
  })) {
    data.set(key, value);
  }
  data.set("file", new File([bytes], "IMG_1.jpg", { type: "image/jpeg" }));
  return data;
};
const income = {
  id: RECORD,
  number: "PT-2612-0001",
  date: "2026-12-24",
  description: "Bàn 5",
  amount: 1_250_000,
};
const files = () =>
  server.from.mock.calls.map((call) => (call as unknown[])[0] as string);

beforeEach(() => {
  later = [];
  saveToDrive.mockReset().mockResolvedValue("drive-1");
  removeFromDrive.mockReset().mockResolvedValue(undefined);
  openOnDrive.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("keepReceipt (FR-F26)", () => {
  it("puts the picture on Drive under a name that says what it is, and ties it", async () => {
    const insert = fakeQuery();
    const link = fakeQuery();
    server = fakeClient({
      isManager: true,
      queries: [
        fakeQuery({ data: [income] }),
        fakeQuery({ data: null }),
        insert,
        link,
      ],
    });
    expect(await keepReceipt(sent())).toEqual({ ok: true });
    expect(saveToDrive).toHaveBeenCalledWith({
      name: "2026-12-24 Thu 1.250.000đ Bàn 5.jpg",
      type: "image/jpeg",
      bytes: JPEG,
      month: "2026-12",
    });
    expect(argOf(insert, "insert")).toMatchObject({
      id: PICTURE,
      drive_id: "drive-1",
      mime_type: "image/jpeg",
      size: JPEG.length,
    });
    expect(argOf(link, "upsert")).toEqual([
      {
        file_id: PICTURE,
        income_id: RECORD,
        expense_id: null,
        document_id: null,
      },
    ]);
  });

  it("only writes the ties when the picture is there already", async () => {
    const link = fakeQuery();
    server = fakeClient({
      isManager: true,
      queries: [
        fakeQuery({ data: [income] }),
        fakeQuery({ data: { id: PICTURE } }),
        link,
      ],
    });
    expect(await keepReceipt(sent())).toEqual({ ok: true });
    expect(saveToDrive).not.toHaveBeenCalled();
    expect(argOf(link, "upsert")).toHaveLength(1);
  });

  it("gives a goods receipt and its expense the same picture", async () => {
    const link = fakeQuery();
    server = fakeClient({
      isManager: true,
      queries: [
        fakeQuery({
          data: [
            {
              id: RECORD,
              number: "NK-1",
              doc_date: "2026-12-24",
              note: null,
              total_value: 5,
            },
          ],
        }),
        fakeQuery({ data: [{ id: OTHER, stock_document_id: RECORD }] }),
        fakeQuery({ data: { id: PICTURE } }),
        link,
      ],
    });
    await keepReceipt(sent({ owner: "document" }));
    expect(argOf(link, "upsert")).toMatchObject([
      { document_id: RECORD, expense_id: null },
      { document_id: null, expense_id: OTHER },
    ]);
  });

  it("has nothing to keep once the record was deleted", async () => {
    server = fakeClient({
      isManager: true,
      queries: [fakeQuery({ data: [] }), fakeQuery({ data: null })],
    });
    expect(await keepReceipt(sent())).toEqual({ ok: true });
    expect(saveToDrive).not.toHaveBeenCalled();
  });

  it("asks to send it again while Drive or the database do not answer", async () => {
    const found = () => [
      fakeQuery({ data: [income] }),
      fakeQuery({ data: null }),
    ];
    saveToDrive.mockRejectedValue(new DriveError("full", "x"));
    server = fakeClient({ isManager: true, queries: found() });
    expect(await keepReceipt(sent())).toMatchObject({
      problem: "later",
      message: expect.stringContaining("đã đầy"),
    });

    saveToDrive.mockResolvedValue("drive-2");
    server = fakeClient({
      isManager: true,
      queries: [...found(), fakeQuery({ error: { code: "08006" } })],
    });
    expect(await keepReceipt(sent())).toMatchObject({ problem: "later" });
    // The copy that no book knows of goes to the bin.
    for (const work of later) await work();
    expect(removeFromDrive).toHaveBeenCalledWith("drive-2");
  });

  it("refuses what is no picture, whatever it is called", async () => {
    server = fakeClient({
      isManager: true,
      queries: [fakeQuery({ data: [income] }), fakeQuery({ data: null })],
    });
    const html = new TextEncoder().encode("<html><script>");
    expect(await keepReceipt(sent({}, html))).toMatchObject({
      problem: "refused",
    });
    expect(await keepReceipt(sent({ records: "1 or 1=1" }))).toMatchObject({
      problem: "refused",
    });
    expect(await keepReceipt(sent({ owner: "toString" }))).toMatchObject({
      problem: "refused",
    });
    expect(saveToDrive).not.toHaveBeenCalled();
  });

  it("waits for a manager", async () => {
    server = fakeClient({ isManager: false });
    expect(await keepReceipt(sent())).toMatchObject({ problem: "later" });
    expect(files()).toEqual([]);
  });
});

describe("readReceipt", () => {
  it("passes on the picture for this browser only", async () => {
    server = fakeClient({
      queries: [
        fakeQuery({
          data: { drive_id: "d", name: "Bàn 5.jpg", mime_type: "image/jpeg" },
        }),
      ],
    });
    openOnDrive.mockResolvedValue(new Response(JPEG).body);
    const response = await readReceipt(PICTURE);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(JPEG);
    expect(response.headers.get("Content-Type")).toBe("image/jpeg");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Cache-Control")).toContain("private");
  });

  it("does not say whether a picture exists that may not be read", async () => {
    server = fakeClient({ queries: [fakeQuery({ data: null })] });
    expect((await readReceipt(PICTURE)).status).toBe(404);
    expect((await readReceipt("../x")).status).toBe(404);
    expect(openOnDrive).not.toHaveBeenCalled();
  });

  it("tells a deleted picture from a Drive that does not answer", async () => {
    const found = () =>
      fakeClient({
        queries: [
          fakeQuery({
            data: { drive_id: "d", name: "a", mime_type: "image/jpeg" },
          }),
        ],
      });
    server = found();
    openOnDrive.mockRejectedValueOnce(new DriveError("gone", "x"));
    expect((await readReceipt(PICTURE)).status).toBe(404);
    server = found();
    openOnDrive.mockRejectedValueOnce(new DriveError("unavailable", "x"));
    expect((await readReceipt(PICTURE)).status).toBe(503);
  });
});

describe("removing pictures", () => {
  type Client = Parameters<typeof dropUnused>[0];

  it("bins only those that no record uses any more", async () => {
    const drop = fakeQuery({ data: [{ drive_id: "drive-9" }] });
    server = fakeClient({
      queries: [fakeQuery({ data: [{ file_id: OTHER }] }), drop],
    });
    await dropUnused(server as unknown as Client, [PICTURE, OTHER]);
    expect(drop.calls).toContainEqual(["in", "id", [PICTURE]]);
    for (const work of later) await work();
    expect(removeFromDrive.mock.calls).toEqual([["drive-9"]]);
  });

  it("takes it from the goods receipt as well as from its expense", async () => {
    const unlink = fakeQuery();
    server = fakeClient({
      queries: [
        fakeQuery({ data: [{ id: RECORD, stock_document_id: OTHER }] }),
        unlink,
        fakeQuery({ data: [{ file_id: PICTURE }] }),
      ],
    });
    await removeReceipt(
      server as unknown as Client,
      "expense",
      RECORD,
      PICTURE,
    );
    expect(argOf(unlink, "or")).toBe(
      `expense_id.eq.${RECORD},document_id.eq.${OTHER}`,
    );
    expect(later).toHaveLength(0);
  });
});
