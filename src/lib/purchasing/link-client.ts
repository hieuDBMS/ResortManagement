import type { ProductInfo } from "@/lib/purchasing/product-page";

export const LINKS_PER_CALL = 5;
/** A little longer than the server takes at most. */
const WAIT_MS = 20_000;

/**
 * What the product pages say, in the order of `urls`; null when the server could
 * not be asked. Nothing is saved, so asking again is safe.
 */
export async function fetchLinks(
  urls: string[],
): Promise<ProductInfo[] | null> {
  try {
    const response = await fetch("/purchasing/links", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ urls }),
      signal: AbortSignal.timeout(WAIT_MS),
    });
    // The proxy sends a signed-out user to the sign-in page.
    if (!response.ok || response.redirected) return null;
    const { links } = (await response.json()) as { links: ProductInfo[] };
    return links;
  } catch {
    return null;
  }
}
