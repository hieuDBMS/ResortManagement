import type { FestiveArt } from "@/festive/core/types";
import {
  BrandBlossom,
  LanternString,
  PagePetals,
  Scene,
} from "@/festive/themes/tet/art";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Mùng 1 Tết by year. A lunar date: add the next one with its season in registry.ts.
 * 2027 is the year of the Goat (Đinh Mùi).
 */
export const TET_DAYS: Record<string, string> = { "2027": "2027-02-06" };

function greeting(today: string) {
  const title = "Chúc mừng năm mới";
  const first = TET_DAYS[today.slice(0, 4)];
  if (!first) return { title, note: "An khang thịnh vượng, vạn sự như ý" };
  const left = Math.round((Date.parse(first) - Date.parse(today)) / DAY_MS);
  if (left === 1) return { title, note: "Đêm nay giao thừa" };
  if (left > 1) return { title, note: `Còn ${left} ngày đến Tết` };
  if (left > -3)
    return { title, note: `Mùng ${1 - left} Tết: an khang thịnh vượng` };
  return { title, note: "An khang thịnh vượng, vạn sự như ý" };
}

export const tet: FestiveArt = {
  Trim: LanternString,
  Brand: BrandBlossom,
  Scene,
  Page: PagePetals,
  greeting,
};
