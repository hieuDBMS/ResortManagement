import type { FestiveArt } from "@/festive/core/types";
import {
  BrandStar,
  Bunting,
  PageConfetti,
  Scene,
} from "@/festive/themes/new-year/art";

const DAY_MS = 24 * 60 * 60 * 1000;

/** The year that is coming, or the one that has just begun. */
const newYear = (today: string) =>
  Number(today.slice(0, 4)) + (today.slice(5, 7) === "12" ? 1 : 0);

function greeting(today: string) {
  const year = newYear(today);
  const title = `Chúc mừng năm mới ${year}`;
  const left = Math.round(
    (Date.parse(`${year}-01-01`) - Date.parse(today)) / DAY_MS,
  );
  if (left === 1) return { title, note: "Đêm nay giao thừa" };
  if (left > 1) return { title, note: `Còn ${left} ngày đến năm mới` };
  return { title, note: "An khang, thịnh vượng và nhiều niềm vui" };
}

/** No music: the fireworks are the show. */
export const newYearArt: FestiveArt = {
  Trim: Bunting,
  Brand: BrandStar,
  Scene,
  Page: PageConfetti,
  greeting,
};
