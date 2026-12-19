import type { Feature, FileContent, SheetOptions } from "write-excel-file/node";

/**
 * Column charts for write-excel-file, which has none of its own: the chart
 * is a part of the file that Excel draws, so it can be edited and follows the
 * numbers it points to (ADR 0011).
 */

export type SheetChart = {
  title: string;
  /** Cell of the top left corner, counted from 1. */
  anchor: { row: number; column: number };
  /** Pixels. */
  width: number;
  height: number;
  /** Rows of the numbers on the same sheet, counted from 1. */
  rows: { from: number; to: number };
  /** Column letter of the labels. */
  labels: { column: string; values: string[] };
  series: Array<{
    name: string;
    /** "2A78D6" */
    color: string;
    column: string;
    values: number[];
  }>;
};

const chartOf = (options: object) => (options as { chart?: SheetChart }).chart;

const escapeXml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const EMU_PER_PIXEL = 9525;
const REL =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const CHART = "http://schemas.openxmlformats.org/drawingml/2006/chart";
const MAIN = "http://schemas.openxmlformats.org/drawingml/2006/main";
const AXIS_FORMAT = escapeXml('#,##0,,"tr"');

/** Adds the `chart` of every sheet that has one. */
export const chartFeature: Feature<FileContent | string> = {
  files: {
    transform: {
      "[Content_Types].xml": {
        insert: (sheets: SheetOptions<FileContent | string>[]) =>
          sheets
            .map((options, i) =>
              chartOf(options)
                ? `<Override PartName="/xl/charts/chart${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`
                : "",
            )

            // An empty string is not valid here.
            .join("") || undefined,
      },
      "xl/drawings/drawing{id}.xml": {
        insert: (options) => {
          const chart = chartOf(options);
          return chart && frame(chart);
        },
      },
      "xl/drawings/_rels/drawing{id}.xml.rels": {
        insert: (options, { sheetIndex }) =>
          chartOf(options)
            ? `<Relationship Id="rId-chart" Type="${REL}/chart" Target="../charts/chart${sheetIndex + 1}.xml"/>`
            : undefined,
      },
    },
    write: {
      files: (sheets) => {
        const files: Record<string, string> = {};
        sheets.forEach((options, i) => {
          const chart = chartOf(options);
          if (chart) {
            files[`xl/charts/chart${i + 1}.xml`] = chartXml(
              chart,
              options.sheet ?? "",
            );
          }
        });
        return files;
      },
    },
  },
};

/** Where the chart sits on the sheet. */
function frame({ title, anchor, width, height }: SheetChart): string {
  const cx = width * EMU_PER_PIXEL;
  const cy = height * EMU_PER_PIXEL;
  return (
    `<xdr:oneCellAnchor><xdr:from><xdr:col>${anchor.column - 1}</xdr:col><xdr:colOff>0</xdr:colOff>` +
    `<xdr:row>${anchor.row - 1}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="${cx}" cy="${cy}"/>` +
    `<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="2" name="Biểu đồ" descr="${escapeXml(title)}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>` +
    `<xdr:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></xdr:xfrm>` +
    `<a:graphic><a:graphicData uri="${CHART}"><c:chart xmlns:c="${CHART}" xmlns:r="${REL}" r:id="rId-chart"/></a:graphicData></a:graphic>` +
    `</xdr:graphicFrame><xdr:clientData/></xdr:oneCellAnchor>`
  );
}

const fill = (color: string) =>
  `<a:solidFill><a:srgbClr val="${color}"/></a:solidFill>`;
const line = (color: string) =>
  `<c:spPr><a:ln w="9525">${fill(color)}</a:ln></c:spPr>`;
const AXIS_TEXT = `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="900">${fill("6B7280")}</a:defRPr></a:pPr><a:endParaRPr lang="vi-VN"/></a:p></c:txPr>`;

function chartXml(chart: SheetChart, sheet: string): string {
  const { rows } = chart;
  const name = escapeXml(`'${sheet.replace(/'/g, "''")}'`);
  const ref = (column: string) =>
    `<c:f>${name}!$${column}$${rows.from}:$${column}$${rows.to}</c:f>`;
  // The values are kept in the chart too, for viewers that do not look them up.
  const points = (values: Array<string | number>) =>
    `<c:ptCount val="${values.length}"/>${values
      .map(
        (value, i) =>
          `<c:pt idx="${i}"><c:v>${escapeXml(String(value))}</c:v></c:pt>`,
      )
      .join("")}`;
  const labels = `<c:cat><c:strRef>${ref(chart.labels.column)}<c:strCache>${points(chart.labels.values)}</c:strCache></c:strRef></c:cat>`;
  const series = chart.series
    .map(
      (s, i) =>
        `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx><c:strRef><c:f>${name}!$${s.column}$${rows.from - 1}</c:f><c:strCache>${points([s.name])}</c:strCache></c:strRef></c:tx>` +
        `<c:spPr>${fill(s.color)}</c:spPr><c:invertIfNegative val="0"/>${labels}` +
        `<c:val><c:numRef>${ref(s.column)}<c:numCache><c:formatCode>#,##0</c:formatCode>${points(s.values)}</c:numCache></c:numRef></c:val></c:ser>`,
    )
    .join("");
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<c:chartSpace xmlns:c="${CHART}" xmlns:a="${MAIN}" xmlns:r="${REL}"><c:roundedCorners val="0"/><c:chart>` +
    `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="vi-VN" sz="1200" b="1">${fill("1F2937")}</a:rPr><a:t>${escapeXml(chart.title)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>` +
    `<c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>` +
    `<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>${series}<c:gapWidth val="60"/><c:axId val="1"/><c:axId val="2"/></c:barChart>` +
    `<c:catAx><c:axId val="1"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/>${line("9CA3AF")}${AXIS_TEXT}<c:crossAx val="2"/><c:crosses val="autoZero"/></c:catAx>` +
    `<c:valAx><c:axId val="2"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines>${line("E5E7EB")}</c:majorGridlines><c:numFmt formatCode="${AXIS_FORMAT}" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>${AXIS_TEXT}<c:crossAx val="1"/><c:crosses val="autoZero"/></c:valAx>` +
    `</c:plotArea><c:legend><c:legendPos val="b"/><c:overlay val="0"/>${AXIS_TEXT}</c:legend><c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart>` +
    `<c:spPr>${fill("FFFFFF")}<a:ln w="9525">${fill("E5E7EB")}</a:ln></c:spPr></c:chartSpace>`
  );
}
