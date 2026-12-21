import type { Feature, FileContent } from "write-excel-file/node";

const PAGE =
  '<pageSetup paperSize="9" fitToHeight="0" orientation="portrait"/>';

/**
 * What write-excel-file has no option for. Every sheet prints as wide as the
 * paper, on as many pages as it needs: without it Excel cuts the columns over
 * several pages. Data bars start at zero, not at the smallest value, so that
 * their lengths compare.
 */
export const sheetXmlFeature: Feature<FileContent | string> = {
  files: {
    transform: {
      "xl/worksheets/sheet{id}.xml": {
        transform: (xml) => {
          const fitted = xml
            .replace(
              "<dimension",
              '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension',
            )
            .replaceAll('<cfvo type="min"/>', '<cfvo type="num" val="0"/>');
          if (fitted.includes("<pageSetup ")) {
            return fitted.replace(
              "<pageSetup ",
              '<pageSetup paperSize="9" fitToHeight="0" ',
            );
          }
          // The page comes right before the drawing, or last.
          return fitted.includes("<drawing")
            ? fitted.replace("<drawing", `${PAGE}<drawing`)
            : fitted.replace("</worksheet>", `${PAGE}</worksheet>`);
        },
      },
    },
  },
};
