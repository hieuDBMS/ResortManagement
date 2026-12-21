import type {
  Feature,
  FileContent,
  Row,
  SheetOptions,
} from "write-excel-file/node";

import { formatDate, formatDateTime } from "@/lib/format";
import {
  lineAmount,
  PURCHASE_STATUS,
  shopOf,
  withoutPrice,
  type PurchaseRequest,
} from "@/lib/purchasing/types";

/**
 * The Excel file of one purchase request (FR-P05): real numbers, totals as values
 * (ADR 0011), and links that open the product page.
 */

type Links = Array<{ cell: string; url: string }>;
export type RequestSheet = SheetOptions<FileContent> & {
  sheet: string;
  data: Row[];
  columns: Array<{ width: number }>;
  links: Links;
};

const MONEY = "#,##0";
const HEAD = {
  fontWeight: "bold",
  backgroundColor: "#1F2937",
  textColor: "#FFFFFF",
  align: "center",
  alignVertical: "center",
  wrap: true,
} as const;
const TOTAL = { fontWeight: "bold", backgroundColor: "#F3F4F6" } as const;
const CELL = { alignVertical: "top", wrap: true } as const;
const COLUMNS = [5, 40, 10, 10, 14, 16, 30, 30];

const money = (value: number | null, style = {}) =>
  value === null
    ? { value: "Chưa có giá", textColor: "#6B7280", ...style }
    : { value, type: Number, format: MONEY, ...style };

export function requestSheets(request: PurchaseRequest): RequestSheet[] {
  const fact = (label: string, value: string | null): Row[] =>
    value
      ? [
          [
            null,
            {
              value: `${label}: ${value}`,
              columnSpan: COLUMNS.length - 1,
              wrap: true,
            },
          ],
        ]
      : [];
  const decided =
    request.decided_at && request.decided_by_name
      ? ` bởi ${request.decided_by_name}, ${formatDateTime(request.decided_at)}`
      : "";
  const unknown = withoutPrice(request.items);

  const top: Row[] = [
    [
      null,
      {
        value: `Đề xuất mua hàng ${request.number}`,
        fontWeight: "bold",
        fontSize: 14,
      },
    ],
    [null, { value: request.title, fontWeight: "bold" }],
    ...fact("Ngày đề xuất", formatDate(request.request_date)),
    ...fact("Người đề xuất", request.created_by_name),
    ...fact("Bộ phận", request.department),
    ...fact(
      "Cần trước ngày",
      request.needed_by && formatDate(request.needed_by),
    ),
    ...fact("Lý do", request.reason),
    ...fact("Trạng thái", `${PURCHASE_STATUS[request.status].label}${decided}`),
    ...fact("Ý kiến của quản lý", request.decision_note),
    [],
    [
      "STT",
      "Tên hàng",
      "Số lượng",
      "Đơn vị",
      "Đơn giá (₫)",
      "Thành tiền (₫)",
      "Link sản phẩm",
      "Ghi chú",
    ].map((value) => ({ value, ...HEAD })),
  ];

  const links: Links = [];
  const items = request.items.map((item, index): Row => {
    if (item.url) {
      links.push({ cell: `G${top.length + index + 1}`, url: item.url });
    }
    return [
      { value: index + 1, type: Number, align: "center", ...CELL },
      { value: item.name, ...CELL },
      {
        value: item.quantity,
        type: Number,
        format: Number.isInteger(item.quantity) ? MONEY : "#,##0.##",
        ...CELL,
      },
      { value: item.unit, ...CELL },
      money(item.unit_price, CELL),
      money(lineAmount(item), CELL),
      item.url
        ? {
            value: `Xem tại ${shopOf(item.url)}`,
            textColor: "#1D4ED8",
            ...CELL,
          }
        : { value: "", ...CELL },
      { value: item.note, ...CELL },
    ];
  });
  const blank = { value: "", ...TOTAL };

  return [
    {
      sheet: request.number || "Đề xuất",
      data: [
        ...top,
        ...items,
        [
          blank,
          {
            value:
              unknown > 0 ? `Tổng (${unknown} món chưa có giá)` : "Tổng cộng",
            ...TOTAL,
          },
          blank,
          blank,
          blank,
          money(request.total_amount, TOTAL),
          blank,
          blank,
        ],
      ],
      columns: COLUMNS.map((width) => ({ width })),
      orientation: "landscape",
      links,
    },
  ];
}

const escapeXml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const linksOf = (options: object) => (options as { links?: Links }).links ?? [];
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
