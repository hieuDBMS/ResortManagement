import { cn } from "@/lib/utils";

/**
 * The resort's landscape: núi Bà Đen in the morning sun, fields and a row of
 * sugar palms (thốt nốt). Tây Ninh is inland: no sea (see CLAUDE.md). Only
 * theme colours, so it follows light and dark. Decoration only: hidden from
 * screen readers and on paper. The land goes on past both edges of the picture, for a
 * place that is wider than the picture is drawn (`overflow-visible`).
 */
export function BrandScene({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 1440 400"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden
      className={cn("pointer-events-none print:hidden", className)}
    >
      {/* Near the middle: a phone shows only the middle of the picture. */}
      <circle cx="760" cy="165" r="52" className="fill-brand-sun/15" />
      <circle cx="760" cy="165" r="34" className="fill-brand-sun/90" />
      {/* Núi Bà Đen between núi Heo and núi Phụng. */}
      <path
        className="fill-brand-mist"
        transform="translate(-110 0)"
        d="M-2600 336L0 318C170 312 360 300 520 286 600 279 660 270 712 256 748 246 770 236 800 224 850 196 890 160 934 136 962 120 992 117 1022 130 1070 152 1108 190 1150 220 1176 238 1204 246 1240 252 1310 266 1380 278 1550 290L3200 330V400H-2600Z"
      />
      <path
        className="fill-brand-hill/60"
        d="M-2600 348H0C210 322 380 330 590 324 790 318 980 338 1190 330 1300 326 1390 320 1440 322L3200 340V400H-2600Z"
      />
      {PALMS.map((palm) => (
        <Palm key={palm.x} {...palm} />
      ))}
      <path
        className="fill-brand-deep"
        d="M-2600 376H0C260 364 560 370 860 366 1100 362 1290 370 1440 364L3200 372V400H-2600Z"
      />
    </svg>
  );
}

/**
 * Behind a whole page (sign-in, home) or a header: sky, sun and the landscape at the foot.
 * On a wide screen the picture keeps its size in the middle (`sceneClassName`) and only the
 * land goes on; drawn as wide as the screen, the mountain and the palms lost their tops.
 */
export function BrandBackdrop({ sceneClassName }: { sceneClassName?: string }) {
  return (
    <div
      aria-hidden
      data-brand-scene="backdrop"
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden print:hidden"
    >
      <div className="absolute inset-0 bg-[radial-gradient(60rem_30rem_at_80%_-10%,color-mix(in_oklch,var(--brand-sun)_22%,transparent),transparent_70%),radial-gradient(50rem_30rem_at_0%_110%,color-mix(in_oklch,var(--brand-hill)_25%,transparent),transparent_70%)]" />
      <BrandScene
        className={cn(
          "absolute inset-x-0 bottom-0 mx-auto h-[min(38%,18rem)] w-full max-w-[90rem] overflow-visible",
          sceneClassName,
        )}
      />
    </div>
  );
}

type PalmProps = { x: number; height: number; lean: number; size: number };

const GROUND = 372;

const PALMS: PalmProps[] = [
  { x: 96, height: 150, lean: -6, size: 34 },
  { x: 168, height: 112, lean: 5, size: 28 },
  { x: 262, height: 190, lean: -4, size: 38 },
  { x: 488, height: 128, lean: 4, size: 30 },
  { x: 556, height: 92, lean: -3, size: 24 },
  { x: 1236, height: 170, lean: 6, size: 36 },
  { x: 1318, height: 124, lean: -5, size: 30 },
  { x: 1392, height: 150, lean: 3, size: 32 },
];

/** Fan leaves all round, the lower ones hanging (in degrees, 0 = right). */
const LEAVES = [-175, -150, -125, -100, -78, -55, -30, -5, 25, 155];

function Palm({ x, height, lean, size }: PalmProps) {
  const top = { x: x + lean, y: GROUND - height };
  const trunk = `M${x - 3} ${GROUND}Q${x + lean * 0.3} ${GROUND - height * 0.5} ${top.x - 1.5} ${top.y}h3Q${x + lean * 0.3 + 3} ${GROUND - height * 0.5} ${x + 3} ${GROUND}Z`;
  const leaves = LEAVES.map((degrees) => {
    const length = degrees > 0 ? size * 0.8 : size;
    const angle = (degrees * Math.PI) / 180;
    const side = angle + Math.PI / 2;
    const tip = {
      x: top.x + Math.cos(angle) * length,
      y: top.y + Math.sin(angle) * length,
    };
    const mid = {
      x: top.x + Math.cos(angle) * length * 0.55,
      y: top.y + Math.sin(angle) * length * 0.55,
    };
    const width = size * 0.28;
    const a = `${r(mid.x + Math.cos(side) * width)} ${r(mid.y + Math.sin(side) * width)}`;
    const b = `${r(mid.x - Math.cos(side) * width)} ${r(mid.y - Math.sin(side) * width)}`;
    return `M${r(top.x)} ${r(top.y)}Q${a} ${r(tip.x)} ${r(tip.y)}Q${b} ${r(top.x)} ${r(top.y)}Z`;
  }).join("");
  return (
    <g className="fill-brand-deep">
      <path d={trunk} />
      <path d={leaves} />
      <ellipse
        cx={top.x}
        cy={top.y + size * 0.22}
        rx={size * 0.2}
        ry={size * 0.3}
      />
    </g>
  );
}

function r(value: number) {
  return Math.round(value * 10) / 10;
}
