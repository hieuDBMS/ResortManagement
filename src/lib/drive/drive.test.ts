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

const FILE = {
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
    expect(to("?q=")).toHaveLength(2);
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
