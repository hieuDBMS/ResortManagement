import { Falling, type FallingLayer } from "@/festive/components/falling";
import { cn } from "@/lib/utils";

/**
 * New Year's Eve over núi Bà Đen: fireworks above the mountain, the town's lights at
 * its foot. What matters is on the right, the part a phone shows. Horizon at y = 138
 * of 200, as in new-year.css.
 */

const PICTURE = "absolute right-0 bottom-0 h-full w-auto max-w-none";

/** One firework: rays from its middle, each ending in a spark. */
function burst(x: number, y: number, r: number, color: string, rays = 14) {
  return Array.from({ length: rays }, (_, i) => {
    const angle = (i / rays) * Math.PI * 2;
    const x1 = x + Math.cos(angle) * r * 0.35;
    const y1 = y + Math.sin(angle) * r * 0.35;
    const x2 = x + Math.cos(angle) * r;
    const y2 = y + Math.sin(angle) * r;
    return (
      <g key={i}>
        <line
          x1={x1.toFixed(1)}
          y1={y1.toFixed(1)}
          x2={x2.toFixed(1)}
          y2={y2.toFixed(1)}
          stroke={color}
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity="0.85"
        />
        <circle cx={x2.toFixed(1)} cy={y2.toFixed(1)} r="1.6" fill={color} />
      </g>
    );
  });
}

const BURSTS: [number, number, number, string][] = [
  [540, 44, 26, "#ffd166"],
  [720, 30, 22, "#9ad1ff"],
  [636, 70, 16, "#ffe9a8"],
  [470, 78, 14, "#c9b6ff"],
  [770, 84, 14, "#ffd166"],
];

const STARS = [
  [40, 30],
  [120, 58],
  [200, 20],
  [280, 46],
  [360, 16],
  [420, 52],
  [600, 14],
  [690, 96],
];

function Mountain() {
  return (
    <>
      <path
        d="M330 138C390 128 420 112 462 108C500 104 520 118 560 138Z"
        fill="#232c5c"
      />
      <path
        d="M400 138C470 130 520 116 566 90C604 68 634 50 664 40C674 36 684 37 692 43C722 62 752 88 800 104V138Z"
        fill="#1a2250"
      />
      <path
        d="M676 37.500C684 37 688 40 692 43C722 62 752 88 800 104V138H724C716 108 690 88 696 66C698 56 684 48 676 37.500Z"
        fill="#121a40"
      />
    </>
  );
}

/** The town's windows along the foot of the hills. */
const TOWN = Array.from({ length: 28 }, (_, i) => [
  420 + i * 13 + ((i * 7) % 5),
  146 + ((i * 3) % 6),
]);

export function Scene() {
  return (
    <>
      <svg viewBox="0 0 800 200" className={PICTURE}>
        <g fill="#fff">
          {STARS.map(([x, y]) => (
            <circle key={x} cx={x} cy={y} r="1" opacity="0.7" />
          ))}
        </g>
        <Mountain />
        <path
          d="M380 200C420 160 520 150 620 152C700 152 750 158 800 150V200Z"
          fill="#0c1430"
        />
        <g fill="#ffd98a">
          {TOWN.map(([x, y]) => (
            <rect key={x} x={x} y={y} width="2.4" height="2.4" rx=".6" />
          ))}
        </g>
      </svg>
      <svg viewBox="0 0 800 200" className={cn(PICTURE, "festive-twinkle")}>
        {BURSTS.filter((_, i) => i % 2 === 0).map(([x, y, r, color]) => (
          <g key={x}>{burst(x, y, r, color)}</g>
        ))}
      </svg>
      <svg
        viewBox="0 0 800 200"
        className={cn(PICTURE, "festive-twinkle festive-twinkle-late")}
      >
        {BURSTS.filter((_, i) => i % 2 === 1).map(([x, y, r, color]) => (
          <g key={x}>{burst(x, y, r, color, 12)}</g>
        ))}
      </svg>
    </>
  );
}

/** Confetti: small gold, silver and blue pieces, tilted, spread with the R2 sequence. */
function confetti(width: number, height: number, count: number) {
  const colors = ["#e7b84a", "#b8c4d6", "#7f9cf5", "#f2d27a"];
  const pieces = Array.from({ length: count }, (_, i) => {
    const x = 6 + ((0.5 + i * 0.7549) % 1) * (width - 12);
    const y = 6 + ((0.5 + i * 0.5698) % 1) * (height - 12);
    const turn = Math.round(((i * 0.618) % 1) * 180);
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="5" height="2.4" rx=".6" fill="${colors[i % colors.length]}" transform="rotate(${turn} ${x.toFixed(1)} ${y.toFixed(1)})"/>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${pieces}</svg>`;
}

const CONFETTI: FallingLayer[] = [
  {
    width: 300,
    height: 600,
    tile: confetti(300, 600, 10),
    seconds: 24,
    drift: true,
  },
  {
    width: 220,
    height: 440,
    tile: confetti(220, 440, 7),
    seconds: 30,
    className: "opacity-60",
  },
];

/** Behind the cards: a little confetti, never over the figures. */
export function PageConfetti() {
  return <Falling layers={CONFETTI} />;
}

/** Under the header: a string of gold and silver flags. */
const FLAGS = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="14"><path d="M0 1Q48 6 96 1" fill="none" stroke="#c9a54a" stroke-width="1"/>${[
    [8, "#e7b84a"],
    [32, "#c7d0de"],
    [56, "#e7b84a"],
    [80, "#c7d0de"],
  ]
    .map(([x, color]) => `<path d="M${x} 2.6l7 .3-3.5 9z" fill="${color}"/>`)
    .join("")}</svg>`,
)}")`;

export function Bunting() {
  return (
    <span className="absolute inset-0" style={{ backgroundImage: FLAGS }} />
  );
}

/** A small gold star on the corner of the logo. */
export function BrandStar() {
  return (
    <svg
      viewBox="0 0 20 20"
      className="festive-twinkle absolute -top-2 -right-2 size-4.5"
    >
      <path
        d="M10 1l2.4 5.6L18 7.300l-4.4 4 1.300 6.100L10 14.300 5.100 17.400 6.400 11.300 2 7.300l5.600-.7z"
        fill="#f2c14e"
        stroke="#fff6d6"
        strokeWidth=".8"
      />
    </svg>
  );
}
