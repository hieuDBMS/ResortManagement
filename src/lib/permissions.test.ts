import { expect, it } from "vitest";

import { can, type Permission } from "@/lib/permissions";

it.each([
  ["manager", ["readPeople", "requestPurchases", "approvePurchases"]],
  ["director", ["readPeople", "approvePurchases"]],
  ["receptionist", ["requestPurchases"]],
  ["housekeeping", ["requestPurchases"]],
  ["guest", []],
] as const)("%s", (role, allowed) => {
  const all: Permission[] = [
    "readPeople",
    "requestPurchases",
    "approvePurchases",
  ];
  expect(all.filter((permission) => can(role, permission))).toEqual(allowed);
});
