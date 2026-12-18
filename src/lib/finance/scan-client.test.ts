import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SCAN_NOT_SENT, sendScan } from "@/lib/finance/scan-client";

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
