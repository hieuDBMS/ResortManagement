import { MAX_PRICE } from "@/lib/purchasing/forms";
import { searchText } from "@/lib/inventory/stock";

/**
 * What a product page says about itself (FR-P02): the JSON-LD that shops write
 * for search engines, else the tags for link previews, else the address. Some
 * shops (Shopee, TikTok) give a server nothing but an empty page: then only the
 * name in the address is left, and the price stays empty.
 */

export type ProductInfo = {
  name: string | null;
  /** Whole VND. */
  unit_price: number | null;
  image_url: string | null;
};

const ACCENTS: Record<string, string> = {
  grave: "\u0300",
  acute: "\u0301",
  circ: "\u0302",
  tilde: "\u0303",
};
const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
};

export function decodeEntities(text: string): string {
  return text
    .replace(/&#(x[\da-f]+|\d+);/gi, (_, code: string) => {
      const point = /^x/i.test(code)
        ? parseInt(code.slice(1), 16)
        : Number(code);
      return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : "";
    })
    .replace(
      /&([a-z])(grave|acute|circ|tilde);/gi,
      (_, letter: string, accent: string) =>
        (letter + ACCENTS[accent.toLowerCase()]).normalize("NFC"),
    )
    .replace(
      /&([a-z]+);/gi,
      (whole, name: string) => ENTITIES[name.toLowerCase()] ?? whole,
    );
}

const clean = (value: unknown): string | null =>
  typeof value === "string"
    ? decodeEntities(value).normalize("NFC").replace(/\s+/g, " ").trim() || null
    : null;

/** 85000, "85000.00", "85.000" → 85000; null for anything unlikely. */
function readPrice(value: unknown, currency: unknown): number | null {
  if (
    typeof currency === "string" &&
    currency &&
    !/^(vnd|vnđ|đ|₫)$/i.test(currency.trim())
  ) {
    return null;
  }
  let price: number;
  if (typeof value === "number") price = value;
  else if (typeof value === "string") {
    const text = value.replace(/[^\d.,]/g, "");
    if (!text) return null;
    price = /^\d{1,3}([.,]\d{3})+$/.test(text)
      ? Number(text.replace(/[.,]/g, ""))
      : Number(text.replace(",", "."));
  } else return null;
  // Below that it is a placeholder ("0") or thousands.
  return Number.isFinite(price) && price >= 100 && price <= MAX_PRICE
    ? Math.round(price)
    : null;
}

function readImage(value: unknown, base: string): string | null {
  const first = Array.isArray(value) ? value[0] : value;
  const text = clean(
    typeof first === "object" && first !== null
      ? ((first as Json).url ?? (first as Json).contentUrl)
      : first,
  );
  if (!text) return null;
  try {
    const url = new URL(text, base);
    // The console is served over https and shows no http pictures.
    if (url.protocol === "http:") url.protocol = "https:";
    return url.protocol === "https:" && url.href.length <= 2000
      ? url.href
      : null;
  } catch {
    return null;
  }
}

type Json = Record<string, unknown>;

/** Every object in a JSON-LD block, the outermost first. */
function* objects(value: unknown, depth = 0): Generator<Json> {
  if (depth > 6 || typeof value !== "object" || value === null) return;
  if (!Array.isArray(value)) yield value as Json;
  for (const child of Object.values(value)) yield* objects(child, depth + 1);
}

const isType = (object: Json, pattern: RegExp) =>
  [object["@type"]].flat().some((type) => pattern.test(String(type)));

function offerPrice(offers: unknown): number | null {
  for (const offer of objects(offers)) {
    const price =
      readPrice(offer.price, offer.priceCurrency) ??
      readPrice(offer.lowPrice, offer.priceCurrency);
    if (price !== null) return price;
  }
  return null;
}

function fromJsonLd(html: string, url: string): ProductInfo | null {
  const blocks = html.matchAll(
    /<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi,
  );
  for (const [, block] of blocks) {
    let data: unknown;
    try {
      // Line breaks inside strings are common and not valid JSON.
      data = JSON.parse(block.replace(/[\u0000-\u001f]+/g, " "));
    } catch {
      continue;
    }
    for (const object of objects(data)) {
      if (!isType(object, /(^|\/)Product(Group)?$/)) continue;
      const name = clean(object.name);
      if (!name) continue;
      return {
        name,
        unit_price: offerPrice(object.offers) ?? offerPrice(object.hasVariant),
        image_url: readImage(object.image, url),
      };
    }
  }
  return null;
}

/** The meta tags by name, the first of each. */
function metaTags(html: string): Map<string, string> {
  const tags = new Map<string, string>();
  for (const [tag] of html.matchAll(/<meta\s[^>]*>/gi)) {
    const read = (name: string) =>
      tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"));
    const key = read("property") ?? read("name") ?? read("itemprop");
    const content = read("content");
    const name = (key?.[1] ?? key?.[2])?.toLowerCase();
    const value = content?.[1] ?? content?.[2];
    if (name && value && !tags.has(name)) tags.set(name, value);
  }
  return tags;
}

/** "Nồi cơm Sunhouse | Điện máy XANH" → without the name of the shop. */
function withoutShop(title: string, url: string): string {
  const shop = new URL(url).hostname.replace(/^(www|m)\./, "").split(".")[0];
  const parts = title.split(/\s+[|–—-]\s+/);
  while (
    parts.length > 1 &&
    searchText(parts.at(-1)!)
      .replace(/[^a-z\d]/g, "")
      .includes(shop)
  ) {
    title = title
      .slice(0, title.lastIndexOf(parts.pop()!))
      .replace(/\s+[|–—-]\s+$/, "");
  }
  return title;
}

/** Pages shown instead of the product: checks, sign-in, errors. */
const NOT_A_PRODUCT =
  /just a moment|access denied|attention required|captcha|verify|are you human|robot|forbidden|not found|404|dang nhap|log ?in|khong tim thay|error|trang chu/;

const wordsOf = (text: string) =>
  searchText(text)
    .split(/[^a-z\d]+/)
    .filter((word) => word.length > 1);

/** "/Khan-tam-cotton-i.12.34" → "Khan tam cotton"; null when it has no words. */
export function nameFromUrl(url: string): string | null {
  let path: string;
  try {
    path = decodeURIComponent(new URL(url).pathname);
  } catch {
    return null;
  }
  const slug = path
    .split("/")
    .map(
      (part) =>
        part
          .replace(/\.(html?|aspx|php)$/i, "")
          .replace(/-i\.\d+\.\d+$/, "") // Shopee
          .replace(/(-i\d+)?-s\d+$|-i\d+$/, "") // Lazada
          .replace(/-p\d+$/, ""), // Tiki
    )
    .filter(
      (part) =>
        part.split(/[-_ ]+/).filter((w) => /\p{L}/u.test(w)).length >= 2,
    )
    .at(-1);
  if (!slug) return null;
  const name = slug
    .replace(/[-_\s]+/g, " ")
    .normalize("NFC")
    .trim();
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** `slug` is the name in the address that was pasted, before any redirect. */
export function readProductPage(
  html: string,
  url: string,
  slug: string | null = nameFromUrl(url),
): ProductInfo {
  const product = fromJsonLd(html, url);
  const meta = metaTags(html);
  const image =
    product?.image_url ??
    readImage(meta.get("og:image") ?? meta.get("twitter:image"), url);
  const price =
    product?.unit_price ??
    readPrice(
      meta.get("product:price:amount") ??
        meta.get("og:price:amount") ??
        meta.get("price"),
      meta.get("product:price:currency") ??
        meta.get("og:price:currency") ??
        meta.get("pricecurrency"),
    );
  if (product) {
    return {
      name: product.name!.slice(0, 200),
      unit_price: price,
      image_url: image,
    };
  }

  const title = clean(
    meta.get("og:title") ?? html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1],
  );
  const name = title ? withoutShop(title, url) : null;
  // A page that shares no word with its address is not about the product.
  const known = new Set(wordsOf(name ?? ""));
  const fits = !slug || wordsOf(slug).some((word) => known.has(word));
  if (name && fits && !NOT_A_PRODUCT.test(searchText(name))) {
    return { name: name.slice(0, 200), unit_price: price, image_url: image };
  }
  return {
    name: slug?.slice(0, 200) ?? null,
    unit_price: null,
    image_url: null,
  };
}
