/**
 * Pictures of the dishes (FR-Q02). The manager's browser makes three sizes before
 * uploading, so the server does no image work (NFR-12). The list loads 400 or 800 px;
 * only a dish the guest opens loads 800 or 1600 px. With 150 guests browsing at once
 * that keeps Storage's traffic within the free plan (FR-Q13). A new picture gets a new name, so
 * phones and the CDN can keep a picture for a year.
 */

export const MENU_IMAGE_BUCKET = "menu-images";
export const IMAGE_SIZES = [400, 800, 1600] as const;
export type ImageSize = (typeof IMAGE_SIZES)[number];

/** Width : height of every picture, so the page keeps its place while they load. */
export const IMAGE_RATIO = 4 / 3;

/** "<item id>/<time>": the name of a new picture of a dish. */
export const newImagePath = (itemId: string, now = Date.now()) =>
  `${itemId}/${now}`;

export const imageFile = (path: string, size: ImageSize) => `${path}-${size}`;

export function menuImageUrl(path: string, size: ImageSize): string {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  return `${base}/storage/v1/object/public/${MENU_IMAGE_BUCKET}/${imageFile(path, size)}`;
}

/** For `<img srcSet>`: the list's small sizes, or the large view's. */
export const menuImageSrcSet = (path: string, large = false) =>
  (large ? ([800, 1600] as const) : ([400, 800] as const))
    .map((size) => `${menuImageUrl(path, size)} ${size}w`)
    .join(", ");

/**
 * The part of a photo to keep: the largest 4:3 box in its middle. A wide or tall photo
 * is cut, never stretched.
 */
export function cropBox(width: number, height: number) {
  if (width / height > IMAGE_RATIO) {
    const w = Math.round(height * IMAGE_RATIO);
    return { x: Math.round((width - w) / 2), y: 0, w, h: height };
  }
  const h = Math.round(width / IMAGE_RATIO);
  return { x: 0, y: Math.round((height - h) / 2), w: width, h };
}
