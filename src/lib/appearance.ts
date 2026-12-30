/**
 * How the console looks in this browser (FR-M09): light or dark, and whether the
 * menu of a wide screen is folded to its icons. Kept in localStorage, never on the
 * server.
 */

export const APPEARANCE_KEY = "appearance";
export const SIDEBAR_KEY = "sidebar";

export type Appearance = "light" | "dark" | "system";

/** Light until somebody picks something else: the resort's own ivory (FR-M08). */
export const readAppearance = (stored: string | null): Appearance =>
  stored === "dark" || stored === "system" ? stored : "light";

export const isDark = (appearance: Appearance, systemIsDark: boolean) =>
  appearance === "dark" || (appearance === "system" && systemIsDark);

/** The guests' menu is a printed menu on a phone: always light (FR-Q15). */
const GUEST_PATH = "/m/";

/** The phone's browser bar in the dark; in the light the layout's `viewport` names it. */
const DARK_BAR = "#09110e";
const BAR_ID = "dark-bar";

/**
 * Glass is drawn again for every line that scrolls past it (FR-M10). A phone with 2 GB of
 * memory or less stutters then, so it gets solid bars. Browsers that do not tell are not
 * asked twice: Safari does not, and its phones can.
 */
const WEAK_GB = 2;

/** Puts a choice on the page. appearanceScript does the same before the first paint. */
export function applyAppearance(appearance: Appearance, systemIsDark: boolean) {
  const dark =
    isDark(appearance, systemIsDark) &&
    !window.location.pathname.startsWith(GUEST_PATH);
  document.documentElement.classList.toggle("dark", dark);
  const bar = document.getElementById(BAR_ID);
  if (!dark) bar?.remove();
  else if (!bar) {
    const meta = document.createElement("meta");
    meta.id = BAR_ID;
    meta.name = "theme-color";
    meta.content = DARK_BAR;
    // Browsers take the first one.
    document.head.prepend(meta);
  }
}

/**
 * For <head>: colours and the width of the menu never change under the reader
 * (NFR-13). appearance.test.ts holds it against applyAppearance(). It ends with a
 * semicolon, because another script follows it.
 */
export const appearanceScript = `(function(){try{
var d=document.documentElement,g=function(k){try{return localStorage.getItem(k)}catch(e){return null}};
if(g("${SIDEBAR_KEY}")==="rail")d.setAttribute("data-sidebar","rail");
if(navigator.deviceMemory<=${WEAK_GB})d.setAttribute("data-solid","");
var a=g("${APPEARANCE_KEY}");
if(location.pathname.indexOf("${GUEST_PATH}")===0)return;
if(a==="dark"||(a==="system"&&matchMedia("(prefers-color-scheme: dark)").matches)){
d.classList.add("dark");
var m=document.createElement("meta");m.id="${BAR_ID}";m.name="theme-color";m.content="${DARK_BAR}";
document.head.prepend(m)}
}catch(e){}})();`;
