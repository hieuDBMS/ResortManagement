import { describe, expect, it } from "vitest";

import { cleanUrl, parseRequest } from "@/lib/purchasing/forms";
import { permissionsFor } from "@/lib/purchasing/types";
import { uuid } from "@/test/inventory-fixtures";

const ITEM = {
  name: " Khăn tắm ",
  quantity: "1,5",
  unit: "cái",
  unit_price: 85_000,
  url: "shop.vn/khan",
  image_url: "https://cdn.vn/a.jpg",
  note: "",
};
const parse = (patch: object) =>
  parseRequest(JSON.stringify({ items: [ITEM], ...patch }));

describe("parseRequest", () => {
  it("reads a request and gives it a title", () => {
    const clean = { ...ITEM, quantity: 1.5, url: "https://shop.vn/khan" };
    expect(
      parse({
        items: [ITEM, { ...ITEM, name: "Gối" }],
        id: uuid(1),
        version: 3,
      }).data,
    ).toEqual({
      id: uuid(1),
      version: 3,
      title: "Mua Khăn tắm và 1 món khác",
      reason: null,
      department_id: null,
      needed_by: null,
      items: [
        { ...clean, name: "Khăn tắm" },
        { ...clean, name: "Gối" },
      ],
    });
  });

  it.each([
    [{ items: [] }, /ít nhất một món/],
    [{ items: [{ ...ITEM, name: "" }] }, /Dòng 1: nhập tên/],
    [{ items: [{ ...ITEM, quantity: "0" }] }, /số lượng/],
    [{ items: [{ ...ITEM, unit_price: -5 }] }, /đơn giá/],
    [{ items: [{ ...ITEM, url: "javascript:alert(1)" }] }, /link/],
    [{ items: Array(101).fill(ITEM) }, /Tối đa 100/],
  ])("explains what is wrong (%#)", (patch, message) => {
    expect(parse(patch).errors?.items).toMatch(message);
  });

  it("survives rubbish", () => {
    expect(parseRequest("{").errors?.items).toBeTruthy();
    expect(parseRequest("null").errors?.items).toBeTruthy();
  });
});

it("accepts only web addresses", () => {
  for (const text of [
    "javascript:alert(1)",
    "data:text/html,x",
    "a b",
    "abc",
  ]) {
    expect(cleanUrl(text), text).toBeNull();
  }
  expect(cleanUrl("https://a.vn/x?id=1&utm_medium=z&fbclid=2")).toBe(
    "https://a.vn/x?id=1",
  );
});

it("lets the requester change what is open, and a manager decide", () => {
  const staff = { id: "u", role: "receptionist" } as const;
  const boss = { id: "b", role: "manager" } as const;
  expect(
    permissionsFor({ created_by: "u", status: "rejected" }, staff),
  ).toEqual({ edit: true, remove: true, decide: false });
  expect(
    permissionsFor({ created_by: "u", status: "approved" }, staff),
  ).toEqual({ edit: false, remove: false, decide: false });
  expect(
    permissionsFor({ created_by: "x", status: "pending" }, staff).edit,
  ).toBe(false);
  expect(permissionsFor({ created_by: "x", status: "approved" }, boss)).toEqual(
    { edit: false, remove: true, decide: true },
  );
  // A director decides only, also on what they wrote in an earlier role.
  expect(
    permissionsFor(
      { created_by: "d", status: "pending" },
      { id: "d", role: "director" },
    ),
  ).toEqual({ edit: false, remove: false, decide: true });
});
