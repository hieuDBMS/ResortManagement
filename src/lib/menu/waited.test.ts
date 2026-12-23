import { expect, it } from "vitest";

import { waitedText } from "@/lib/menu/waited";

it.each([
  [0, "vừa gửi"],
  [1, "1 phút trước"],
  [59, "59 phút trước"],
  [60, "1 giờ trước"],
  [125, "2 giờ 5 phút trước"],
])("says how long an order of %i minutes has waited", (minutes, text) => {
  expect(waitedText(minutes)).toBe(text);
});
