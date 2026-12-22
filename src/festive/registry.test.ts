import { openSync, readFileSync, readSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { activeThemeId } from "@/festive/core/season";
import { FESTIVE_THEMES } from "@/festive/registry";

/** Holds for every theme, also the ones added later. */
describe.each(FESTIVE_THEMES)("theme $id (FR-M07)", (theme) => {
  it("has its colours in festive.css", () => {
    const css = readFileSync("src/festive/festive.css", "utf8");
    expect(css).toContain(`./themes/${theme.id}/${theme.id}.css`);
    expect(
      readFileSync(`src/festive/themes/${theme.id}/${theme.id}.css`, "utf8"),
    ).toContain(`html[data-festive="${theme.id}"]`);
  });

  it("writes both ends of a season the same way", () => {
    for (const { from, to } of theme.seasons) {
      expect(from).toMatch(/^(\d{4}-)?\d\d-\d\d$/);
      expect(to).toHaveLength(from.length);
    }
  });

  it("has a sound file for every song, and different titles", async () => {
    const { songs = [], videos = [] } = await theme.load();
    for (const { src } of songs) {
      // An error page saved under the name of a song is no MP3.
      const start = Buffer.alloc(3);
      readSync(openSync(`public${src}`, "r"), start);
      expect(start.toString("latin1") === "ID3" || start[0] === 0xff).toBe(
        true,
      );
    }
    const titles = [...songs, ...videos].map((item) => item.title);
    expect(new Set(titles).size).toBe(titles.length);
  });
});

it("gives every theme an id of its own that the menu does not use", () => {
  const ids = ["auto", "off", ...FESTIVE_THEMES.map((theme) => theme.id)];
  expect(new Set(ids).size).toBe(ids.length);
});

describe("christmas greeting", () => {
  it.each([
    ["2026-12-21", "Còn 3 ngày đến đêm Giáng sinh"],
    ["2026-12-24", "Đêm nay là đêm Giáng sinh"],
    ["2026-12-25", "Hôm nay là Giáng sinh"],
    ["2026-12-26", "Chúc cả nhà vui khỏe và ấm áp"],
    ["2026-07-01", "Chúc cả nhà vui khỏe và ấm áp"],
  ])("on %s says %s", async (day, note) => {
    const theme = FESTIVE_THEMES.find(({ id }) => id === "christmas");
    expect((await theme!.load()).greeting(day).note).toBe(note);
  });
});

describe("the calendar picks the theme (FR-M07, FR-Q10)", () => {
  it.each([
    ["2026-12-24", "christmas"],
    ["2026-12-27", "new-year"],
    ["2026-12-31", "new-year"],
    ["2027-01-04", "new-year"],
    ["2027-01-10", null],
    ["2027-02-06", "tet"],
    ["2028-02-06", null],
  ])("on %s shows %s", (day, id) => {
    expect(activeThemeId(FESTIVE_THEMES, "auto", day)).toBe(id);
  });
});

describe("new year greeting", () => {
  it.each([
    ["2026-12-27", "Chúc mừng năm mới 2027", "Còn 5 ngày đến năm mới"],
    ["2026-12-31", "Chúc mừng năm mới 2027", "Đêm nay giao thừa"],
    [
      "2027-01-02",
      "Chúc mừng năm mới 2027",
      "An khang, thịnh vượng và nhiều niềm vui",
    ],
  ])("on %s says %s, %s", async (day, title, note) => {
    const theme = FESTIVE_THEMES.find(({ id }) => id === "new-year");
    expect((await theme!.load()).greeting(day)).toEqual({ title, note });
  });
});

describe("tết greeting", () => {
  it.each([
    ["2027-01-30", "Còn 7 ngày đến Tết"],
    ["2027-02-05", "Đêm nay giao thừa"],
    ["2027-02-06", "Mùng 1 Tết: an khang thịnh vượng"],
    ["2027-02-08", "Mùng 3 Tết: an khang thịnh vượng"],
    ["2027-02-12", "An khang thịnh vượng, vạn sự như ý"],
  ])("on %s says %s", async (day, note) => {
    const theme = FESTIVE_THEMES.find(({ id }) => id === "tet");
    expect((await theme!.load()).greeting(day).note).toBe(note);
  });
});
