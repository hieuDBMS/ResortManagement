import "server-only";

import { lookup } from "node:dns";
import { BlockList, isIP } from "node:net";

import { Agent, fetch as undiciFetch } from "undici";

import {
  nameFromUrl,
  readProductPage,
  type ProductInfo,
} from "@/lib/purchasing/product-page";

/**
 * Opens a product page that somebody pasted (FR-P02, ADR 0015). The address
 * comes from a person, so the server must not become a way into its own network:
 * only http(s) on the normal ports, only names whose addresses are all public
 * (checked for the connection itself, so a name cannot change in between), and
 * every redirect is checked again. No cookies are sent.
 */

const TIMEOUT_MS = 9_000;
const MAX_REDIRECTS = 5;
/** Large shops send up to 1.5 MB; what describes the product comes early. */
const MAX_BYTES = 3_000_000;

const PRIVATE = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
] as const) {
  PRIVATE.addSubnet(network, prefix, "ipv4");
}
/** Global IPv6 without the ranges that wrap an IPv4 address. */
const GLOBAL6 = new BlockList();
GLOBAL6.addSubnet("2000::", 3, "ipv6");
const WRAPPED6 = new BlockList();
WRAPPED6.addSubnet("2001::", 23, "ipv6");
WRAPPED6.addSubnet("2001:db8::", 32, "ipv6");
WRAPPED6.addSubnet("2002::", 16, "ipv6");

export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !PRIVATE.check(address, "ipv4");
  if (family === 6) {
    return GLOBAL6.check(address, "ipv6") && !WRAPPED6.check(address, "ipv6");
  }
  return false;
}

/** The address if the server may open it, else null. */
export function allowedUrl(value: string, base?: string): URL | null {
  let url: URL;
  try {
    url = new URL(value, base);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  return /^https?:$/.test(url.protocol) &&
    url.port === "" &&
    !url.username &&
    !url.password &&
    host.includes(".") &&
    // Shops have names. This also covers 127.1 and 0x7f000001, which URL turns
    // into a normal address, and which would skip the lookup below.
    isIP(host) === 0
    ? url
    : null;
}

const agent = new Agent({
  connect: {
    timeout: 5_000,
    lookup(hostname, options, callback) {
      lookup(hostname, { ...options, all: true }, (error, addresses) => {
        if (error) return callback(error, "", 0);
        if (
          addresses.length === 0 ||
          !addresses.every(({ address }) => isPublicAddress(address))
        ) {
          return callback(new Error("Not a public address"), "", 0);
        }
        if (options.all) {
          return (
            callback as unknown as (e: null, all: typeof addresses) => void
          )(null, addresses);
        }
        callback(null, addresses[0].address, addresses[0].family);
      });
    },
  },
});

type Answer = Awaited<ReturnType<typeof undiciFetch>>;

async function readText(response: Answer): Promise<string> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    chunks.push(chunk as Uint8Array);
    size += (chunk as Uint8Array).length;
    if (size >= MAX_BYTES) break; // also closes the connection
  }
  const charset = response.headers
    .get("content-type")
    ?.match(/charset=["']?([\w-]+)/i)?.[1];
  try {
    return new TextDecoder(charset ?? "utf-8").decode(Buffer.concat(chunks));
  } catch {
    return Buffer.concat(chunks).toString("utf8");
  }
}

export type LinkInfo = ProductInfo & { url: string };

/** What the page says; with no usable answer, what the address says. */
export async function readLink(link: string): Promise<LinkInfo> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let url = allowedUrl(link);
  // A short link names nothing; the address it leads to may.
  let name = url ? nameFromUrl(url.href) : null;
  try {
    for (let hop = 0; url && hop <= MAX_REDIRECTS; hop++) {
      const response: Answer = await undiciFetch(url, {
        dispatcher: agent,
        redirect: "manual",
        signal,
        headers: {
          Accept: "text/html,application/xhtml+xml",
          "Accept-Language": "vi,en;q=0.5",
          "User-Agent": "Mozilla/5.0 (compatible; LinkPreview/1.0)",
        },
      });
      const location = response.headers.get("location");
      if (response.status >= 300 && response.status < 400 && location) {
        await response.body?.cancel();
        url = allowedUrl(location, url.href);
        name ??= url ? nameFromUrl(url.href) : null;
        continue;
      }
      if (
        !response.ok ||
        !/html/i.test(response.headers.get("content-type") ?? "")
      ) {
        await response.body?.cancel();
        break;
      }
      return {
        ...readProductPage(await readText(response), url.href, name),
        url: link,
      };
    }
  } catch (error) {
    // The host only: the address may carry something personal.
    console.error(
      "readLink:",
      url?.hostname,
      (error as Partial<Error> | null)?.name,
      ((error as Error)?.cause as Partial<Error> | undefined)?.message ?? "",
    );
  }
  return { url: link, name, unit_price: null, image_url: null };
}
