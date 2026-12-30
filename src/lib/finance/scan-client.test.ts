import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  NOT_ON_DRIVE,
  prepareScan,
  SCAN_NOT_SENT,
  sendScan,
} from "@/lib/finance/scan-client";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("sendScan (FR-F20)", () => {
  it("returns the server's answer and limits the wait", async () => {
    fetchMock.mockResolvedValue(Response.json({ results: [] }));
    expect(await sendScan(new FormData())).toEqual({ results: [] });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/finance/scan");
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("says why nothing was read, and never throws", async () => {
    const redirected = new Response("<html>");
    Object.defineProperty(redirected, "redirected", { value: true });
    for (const [answer, message] of [
      [redirected, /đăng nhập/],
      [new Response("", { status: 504 }), /quá lâu/],
      [new Response("", { status: 500 }), /Máy chủ/],
      [new Response("not json"), /Không gửi được/],
    ] as const) {
      fetchMock.mockResolvedValueOnce(answer);
      const state = await sendScan(new FormData());
      expect(state).toMatchObject({ stop: true });
      expect(state.message).toMatch(message);
    }
    fetchMock.mockRejectedValueOnce(new DOMException("", "TimeoutError"));
    expect((await sendScan(new FormData())).message).toMatch(/quá lâu/);
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    expect((await sendScan(new FormData())).message).toBe(SCAN_NOT_SENT);
  });
});

describe("photos over Drive (FR-F28)", () => {
  const photo = (text = "anh") =>
    new File([text], "hoa-don.jpg", { type: "image/jpeg" });
  const form = (...files: File[]) => {
    const data = new FormData();
    data.set("kind", "expense");
    for (const file of files) data.append("file", file);
    return data;
  };
  const RESULT = { results: [[{ ok: true }]] };
  type Say = (init: RequestInit) => Response | Promise<Response>;
  /** Google and our server; each part can be told to answer otherwise. */
  function world(say: { start?: Say; google?: Say; read?: Say } = {}) {
    let next = 0;
    fetchMock.mockImplementation(async (url: string, init: RequestInit) => {
      if (url === "/finance/scan/start") {
        if (say.start) return say.start(init);
        const { count } = JSON.parse(init.body as string);
        const uploads = Array.from({ length: count }, () => `g:${++next}`);
        return Response.json({ uploads });
      }
      if (url.startsWith("g:")) {
        return say.google?.(init) ?? Response.json({ id: `on-${url}` });
      }
      if (init.body instanceof FormData) return Response.json(RESULT);
      return say.read?.(init) ?? Response.json(RESULT);
    });
  }
  const urls = () => fetchMock.mock.calls.map(([url]) => url);
  const lastBody = () => fetchMock.mock.calls.at(-1)![1].body;

  beforeEach(() => void vi.useFakeTimers({ toFake: ["Date"] }));
  afterEach(() => void vi.useRealTimers());
  /** A failure is remembered for a while: leave it behind. */
  let now = Date.UTC(2026, 11, 26);
  beforeEach(() => vi.setSystemTime((now += 3_600_000)));

  it("sends the photos to Google as they are, and only their names to us", async () => {
    world();
    const files = [photo("một"), photo("hai")];
    expect(await sendScan(form(...files))).toEqual(RESULT);
    expect(urls()).toEqual([
      "/finance/scan/start",
      "g:1",
      "g:2",
      "/finance/scan",
    ]);
    const put = fetchMock.mock.calls[1][1];
    expect(put.method).toBe("PUT");
    expect(await (put.body as File).text()).toBe("một");
    expect(JSON.parse(lastBody())).toEqual({
      kind: "expense",
      book: null,
      files: [
        { id: "on-g:1", type: "image/jpeg" },
        { id: "on-g:2", type: "image/jpeg" },
      ],
    });
  });

  it("uses the address asked for when the camera was opened, once", async () => {
    world();
    prepareScan();
    prepareScan();
    expect(urls()).toEqual(["/finance/scan/start"]);
    await sendScan(form(photo()));
    expect(urls()).toEqual(["/finance/scan/start", "g:1", "/finance/scan"]);
    await sendScan(form(photo()));
    expect(urls().slice(3)).toEqual([
      "/finance/scan/start",
      "g:2",
      "/finance/scan",
    ]);
    // Three photos, one address so far.
    prepareScan();
    await sendScan(form(photo(), photo(), photo()));
    expect(urls().filter((url) => url.startsWith("g:"))).toHaveLength(5);
  });

  it.each([
    ["Drive is not connected", { start: () => Response.json({ uploads: [] }) }],
    ["our server fails", { start: () => new Response("", { status: 500 }) }],
    ["Google is out of reach", { google: () => Promise.reject(new Error()) }],
    ["Google refuses", { google: () => new Response("x", { status: 403 }) }],
  ])("sends them to our server when %s", async (_, say) => {
    world(say);
    const data = form(photo());
    expect(await sendScan(data)).toEqual(RESULT);
    expect(lastBody()).toBe(data);
    // Not tried again with every photo.
    fetchMock.mockClear();
    prepareScan();
    expect(await sendScan(data)).toEqual(RESULT);
    expect(urls()).toEqual(["/finance/scan"]);
  });

  it("does not ask twice when there was no address in advance", async () => {
    world({ start: () => Response.json({ uploads: [] }) });
    prepareScan();
    expect(await sendScan(form(photo()))).toEqual(RESULT);
    expect(urls()).toEqual(["/finance/scan/start", "/finance/scan"]);
  });

  it("sends them itself when the server does not find them on Drive", async () => {
    world({ read: () => new Response("{}", { status: NOT_ON_DRIVE }) });
    const data = form(photo());
    expect(await sendScan(data)).toEqual(RESULT);
    expect(lastBody()).toBe(data);
  });
});
