import { describe, expect, it } from "vitest";

import { readMoney, readPasted, sheetText } from "@/lib/purchasing/paste";

const one = (text: string) => {
  const lines = readPasted(text);
  expect(lines, text).toHaveLength(1);
  return lines[0];
};

describe("a list as written in a message", () => {
  it.each([
    ["10 khăn tắm 70x140 - 85.000đ", "Khăn tắm 70x140", 10, "", 85_000],
    ["- Nước rửa chén 5 chai 35k", "Nước rửa chén", 5, "chai", 35_000],
    ["2. Bột giặt Omo x3 gói, 120.000đ/gói", "Bột giặt Omo", 3, "gói", 120_000],
    ["Nước suối 500ml 24 chai", "Nước suối 500ml", 24, "chai", null],
    ["Bóng đèn LED 9W: 20", "Bóng đèn LED 9W", 20, "", null],
    ["2 cái nồi cơm điện 1,5tr", "Nồi cơm điện", 2, "cái", 1_500_000],
    ["Gối nằm 50 x 70 cm sl 12", "Gối nằm 50 x 70 cm", 12, "", null],
    ["Ly thủy tinh 10 x 25.000 = 250.000", "Ly thủy tinh", 10, "", 25_000],
    ["Giấy in A4 5 ram, giá: 78k", "Giấy in A4", 5, "ram", 78_000],
    ["Gạo 1,5 kg", "Gạo", 1.5, "kg", null],
    ["Nồi cơm điện 2 cái 850000", "Nồi cơm điện", 2, "cái", 850_000],
    ["Chảo 3 cái 120000/cái", "Chảo", 3, "cái", 120_000],
    // A model or a power, not a price.
    ["Máy bơm 2000", "Máy bơm 2000", 1, "", null],
    ["Tôn 10000 cái", "Tôn", 10_000, "cái", null],
    ["Đinh vít 1.000 cái", "Đinh vít", 1000, "cái", null],
    ["Khăn mặt", "Khăn mặt", 1, "", null],
  ])("%s", (text, name, quantity, unit, unit_price) => {
    expect(one(text)).toMatchObject({ name, quantity, unit, unit_price });
  });

  it("does not take a heading for something to buy", () => {
    expect(readPasted("Mua giúp chị:\nKhăn mặt")).toHaveLength(1);
    expect(readPasted(" \n--\n")).toEqual([]);
  });
});

describe("links", () => {
  it("go with the name on their line, or on the line before", () => {
    expect(one("10 khăn https://a.vn/khan-tam?utm_source=zalo.")).toMatchObject(
      {
        name: "Khăn",
        quantity: 10,
        url: "https://a.vn/khan-tam",
      },
    );
    expect(one("Khăn mặt\nhttps://a.vn/khan")).toMatchObject({
      name: "Khăn mặt",
      url: "https://a.vn/khan",
    });
  });

  it("never go with another product named on the line before", () => {
    const pairs = (text: string) =>
      readPasted(text).map((line) => [line.name, line.url]);
    const dryer = "https://shopee.vn/May-say-toc-Panasonic-i.123.456";
    expect(pairs(`10 khăn tắm\nNước rửa chén 5 chai\n${dryer}`)).toEqual([
      ["Khăn tắm", null],
      ["Nước rửa chén", null],
      ["", dryer],
    ]);
    // The address names the product, even at the end of a list.
    expect(pairs(`10 khăn tắm\nMáy sấy tóc 2 cái\n${dryer}`)[1]).toEqual([
      "Máy sấy tóc",
      dryer,
    ]);
    // A short link says nothing about the product.
    const short = "https://s.shopee.vn/8KxYz";
    expect(pairs(`Khăn tắm\n${short}`)).toEqual([["Khăn tắm", short]]);
    expect(pairs(`Khăn tắm\nXà phòng\n${short}`)).toEqual([
      ["Khăn tắm", null],
      ["Xà phòng", null],
      ["", short],
    ]);
  });

  it("stand for something to buy on their own", () => {
    const lines = readPasted(
      "https://a.vn/1\nLink: shopee.vn/x-i.1.2\n\nhttps://a.vn/3 https://a.vn/4",
    );
    expect(lines.map((line) => [line.name, line.url])).toEqual([
      ["", "https://a.vn/1"],
      ["", "https://shopee.vn/x-i.1.2"],
      ["", "https://a.vn/3"],
      ["", "https://a.vn/4"],
    ]);
  });
});

describe("cells from Excel", () => {
  it("follow the titles, in any order, without the total", () => {
    const text =
      "STT\tĐơn giá\tTên hàng\tĐVT\tSố lượng\tThành tiền\tLink\tGhi chú\n" +
      "1\t85.000\tKhăn tắm\tCái\t10\t850.000\thttps://a.vn/x\tPhòng 101\n" +
      "\t\tTổng cộng\t\t\t850.000\t\t";
    expect(one(text)).toEqual({
      name: "Khăn tắm",
      quantity: 10,
      unit: "cái",
      unit_price: 85_000,
      url: "https://a.vn/x",
      note: "Phòng 101",
    });
  });

  it("are recognised by what they look like when there are no titles", () => {
    expect(one("1\tKhăn tắm\tcái\t10\t85000\t850000\tphòng 101")).toMatchObject(
      {
        name: "Khăn tắm",
        quantity: 10,
        unit_price: 85_000,
        note: "phòng 101",
      },
    );
    expect(one("Khăn tắm\t85.000")).toMatchObject({
      quantity: 1,
      unit_price: 85_000,
    });
  });

  it("come the same way from a file", () => {
    const text = sheetText([
      ["Tên hàng", "Số lượng", "Đơn giá"],
      ["Gạo\nST25", 1.125, 30_000],
      [null, null, null],
    ]);
    expect(one(text)).toMatchObject({
      name: "Gạo ST25",
      quantity: 1.13,
      unit_price: 30_000,
    });
  });
});

it("reads money", () => {
  const texts = ["85k", "85.000 ₫", "85,000", "1,2 triệu", "85000", "abc", ""];
  expect(texts.map(readMoney)).toEqual([
    85_000,
    85_000,
    85_000,
    1_200_000,
    85_000,
    null,
    null,
  ]);
});
