import type { Feature, FileContent } from "write-excel-file/node";

export type SheetLinks = Array<{ cell: string; url: string }>;

const escapeXml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const linksOf = (options: object) =>
  (options as { links?: SheetLinks }).links ?? [];
const HYPERLINK =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink";

/**
 * Links on cells, which write-excel-file has no option for. A HYPERLINK formula
 * is empty in phone previews and refuses addresses over 255 characters.
 */
export const linksFeature: Feature<FileContent | string> = {
  files: {
    transform: {
      "xl/worksheets/sheet{id}.xml": {
        transform: (xml, options) => {
          const links = linksOf(options);
          if (links.length === 0) return xml;
          const list = `<hyperlinks>${links
            .map(
              ({ cell }, i) => `<hyperlink ref="${cell}" r:id="link${i + 1}"/>`,
            )
            .join("")}</hyperlinks>`;
          // The order of the parts is fixed: links come before the page setup.
          const next = xml.search(
            /<(?:printOptions|pageMargins|pageSetup|headerFooter|drawing|legacyDrawing)[\s>/]|<\/worksheet>/,
          );
          return xml.slice(0, next) + list + xml.slice(next);
        },
      },
      "xl/worksheets/_rels/sheet{id}.xml.rels": {
        insert: (options) =>
          linksOf(options)
            .map(
              ({ url }, i) =>
                `<Relationship Id="link${i + 1}" Type="${HYPERLINK}" Target="${escapeXml(url)}" TargetMode="External"/>`,
            )
            .join("") || undefined,
      },
    },
  },
};
