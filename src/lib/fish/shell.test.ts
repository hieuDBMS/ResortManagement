import { expect, it } from "vitest";

import { filesOf } from "@/lib/fish/shell";

it("finds every file that the weighing page needs (FR-W02)", () => {
  const html = `<link rel="preload" href="/_next/static/media/a1-s.p.0r_6.woff2" as="font"/>
    <link rel="stylesheet" href="/_next/static/chunks/2_pd-2mf.css"/>
    <script src="/_next/static/chunks/1gq7~c3m.js" async=""></script>
    <script>self.__next_f.push([1,"3:I[1,[\\"/_next/static/chunks/1gq7~c3m.js\\",\\"static/chunks/9z.js\\"]"])</script>
    <script src="https://example.com/other.js"></script>`;
  expect(filesOf(html)).toEqual([
    "/_next/static/media/a1-s.p.0r_6.woff2",
    "/_next/static/chunks/2_pd-2mf.css",
    "/_next/static/chunks/1gq7~c3m.js",
    "/_next/static/chunks/9z.js",
  ]);
});
