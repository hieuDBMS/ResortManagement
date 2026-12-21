import { describe, expect, it } from "vitest";

import {
  decodeEntities,
  nameFromUrl,
  readProductPage,
} from "@/lib/purchasing/product-page";

const PAGE = "https://www.shop.vn/noi-com-dien-sunhouse-1-8l";
const ld = (data: unknown) =>
  `<script type="application/ld+json">${JSON.stringify(data)}</script>`;

describe("readProductPage", () => {
  it("reads the data that shops write for search engines", () => {
    const html =
      '<script type="application/ld+json">{broken</script>' +
      ld({
        "@graph": [
          { "@type": "BreadcrumbList", name: "Nồi" },
          {
            "@type": ["Product"],
            name: "Nồi cơm điện Sunhouse 1.8L",
            image: ["/a.jpg"],
            offers: { price: "890000.00", priceCurrency: "VND" },
          },
        ],
      });
    expect(readProductPage(html, PAGE)).toEqual({
      name: "Nồi cơm điện Sunhouse 1.8L",
      unit_price: 890_000,
      image_url: "https://www.shop.vn/a.jpg",
    });
  });

  it("leaves a price in another currency out", () => {
    const html = ld({
      "@type": "Product",
      name: "Towel",
      offers: [{ lowPrice: 1299, priceCurrency: "USD" }],
    });
    expect(readProductPage(html, PAGE).unit_price).toBeNull();
  });

  it("falls back on the tags for link previews", () => {
    const html =
      '<meta property="og:title" content="N&#7891;i c&#417;m &#273;i&#7879;n Sunhouse | Shop">' +
      "<meta content='https://cdn.vn/a.jpg?a=1&amp;b=2' property='og:image'>" +
      '<meta property="product:price:amount" content="890.000">';
    expect(readProductPage(html, PAGE)).toEqual({
      name: "Nồi cơm điện Sunhouse",
      unit_price: 890_000,
      image_url: "https://cdn.vn/a.jpg?a=1&b=2",
    });
  });

  it.each(["Just a moment...", "Shopee Việt Nam | Mua sắm online", ""])(
    "takes the name from the address when the page is only %j",
    (title) => {
      expect(readProductPage(`<title>${title}</title>`, PAGE)).toEqual({
        name: "Noi com dien sunhouse 1 8l",
        unit_price: null,
        image_url: null,
      });
    },
  );
});

it("reads names in the addresses of the large shops", () => {
  expect(
    [
      "https://shopee.vn/Kh%C4%83n-t%E1%BA%AFm-cotton-i.12.345?sp_atk=1",
      "https://tiki.vn/khan-tam-cotton-p12345.html?spid=1",
      "https://www.lazada.vn/products/khan-tam-i123-s456.html",
      "https://s.shopee.vn/9AbCd",
      "https://shop.vn/",
    ].map(nameFromUrl),
  ).toEqual(["Khăn tắm cotton", "Khan tam cotton", "Khan tam", null, null]);
});

it("decodes entities", () => {
  expect(decodeEntities("Kh&oacute; &amp; r&#x1EBB; &unknown;")).toBe(
    "Khó & rẻ &unknown;",
  );
});
