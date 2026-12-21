import { Falling, type FallingLayer } from "@/festive/components/falling";

type Flakes = {
  width: number;
  height: number;
  count: number;
  /** Radius of the smallest and the largest flake. */
  sizes: [number, number];
  color: string;
};

/**
 * Flakes spread evenly but in no visible rows (the R2 sequence), at the same places
 * on every device. They keep off the edges, where the tile repeats.
 */
function flakes({ width, height, count, sizes, color }: Flakes): string {
  const [small, large] = sizes;
  const dots = Array.from({ length: count }, (_, i) => {
    const r = small + (large - small) * ((i * 0.618) % 1);
    const x = large + ((0.5 + i * 0.7549) % 1) * (width - 2 * large);
    const y = large + ((0.5 + i * 0.5698) % 1) * (height - 2 * large);
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}"/>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" fill="${color}">${dots}</svg>`;
}

const NEAR = { width: 290, height: 580 };
const FAR = { width: 210, height: 420 };

const layers = (near: string, far: string): FallingLayer[] => [
  {
    ...NEAR,
    tile: flakes({ ...NEAR, count: 11, sizes: [1.8, 3.4], color: near }),
    seconds: 22,
    drift: true,
  },
  {
    ...FAR,
    tile: flakes({ ...FAR, count: 9, sizes: [0.9, 1.7], color: far }),
    seconds: 28,
  },
];

const PAGE = layers("#c2d5e2", "#ccdce7");
const NIGHT = layers("#ffffff8c", "#ffffff66");

/** On the light page: pale blue, seen between the cards. */
export function PageSnow() {
  return <Falling layers={PAGE} />;
}

/** In front of the night scene, but faint: white text is on it. */
export function NightSnow() {
  return <Falling layers={NIGHT} />;
}
