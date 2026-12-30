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
const findOnDrive = vi.fn();
const openUpload = vi.fn();
vi.mock("@/lib/drive/drive", async (original) => ({
  ...(await original<typeof import("@/lib/drive/drive")>()),
  saveToDrive: (...a: unknown[]) => saveToDrive(...a),
  removeFromDrive: (...a: unknown[]) => removeFromDrive(...a),
  openOnDrive: (...a: unknown[]) => openOnDrive(...a),
  findOnDrive: (...a: unknown[]) => findOnDrive(...a),
  openUpload: (...a: unknown[]) => openUpload(...a),
  warmDrive: () => {},
}));

const {
  dropUnused,
  finishReceipt,
  keepReceipt,
  readReceipt,
  removeReceipt,
  startReceipt,
} = await import("@/lib/receipts/store");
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
  category: { book: "resort" },
};
/** A file as Drive describes it. */
const onDrive = (id: string, head: Uint8Array = JPEG) => ({
  id,
  name: "2026-12-24 Thu.jpg",
  size: 913_000,
  head,
});
/** The records, and what the book knows of the picture. */
const looks = (records: unknown[] = [income], kept: string | null = null) => [
  fakeQuery({ data: records }),
  fakeQuery({ data: kept ? { drive_id: kept } : null }),
];
const afterwards = async () => {
  for (const work of later) await work();
};
const files = () =>
  server.from.mock.calls.map((call) => (call as unknown[])[0] as string);

beforeEach(() => {
  later = [];
  saveToDrive.mockReset().mockResolvedValue("drive-1");
  removeFromDrive.mockReset().mockResolvedValue(undefined);
  openOnDrive.mockReset();
  findOnDrive.mockReset().mockResolvedValue(null);
  openUpload.mockReset().mockResolvedValue("https://up/1");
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
      picture: PICTURE,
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
        fakeQuery({ data: { drive_id: "drive-1" } }),
        link,
      ],
    });
    expect(await keepReceipt(sent())).toEqual({ ok: true });
    expect(findOnDrive).not.toHaveBeenCalled();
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
        fakeQuery({ data: { drive_id: "drive-1" } }),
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
    // It may be in the book all the same, so it stays: the next try finds it by its mark.
    for (const work of later) await work();
    expect(removeFromDrive).not.toHaveBeenCalled();

    findOnDrive.mockResolvedValue(onDrive("drive-2"));
    saveToDrive.mockClear();
    const insert = fakeQuery();
    server = fakeClient({
      isManager: true,
      queries: [...found(), insert, fakeQuery()],
    });
    expect(await keepReceipt(sent())).toEqual({ ok: true });
    expect(saveToDrive).not.toHaveBeenCalled();
    expect(argOf(insert, "insert")).toMatchObject({ drive_id: "drive-2" });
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

const SAID = { id: PICTURE, owner: "income", records: [RECORD] };
const ABOUT = { ...SAID, type: "image/jpeg", size: 913_000, again: false };

describe("startReceipt (ADR 0026)", () => {
  const ORIGIN = "https://app.example";

  it("gives the browser an address on Drive for this picture", async () => {
    server = fakeClient({ isManager: true, queries: looks() });
    expect(await startReceipt(ABOUT, ORIGIN)).toEqual({
      upload: "https://up/1",
    });
    expect(openUpload).toHaveBeenCalledWith(
      {
        picture: PICTURE,
        name: "2026-12-24 Thu 1.250.000đ Bàn 5.jpg",
        type: "image/jpeg",
        month: "2026-12",
        size: 913_000,
      },
      ORIGIN,
    );
    // The first time there is nothing to look for.
    expect(findOnDrive).not.toHaveBeenCalled();
  });

  it("only ties a picture that is in the book", async () => {
    const link = fakeQuery();
    server = fakeClient({
      isManager: true,
      queries: [...looks([income], "drive-1"), link],
    });
    expect(await startReceipt(ABOUT, ORIGIN)).toEqual({ ok: true });
    expect(argOf(link, "upsert")).toHaveLength(1);
    expect(openUpload).not.toHaveBeenCalled();
  });

  it("does not ask for a picture again that arrived without anybody hearing it", async () => {
    findOnDrive.mockResolvedValue(onDrive("drive-1"));
    const insert = fakeQuery();
    server = fakeClient({
      isManager: true,
      queries: [...looks(), insert, fakeQuery()],
    });
    expect(await startReceipt({ ...ABOUT, again: true }, ORIGIN)).toEqual({
      ok: true,
    });
    expect(argOf(insert, "insert")).toMatchObject({
      drive_id: "drive-1",
      size: 913_000,
    });
    expect(openUpload).not.toHaveBeenCalled();
  });

  it("keeps nothing for a deleted record, and bins what had arrived", async () => {
    server = fakeClient({ isManager: true, queries: looks([]) });
    expect(await startReceipt(ABOUT, ORIGIN)).toEqual({ ok: true });
    expect(later).toHaveLength(0);

    findOnDrive.mockResolvedValue(onDrive("drive-1"));
    server = fakeClient({ isManager: true, queries: looks([]) });
    await startReceipt({ ...ABOUT, again: true }, ORIGIN);
    await afterwards();
    expect(removeFromDrive.mock.calls).toEqual([["drive-1"]]);
  });

  it.each([
    [{ type: "image/heic" }],
    [{ type: "toString" }],
    [{ size: 5_000_000 }],
    [{ size: 0 }],
    [{ size: "a lot" }],
    [{ records: "1 or 1=1" }],
    [{ records: [] }],
    [{ owner: "toString" }],
    [{ id: "x" }],
  ])("refuses %o", async (wrong) => {
    server = fakeClient({ isManager: true, queries: looks() });
    expect(await startReceipt({ ...ABOUT, ...wrong }, ORIGIN)).toMatchObject({
      problem: "refused",
    });
    expect(openUpload).not.toHaveBeenCalled();
  });

  it("waits for a manager, and for Drive", async () => {
    server = fakeClient({ isManager: false });
    expect(await startReceipt(ABOUT, ORIGIN)).toMatchObject({
      problem: "later",
    });
    openUpload.mockRejectedValue(new DriveError("not-connected", "x"));
    server = fakeClient({ isManager: true, queries: looks() });
    expect(await startReceipt(ABOUT, ORIGIN)).toMatchObject({
      problem: "later",
      message: expect.stringContaining("Chưa nối được"),
    });
  });
});

describe("finishReceipt (ADR 0026)", () => {
  const DONE = { ...SAID, file: "drive-file-1" };

  it("looks at what is on Drive, then writes it down and ties it", async () => {
    findOnDrive.mockResolvedValue(onDrive("drive-file-1"));
    const insert = fakeQuery();
    const link = fakeQuery();
    server = fakeClient({
      isManager: true,
      queries: [...looks(), insert, link],
    });
    expect(await finishReceipt(DONE)).toEqual({ ok: true });
    expect(findOnDrive).toHaveBeenCalledWith(PICTURE, "drive-file-1");
    expect(argOf(insert, "insert")).toEqual({
      id: PICTURE,
      drive_id: "drive-file-1",
      name: "2026-12-24 Thu.jpg",
      mime_type: "image/jpeg",
      size: 913_000,
    });
    expect(argOf(link, "upsert")).toHaveLength(1);
  });

  it("says that nothing arrived, so that the browser takes the longer way", async () => {
    server = fakeClient({ isManager: true, queries: looks() });
    expect(await finishReceipt(SAID)).toMatchObject({ problem: "missing" });
    expect(findOnDrive).toHaveBeenCalledWith(PICTURE, undefined);
    // Not an id of Google: looked for by its mark.
    server = fakeClient({ isManager: true, queries: looks() });
    await finishReceipt({ ...SAID, file: "../../x?y" });
    expect(findOnDrive).toHaveBeenLastCalledWith(PICTURE, undefined);
  });

  it("bins a file that is no picture", async () => {
    const html = new TextEncoder().encode("<html><script>");
    findOnDrive.mockResolvedValue(onDrive("drive-file-1", html));
    server = fakeClient({ isManager: true, queries: looks() });
    expect(await finishReceipt(DONE)).toMatchObject({ problem: "refused" });
    await afterwards();
    expect(removeFromDrive.mock.calls).toEqual([["drive-file-1"]]);
  });

  it("never bins the file of the book when it is told twice", async () => {
    // Heard before.
    server = fakeClient({
      isManager: true,
      queries: [...looks([income], "drive-file-1"), fakeQuery()],
    });
    expect(await finishReceipt(DONE)).toEqual({ ok: true });
    // Both at the same moment.
    findOnDrive.mockResolvedValue(onDrive("drive-file-1"));
    server = fakeClient({
      isManager: true,
      queries: [
        ...looks(),
        fakeQuery({ error: { code: "23505" } }),
        fakeQuery({ data: { drive_id: "drive-file-1" } }),
        fakeQuery(),
      ],
    });
    expect(await finishReceipt(DONE)).toEqual({ ok: true });
    await afterwards();
    expect(removeFromDrive).not.toHaveBeenCalled();
  });

  it("keeps one copy when two pages sent the same picture", async () => {
    findOnDrive.mockResolvedValue(onDrive("drive-file-1"));
    server = fakeClient({
      isManager: true,
      queries: [
        ...looks(),
        fakeQuery({ error: { code: "23505" } }),
        fakeQuery({ data: { drive_id: "drive-file-0" } }),
        fakeQuery(),
      ],
    });
    expect(await finishReceipt(DONE)).toEqual({ ok: true });
    server = fakeClient({
      isManager: true,
      queries: [...looks([income], "drive-file-0"), fakeQuery()],
    });
    expect(await finishReceipt(DONE)).toEqual({ ok: true });
    await afterwards();
    expect(removeFromDrive.mock.calls).toEqual([
      ["drive-file-1"],
      ["drive-file-1"],
    ]);
  });

  it("bins the copy of an attempt that arrived after all", async () => {
    findOnDrive
      .mockResolvedValueOnce(onDrive("drive-file-1"))
      // By its mark, the oldest: the one of the attempt before.
      .mockResolvedValueOnce(onDrive("drive-file-0"));
    server = fakeClient({
      isManager: true,
      queries: [...looks(), fakeQuery(), fakeQuery()],
    });
    expect(await finishReceipt({ ...DONE, again: true })).toEqual({ ok: true });
    await afterwards();
    expect(findOnDrive).toHaveBeenLastCalledWith(PICTURE, undefined);
    expect(removeFromDrive.mock.calls).toEqual([["drive-file-0"]]);
  });

  it("keeps nothing for a record that was deleted meanwhile", async () => {
    findOnDrive.mockResolvedValue(onDrive("drive-file-1"));
    server = fakeClient({ isManager: true, queries: looks([]) });
    expect(await finishReceipt(DONE)).toEqual({ ok: true });
    await afterwards();
    expect(removeFromDrive.mock.calls).toEqual([["drive-file-1"]]);
  });

  it("is asked again while the database or Drive do not answer", async () => {
    findOnDrive.mockResolvedValue(onDrive("drive-file-1"));
    server = fakeClient({
      isManager: true,
      queries: [...looks(), fakeQuery({ error: { code: "08006" } })],
    });
    expect(await finishReceipt(DONE)).toMatchObject({ problem: "later" });
    findOnDrive.mockRejectedValue(new DriveError("unavailable", "x"));
    server = fakeClient({ isManager: true, queries: looks() });
    expect(await finishReceipt(DONE)).toMatchObject({ problem: "later" });
    await afterwards();
    expect(removeFromDrive).not.toHaveBeenCalled();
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
