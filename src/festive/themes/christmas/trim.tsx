import { cn } from "@/lib/utils";

/** One stretch of the light string; it repeats along the header. */
const WIDTH = 144;
const BULBS = [
  { x: 12, y: 3.6, color: "#ef5350" },
  { x: 36, y: 5.6, color: "#ffc94d" },
  { x: 60, y: 6.6, color: "#4fc98a" },
  { x: 84, y: 6.6, color: "#ef5350" },
  { x: 108, y: 5.6, color: "#ffc94d" },
  { x: 132, y: 3.6, color: "#4fc98a" },
];

const image = (content: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="14">${content}</svg>`,
  )}")`;

const bulb = ({ x, y }: (typeof BULBS)[number], fill: string) =>
  `<path fill="${fill}" d="M${x} ${y}c3 1.6 2.8 6.4 0 7.2c-2.8-.8-3-5.6 0-7.2z"/>`;

const WIRE = image(
  `<path d="M0 1Q72 12 144 1" fill="none" stroke="#1d4a3c" stroke-width="1.2"/>` +
    BULBS.map(
      (b) =>
        bulb(b, b.color) +
        `<rect x="${b.x - 1.2}" y="${b.y - 1}" width="2.4" height="2" rx=".5" fill="#1d4a3c"/>`,
    ).join(""),
);

/** The shine of every second bulb, laid over the string. */
const shine = (rest: number) =>
  image(
    BULBS.filter((_, i) => i % 2 === rest)
      .map(
        (b) =>
          `<circle cx="${b.x}" cy="${b.y + 3.6}" r="6" fill="${b.color}" opacity=".28"/>` +
          bulb(b, "#fff6d6"),
      )
      .join(""),
  );
const SHINES = [shine(0), shine(1)];

export function LightString() {
  return (
    <>
      <span className="absolute inset-0" style={{ backgroundImage: WIRE }} />
      {SHINES.map((backgroundImage, i) => (
        <span
          key={i}
          className={cn(
            "festive-twinkle absolute inset-0",
            i === 1 && "festive-twinkle-late",
          )}
          style={{ backgroundImage }}
        />
      ))}
    </>
  );
}
