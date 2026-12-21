"use client";

import { Package } from "lucide-react";
import { useState } from "react";

import { cn } from "@/lib/utils";

/**
 * The picture of a product, straight from the shop. The box always has its size,
 * so nothing moves when the picture arrives or does not (NFR-13).
 */
export function ProductImage({
  src,
  className,
}: {
  src: string | null;
  className?: string;
}) {
  const [broken, setBroken] = useState<string | null>(null);
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg border bg-muted text-muted-foreground",
        className,
      )}
    >
      {src && broken !== src ? (
        // Any shop on the web, so next/image cannot list the hosts. The shop
        // does not need to know which screen shows its picture.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="size-full min-h-0 bg-white object-contain"
          onError={() => setBroken(src)}
        />
      ) : (
        <Package className="size-5" />
      )}
    </span>
  );
}
