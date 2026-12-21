import type { FestiveChoice, FestiveTheme, Season } from "@/festive/core/types";

export const CHOICE_KEY = "festive";

type Dated = Pick<FestiveTheme, "id" | "seasons">;

const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Today in Vietnam as "YYYY-MM-DD". */
export function vietnamDay(now: number): string {
  return new Date(now + VIETNAM_OFFSET_MS).toISOString().slice(0, 10);
}

function inSeason({ from, to }: Season, today: string): boolean {
  // The same length as the season's own dates: with or without the year.
  const day = today.slice(-from.length);
  return from <= to ? from <= day && day <= to : day >= from || day <= to;
}

/** The theme to show, or null. The first one in the list whose season it is wins. */
export function activeThemeId(
  themes: Dated[],
  choice: FestiveChoice,
  today: string,
): string | null {
  if (choice === "off") return null;
  const picked = themes.find((theme) => theme.id === choice);
  const inTime = themes.find((theme) =>
    theme.seasons.some((season) => inSeason(season, today)),
  );
  return (picked ?? inTime)?.id ?? null;
}

/**
 * The same decision as a script for <head>, which sets `data-festive` before the
 * first paint, so colours and the room for the pictures never change under
 * the reader (NFR-13). season.test.ts holds it against activeThemeId().
 */
export function festiveScript(themes: Dated[]): string {
  const list = JSON.stringify(
    themes.map(({ id, seasons }) => ({ id, seasons })),
  ).replaceAll("<", "\\u003c");
  return `(function(){try{
var l=${list},c=null;
try{c=localStorage.getItem("${CHOICE_KEY}")}catch(e){}
if(c==="off")return;
var d=new Date(Date.now()+${VIETNAM_OFFSET_MS}).toISOString().slice(0,10);
var t=l.find(function(x){return x.id===c})||l.find(function(x){return x.seasons.some(function(s){
var y=d.slice(-s.from.length);return s.from<=s.to?s.from<=y&&y<=s.to:y>=s.from||y<=s.to})});
if(t)document.documentElement.setAttribute("data-festive",t.id)
}catch(e){}})()`;
}
