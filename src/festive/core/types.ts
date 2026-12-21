import type { ComponentType } from "react";

/**
 * When a theme shows by itself, both days included, in Vietnam's time zone.
 * "12-01" holds every year; "2027-02-01" only that year, for lunar holidays.
 */
export type Season = { from: string; to: string };

/** What is known about a theme before its art is loaded. Keep it small: every page has it. */
export type FestiveTheme = {
  /** Also the value of `data-festive` on <html>, which the theme's CSS uses. */
  id: string;
  /** Vietnamese name in the menu. */
  name: string;
  seasons: Season[];
  /** Loaded only while the theme is on. */
  load: () => Promise<FestiveArt>;
};

/** A recording that may be used in the app: in the public domain or licensed. */
export type FestiveSong = {
  title: string;
  /** Under public/, e.g. "/festive/christmas/jingle-bells.mp3". */
  src: string;
};

/**
 * A song under copyright, played by YouTube from its owner's own video. Never copy
 * such a song into the app.
 */
export type FestiveVideo = { title: string; youtubeId: string };

/** What a theme draws and plays. Every part may be left out. */
export type FestiveArt = {
  /** Hangs from the bottom edge of the console's header. */
  Trim?: ComponentType;
  /** Sits on the corner of the logo. */
  Brand?: ComponentType;
  /** The picture on the overview and behind the sign-in form; fills its box. */
  Scene?: ComponentType;
  /** Moves behind the cards of every screen. */
  Page?: ComponentType;
  /** `today` is "YYYY-MM-DD". */
  greeting: (today: string) => { title: string; note: string };
  songs?: FestiveSong[];
  videos?: FestiveVideo[];
};

/** What the user picked: follow the calendar, no decoration, or a theme's id. */
export type FestiveChoice = "auto" | "off" | (string & {});
