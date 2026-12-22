import type { FestiveTheme } from "@/festive/core/types";

/**
 * Every holiday theme. To add one, see README.md: a folder under themes/, an
 * entry here and an @import in festive.css. If two seasons overlap, the first wins.
 */
export const FESTIVE_THEMES: FestiveTheme[] = [
  {
    id: "christmas",
    name: "Giáng sinh",
    seasons: [{ from: "12-01", to: "12-26" }],
    load: () => import("@/festive/themes/christmas").then((m) => m.christmas),
  },
  {
    id: "new-year",
    name: "Năm mới",
    // From after Christmas to the first days of January.
    seasons: [{ from: "12-27", to: "01-04" }],
    load: () => import("@/festive/themes/new-year").then((m) => m.newYearArt),
  },
  {
    // Lunar: one season per year, from about a week before mùng 1 (TET_DAYS).
    id: "tet",
    name: "Tết Nguyên Đán",
    seasons: [{ from: "2027-01-30", to: "2027-02-14" }],
    load: () => import("@/festive/themes/tet").then((m) => m.tet),
  },
];
