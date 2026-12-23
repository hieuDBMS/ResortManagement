import { expect, it } from "vitest";

import { can, type Permission } from "@/lib/permissions";

const ALL: Permission[] = [
  "readFinance",
  "readPeople",
  "requestPurchases",
  "approvePurchases",
  "handleOrders",
];

it.each([
  ["manager", ALL],
  ["director", ["readFinance", "readPeople", "approvePurchases"]],
  ["receptionist", ["readFinance", "requestPurchases", "handleOrders"]],
  ["housekeeping", ["requestPurchases"]],
  ["guest", []],
] as const)("%s", (role, allowed) => {
  expect(ALL.filter((permission) => can(role, permission))).toEqual(allowed);
});
