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
];
