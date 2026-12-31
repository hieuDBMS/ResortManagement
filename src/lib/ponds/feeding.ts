import type { CropBoard } from "@/lib/ponds/types";
import { MEASURES, toxicAmmonia, TOXIC_AMMONIA } from "@/lib/ponds/water";
import { daysFrom } from "@/lib/ponds/growth";

/**
 * How much feed a pond needs today (FR-N06): a share of the weight of its fish that gets
 * smaller as they grow, and less of it when the water is bad.
 */

/**
 * Share of the body weight per day with floating pellets, by size: Orachunwong et al. (2001)
 * for ponds and cages in southeast Asia, and Miao and Liang (2007) above 400 g, both in the
 * FAO's feeding guide for Nile tilapia.
 */
const TABLE: [grams: number, percent: number][] = [
  [1, 11],
  [2, 6.5],
  [10, 6.5],
  [15, 4.6],
  [30, 3.6],
  [60, 3],
  [100, 2.6],
  [175, 2.2],
  [300, 1.8],
  [400, 1.5],
  [700, 1.3],
];

/** Percent of the body weight, on the line between two sizes of the table. */
export function feedPercent(grams: number): number {
  const next = TABLE.findIndex(([size]) => size >= grams);
  if (next === 0) return TABLE[0][1];
  if (next < 0) return TABLE.at(-1)![1];
  const [[a, from], [b, to]] = [TABLE[next - 1], TABLE[next]];
  return from + ((to - from) * (grams - a)) / (b - a);
}

/** Which pellet and how many meals, by size. */
export function pelletOf(grams: number): {
  protein: string;
  millimetres: string;
  meals: number;
} {
  if (grams < 20) return { protein: "35–40%", millimetres: "1–2", meals: 4 };
  if (grams < 100) return { protein: "32%", millimetres: "2–3", meals: 3 };
  if (grams < 300) return { protein: "30%", millimetres: "4–5", meals: 2 };
  return { protein: "25–28%", millimetres: "6–8", meals: 2 };
}

/** A reading of the water says something about today for two days. */
const FRESH = 2;

export type FeedCut = { share: number; reason: string };

/**
 * Bad water: fish digest less, and what they leave makes it worse. Only the strongest
 * reason counts, they do not add up.
 */
export function feedCut(
  { latest, care }: Pick<CropBoard, "latest" | "care">,
  today: string,
): FeedCut | null {
  const cuts: FeedCut[] = [];
  const fresh = (name: keyof CropBoard["latest"]) => {
    const reading = latest[name];
    return reading && daysFrom(reading.day, today) <= FRESH
      ? reading.value
      : undefined;
  };
  const oxygen = fresh("oxygen");
  if (oxygen !== undefined && MEASURES.oxygen.level(oxygen) === "bad") {
    cuts.push({ share: 0, reason: "oxy quá thấp" });
  }
  const ph = fresh("ph");
  if (ph !== undefined && ph < 5.5) {
    cuts.push({ share: 0, reason: "pH quá thấp" });
  } else if (ph !== undefined && MEASURES.ph.level(ph) === "bad") {
    cuts.push({ share: 0.5, reason: ph < 7 ? "pH quá thấp" : "pH quá cao" });
  }
  const ammonia = fresh("ammonia");
  const nitrite = fresh("nitrite");
  if (
    ammonia !== undefined &&
    (MEASURES.ammonia.level(ammonia) === "bad" ||
      (ph !== undefined &&
        toxicAmmonia(ammonia, ph, fresh("temperature")) >= TOXIC_AMMONIA))
  ) {
    cuts.push({ share: 0.5, reason: "NH₃ cao" });
  }
  if (nitrite !== undefined && MEASURES.nitrite.level(nitrite) === "bad") {
    cuts.push({ share: 0.5, reason: "NO₂ cao" });
  }
  const temperature = fresh("temperature");
  if (temperature !== undefined && temperature < 20) {
    cuts.push({ share: 0, reason: "nước quá lạnh" });
  } else if (
    temperature !== undefined &&
    MEASURES.temperature.level(temperature) === "bad"
  ) {
    cuts.push({ share: 0.5, reason: "nước quá nóng" });
  }
  if (oxygen !== undefined && MEASURES.oxygen.level(oxygen) === "fair") {
    cuts.push({ share: 0.7, reason: "oxy hơi thấp" });
  }
  if (
    care.some(({ kind, day }) => kind === "rain" && daysFrom(day, today) <= 1)
  ) {
    cuts.push({ share: 0.7, reason: "mưa lớn" });
  }
  return cuts.reduce<FeedCut | null>(
    (least, cut) => (least === null || cut.share < least.share ? cut : least),
    null,
  );
}

/** Kilos as they are weighed out: 31,24 → 31, 7,83 → 8, 1,26 → 1,3. */
export const roundFeed = (kg: number): number =>
  kg >= 20
    ? Math.round(kg)
    : kg >= 5
      ? Math.round(kg * 2) / 2
      : Math.round(kg * 10) / 10;
