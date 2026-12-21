import type { FestiveArt, FestiveSong } from "@/festive/core/types";
import { SantaHat } from "@/festive/themes/christmas/santa-hat";
import { Scene } from "@/festive/themes/christmas/scene";
import { PageSnow } from "@/festive/themes/christmas/snow";
import { LightString } from "@/festive/themes/christmas/trim";

/**
 * "The Spirit of the Season" (2020) by Starlifter and Roots in Blue, United States Air
 * Force Band of Mid-America. The Air Force gives out composition, recording and
 * performance as public domain:
 * https://www.music.af.mil/Multimedia/Music/Public-Domain-Music/
 * The files come from Wikimedia Commons, unchanged.
 */
const SONGS: FestiveSong[] = [
  { title: "Jingle Bells", src: "/festive/christmas/jingle-bells.mp3" },
  {
    title: "We Wish You a Merry Christmas",
    src: "/festive/christmas/we-wish-you.mp3",
  },
  { title: "Joy to the World", src: "/festive/christmas/joy-to-the-world.mp3" },
  { title: "Silent Night", src: "/festive/christmas/silent-night.mp3" },
];

const DAY_MS = 24 * 60 * 60 * 1000;

function greeting(today: string) {
  const title = "Giáng sinh an lành";
  const eve = Date.parse(`${today.slice(0, 4)}-12-24`);
  const left = Math.round((eve - Date.parse(today)) / DAY_MS);
  if (left === 0) return { title, note: "Đêm nay là đêm Giáng sinh" };
  if (left === -1) return { title, note: "Hôm nay là Giáng sinh" };
  return left > 0 && left <= 30
    ? { title, note: `Còn ${left} ngày đến đêm Giáng sinh` }
    : { title, note: "Chúc cả nhà vui khỏe và ấm áp" };
}

export const christmas: FestiveArt = {
  Trim: LightString,
  Brand: SantaHat,
  Scene,
  Page: PageSnow,
  greeting,
  songs: SONGS,
  // Wham!, 1984: the official video.
  videos: [{ title: "Last Christmas", youtubeId: "E8gmARGvPlI" }],
};
