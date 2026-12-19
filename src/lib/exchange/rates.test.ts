import { describe, expect, it } from "vitest";

import {
  fromVND,
  parseReference,
  parseVietcombank,
  priceOf,
  toVND,
} from "./rates";

const NOW = "2026-12-19T03:05:00.000Z";
/** Copied from Vietcombank's answer. */
const XML = `<!--For reference only. Only one request every 5 minutes!-->
<ExrateList>
  <DateTime>12/19/2026 10:04:39 AM</DateTime>
  <Exrate CurrencyCode="INR" CurrencyName="INDIAN RUPEE        " Buy="-" Transfer="280.20" Sell="292.27" />
  <Exrate CurrencyCode="JPY" CurrencyName="YEN                 " Buy="155.48" Transfer="157.05" Sell="166.19" />
  <Exrate CurrencyCode="KRW" CurrencyName="KOREAN WON          " Buy="16.75" Transfer="18.61" Sell="20.19" />
  <Exrate CurrencyCode="USD" CurrencyName="US DOLLAR           " Buy="25,840.00" Transfer="25,870.00" Sell="26,250.00" />
</ExrateList>`;

describe("parseVietcombank", () => {
  it("reads prices, currencies without a cash price and Vietnam time", () => {
    const result = parseVietcombank(XML, NOW)!;
    expect(result.quotedAt).toBe("2026-12-19T03:04:39.000Z");
    expect(result.rates).toEqual([
      { code: "USD", cash: 25840, transfer: 25870, sell: 26250 },
      { code: "KRW", cash: 16.75, transfer: 18.61, sell: 20.19 },
      { code: "JPY", cash: 155.48, transfer: 157.05, sell: 166.19 },
      { code: "INR", cash: null, transfer: 280.2, sell: 292.27 },
    ]);
  });

  it.each([
    ["12:04:39 AM", "2026-12-18T17:04:39.000Z"],
    ["12:04:39 PM", "2026-12-19T05:04:39.000Z"],
    ["1:04:39 PM", "2026-12-19T06:04:39.000Z"],
  ])("reads %s", (time, iso) => {
    const xml = XML.replace("10:04:39 AM", time);
    expect(parseVietcombank(xml, NOW)?.quotedAt).toBe(iso);
  });

  it("refuses an answer that is not a full price list", () => {
    expect(parseVietcombank("<html>Access denied</html>", NOW)).toBeNull();
    expect(
      parseVietcombank(XML.replace('"25,870.00"', '"0.00"'), NOW),
    ).toBeNull();
  });
});

describe("parseReference", () => {
  it("turns rates per dollar into VND per unit", () => {
    const result = parseReference(
      {
        result: "success",
        time_last_update_unix: 1797638551,
        rates: { USD: 1, VND: 26000, JPY: 160 },
      },
      NOW,
    )!;
    expect(result.source).toBe("reference");
    expect(result.rates).toEqual([
      { code: "USD", cash: null, transfer: 26000, sell: null },
      { code: "JPY", cash: null, transfer: 162.5, sell: null },
    ]);
  });

  it("refuses an error answer", () => {
    expect(parseReference({ result: "error" }, NOW)).toBeNull();
    expect(parseReference(null, NOW)).toBeNull();
  });
});

describe("converting", () => {
  it("rounds to what each currency uses", () => {
    expect(toVND(100, 25840)).toBe(2_584_000);
    expect(toVND(3, 16.75)).toBe(50);
    expect(fromVND(1_000_000, 25840, "USD")).toBe(38.7);
    expect(fromVND(1_000_000, 16.75, "KRW")).toBe(59701);
  });

  it("says when the bank has no price of that kind", () => {
    const rate = {
      code: "INR",
      cash: null,
      transfer: 280.2,
      sell: 292,
    } as const;
    expect(priceOf(rate, "cash")).toEqual({ price: 280.2, exact: false });
    expect(priceOf(rate, "sell")).toEqual({ price: 292, exact: true });
  });
});
