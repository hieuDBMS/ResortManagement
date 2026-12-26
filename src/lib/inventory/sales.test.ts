import { describe, expect, it } from "vitest";

import type { LineItem } from "@/lib/finance/items";
import {
  leftFor,
  matchSale,
  parseSaleLinks,
  planSale,
  saleState,
  similarGoods,
  withLinks,
  type SaleItem,
  type SaleLink,
} from "@/lib/inventory/sales";

const item = (
  id: string,
  name: string,
  base_unit = "lon",
  units: SaleItem["units"] = [],
  is_active = true,
): SaleItem => ({ id, name, sku: id, base_unit, units, is_active });

const tiger = item("tiger", "Bia Tiger bạc", "lon", [
  { name: "thùng", factor: 24 },
]);
const heineken = item("heineken", "Bia Heineken", "lon");
const water = item("water", "Nước suối", "chai");
const butter = item("butter", "Bơ", "kg");
const items = [tiger, heineken, water, butter];

const link = (
  name: string,
  item_id: string | null,
  quantity = 1,
  unit = "",
): SaleLink => ({
  key: `${name.toLowerCase()}\n${unit}`,
  name,
  unit,
  item_id,
  quantity,
});

const sold = (
  name: string,
  quantity: number,
  unit = "",
  unit_price = 20_000,
): LineItem => ({ name, quantity, unit, unit_price });

describe("matchSale", () => {
  const match = (name: string, unit = "", links: SaleLink[] = []) =>
    matchSale({ name, unit }, { items, links });

  it("takes an item of the same name by itself, in the unit of the bill", () => {
    expect(match("bia tiger bạc ")).toMatchObject({ item: tiger, each: 1 });
    expect(match("Bia Tiger bạc", "Thùng")).toMatchObject({
      item: tiger,
      each: 24,
    });
  });

  it("only proposes when the accents or the unit differ", () => {
    expect(match("Bò")).toEqual({ kind: "unknown", similar: [butter] });
    expect(match("Nước suối", "ly")).toEqual({
      kind: "unknown",
      similar: [water],
    });
  });

  it("follows what the manager chose, for that name and unit only", () => {
    const links = [link("Tiger", "tiger", 24, "két"), link("Bơ", null)];
    expect(match("Tiger", "két", links)).toMatchObject({
      item: tiger,
      each: 24,
    });
    expect(match("Tiger", "", links).kind).toBe("unknown");
    // "Không trừ kho" wins over an item of the same name.
    expect(match("Bơ", "", links)).toEqual({ kind: "none" });
  });

  it("forgets a choice whose item is out of use", () => {
    const old = item("old", "Bia Larue", "lon", [], false);
    expect(
      matchSale(
        { name: "Bia Larue", unit: "" },
        { items: [old, tiger], links: [link("Bia Larue", "old")] },
      ).kind,
    ).toBe("unknown");
  });

  it("does not choose between two items of one name", () => {
    const twin = item("twin", "Nước Suối", "bình");
    expect(
      matchSale(
        { name: "Nước suối", unit: "" },
        { items: [water, twin], links: [] },
      ).kind,
    ).toBe("unknown");
  });
});

describe("similarGoods", () => {
  const names = (name: string) =>
    similarGoods(name, items).map((found) => found.name);

  it("sees through spelling and shorter names", () => {
    expect(names("Heniken")).toEqual(["Bia Heineken"]);
    expect(names("Tiger")).toEqual(["Bia Tiger bạc"]);
    expect(names("Nuoc suoi Aquafina")).toEqual(["Nước suối"]);
  });

  it("leaves dishes alone", () => {
    expect(names("Cá lăng kho tộ")).toEqual([]);
    expect(names("Gà nướng muối ớt")).toEqual([]);
    expect(names("")).toEqual([]);
  });
});

describe("planSale", () => {
  it("adds up one item over several lines, free ones too, discounts not", () => {
    const plan = planSale(
      [
        sold("Bia Tiger bạc", 1, "thùng"),
        sold("Tiger", 6),
        sold("Bia Tiger bạc", 2, "lon", 0),
        sold("Nước suối", 1.5),
        sold("Nước suối", 1, "", -10_000),
        sold("Lẩu cá lăng", 1),
        sold("Lẩu cá lăng", 2),
      ],
      { items, links: [link("Tiger", "tiger")] },
    );
    expect(plan.lines).toEqual([
      { item: tiger, quantity: 32 },
      { item: water, quantity: 1.5 },
    ]);
    expect(plan.unknown).toEqual([
      { name: "Lẩu cá lăng", unit: "", similar: [] },
    ]);
  });
});

describe("saleState", () => {
  const stock = { items, links: [], from: "2026-12-10" };
  const income = {
    income_date: "2026-12-12",
    items: [sold("Nước suối", 2), sold("Bia Tiger bạc", 3)],
  };
  const document = {
    doc_date: "2026-12-12",
    lines: [
      { item_id: "tiger", quantity: 3 },
      { item_id: "water", quantity: 2 },
    ],
  };

  it("tells what is still to be taken", () => {
    expect(saleState(income, stock, undefined)).toBe("pending");
    expect(saleState(income, stock, document)).toBe("done");
    expect(
      saleState({ ...income, items: [sold("Nước suối", 2)] }, stock, document),
    ).toBe("pending");
    expect(
      saleState({ ...income, income_date: "2026-12-13" }, stock, document),
    ).toBe("pending");
  });

  it("says nothing about bills without goods or from before the start", () => {
    expect(
      saleState({ ...income, items: [sold("Phòng VIP", 1)] }, stock, undefined),
    ).toBeNull();
    const before = { ...income, income_date: "2026-12-09" };
    expect(saleState(before, stock, undefined)).toBeNull();
    // Taken by hand before the start day: it still has to match.
    expect(
      saleState(before, stock, { ...document, doc_date: "2026-12-09" }),
    ).toBe("done");
  });
});

it("counts what a bill took already as still there for it", () => {
  const stock = {
    warehouse: { id: "main", name: "Kho chính" },
    balances: [
      { item_id: "tiger", warehouse_id: "main", quantity: 5, value: 0 },
      { item_id: "tiger", warehouse_id: "bar", quantity: 9, value: 0 },
    ],
  };
  expect(leftFor("tiger", stock)).toBe(5);
  expect(
    leftFor("tiger", stock, { lines: [{ item_id: "tiger", quantity: 3 }] }),
  ).toBe(8);
  expect(leftFor("water", stock)).toBe(0);
});

describe("parseSaleLinks", () => {
  const id = "00000000-0000-4000-8000-000000000001";

  it("reads choices and writes their key itself", () => {
    expect(
      parseSaleLinks(
        JSON.stringify([
          { key: "x", name: " Tiger ", unit: "Lon", item_id: id, quantity: 1 },
          { name: "Lẩu", unit: "", item_id: null, quantity: 0 },
        ]),
      ),
    ).toEqual([
      {
        key: "tiger\nlon",
        name: "Tiger",
        unit: "Lon",
        item_id: id,
        quantity: 1,
      },
      { key: "lẩu\n", name: "Lẩu", unit: "", item_id: null, quantity: 1 },
    ]);
  });

  it.each([
    "nothing",
    "{}",
    '[{"name":"","item_id":null}]',
    '[{"name":"Tiger","item_id":"1; drop"}]',
    `[{"name":"Tiger","item_id":"${id}","quantity":0}]`,
  ])("refuses %s", (json) => expect(parseSaleLinks(json)).toBeNull());
});

it("puts newer choices over the remembered ones", () => {
  const newer = link("Tiger", "heineken");
  expect(
    withLinks([link("Tiger", "tiger"), link("Lẩu", null)], [newer]),
  ).toEqual([link("Lẩu", null), newer]);
});
