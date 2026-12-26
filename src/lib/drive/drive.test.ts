// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

/** Google, as far as the app talks to it: each test says how it answers. */
type Asked = { url: string; init: RequestInit };
const asked: Asked[] = [];
let answer: (url: string, init: RequestInit) => Response | Promise<Response>;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });
const refusal = (status: number, reason: string) =>
  json({ error: { message: reason, errors: [{ reason }] } }, status);

/** A Drive with nothing in it that takes everything. */
const willing = (url: string, init: RequestInit) => {
  if (url.includes("/token")) return json({ access_token: "a", expires_in: 1 });
  if (url.includes("/upload/")) return json({ id: "file-1" });
  if (init.method === "POST") return json({ id: "folder-1" });
  return json({ files: [] });
};

/** A fresh copy of the module: it remembers folders and its permission. */
async function drive() {
  vi.resetModules();
  return import("@/lib/drive/drive");
}

const PICTURE = "6c1f8a52-0d9e-4c7b-9a51-3a8f7e2b1c40";
const FILE = {
  picture: PICTURE,
  name: "2026-12-24 Chi.jpg",
  type: "image/jpeg",
  bytes: Uint8Array.from([0xff, 0xd8, 0xff]),
  month: "2026-12",
};
const to = (part: string) => asked.filter(({ url }) => url.includes(part));

beforeEach(() => {
  asked.length = 0;
  answer = willing;
  vi.stubEnv("GOOGLE_CLIENT_ID", "client");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "secret");
  vi.stubEnv("GOOGLE_DRIVE_REFRESH_TOKEN", "refresh");
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    asked.push({ url: String(url), init });
    return answer(String(url), init);
  });
});

describe("saveToDrive (FR-F26)", () => {
  it("puts the file into the folder of its month", async () => {
    const { saveToDrive } = await drive();
    expect(await saveToDrive(FILE)).toBe("file-1");

    const made = asked.filter(
      ({ url, init }) => url.includes("/v3/files?") && init.method === "POST",
    );
    const folders = made
      .filter(({ url }) => !url.includes("/upload/"))
      .map(({ init }) => JSON.parse(init.body as string));
    expect(folders).toMatchObject([
      {
        name: "Hóa đơn Retreat Tây Ninh",
        appProperties: { folder: "receipts" },
      },
      { name: "2026-12", parents: ["folder-1"] },
    ]);
    const body = await (to("/upload/")[0].init.body as Blob).text();
    expect(body).toContain('"name":"2026-12-24 Chi.jpg"');
    // The mark by which it is found when nobody heard that it arrived.
    expect(body).toContain(`"appProperties":{"picture":"${PICTURE}"}`);
    expect(body).toContain("Content-Type: image/jpeg");
  });

  it("uses the folders that are there, and looks for them once", async () => {
    answer = (url, init) =>
      url.includes("/v3/files?") && !init.method
        ? json({ files: [{ id: "old" }] })
        : willing(url, init);
    const { saveToDrive } = await drive();
    await saveToDrive(FILE);
    await saveToDrive(FILE);
    // Only the one of the month: what it lies in does not matter then.
    expect(to("?q=")).toHaveLength(1);
    expect(to("fields=id").every(({ url }) => url.includes("/upload/"))).toBe(
      true,
    );
  });

  it("makes the folder again when the owner deleted it", async () => {
    let gone = true;
    answer = (url, init) => {
      if (!url.includes("/upload/") || !gone) return willing(url, init);
      gone = false;
      return refusal(404, "notFound");
    };
    const { saveToDrive } = await drive();
    expect(await saveToDrive(FILE)).toBe("file-1");
    expect(to("/upload/")).toHaveLength(2);
  });

  it.each([
    ["full", 403, "storageQuotaExceeded"],
    ["not-connected", 403, "accessNotConfigured"],
    ["unavailable", 403, "userRateLimitExceeded"],
    ["unavailable", 500, "backendError"],
  ])("says %s for %i %s", async (problem, status, reason) => {
    answer = (url, init) =>
      url.includes("/upload/") ? refusal(status, reason) : willing(url, init);
    const { saveToDrive } = await drive();
    await expect(saveToDrive(FILE)).rejects.toMatchObject({ problem });
  });
});

describe("openUpload (ADR 0026)", () => {
  it("asks for an address that takes this one file from a page of the app", async () => {
    answer = (url, init) =>
      url.includes("uploadType=resumable")
        ? new Response(null, { headers: { Location: "https://up/1" } })
        : willing(url, init);
    const { openUpload } = await drive();
    const address = await openUpload(
      { ...FILE, size: 913_000 },
      "https://app.example",
    );
    expect(address).toBe("https://up/1");
    const { init } = to("/upload/")[0];
    expect(init.headers).toMatchObject({
      Origin: "https://app.example",
      "X-Upload-Content-Type": "image/jpeg",
      "X-Upload-Content-Length": "913000",
    });
    expect(JSON.parse(init.body as string)).toEqual({
      name: FILE.name,
      mimeType: "image/jpeg",
      parents: ["folder-1"],
      appProperties: { picture: PICTURE },
    });
  });

  it("looks only for the folder of the month once that is there", async () => {
    answer = (url, init) => {
      if (url.includes("/upload/")) {
        return new Response(null, { headers: { Location: "https://up/1" } });
      }
      return url.includes("receipts-2026-12")
        ? json({ files: [{ id: "month" }] })
        : willing(url, init);
    };
    const { openUpload } = await drive();
    await openUpload({ ...FILE, size: 1 }, null);
    expect(to("?q=")).toHaveLength(1);
    expect(to("/upload/")[0].init.headers).not.toHaveProperty("Origin");
  });

  it("says so when Google gives no address", async () => {
    const { openUpload } = await drive();
    await expect(openUpload({ ...FILE, size: 1 }, null)).rejects.toMatchObject({
      problem: "unavailable",
    });
  });
});

describe("photos that are only read (FR-F28)", () => {
  const about = (change: object = {}) =>
    json({ id: "s-1", size: "5", appProperties: { use: "scan" }, ...change });
  const holds = (file: () => Response) => {
    answer = (url, init) => {
      if (url.includes("alt=media")) return new Response("12345");
      return url.includes("/files/s-1") ? file() : willing(url, init);
    };
  };

  it("get an address with a mark of their own", async () => {
    answer = (url, init) =>
      url.includes("uploadType=resumable")
        ? new Response(null, { headers: { Location: "https://up/2" } })
        : willing(url, init);
    const { openScanUpload } = await drive();
    expect(await openScanUpload("2026-12", "https://app.example")).toBe(
      "https://up/2",
    );
    const { init } = to("/upload/")[0];
    expect(init.headers).toMatchObject({ Origin: "https://app.example" });
    expect(JSON.parse(init.body as string)).toMatchObject({
      parents: ["folder-1"],
      appProperties: { use: "scan" },
    });
  });

  it("come back as they were sent, with their real size", async () => {
    holds(about);
    const { takeScan } = await drive();
    const taken = await takeScan("s-1", 100);
    expect(taken?.size).toBe(5);
    expect(new TextDecoder().decode(taken?.bytes)).toBe("12345");
    expect(to("alt=media")[0].init.headers).toMatchObject({
      Range: "bytes=0-99",
    });
  });

  it("are never one of the pictures that are kept", async () => {
    const { takeScan } = await drive();
    for (const file of [
      () => about({ appProperties: { picture: PICTURE } }),
      () => about({ appProperties: undefined }),
      () => about({ trashed: true }),
      () => refusal(404, "notFound"),
    ]) {
      holds(file);
      expect(await takeScan("s-1", 100)).toBeNull();
    }
  });

  it("are deleted for good, and found when they were left behind", async () => {
    answer = (url, init) =>
      url.includes("?q=")
        ? json({ files: [{ id: "s-1" }, { id: "s-2" }] })
        : willing(url, init);
    const { leftScans, deleteScan } = await drive();
    const before = new Date("2026-12-26T08:00:00Z");
    expect(await leftScans(before)).toEqual(["s-1", "s-2"]);
    const search = new URL(to("?q=")[0].url).searchParams.get("q");
    expect(search).toContain("value='scan'");
    expect(search).toContain("createdTime < '2026-12-26T08:00:00.000Z'");
    await deleteScan("s-1");
    expect(asked.at(-1)).toMatchObject({ init: { method: "DELETE" } });
  });
});

describe("findOnDrive (ADR 0026)", () => {
  const about = {
    id: "f1",
    name: "Bàn 5.jpg",
    size: "913000",
    appProperties: { picture: PICTURE },
  };
  /** A Drive with one file; it is not asked for more than the first bytes. */
  const holding =
    (file: Record<string, unknown>) => (url: string, init: RequestInit) => {
      if (url.includes("alt=media")) return new Response("0123456789abcdefXYZ");
      if (url.includes("/files/")) return json(file);
      return url.includes("picture")
        ? json({ files: [file] })
        : willing(url, init);
    };

  it("finds a file by its mark, with the bytes that say what it is", async () => {
    answer = holding(about);
    const { findOnDrive } = await drive();
    const found = await findOnDrive(PICTURE);
    expect(found).toMatchObject({ id: "f1", name: "Bàn 5.jpg", size: 913_000 });
    expect(new TextDecoder().decode(found?.head)).toBe("0123456789abcdef");
    expect(to("alt=media")[0].init.headers).toMatchObject({
      Range: "bytes=0-15",
    });
  });

  it("believes an id only when the file has the mark", async () => {
    const { findOnDrive } = await drive();
    answer = holding(about);
    expect(await findOnDrive(PICTURE, "f1")).toMatchObject({ id: "f1" });
    answer = holding({ ...about, appProperties: { picture: "another" } });
    expect(await findOnDrive(PICTURE, "f1")).toBeNull();
    answer = holding({ ...about, appProperties: undefined });
    expect(await findOnDrive(PICTURE, "f1")).toBeNull();
    answer = holding({ ...about, trashed: true });
    expect(await findOnDrive(PICTURE, "f1")).toBeNull();
  });

  it("tells a file that is not there from a Drive that does not answer", async () => {
    const { findOnDrive } = await drive();
    expect(await findOnDrive(PICTURE)).toBeNull();
    answer = (url, init) =>
      url.includes("/files/") ? refusal(404, "notFound") : willing(url, init);
    expect(await findOnDrive(PICTURE, "f1")).toBeNull();
    answer = (url, init) =>
      url.includes("/files")
        ? refusal(500, "backendError")
        : willing(url, init);
    await expect(findOnDrive(PICTURE, "f1")).rejects.toMatchObject({
      problem: "unavailable",
    });
    await expect(findOnDrive(PICTURE)).rejects.toMatchObject({
      problem: "unavailable",
    });
  });
});

describe("the owner's permission", () => {
  it("is asked for once an hour", async () => {
    answer = (url, init) =>
      url.includes("/token")
        ? json({ access_token: "a", expires_in: 3600 })
        : willing(url, init);
    const { saveToDrive } = await drive();
    await saveToDrive(FILE);
    expect(to("/token")).toHaveLength(1);
    expect(
      new Headers(to("/upload/")[0].init.headers).get("Authorization"),
    ).toBe("Bearer a");
  });

  it("is asked for again when Google no longer takes it", async () => {
    let refused = false;
    answer = (url, init) => {
      if (url.includes("/token")) {
        return json({ access_token: "a", expires_in: 3600 });
      }
      if (refused) return willing(url, init);
      refused = true;
      return refusal(401, "authError");
    };
    const { saveToDrive } = await drive();
    expect(await saveToDrive(FILE)).toBe("file-1");
    expect(to("/token")).toHaveLength(2);
  });

  it("must be given anew when it was taken back", async () => {
    answer = () => json({ error: "invalid_grant" }, 400);
    const { saveToDrive } = await drive();
    await expect(saveToDrive(FILE)).rejects.toMatchObject({
      problem: "not-connected",
    });
  });

  it("is missing until somebody connects Drive", async () => {
    vi.stubEnv("GOOGLE_DRIVE_REFRESH_TOKEN", "");
    const { driveReady, saveToDrive } = await drive();
    expect(driveReady()).toBe(false);
    await expect(saveToDrive(FILE)).rejects.toMatchObject({
      problem: "not-connected",
    });
    expect(asked).toHaveLength(0);
  });

  it("says when Google does not answer", async () => {
    answer = () => {
      throw new TypeError("fetch failed");
    };
    const { openOnDrive } = await drive();
    await expect(openOnDrive("x")).rejects.toMatchObject({
      problem: "unavailable",
    });
  });
});

describe("removeFromDrive", () => {
  it("uses the bin, and a file that is gone already is fine", async () => {
    const { removeFromDrive } = await drive();
    await removeFromDrive("x");
    expect(to("/files/x")[0].init).toMatchObject({
      method: "PATCH",
      body: '{"trashed":true}',
    });
    answer = (url, init) =>
      url.includes("/files/") ? refusal(404, "notFound") : willing(url, init);
    await expect(removeFromDrive("x")).resolves.toBeUndefined();
  });
});
