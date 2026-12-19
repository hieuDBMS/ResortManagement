import { afterEach, beforeEach, expect, it, vi } from "vitest";

const cacheLife = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife }));

const { getExchangeRates } = await import("@/lib/exchange/data");
const { NOT_KEPT, RATES_LIFE } = await import("@/lib/cache");

const XML = `<DateTime>12/19/2026 10:04:39 AM</DateTime>
<Exrate CurrencyCode="USD" Buy="25,840.00" Transfer="25,870.00" Sell="26,250.00" />`;
const REFERENCE = {
  result: "success",
  time_last_update_unix: 1797638551,
  rates: { USD: 1, VND: 26000 },
};

const fetchMock = vi.fn();
beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock.mockReset());
  vi.spyOn(console, "error").mockImplementation(() => {});
  cacheLife.mockReset();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("uses Vietcombank and asks nobody else", async () => {
  fetchMock.mockResolvedValueOnce(new Response(XML));
  expect((await getExchangeRates())?.source).toBe("vietcombank");
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(cacheLife).toHaveBeenCalledWith(RATES_LIFE);
});

it.each([
  ["does not answer", () => Promise.reject(new Error("timeout"))],
  ["refuses", async () => new Response("denied", { status: 403 })],
  ["sends something else", async () => new Response("<html></html>")],
])("uses the reference rates when the bank %s", async (_, bank) => {
  fetchMock
    .mockImplementationOnce(bank)
    .mockResolvedValueOnce(Response.json(REFERENCE));
  expect((await getExchangeRates())?.source).toBe("reference");
});

it("does not keep the failure when no source answers", async () => {
  fetchMock.mockRejectedValue(new Error("offline"));
  expect(await getExchangeRates()).toBeNull();
  expect(cacheLife).toHaveBeenCalledWith(NOT_KEPT);
});
