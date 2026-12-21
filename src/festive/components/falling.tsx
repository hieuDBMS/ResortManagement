import type { CSSProperties } from "react";

import { cn } from "@/lib/utils";

export type FallingLayer = {
  /** An SVG tile as text. It repeats, so keep shapes off its edges. */
  tile: string;
  width: number;
  height: number;
  /** For one tile's height: small and far things fall slower. */
  seconds: number;
  /** Carried sideways by the wind while falling. */
  drift?: boolean;
  className?: string;
};

/**
 * Snow, petals or confetti: a few repeating pictures that slide by exactly one tile,
 * so there is no seam and the phone's graphics chip does all the work.
 * Fills the nearest positioned parent, which must hide what overflows.
 */
export function Falling({ layers }: { layers: FallingLayer[] }) {
  return layers.map((layer) => (
    <div
      key={`${layer.width}x${layer.height}`}
      className={cn("festive-falling", layer.className)}
      style={
        {
          "--tile-w": `${layer.width}px`,
          "--tile-h": `${layer.height}px`,
          "--drift": layer.drift ? `${layer.width}px` : "0px",
          "--seconds": `${layer.seconds}s`,
          backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(layer.tile)}")`,
        } as CSSProperties
      }
    />
  ));
}
