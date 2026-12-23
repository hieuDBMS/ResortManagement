import { expect, it } from "vitest";

import { dayMonth, dayName, weekdayOf } from "@/lib/calendar";

it("names today and yesterday, and other days by the day of the week", () => {
  expect(dayName("2026-12-22", "2026-12-22")).toBe("Hôm nay");
  expect(dayName("2026-12-31", "2027-01-01")).toBe("Hôm qua");
  expect(dayName("2026-12-20", "2026-12-22")).toBe("Chủ Nhật");
  // Dated ahead of today.
  expect(dayName("2026-12-23", "2026-12-22")).toBe("Thứ Tư");
});

it("counts the week from Sunday, whatever the time zone of the server", () => {
  expect(weekdayOf("2026-12-20")).toBe(0);
  expect(weekdayOf("2026-12-26")).toBe(6);
  expect(dayMonth("2026-12-02")).toBe("02/12");
});
