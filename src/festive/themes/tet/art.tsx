import { Falling, type FallingLayer } from "@/festive/components/falling";
import { cn } from "@/lib/utils";

/**
 * Tết in Tây Ninh: the first sun of the year rises behind núi Bà Đen, a branch of mai
 * vàng (the southern Tết flower) and two red lanterns in front. What matters is on the
 * right. Horizon at y = 138 of 200, as in tet.css.
 */

const PICTURE = "absolute right-0 bottom-0 h-full w-auto max-w-none";

/** A mai flower: five round petals and a dark heart. */
function Blossom({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {[0, 72, 144, 216, 288].map((turn) => (
        <ellipse
          key={turn}
          cx="0"
          cy={-r * 0.55}
          rx={r * 0.42}
          ry={r * 0.6}
          fill="#ffd23f"
          transform={`rotate(${turn})`}
        />
      ))}
      <circle r={r * 0.22} fill="#c4561b" />
    </g>
  );
}

const BLOSSOMS: [number, number, number][] = [
  [700, 40, 7],
  [724, 58, 6],
  [748, 36, 7.5],
  [770, 62, 6],
  [662, 60, 6],
  [640, 82, 5.5],
  [786, 92, 6.5],
  [690, 96, 5],
  [610, 104, 5],
];

function Lantern({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <line x1="0" y1={-y} x2="0" y2="-12" stroke="#6b3b12" strokeWidth="1" />
      <rect x="-5" y="-13" width="10" height="3" rx="1" fill="#e2a72e" />
      <ellipse rx="12" ry="11" fill="#d4362a" />
      <path
        d="M-6 -9.5Q-9 0 -6 9.5M0 -11V11M6 -9.5Q9 0 6 9.5"
        stroke="#a52418"
        fill="none"
      />
      <rect x="-5" y="10" width="10" height="3" rx="1" fill="#e2a72e" />
      <path d="M-2 13v9M0 13v11M2 13v9" stroke="#e2a72e" strokeWidth="1" />
    </g>
  );
}

export function Scene() {
  return (
    <>
      <svg viewBox="0 0 800 200" className={PICTURE}>
        <circle cx="560" cy="118" r="34" fill="#ffd27a" opacity="0.25" />
        <circle cx="560" cy="118" r="20" fill="#ffe3a0" />
        <path
          d="M330 138C390 128 420 112 462 108C500 104 520 118 560 138Z"
          fill="#7b3a2a"
        />
        <path
          d="M400 138C470 130 520 116 566 90C604 68 634 50 664 40C674 36 684 37 692 43C722 62 752 88 800 104V138Z"
          fill="#5e2b22"
        />
        <path
          d="M380 200C420 162 520 150 620 152C700 152 750 158 800 150V200Z"
          fill="#3a2c14"
        />
        {/* The branch of mai, from the right edge. */}
        <path
          d="M800 70C770 66 742 56 716 44M760 62C748 76 720 88 690 96M742 54C724 64 690 64 662 60M716 88C690 100 650 104 610 104"
          stroke="#4b2a16"
          strokeWidth="2.6"
          strokeLinecap="round"
          fill="none"
        />
      </svg>
      <svg viewBox="0 0 800 200" className={cn(PICTURE, "festive-twinkle")}>
        {BLOSSOMS.filter((_, i) => i % 2 === 0).map(([x, y, r]) => (
          <Blossom key={x} x={x} y={y} r={r} />
        ))}
      </svg>
      <svg
        viewBox="0 0 800 200"
        className={cn(PICTURE, "festive-twinkle festive-twinkle-late")}
      >
        {BLOSSOMS.filter((_, i) => i % 2 === 1).map(([x, y, r]) => (
          <Blossom key={x} x={x} y={y} r={r} />
        ))}
      </svg>
      <svg viewBox="0 0 800 200" className={PICTURE}>
        <Lantern x={600} y={34} />
        <Lantern x={640} y={22} />
      </svg>
    </>
  );
}

/** Mai petals falling: one flower or a single petal, spread with the R2 sequence. */
function petals(width: number, height: number, count: number) {
  const shapes = Array.from({ length: count }, (_, i) => {
    const x = 8 + ((0.5 + i * 0.7549) % 1) * (width - 16);
    const y = 8 + ((0.5 + i * 0.5698) % 1) * (height - 16);
    const turn = Math.round(((i * 0.618) % 1) * 360);
    return i % 3 === 0
      ? `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn})">${[
          0, 72, 144, 216, 288,
        ]
          .map(
            (a) =>
              `<ellipse cy="-2.6" rx="2" ry="2.8" fill="#f5c518" transform="rotate(${a})"/>`,
          )
          .join("")}<circle r="1" fill="#c4561b"/></g>`
      : `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="2.2" ry="3.2" fill="#f7cf3d" transform="rotate(${turn} ${x.toFixed(1)} ${y.toFixed(1)})"/>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${shapes}</svg>`;
}

const PETALS: FallingLayer[] = [
  {
    width: 300,
    height: 600,
    tile: petals(300, 600, 9),
    seconds: 26,
    drift: true,
  },
  {
    width: 220,
    height: 440,
    tile: petals(220, 440, 6),
    seconds: 32,
    className: "opacity-60",
  },
];

export function PagePetals() {
  return <Falling layers={PETALS} />;
}

/** Under the header: small red lanterns with gold tassels. */
const LANTERNS = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="14"><path d="M0 1Q60 5 120 1" fill="none" stroke="#a06a1e" stroke-width="1"/>${[
    20, 60, 100,
  ]
    .map(
      (x) =>
        `<ellipse cx="${x}" cy="7" rx="4.2" ry="3.8" fill="#d4362a"/><rect x="${x - 2}" y="2.4" width="4" height="1.4" fill="#e2a72e"/><path d="M${x} 10.8v3" stroke="#e2a72e"/>`,
    )
    .join("")}</svg>`,
)}")`;

export function LanternString() {
  return (
    <span className="absolute inset-0" style={{ backgroundImage: LANTERNS }} />
  );
}

export function BrandBlossom() {
  return (
    <svg viewBox="-10 -10 20 20" className="absolute -top-2 -right-2 size-4.5">
      <Blossom x={0} y={0} r={8} />
    </svg>
  );
}
