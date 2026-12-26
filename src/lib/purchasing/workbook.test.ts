// @vitest-environment node
import { inflateRawSync } from "node:zlib";

import { expect, it } from "vitest";
import writeXlsxFile from "write-excel-file/node";

import { linksFeature } from "@/lib/finance/workbook-links";
import { sheetXmlFeature } from "@/lib/finance/workbook-sheet-xml";
import { requestSheets } from "@/lib/purchasing/workbook";
import { REQUEST } from "@/test/purchasing-fixtures";

/** One file out of a zip, found through its central directory. */
function unzip(zip: Buffer, name: string): string {
  let at = zip.readUInt32LE(zip.lastIndexOf("PK\x05\x06") + 16);
  while (zip.readUInt32LE(at) === 0x02014b50) {
    const length = zip.readUInt16LE(at + 28);
    if (zip.toString("utf8", at + 46, at + 46 + length) === name) {
      const local = zip.readUInt32LE(at + 42);
      const start =
        local +
        30 +
        zip.readUInt16LE(local + 26) +
        zip.readUInt16LE(local + 28);
      const data = zip.subarray(start, start + zip.readUInt32LE(at + 20));
      const stored = zip.readUInt16LE(at + 10) === 0;
      return (stored ? data : inflateRawSync(data)).toString("utf8");
    }
    at += 46 + length + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  throw new Error(`No ${name}`);
}

it("links each product to its page and keeps the parts in order", async () => {
  const file = await writeXlsxFile(requestSheets(REQUEST), {
    features: [linksFeature, sheetXmlFeature],
  }).toBuffer();
  const sheet = unzip(file, "xl/worksheets/sheet1.xml");
  const rels = unzip(file, "xl/worksheets/_rels/sheet1.xml.rels");

  // One of the two items has a link: the first row below the titles.
  const cell = sheet.match(/<hyperlink ref="(G\d+)" r:id="link1"\/>/)?.[1];
  const row = requestSheets(REQUEST)[0].data.findIndex(
    (cells) => (cells?.[1] as { value?: string } | null)?.value === "Khăn tắm",
  );
  expect(cell).toBe(`G${row + 1}`);
  expect(sheet.match(/<hyperlink /g)).toHaveLength(1);
  expect(rels).toContain('Target="https://shop.vn/khan?a=1&amp;b=2"');
  expect(rels).toContain('TargetMode="External"');

  // Excel refuses a file whose parts are in another order.
  const at = sheet.indexOf("<hyperlinks>");
  expect(at).toBeGreaterThan(sheet.indexOf("</sheetData>"));
  expect(at).toBeGreaterThan(sheet.indexOf("</mergeCells>"));
  expect(at).toBeLessThan(sheet.indexOf("<pageSetup"));
  // A4, as wide as the paper.
  expect(sheet).toContain('<pageSetUpPr fitToPage="1"/>');
  expect(sheet).toMatch(/<pageSetup [^>]*paperSize="9"[^>]*fitToHeight="0"/);
});
