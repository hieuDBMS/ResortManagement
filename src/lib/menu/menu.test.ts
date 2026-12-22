import { describe, expect, it } from "vitest";

import {
  EMPTY_CART,
  MAX_QUANTITY,
  addLine,
  cartCount,
  cartTotal,
  keepAvailable,
  lineKey,
  orderLines,
  parseCart,
  removeOne,
  replaceLine,
  serializeCart,
  setQuantity,
  type CartLine,
} from "@/lib/menu/cart";
import {
  plainText,
  rasterJob,
  textJob,
  withRight,
  toBits,
  pieces,
} from "@/lib/menu/escpos";
import { expandLabels, parseMenuItem } from "@/lib/menu/forms";
import { MENU_STRINGS, festiveGreeting, fill } from "@/lib/menu/i18n";
import { cropBox, menuImageSrcSet } from "@/lib/menu/images";
import {
  LANGUAGES,
  guessCurrency,
  pickLanguage,
  textIn,
} from "@/lib/menu/languages";
import {
  approximate,
  formatDong,
  formatRate,
  formatRateTime,
} from "@/lib/menu/money";
import {
  chosenLabels,
  defaultChoices,
  groupRule,
  needsChoice,
  readOptions,
  toggleChoice,
  unitPrice,
  unmetGroups,
  type MenuOptionGroup,
} from "@/lib/menu/options";
import { ticketLines } from "@/lib/menu/ticket";
import type { OrderLine } from "@/lib/menu/types";

const PHO = "11111111-1111-4111-8111-111111111111";
const TEA = "22222222-2222-4222-8222-222222222222";

const line = (fields: Partial<CartLine>): CartLine => ({
  itemId: PHO,
  quantity: 1,
  choices: [],
  options: [],
  note: "",
  ...fields,
});

describe("the guest's cart (FR-Q03, FR-Q16)", () => {
  it("joins the same dish with the same choices into one line", () => {
    let cart = addLine(
      EMPTY_CART,
      line({ choices: ["spice/less", "requests/no-onion"] }),
    );
    cart = addLine(
      cart,
      line({
        quantity: 2,
        choices: ["requests/no-onion", "spice/less"],
        note: " ",
      }),
    );
    cart = addLine(cart, line({}));
    expect(cart.lines).toHaveLength(2);
    expect(cart.lines[0].quantity).toBe(3);
    expect(cartCount(cart)).toBe(4);
    expect(cartTotal(cart, () => 65_000)).toBe(260_000);
    // Each line at its own price, with what its choices add.
    expect(
      cartTotal(cart, (l) => (l.choices.length > 0 ? 80_000 : 65_000)),
    ).toBe(305_000);
  });

  it("changes a line in place, or joins it to the same one", () => {
    let cart = addLine(EMPTY_CART, line({ choices: ["size/large"] }));
    cart = addLine(cart, line({ itemId: TEA, quantity: 2 }));
    cart = addLine(cart, line({ choices: ["size/regular"] }));
    cart = { ...cart, requestId: "pinned" };

    const changed = replaceLine(
      cart,
      lineKey(cart.lines[0]),
      line({ quantity: 3, choices: ["size/large"], note: "hot" }),
    );
    expect(changed.lines.map((l) => [l.itemId, l.quantity, l.note])).toEqual([
      [PHO, 3, "hot"],
      [TEA, 2, ""],
      [PHO, 1, ""],
    ]);
    expect(changed.requestId).toBeNull();

    const joined = replaceLine(
      cart,
      lineKey(cart.lines[0]),
      line({ quantity: 2, choices: ["size/regular"] }),
    );
    expect(joined.lines).toHaveLength(2);
    expect(joined.lines[1]).toMatchObject({
      choices: ["size/regular"],
      quantity: 3,
    });
  });

  it("takes one plate off with the list's − button, a plain one first", () => {
    let cart = addLine(EMPTY_CART, line({ choices: ["spice/none"] }));
    cart = addLine(cart, line({ quantity: 2 }));
    cart = { ...cart, requestId: "pinned" };

    cart = removeOne(cart, PHO);
    expect(cart.lines.map((l) => l.quantity)).toEqual([1, 1]);
    // A changed order is a new order.
    expect(cart.requestId).toBeNull();
    cart = removeOne(cart, PHO);
    expect(cart.lines).toHaveLength(1);
    expect(cart.lines[0].choices).toEqual(["spice/none"]);
    cart = removeOne(cart, PHO);
    expect(cart.lines).toHaveLength(0);
    expect(removeOne(cart, PHO)).toBe(cart);
  });

  it("keeps quantities between 1 and the most a line takes", () => {
    let cart = addLine(EMPTY_CART, line({ quantity: 50 }));
    expect(cart.lines[0].quantity).toBe(MAX_QUANTITY);
    cart = setQuantity(cart, lineKey(cart.lines[0]), 0);
    expect(cart.lines).toEqual([]);
  });

  it("starts a new order when the lines change after a lost answer", () => {
    const sent = { ...addLine(EMPTY_CART, line({})), requestId: "r1" };
    expect(addLine(sent, line({ itemId: TEA })).requestId).toBeNull();
  });

  it("drops dishes that sold out and choices that are gone, and sends no prices", () => {
    const cart = addLine(
      addLine(EMPTY_CART, line({ quantity: 2 })),
      line({ itemId: TEA, choices: ["ice/none", "ice/gone"], note: "ít ngọt" }),
    );
    const items = new Map([
      [PHO, { is_available: false, options: [] }],
      [TEA, { is_available: true, options: [ICE] }],
    ]);
    const kept = keepAvailable(cart, items);
    expect(orderLines(kept)).toEqual([
      { item_id: TEA, quantity: 1, choices: ["ice/none"], note: "ít ngọt" },
    ]);
    // Nothing changed: the same object, so nothing is stored again.
    expect(keepAvailable(kept, items)).toBe(kept);
  });

  it("still sends the requests of a cart kept from before", () => {
    const cart = addLine(EMPTY_CART, line({ options: ["no_ice"] }));
    expect(orderLines(cart)[0]).toMatchObject({ options: ["no_ice"] });
  });

  it("survives a reload, but not the next meal or a broken value", () => {
    const cart = addLine(
      EMPTY_CART,
      line({ quantity: 2, choices: ["ice/none"] }),
    );
    const text = serializeCart(cart, 1000);
    expect(parseCart(text, 2000)).toEqual(cart);
    expect(parseCart(text, 1000 + 7 * 60 * 60 * 1000)).toEqual(EMPTY_CART);
    expect(parseCart("{oops", 0)).toEqual(EMPTY_CART);
    const broken = parseCart(
      JSON.stringify({
        at: 1,
        cart: {
          lines: [
            {
              itemId: PHO,
              quantity: 1,
              options: ["beer"],
              choices: ["x", 1, "ice/none"],
            },
            // A cart from before FR-Q16 has no choices.
            { itemId: TEA, quantity: 1, options: ["no_ice"] },
          ],
        },
      }),
      2,
    ).lines;
    expect(broken[0]).toMatchObject({ options: [], choices: ["ice/none"] });
    expect(broken[1]).toMatchObject({ options: ["no_ice"], choices: [] });
    expect(serializeCart(EMPTY_CART, 1)).toBeNull();
  });
});

const ICE: MenuOptionGroup = {
  id: "ice",
  name: { vi: "Đá", en: "Ice" },
  min: 0,
  max: 1,
  choices: [
    { id: "less", name: { vi: "Ít đá", en: "Less ice" }, price: 0 },
    { id: "none", name: { vi: "Không đá", en: "No ice" }, price: 0 },
  ],
};
const SIZE: MenuOptionGroup = {
  id: "size",
  name: { vi: "Cỡ", en: "Size" },
  min: 1,
  max: 1,
  choices: [
    { id: "regular", name: { vi: "Vừa", en: "Regular" }, price: 0 },
    { id: "large", name: { vi: "Lớn", en: "Large" }, price: 15_000 },
  ],
};
const EXTRAS: MenuOptionGroup = {
  id: "extras",
  name: { vi: "Thêm", en: "Extras" },
  min: 0,
  max: 2,
  choices: [
    { id: "egg", name: { vi: "Trứng" }, price: 5_000 },
    { id: "beef", name: { vi: "Thêm bò", en: "More beef" }, price: 30_000 },
    { id: "herbs", name: { vi: "Rau", en: "Herbs" }, price: 0 },
  ],
};

describe("a dish's choices (FR-Q16)", () => {
  const options = [SIZE, EXTRAS, ICE];

  it("starts with the usual choice where one must be made", () => {
    expect(defaultChoices(options)).toEqual(["size/regular"]);
    expect(needsChoice(options)).toBe(true);
    expect(needsChoice([EXTRAS, ICE])).toBe(false);
  });

  it("swaps a single choice, and stops at the most a group takes", () => {
    let chosen = defaultChoices(options);
    chosen = toggleChoice(options, chosen, "size", "large");
    expect(chosen).toEqual(["size/large"]);
    // A required single choice cannot be emptied.
    expect(toggleChoice(options, chosen, "size", "large")).toEqual(chosen);
    chosen = toggleChoice(options, chosen, "extras", "beef");
    chosen = toggleChoice(options, chosen, "extras", "egg");
    expect(toggleChoice(options, chosen, "extras", "herbs")).toEqual(chosen);
    // In the order of the dish, whatever order they were tapped in.
    expect(chosen).toEqual(["size/large", "extras/egg", "extras/beef"]);
    chosen = toggleChoice(options, chosen, "ice", "less");
    chosen = toggleChoice(options, chosen, "ice", "none");
    expect(chosen).toContain("ice/none");
    expect(chosen).not.toContain("ice/less");
    expect(toggleChoice(options, chosen, "ice", "none")).not.toContain(
      "ice/none",
    );
  });

  it("prices a plate with what its choices add", () => {
    const item = { price: 65_000, options };
    expect(unitPrice(item, ["size/large", "extras/egg"])).toBe(85_000);
    expect(unitPrice(item, [])).toBe(65_000);
  });

  it("says which groups still need a choice", () => {
    expect(unmetGroups(options, []).map((g) => g.id)).toEqual(["size"]);
    expect(unmetGroups(options, ["size/regular"])).toEqual([]);
    expect(
      unmetGroups(options, [
        "size/regular",
        "extras/egg",
        "extras/beef",
        "extras/herbs",
      ]).map((g) => g.id),
    ).toEqual(["extras"]);
  });

  it("names the choices in the guest's language, English when missing", () => {
    expect(chosenLabels(options, ["extras/egg", "size/large"], "ko")).toEqual([
      { group: "Size", name: "Large", price: 15_000 },
      { group: "Extras", name: "Trứng", price: 5_000 },
    ]);
  });

  it("reads each rule as a guest would", () => {
    expect(groupRule(SIZE)).toEqual({ kind: "exactly", n: 1 });
    expect(groupRule(EXTRAS)).toEqual({ kind: "upTo", n: 2 });
    expect(groupRule({ ...EXTRAS, min: 1 })).toEqual({
      kind: "between",
      min: 1,
      max: 2,
    });
  });

  it("checks the manager's groups by the database's rules", () => {
    expect(readOptions(options)).toEqual(options);
    expect(readOptions([])).toEqual([]);
    for (const bad of [
      null,
      {},
      [{ ...SIZE, id: "Cỡ" }],
      [SIZE, SIZE],
      [{ ...SIZE, name: { en: "Size" } }],
      [{ ...SIZE, min: 2 }],
      [{ ...SIZE, max: 3 }],
      [{ ...SIZE, choices: [] }],
      [{ ...SIZE, choices: [SIZE.choices[0], SIZE.choices[0]] }],
      [{ ...SIZE, choices: [{ ...SIZE.choices[0], price: -1 }] }],
      [{ ...SIZE, choices: [{ ...SIZE.choices[0], price: 1.5 }] }],
    ]) {
      expect(readOptions(bad)).toBeNull();
    }
    expect(
      readOptions([{ ...ICE, name: { vi: "  Đá ", en: "" } }])?.[0].name,
    ).toEqual({ vi: "Đá" });
  });
});

describe("languages (FR-Q04)", () => {
  it("has every word in every language, with the same placeholders", () => {
    const english = MENU_STRINGS.en;
    const holes = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
    for (const { code } of LANGUAGES) {
      const strings = MENU_STRINGS[code];
      expect(Object.keys(strings).sort()).toEqual(Object.keys(english).sort());
      for (const key of Object.keys(english) as (keyof typeof english)[]) {
        expect(strings[key].trim(), `${code}.${key}`).not.toBe("");
        expect(holes(strings[key]), `${code}.${key}`).toEqual(
          holes(english[key]),
        );
      }
    }
  });

  it("picks the browser's language, else English", () => {
    expect(pickLanguage(["ko-KR", "en"])).toBe("ko");
    expect(pickLanguage(["sw-KE", "fr"])).toBe("fr");
    expect(pickLanguage(["sw-KE"])).toBe("en");
    expect(pickLanguage(["fil-PH"])).toBe("tl");
    expect(pickLanguage(["pt-BR"])).toBe("pt");
  });

  it("guesses the money from the region first", () => {
    expect(guessCurrency(["en-AU"], "en")).toBe("AUD");
    expect(guessCurrency(["en-GB"], "en")).toBe("GBP");
    expect(guessCurrency(["de-DE"], "de")).toBe("EUR");
    expect(guessCurrency(["vi-VN"], "vi")).toBeNull();
    expect(guessCurrency(["km"], "km")).toBe("USD");
    expect(guessCurrency(["pt-BR"], "pt")).toBe("USD");
    expect(guessCurrency(["ms-MY"], "ms")).toBe("MYR");
  });

  it("falls back to English, then Vietnamese", () => {
    expect(textIn({ vi: "Phở", en: "Pho" }, "ja")).toBe("Pho");
    expect(textIn({ vi: "Phở" }, "ja")).toBe("Phở");
    expect(textIn({ vi: "Phở", ja: "フォー" }, "ja")).toBe("フォー");
  });

  it("fills the words in and greets on a holiday", () => {
    expect(fill(MENU_STRINGS.en.table, { label: "5" })).toBe("Table 5");
    expect(festiveGreeting(MENU_STRINGS.ko, "christmas")).toBe(
      "메리 크리스마스",
    );
    expect(festiveGreeting(MENU_STRINGS.en, null)).toBeNull();
    expect(festiveGreeting(MENU_STRINGS.en, "unknown")).toBeNull();
  });
});

describe("prices (FR-Q06)", () => {
  it("shows dong and about as much in the guest's money", () => {
    expect(formatDong(65_000, "vi")).toBe("65.000\u00a0₫");
    expect(formatDong(1_250_000, "en")).toBe("1,250,000\u00a0₫");
    expect(formatDong(150_000, "fr")).toBe("150\u00a0000\u00a0₫");
    expect(approximate(65_000, 25_800, "USD", "en")).toBe("≈ $2.52");
    expect(approximate(65_000, 25_800, "USD", "de")).toBe("≈ $2,52");
    expect(approximate(65_000, 18.5, "KRW", "ko")).toBe("≈ ₩3,514");
    expect(approximate(65_000, 3_000, "SEK", "en")).toBe("≈ 21.67\u00a0SEK");
    expect(approximate(65_000, null, "USD", "en")).toBeNull();
    expect(formatRate(25_840.5, "en")).toBe("25,840.5");
    expect(formatRate(26_000, "vi")).toBe("26.000");
    expect(formatRateTime("2026-12-22T03:04:00Z")).toBe("10:04 · 22/12");
  });

  it("writes every price the same on the server and on any phone", () => {
    // Our own rules, not the device's Intl data: no hydration error in any language.
    for (const { code } of LANGUAGES) {
      expect(formatDong(150_000, code)).toMatch(/^150[.,\u00a0]000\u00a0₫$/);
    }
  });
});

describe("tables and rooms (FR-Q07)", () => {
  it("reads ranges and lists", () => {
    expect(expandLabels("1-3, VIP")).toEqual(["1", "2", "3", "VIP"]);
    expect(expandLabels("A1-A3")).toEqual(["A1", "A2", "A3"]);
    expect(expandLabels("01-03")).toEqual(["01", "02", "03"]);
    expect(expandLabels("101-103\n101")).toEqual(["101", "102", "103"]);
    expect(expandLabels("5-1")).toBeNull();
    expect(expandLabels("1-500")).toBeNull();
    expect(expandLabels(" , ")).toBeNull();
  });
});

describe("the dish form (FR-Q02)", () => {
  it("needs a Vietnamese name, a group and a price", () => {
    const form = new FormData();
    form.set("name_vi", "");
    form.set("price", "abc");
    expect(parseMenuItem(form).errors).toMatchObject({
      name_vi: expect.any(String),
      category_id: expect.any(String),
      price: expect.any(String),
    });
  });

  it("reads the dish's choices, and refuses broken ones", () => {
    const form = new FormData();
    form.set("name_vi", "Phở");
    form.set("category_id", PHO);
    form.set("price", "65000");
    form.set("options", JSON.stringify([SIZE]));
    expect(parseMenuItem(form).data?.options).toEqual([SIZE]);
    form.set("options", JSON.stringify([{ ...SIZE, max: 5 }]));
    expect(parseMenuItem(form).errors?.options).toBeTruthy();
    form.set("options", "{oops");
    expect(parseMenuItem(form).errors?.options).toBeTruthy();
    form.delete("options");
    expect(parseMenuItem(form).data?.options).toEqual([]);
  });

  it("keeps translations, tags and the switches", () => {
    const form = new FormData();
    form.set("name_vi", "Bánh canh Trảng Bàng");
    form.set("name_en", "Trang Bang noodle soup");
    form.set("name_xx", "ignored");
    form.set("category_id", PHO);
    form.set("price", "55.000");
    form.append("tags", "signature");
    form.append("tags", "free");
    form.set("sold_out", "on");
    const { data } = parseMenuItem(form);
    expect(data).toMatchObject({
      name: { vi: "Bánh canh Trảng Bàng", en: "Trang Bang noodle soup" },
      price: 55_000,
      tags: ["signature"],
      is_available: false,
      is_active: true,
      sort_order: 100,
    });
  });
});

describe("pictures (FR-Q02, FR-Q13)", () => {
  it("cuts the largest 4:3 box from the middle", () => {
    expect(cropBox(4000, 3000)).toEqual({ x: 0, y: 0, w: 4000, h: 3000 });
    expect(cropBox(4000, 2000)).toEqual({ x: 667, y: 0, w: 2667, h: 2000 });
    expect(cropBox(3000, 4000)).toEqual({ x: 0, y: 875, w: 3000, h: 2250 });
  });

  it("gives the list small sizes and the open dish sharp ones", () => {
    expect(menuImageSrcSet("a/1", false)).toMatch(/-400 400w, .*-800 800w$/);
    expect(menuImageSrcSet("a/1", true)).toMatch(/-800 800w, .*-1600 1600w$/);
  });
});

describe("the kitchen's printer (FR-Q08)", () => {
  it("turns dark pixels into dots, transparent into paper", () => {
    // 9 pixels wide: two bytes a row. Black, white, black, then transparent black.
    const rgba = new Uint8ClampedArray(9 * 4);
    const pixel = (i: number, value: number, alpha = 255) =>
      rgba.set([value, value, value, alpha], i * 4);
    pixel(0, 0);
    pixel(1, 255);
    pixel(2, 0);
    pixel(8, 0, 0);
    const { bytes, rowBytes } = toBits(rgba, 9, 1);
    expect(rowBytes).toBe(2);
    expect([...bytes]).toEqual([0b10100000, 0]);
  });

  it("sends the picture in bands with a cut at the end", () => {
    const bits = { bytes: new Uint8Array(2 * 200).fill(0xff), rowBytes: 2 };
    const job = rasterJob(bits, 200);
    expect([...job.subarray(0, 2)]).toEqual([0x1b, 0x40]);
    // GS v 0, 2 bytes wide, 128 rows; then 72 rows.
    expect([...job.subarray(2, 10)]).toEqual([
      0x1d, 0x76, 0x30, 0, 2, 0, 128, 0,
    ]);
    expect([...job.subarray(10 + 256, 18 + 256)]).toEqual([
      0x1d, 0x76, 0x30, 0, 2, 0, 72, 0,
    ]);
    expect([...job.subarray(-4)]).toEqual([0x1d, 0x56, 0x42, 0]);
    expect(job.length).toBe(2 + 8 + 256 + 8 + 144 + 7);
  });

  it("writes text without marks in the fast mode", () => {
    expect(plainText("Phở bò → Không hành · Đá")).toBe(
      "Pho bo -> Khong hanh - Da",
    );
    expect(plainText("辣")).toBe("?");
    const job = textJob([{ text: "Bàn 5", size: "xl", bold: true }], 58);
    expect(new TextDecoder().decode(job)).toContain("Ban 5\n");
    expect(job.length).toBeLessThan(40);
  });

  it("puts an amount at the right edge, or under long words", () => {
    expect(withRight("2 x 65.000", "130.000", 24)).toBe(
      "2 x 65.000       130.000\n",
    );
    expect(withRight("x".repeat(20), "130.000", 24)).toBe(
      `${"x".repeat(20)}\n                 130.000\n`,
    );
    const job = textJob(
      [{ text: "Số phần", right: "5", size: "md", rule: true, dashed: true }],
      58,
    );
    const text = new TextDecoder().decode(job);
    expect(text).toContain("-".repeat(32) + "\n");
    expect(text).toContain("So phan" + " ".repeat(24) + "5\n");
  });

  it("cuts a job into pieces for Bluetooth", () => {
    const sizes = [...pieces(new Uint8Array(450), 180)].map((p) => p.length);
    expect(sizes).toEqual([180, 180, 90]);
  });
});

describe("the ticket (FR-Q08, FR-Q13)", () => {
  const lines: OrderLine[] = [
    {
      item_id: PHO,
      name_vi: "Phở bò",
      name: "소고기 쌀국수",
      quantity: 2,
      price: 65_000,
      options: ["no_onion"],
      note: "고수 많이",
    },
  ];
  const order = {
    number: 12,
    place_kind: "room" as const,
    place_label: "101",
    created_at: "2026-12-22T12:30:00Z",
    lines,
    note: null,
    language: "ko",
    total: 130_000,
    guest_name: "Min-jun",
  };

  it("puts the room first, then who, then the dishes in Vietnamese", () => {
    const text = ticketLines(order, {
      resort: "Retreat Tây Ninh",
      translations: { "고수 많이": "Nhiều ngò" },
    }).map((line) => line.text);
    expect(text.slice(0, 4)).toEqual([
      "RETREAT TÂY NINH",
      "PHIẾU GỌI MÓN",
      "PHÒNG 101",
      "Đơn #12",
    ]);
    expect(text).toContain("Khách: Min-jun");
    expect(text).toContain("Khách nói Tiếng Hàn");
    expect(text).toContain("2 x Phở bò");
    expect(text).toContain("→ Không hành");
    expect(text).toContain("(Nhiều ngò)");
  });

  it("reads as a bill: price and amount under each dish, then the total", () => {
    const lines = ticketLines(order, { resort: "R" });
    expect(lines[3]).toMatchObject({ text: "Đơn #12", right: "19:30 22/12" });
    const dish = lines.findIndex((line) => line.text === "2 x Phở bò");
    expect(lines.slice(dish + 1)).toContainEqual(
      expect.objectContaining({ text: "2 x 65.000", right: "130.000" }),
    );
    expect(lines).toContainEqual(
      expect.objectContaining({ text: "Số phần", right: "2" }),
    );
    const total = lines.findIndex((line) => line.text === "TỔNG CỘNG");
    expect(lines[total + 1]).toMatchObject({
      text: "130.000 ₫",
      size: "xl",
      align: "right",
    });
  });

  it("prints the dish's choices in Vietnamese, a group a row", () => {
    const text = ticketLines(
      {
        ...order,
        lines: [
          {
            ...lines[0],
            options: [],
            price: 85_000,
            choices: [
              {
                key: "size/large",
                group_vi: "Cỡ",
                name_vi: "Lớn",
                name: "대",
                price: 15_000,
              },
              {
                key: "extras/egg",
                group_vi: "Thêm",
                name_vi: "Trứng",
                name: "Egg",
                price: 5_000,
              },
              {
                key: "extras/herbs",
                group_vi: "Thêm",
                name_vi: "Rau",
                name: "Herbs",
                price: 0,
              },
            ],
          },
        ],
      },
      { resort: "R" },
    ).map((line) => line.text);
    expect(text).toContain("→ Cỡ: Lớn (+15.000)");
    expect(text).toContain("→ Thêm: Trứng (+5.000), Rau");
    expect(text).toContain("2 x 85.000");
  });

  it("says when it is printed again", () => {
    const head = ticketLines(order, { resort: "R", copy: true })[3];
    expect(head.text).toMatch(/IN LẠI$/);
  });
});
