import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HEDGE_AFTER_MS, hedged, READ_LIMIT_MS } from "@/lib/supabase/hedge";

const URL = "https://db.example/rest/v1/incomes";
const after = (ms: number, text: string) =>
  new Promise<Response>((resolve) =>
    setTimeout(() => resolve(new Response(text)), ms),
  );
const failAfter = (ms: number, message: string) =>
  new Promise<Response>((_, reject) =>
    setTimeout(() => reject(new Error(message)), ms),
  );

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("hedged reads (NFR-08)", () => {
  it("sends a quick read once and keeps the answer intact", async () => {
    const send = vi.fn(async () =>
      Response.json([1], {
        status: 206,
        headers: { "content-range": "0-0/9" },
      }),
    );
    const response = await hedged(send)(URL);
    await vi.advanceTimersByTimeAsync(HEDGE_AFTER_MS * 2);
    expect(send).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(206);
    expect(response.headers.get("content-range")).toBe("0-0/9");
    expect(await response.json()).toEqual([1]);
  });

  it("sends a stalled read again and takes the first answer", async () => {
    const send = vi
      .fn()
      .mockImplementationOnce(() => after(5000, "slow"))
      .mockImplementationOnce(() => after(100, "fast"));
    const start = Date.now();
    const pending = hedged(send)(URL);
    await vi.advanceTimersByTimeAsync(HEDGE_AFTER_MS + 100);
    expect(await (await pending).text()).toBe("fast");
    expect(Date.now() - start).toBe(HEDGE_AFTER_MS + 100);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("never sends a write twice", async () => {
    const send = vi.fn(() => after(5000, "saved"));
    const pending = hedged(send)(URL, { method: "POST" });
    await vi.advanceTimersByTimeAsync(5000);
    await pending;
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("survives one failed copy, and reports the first error if both fail", async () => {
    const once = vi
      .fn()
      .mockImplementationOnce(() => failAfter(400, "reset"))
      .mockImplementationOnce(() => after(1000, "ok"));
    const saved = hedged(once)(URL);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await (await saved).text()).toBe("ok");

    const both = vi
      .fn()
      .mockImplementationOnce(() => failAfter(600, "first"))
      .mockImplementationOnce(() => failAfter(100, "second"));
    const failed = expect(hedged(both)(URL)).rejects.toThrow("first");
    await vi.advanceTimersByTimeAsync(2000);
    await failed;
  });

  it("gives up on a read that never answers, and ends both copies (NFR-10)", async () => {
    const signals: AbortSignal[] = [];
    const send = vi.fn((_: unknown, init?: RequestInit) => {
      signals.push(init!.signal!);
      return new Promise<Response>(() => {});
    });
    // supabase-js does not send an AbortError again.
    const failed = expect(
      hedged(send as typeof fetch)(URL),
    ).rejects.toMatchObject({ name: "AbortError" });
    await vi.advanceTimersByTimeAsync(READ_LIMIT_MS);
    await failed;
    expect(signals.map((signal) => signal.aborted)).toEqual([true, true]);
  });
});
