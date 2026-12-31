import { addDays } from "@/lib/finance/range";
import { pointsOf } from "@/lib/ponds/crop";
import {
  daysFrom,
  growthRate,
  sizeOn,
  USUAL_RATE,
  type Point,
} from "@/lib/ponds/growth";
import type { CropBoard, Measure, Reading } from "@/lib/ponds/types";
import { MEASURES, MEASURE_ORDER } from "@/lib/ponds/water";

/** The lines of the charts of a pond: one place for each day, null where nothing was read. */
export type DayLines = {
  from: string;
  days: number;
  lines: {
    name: string;
    points: (number | null)[];
    dashed?: boolean;
    dots?: boolean;
  }[];
};

/** Longer ago than this a reading says nothing about the pond of today. */
const READING_DAYS = 90;
/** No crop is longer. */
const CROP_DAYS = 500;

/** They change within a day: the morning and the afternoon are two lines (FR-N05). */
const BY_TIME: Measure[] = ["ph", "oxygen", "temperature"];

const isAfternoon = ({ at }: Reading) => at !== null && at >= "12";

/** Null while there are less than two days to draw a line between. */
export function readingLines(
  water: Reading[],
  measure: Measure,
  until: string,
): DayLines | null {
  const start = addDays(until, 1 - READING_DAYS);
  const readings = water.filter(
    (row) => row[measure] !== null && row.day >= start && row.day <= until,
  );
  if (new Set(readings.map(({ day }) => day)).size < 2) return null;
  const from = readings[0].day;
  const days = daysFrom(from, until) + 1;
  const line = (rows: Reading[]) => {
    const points: (number | null)[] = Array(days).fill(null);
    // The last one of a day stays.
    for (const row of rows) points[daysFrom(from, row.day)] = row[measure];
    return points;
  };
  const later = BY_TIME.includes(measure) ? readings.filter(isAfternoon) : [];
  const earlier = readings.filter((row) => !later.includes(row));
  return {
    from,
    days,
    lines:
      later.length > 0 && earlier.length > 0
        ? [
            { name: "Sáng", points: line(earlier) },
            { name: "Chiều", points: line(later), dashed: true },
          ]
        : [{ name: MEASURES[measure].short, points: line(readings) }],
  };
}

/** The last reading of each measure, for a crop that has ended. */
export function latestOf(water: Reading[]): CropBoard["latest"] {
  const latest: CropBoard["latest"] = {};
  for (const row of water) {
    for (const measure of MEASURE_ORDER) {
      const value = row[measure];
      if (value !== null) latest[measure] = { value, day: row.day, at: row.at };
    }
  }
  return latest;
}

/** From the young fish to the size at which they are sold (FR-N07). */
export function growthLines(board: CropBoard, until: string): DayLines | null {
  const points: Point[] = pointsOf(board);
  if (points.length === 0) return null;
  const from = points[0].day;
  const days = Math.min(CROP_DAYS, daysFrom(from, until) + 1);
  if (days < 2) return null;
  const rate = growthRate(points) ?? USUAL_RATE;
  const weighed: (number | null)[] = Array(days).fill(null);
  for (const { day, grams } of points) {
    const at = daysFrom(from, day);
    if (at < days) weighed[at] = grams;
  }
  return {
    from,
    days,
    lines: [
      { name: "Đã cân", points: weighed, dots: true },
      {
        name: "Ước tính",
        points: Array.from({ length: days }, (_, day) =>
          sizeOn(points, rate, addDays(from, day)),
        ),
        dashed: true,
      },
    ],
  };
}
