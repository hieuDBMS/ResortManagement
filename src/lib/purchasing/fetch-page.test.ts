// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import {
  allowedUrl,
  isPublicAddress,
  readLink,
} from "@/lib/purchasing/fetch-page";

vi.mock("server-only", () => ({}));
const { lookup, request } = vi.hoisted(() => ({
  lookup: vi.fn(),
  request: vi.fn(),
}));
vi.mock("node:dns", () => ({ default: { lookup }, lookup }));
vi.mock("undici", async (original) => ({
  ...(await original<typeof import("undici")>()),
  fetch: request,
}));

describe("the server's own network stays out of reach", () => {
  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "172.31.0.1",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "255.255.255.255",
    "::1",
    "::",
    "fd00::1",
    "fe80::1",
    "::ffff:10.0.0.1",
    "64:ff9b::a00:1",
    "2002:a00:1::",
    "localhost",
  ])("refuses %s", (address) => expect(isPublicAddress(address)).toBe(false));

  it("allows public addresses", () => {
    expect(isPublicAddress("8.8.8.8")).toBe(true);
    expect(isPublicAddress("2404:6800:4005::200e")).toBe(true);
  });

  it.each([
    "http://127.0.0.1/",
    "http://127.1/",
    "http://0x7f000001/",
    "http://2130706433/",
    "http://[::1]/",
    "http://localhost/",
    "https://shop.vn:8080/",
    "https://a:b@shop.vn/",
    "file:///etc/passwd",
    "javascript:alert(1)",
  ])("does not open %s", (url) => expect(allowedUrl(url)).toBeNull());

  it("checks every redirect", async () => {
    request.mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: { location: "http://169.254.169.254/latest/meta-data" },
      }),
    );
    expect(await readLink("https://shop.vn/khan-tam-dep")).toEqual({
      url: "https://shop.vn/khan-tam-dep",
      name: "Khan tam dep",
      unit_price: null,
      image_url: null,
    });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("refuses a name that leads to a private address", async () => {
    const { fetch } = await vi.importActual<typeof import("undici")>("undici");
    request.mockImplementationOnce(fetch as never);
    lookup.mockImplementation((_host, _options, done) =>
      done(null, [
        { address: "8.8.8.8", family: 4 },
        { address: "127.0.0.1", family: 4 },
      ]),
    );
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await readLink("http://rebind.shop.vn/")).name).toBeNull();
    expect(lookup).toHaveBeenCalled();
    expect(log.mock.calls[0]).toContain("Not a public address");
    log.mockRestore();
  });
});

it("follows a short link and reads the page it leads to", async () => {
  request.mockReset();
  request
    .mockResolvedValueOnce(
      new Response(null, {
        status: 301,
        headers: { location: "https://shop.vn/khan-tam-cotton" },
      }),
    )
    .mockResolvedValueOnce(
      new Response("<title>Khăn tắm cotton</title>", {
        headers: { "content-type": "text/html; charset=utf-8" },
      }),
    );
  expect(await readLink("https://s.shop.vn/x")).toMatchObject({
    url: "https://s.shop.vn/x",
    name: "Khăn tắm cotton",
  });
});
