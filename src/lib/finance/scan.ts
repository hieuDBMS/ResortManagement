import type { ReceiptLineKind } from "@/lib/domain";
import {
  RECEIPT_LINE_KINDS,
  linesTotal,
  lineAmount,
  type IncomePart,
  type ReceiptLine,
} from "@/lib/finance/forms";
import { priceFromAmount, type ExpenseItem } from "@/lib/finance/items";
import { isIsoDate } from "@/lib/finance/period";
import type { FinanceCatalogs, Option } from "@/lib/finance/types";
import { formatVND } from "@/lib/format";

/**
 * Reading a photo or PDF of a receipt / invoice into a finance form
 * (FR-F08). The model only suggests values: everything here turns its
 * answer into form defaults that the person checks before saving, and the
 * normal form checks and database rules still apply on save.
 */

export type ScanKind = "expense" | "income";

export const SCAN_KINDS: ScanKind[] = ["expense", "income"];

/** Image types the model reads, plus PDF (e-invoices). */
export const SCAN_MEDIA_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
] as const;

export type ScanMediaType = (typeof SCAN_MEDIA_TYPES)[number];

/** Upload limit; photos are shrunk in the browser well below this. */
export const SCAN_MAX_BYTES = 4 * 1024 * 1024;

/**
 * Photos read by one Gemini request (FR-F13). Requests per day are what runs
 * out first; three receipts at once were read as well as one at a time.
 */
export const SCAN_GROUP = 3;

const MAX_AMOUNT = 100_000_000_000;
const MAX_LINES = 50;

/** What the model is asked to return (see scanSchema). */
export type RawScan = {
  readable: boolean;
  document_date: string;
  seller_name: string;
  /** Asked for incomes only. */
  buyer_name?: string;
  document_number: string;
  /** Room on the bill, e.g. "VIP 2"; asked for incomes only (FR-F15). */
  room?: string;
  /** Notes written on the paper by hand, e.g. "CK", "giảm 10%", "539K". */
  handwriting: string[];
  /** Final total as printed, before any handwritten correction. */
  printed_total: number;
  /** What was really paid: handwriting wins over print. */
  total_amount: number;
  summary: string;
  category: string;
  department: string;
  payment_method: string;
  /**
   * For expenses, each line is one short string (see parseExpenseLine): long
   * lists of items are written much faster that way (FR-F19).
   */
  lines: Array<
    | string
    | {
        kind: string;
        description: string;
        quantity: number;
        unit_price: number;
        /** "kg", "con" (FR-E06). */
        unit?: string;
        /** Line total as written (FR-E07). */
        amount?: number;
        /** Income source of this line; asked for incomes only (FR-F09). */
        category?: string;
      }
  >;
  warnings: string[];
};

const names = (options: Option[]) => options.map((option) => option.name);

/** Category list the model may pick from for this kind of form. */
function categoriesFor(kind: ScanKind, catalogs: FinanceCatalogs) {
  return kind === "income"
    ? catalogs.incomeCategories
    : kind === "expense"
      ? catalogs.expenseCategories
      : [];
}

/**
 * JSON schema for structured output. Every field is required and "" / 0
 * mean "not on the document", so the answer always has the same shape.
 */
export function scanSchema(kind: ScanKind, catalogs: FinanceCatalogs) {
  const choice = (options: string[]) => ({
    type: "string",
    enum: ["", ...options],
  });
  return {
    type: "object",
    additionalProperties: false,
    required: [
      "readable",
      "document_date",
      "seller_name",
      ...(kind === "income" ? ["buyer_name", "room"] : []),
      "document_number",
      "handwriting",
      "printed_total",
      "total_amount",
      "summary",
      "category",
      "department",
      "payment_method",
      "lines",
      "warnings",
    ],
    properties: {
      readable: { type: "boolean" },
      document_date: { type: "string" },
      seller_name: { type: "string" },
      ...(kind === "income"
        ? { buyer_name: { type: "string" }, room: { type: "string" } }
        : {}),
      document_number: { type: "string" },
      handwriting: { type: "array", items: { type: "string" } },
      printed_total: { type: "integer" },
      total_amount: { type: "integer" },
      summary: { type: "string" },
      category: choice(names(categoriesFor(kind, catalogs))),
      department: choice(kind === "expense" ? names(catalogs.departments) : []),
      payment_method: choice(names(catalogs.paymentMethods)),
      lines: {
        type: "array",
        items:
          kind === "expense"
            ? { type: "string" }
            : {
                type: "object",
                additionalProperties: false,
                required: [
                  "kind",
                  "description",
                  "quantity",
                  "unit_price",
                  "category",
                ],
                properties: {
                  kind: { type: "string", enum: RECEIPT_LINE_KINDS },
                  description: { type: "string" },
                  quantity: { type: "number" },
                  unit_price: { type: "integer" },
                  category: choice(names(catalogs.incomeCategories)),
                },
              },
      },
      warnings: { type: "array", items: { type: "string" } },
    },
  };
}

const PURPOSE: Record<ScanKind, string> = {
  expense:
    "một khoản CHI của resort (hóa đơn mua hàng, biên lai, phiếu thu của nhà cung cấp). Người bán là nhà cung cấp.",
  income:
    "một khoản THU của resort (biên lai, phiếu thu, hóa đơn bán hàng của resort, sao kê / ảnh chuyển khoản tiền vào).",
};

/**
 * The whole answer: every receipt found, each with the number of the file it
 * is in, because one photo can show several receipts (FR-F14).
 */
export function receiptsSchema(kind: ScanKind, catalogs: FinanceCatalogs) {
  const receipt = scanSchema(kind, catalogs);
  return {
    type: "object",
    additionalProperties: false,
    required: ["receipts"],
    properties: {
      receipts: {
        type: "array",
        items: {
          ...receipt,
          required: ["file", ...receipt.required],
          properties: { file: { type: "integer" }, ...receipt.properties },
        },
      },
    },
  };
}

/** Added to the instructions: how to tell the receipts apart. */
export function receiptsPrompt(files: number): string {
  return [
    `Có ${files} tệp. Mỗi tệp có thể chứa MỘT hoặc NHIỀU chứng từ riêng biệt (ví dụ nhiều hóa đơn đặt cạnh nhau trong một ảnh). Tìm hết chứng từ trong từng tệp.`,
    "- receipts: mỗi chứng từ là một phần tử, theo thứ tự tệp, rồi theo thứ tự đọc khi chữ đứng thẳng (trên xuống dưới, trái sang phải). Ảnh có thể bị xoay ngang hoặc ngược.",
    "- file: số thứ tự của tệp chứa chứng từ, bắt đầu từ 1.",
    "- Không trộn số liệu, ngày hay chữ viết tay giữa các chứng từ: ghi chú viết tay thuộc về tờ giấy mà nó nằm trên. Không gộp nhiều hóa đơn thành một.",
    "- Một hóa đơn dài nhiều trang, hoặc hóa đơn kèm phiếu quẹt thẻ / chuyển khoản của chính nó, vẫn là một chứng từ. Không ghi một chứng từ hai lần.",
    "- Chứng từ bị che, cắt mất hoặc quá mờ để đọc số tiền vẫn là một phần tử, với readable = false. Tệp không có chứng từ nào thì ghi một phần tử readable = false.",
  ].join("\n");
}

/** Instructions for the model. Stable text first so it can be cached. */
export function scanPrompt(kind: ScanKind, today: string): string {
  return [
    `Bạn đọc ảnh hoặc PDF chứng từ để nhập ${PURPOSE[kind]}`,
    'Chỉ ghi những gì thấy trên chứng từ; không đoán số liệu. Trường nào không có thì để chuỗi rỗng "" hoặc 0.',
    "- readable: false nếu đây không phải hóa đơn / biên lai hoặc không đọc được số tiền.",
    '- document_date: chép ngày đúng như ghi trên chứng từ, ví dụ "05/12/2026"; không đổi định dạng, không đảo ngày tháng.',
    ...(kind === "income"
      ? [
          '- buyer_name: tên khách hoặc đơn vị mua; khách vãng lai thì ghi "Khách lẻ". Không lấy tên bàn, tên nhóm bàn hay tên thu ngân (TN).',
        ]
      : []),
    "- document_number: ưu tiên Số HĐ; không có thì lấy mã hóa đơn.",
    "- handwriting: chép lại từng ghi chú viết tay bằng bút trên giấy, đúng như viết. Không có thì để danh sách rỗng. Không chép chữ in.",
    "- printed_total: tổng tiền cuối cùng ĐƯỢC IN (sau thuế, chiết khấu in sẵn), chưa tính ghi chú viết tay.",
    '- total_amount: số tiền thực trả cuối cùng, bằng đồng, số nguyên. Chữ viết tay được ghi sau khi in nên được ưu tiên hơn phần in: có số tiền cuối viết tay thì chép đúng số đó, không tự tính lại theo phần trăm (in 749.000, viết "giảm 10%" và "674K" thì là 674000); chỉ có "giảm 10%" thì lấy printed_total trừ 10%; không có ghi chú về tiền thì bằng printed_total. Tiền cọc viết tay ("đã cọc 875") KHÔNG phải giảm giá: vẫn ghi total_amount bằng printed_total.',
    "- Dấu chấm và dấu phẩy đều có thể là dấu phân cách hàng nghìn: 1.250.000 là 1250000, 599,000 là 599000. Viết tắt: 539K là 539000, 1tr2 là 1200000.",
    '- summary: mô tả ngắn bằng tiếng Việt (tối đa 120 ký tự), ví dụ "Mua hải sản cho nhà hàng".',
    '- category, department, payment_method: chọn đúng một giá trị trong danh sách cho phép nếu chứng từ cho thấy rõ; nếu không chắc thì để "".',
    '- payment_method: ghi chú viết tay được ưu tiên hơn phần in. "CK" đứng riêng là chuyển khoản, "TM" là tiền mặt; "CK" đi kèm số phần trăm là chiết khấu, không phải cách trả tiền. Không nhìn thấy chữ nào nói về cách trả tiền thì để "", và không ghi "CK" hay "TM" vào handwriting.',
    ...(kind === "income"
      ? [
          `- lines: các dòng hàng / dịch vụ (tối đa ${MAX_LINES}). description: chép đúng tên món / dịch vụ, không kèm số lượng hay giá. kind: room (tiền phòng), service (dịch vụ, hàng hóa), discount (giảm giá, unit_price là số dương), other. unit_price là đơn giá đã gồm thuế nếu chứng từ chỉ ghi giá gồm thuế. Chiết khấu / giảm giá được in (kể cả ở phần tổng) phải ghi thành một dòng discount. Chỉ ghi các dòng được in; không thêm dòng cho giảm giá viết tay.`,
          '- room: tên hoặc số phòng khách ở, thường in ở dòng "Bàn" trước dấu gạch ngang: "Bàn: VIP 2 - PHÒNG VIP" là "VIP 2", "Bàn: PHÒNG 2 - PHÒNG THƯỜNG" là "Phòng 2". Bàn ăn, "GROUP", "KHÁCH LẺ" không phải phòng: để "".',
          '- lines.category: nguồn thu của TỪNG dòng, vì một hóa đơn có thể gồm cả tiền phòng và đồ ăn. Lưu trú, thuê phòng, thêm giờ, trả phòng muộn, thêm người là tiền phòng. Món ăn, trái cây, và đồ uống gọi kèm món ăn là nhà hàng. Xét theo tên món, không theo tên bàn (bàn "Phòng VIP" không có nghĩa là tiền phòng). Dòng giảm giá để "".',
        ]
      : [
          `- lines: các dòng hàng / dịch vụ (tối đa ${MAX_LINES}). Mỗi dòng là MỘT chuỗi "tên|số lượng|đơn vị|đơn giá|thành tiền", tiền là số nguyên bằng đồng viết liền, ví dụ "Giá hẹ|2|kg|14000|28000". Phần không ghi trên giấy thì để trống, ví dụ "Cà rốt||||9000". Tên chép đúng như ghi, không kèm số lượng hay giá.`,
          '- Số lượng, đơn giá và thành tiền chép độc lập, KHÔNG tự tính lại hay sửa cho khớp nhau: "6 cây, 32/1 cây, 190K" là "6|cây|32000|190000". Các dòng cộng lại không khớp dòng "Tổng" thì vẫn chép đúng như ghi. Thuế, phí vận chuyển cộng thêm ngoài giá các món là một dòng riêng. Chiết khấu / giảm giá được in (kể cả ở phần tổng) là một dòng có thành tiền âm; không thêm dòng cho giảm giá viết tay.',
          // A purchase book filled in by hand, often several days a page (FR-F16).
          '- Sổ / bảng kê mua hàng kẻ bảng, điền bằng tay (cột ngày mua, tên mặt hàng, số lượng, đơn giá, tổng giá): MỖI NGÀY trong cột ngày là một chứng từ riêng, kể cả khi nằm chung một trang. Dòng để trống ngày thuộc ngày ghi gần nhất phía trên. Phải ghi đủ mọi ngày, kể cả ngày nằm sau dòng "Tổng" của ngày khác.',
          '- Với sổ này: lines là các dòng hàng viết tay của ngày đó, không ghi dòng "Tổng"; đơn giá viết tắt theo nghìn (14/1kg là 14000); total_amount là dòng "Tổng" của ngày đó, chép đúng như viết; ngày không có dòng "Tổng" thì cộng tổng giá các dòng của ngày. printed_total = 0. handwriting chỉ chép cột Ghi chú và chữ viết ngoài bảng (ví dụ "CK"); không chép ngày, tên hàng, số lượng, giá.',
          "- Tên hàng viết tay thường là thực phẩm đi chợ (rau, củ, thịt, cá, gia vị, ví dụ: giá hẹ, hành tím, đậu phộng, trái thơm, bơ thực vật, sữa chua), nhưng cũng có đồ dùng và khoản chi khác (xăng, rác, in ấn, phí gửi hàng): đọc kỹ từng chữ và dấu để ra tên có nghĩa, không đổi thành món ăn khi chữ viết không phải vậy.",
        ]),
    "- warnings: ghi chú ngắn bằng tiếng Việt cho chỗ mờ hoặc bị che. Không cần so tổng các dòng với tổng tiền.",
    "Viết JSON gọn trên một dòng, không xuống dòng hay thụt lề.",
    `Hôm nay là ${today}.`,
  ].join("\n");
}

// ---------------------------------------------------------------- Normalising the answer

/** An income source found on the receipt; the category may be unknown. */
export type ScanPart = Omit<IncomePart, "category_id"> & {
  category_id?: string;
};

/** Form values filled from a scan; any field may be missing. */
export type ScanResult = {
  kind: ScanKind;
  /** Receipt number, to tell several receipts in one photo apart (FR-F14). */
  document_number?: string;
  date?: string;
  amount?: number;
  description?: string;
  supplier_name?: string;
  /** What was bought, with prices; expenses only (FR-E06). */
  items?: ExpenseItem[];
  category_id?: string;
  department_id?: string;
  payment_method_id?: string;
  account_id?: string;
  /** Set when an income covers several sources (FR-F09); adds up to amount. */
  parts?: ScanPart[];
  warnings: string[];
};

export type ScanState =
  | { ok: true; data: ScanResult; message?: undefined }
  | { ok?: false; data?: undefined; message: string };

/**
 * For each file sent, one state per receipt found in it (at least one), or a
 * message when nothing could be read.
 */
export type ScanBatchState =
  | { results: ScanState[][]; message?: undefined }
  | {
      results?: undefined;
      message: string;
      /** The next request would fail too: do not send more files. */
      stop: boolean;
    };

const clean = (value: unknown, max = 200) =>
  typeof value === "string"
    ? value.replace(/\s+/g, " ").trim().slice(0, max)
    : "";

/** "lưu trú thêm giờ" → "Lưu trú thêm giờ"; the rest stays as read. */
const capitalize = (text: string) =>
  text.charAt(0).toLocaleUpperCase("vi-VN") + text.slice(1);

const fold = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .trim();

/** Id of the option with this name (accents and case ignored). */
export function matchOption(
  options: Option[],
  name: unknown,
): string | undefined {
  const wanted = fold(clean(name));
  if (!wanted) return undefined;
  return options.find((option) => fold(option.name) === wanted)?.id;
}

function readAmount(value: unknown): number | undefined {
  const amount = typeof value === "number" ? Math.round(value) : NaN;
  return amount > 0 && amount <= MAX_AMOUNT ? amount : undefined;
}

/**
 * Reads the date as printed, day first ("05/12/2026", "9/12/26", "ngày 5
 * tháng 12 năm 2026"). Done here because the model sometimes swaps day and
 * month when it converts the date itself.
 */
function toIsoDate(text: string): string {
  const iso = /(?<!\d)(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})(?!\d)/.exec(text);
  const local =
    /(?<!\d)(\d{1,2})\s*(?:[/.-]|tháng)\s*(\d{1,2})\s*(?:[/.-]|năm)\s*(\d{4}|\d{2})(?!\d)/i.exec(
      text,
    );
  const [year, month, day] = iso
    ? [iso[1], iso[2], iso[3]]
    : local
      ? [local[3].padStart(4, "20"), local[2], local[1]]
      : ["", "", ""];
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

/** A real calendar date not far in the future (a misread year is common). */
function readDate(value: unknown, today: string): string | undefined {
  const date = toIsoDate(clean(value, 60).normalize("NFC"));
  if (!isIsoDate(date)) return undefined;
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return undefined;
  if (parsed.toISOString().slice(0, 10) !== date) return undefined;
  const limit = new Date(`${today}T00:00:00Z`);
  limit.setUTCDate(limit.getUTCDate() + 31);
  if (parsed > limit || date < "2000-01-01") return undefined;
  return date;
}

/** "14000", "14.000", "14K" and "0,5" as numbers; anything else is 0. */
function lineNumber(text: string): number {
  const match = /^(-?[\d.,]+)\s*(k?)\s*đ?$/i.exec(text);
  if (!match) return 0;
  const value = Number(
    match[1].replace(/[.,](?=\d{3}(?!\d))/g, "").replace(",", "."),
  );
  return Number.isFinite(value) ? value * (match[2] ? 1000 : 1) : 0;
}

/**
 * "Giá hẹ|2|kg|14000|28000": name, quantity, unit, unit price, line total.
 * Parts that are not on the paper are empty; a negative total is a discount.
 */
function parseExpenseLine(text: string): Record<string, unknown> {
  const [description, quantity = "", unit = "", price = "", total = ""] = text
    .split("|")
    .map((part) => part.trim());
  const unit_price = lineNumber(price);
  const amount = lineNumber(total);
  return {
    kind: amount < 0 || unit_price < 0 ? "discount" : "service",
    description,
    quantity: /^\d+[.,]\d+$/.test(quantity)
      ? Number(quantity.replace(",", ".")) // "1,125" kg, never thousands
      : lineNumber(quantity),
    unit,
    unit_price,
    amount,
  };
}

type ReadLine = ReceiptLine & { category?: string; unit?: string };

function readLines(raw: unknown): ReadLine[] {
  if (!Array.isArray(raw)) return [];
  const lines: ReadLine[] = [];
  for (const item of raw.slice(0, MAX_LINES)) {
    const row =
      typeof item === "string"
        ? parseExpenseLine(item)
        : ((item ?? {}) as Record<string, unknown>);
    const kind = RECEIPT_LINE_KINDS.includes(row.kind as ReceiptLineKind)
      ? (row.kind as ReceiptLineKind)
      : "other";
    const description = clean(row.description);
    const quantity =
      typeof row.quantity === "number" &&
      row.quantity > 0 &&
      row.quantity <= 10_000
        ? Math.round(row.quantity * 100) / 100
        : 1;
    const total =
      typeof row.amount === "number" ? Math.abs(Math.round(row.amount)) : 0;
    const written = total > 0 && total <= MAX_AMOUNT ? total : undefined;
    let price =
      typeof row.unit_price === "number"
        ? Math.abs(Math.round(row.unit_price))
        : NaN;
    // The line total on the paper is what was paid: 6 at 32.000 for 190.000
    // becomes 31.666,67 each, so that nothing is lost (FR-E07).
    if (written && written !== Math.round(quantity * price)) {
      price = priceFromAmount(written, quantity);
    }
    if (!description || !(price >= 0) || price > MAX_AMOUNT) continue;
    const line: ReadLine = { kind, description, quantity, unit_price: price };
    if (clean(row.category)) line.category = clean(row.category);
    if (clean(row.unit)) line.unit = clean(row.unit, 20);
    lines.push(line);
  }
  return lines;
}

/**
 * Groups the lines by income source (FR-F09). Discounts are for the whole
 * receipt, so they are shared in proportion; the largest group takes the
 * rounding, and the groups always add up to `total`.
 */
function groupBySource(
  lines: ReadLine[],
  sources: Option[],
  total: number,
): ScanPart[] {
  const groups = new Map<string | undefined, ScanPart>();
  for (const line of lines) {
    const amount = lineAmount(line);
    if (amount <= 0) continue;
    const id = matchOption(sources, line.category);
    const group = groups.get(id);
    if (group) {
      group.amount += amount;
      group.description += `, ${line.description}`;
    } else {
      groups.set(id, {
        category_id: id,
        amount,
        description: line.description,
      });
    }
  }
  const parts = [...groups.values()];
  if (parts.length === 0) return parts;
  const gross = parts.reduce((sum, part) => sum + part.amount, 0);
  const largest = parts.reduce((a, b) => (b.amount > a.amount ? b : a));
  for (const part of parts) {
    part.amount = Math.round(part.amount * (total / gross));
  }
  largest.amount += total - parts.reduce((sum, part) => sum + part.amount, 0);
  return parts;
}

/** Income source whose description names the room (FR-F15). */
const ROOM = "Tiền phòng";

/**
 * "VIP 2 - PHÒNG VIP" → "Phòng VIP 2", "PHÒNG 2" → "Phòng 2". Empty for a
 * table or group, which the same line of the bill can also hold.
 */
function readRoom(value: unknown): string {
  const name = clean(value, 60)
    .normalize("NFC")
    .split(/\s+[-–]\s+/)[0]
    .replace(/^(?:bàn\s*:\s*)?(?:phòng\s*)?/i, "")
    .trim();
  if (!name || /^(?:ban|group|khach|thuong$|vip$)/.test(fold(name))) return "";
  return `Phòng ${name}`;
}

/** Income source whose bills list dishes. */
const RESTAURANT = "Nhà hàng";
const RESTAURANT_BILL = "Thanh toán hóa đơn nhà hàng";

/**
 * What was ordered: "Ghi chú: Lẩu hải sản, cà na x10", or "" when
 * no item was read. The same item on two lines is counted together.
 */
function itemsNote(lines: ReadLine[]): string {
  const dishes = new Map<string, { name: string; quantity: number }>();
  for (const { kind, description, quantity } of lines) {
    if (kind === "discount") continue;
    const dish = dishes.get(fold(description));
    if (dish) dish.quantity += quantity;
    else dishes.set(fold(description), { name: description, quantity });
  }
  if (dishes.size === 0) return "";
  const note = [...dishes.values()].map(({ name, quantity }) =>
    quantity === 1 ? name : `${name} x${quantity.toLocaleString("vi-VN")}`,
  );
  return `Ghi chú: ${note.join(", ")}`;
}

/** Every restaurant bill gets the same wording, then the dishes (FR-F11). */
function restaurantDescription(lines: ReadLine[]): string {
  return [RESTAURANT_BILL, itemsNote(lines)].filter(Boolean).join(" · ");
}

/**
 * What should be left of the printed total after a handwritten discount such
 * as "giảm 10%" or "bớt 70K", or undefined when no note says so clearly.
 * "CK 500K" is a transfer of 500K, not a discount.
 */
function afterDiscount(notes: string[], printed: number): number | undefined {
  for (const note of notes) {
    const match =
      /(?:giam|bot|chiet khau|ck(?=[\s\d.,]*%))\s*(\d+(?:[.,]\d+)?)\s*(%|k|nghin|ngan)/.exec(
        fold(note),
      );
    if (!match) continue;
    const value = Number(match[1].replace(",", "."));
    return match[2] === "%"
      ? printed * (1 - value / 100)
      : printed - value * 1000;
  }
}

export const NOT_READABLE =
  "Không đọc được hóa đơn từ ảnh này. Hãy chụp lại rõ hơn, đủ sáng và thẳng, hoặc nhập tay.";

/**
 * Turns the model's answer into form defaults. Anything that does not pass
 * a check is left out (and the person fills it in), never guessed.
 */
export function normalizeScan(
  raw: unknown,
  kind: ScanKind,
  catalogs: FinanceCatalogs,
  today: string,
):
  | { data: ScanResult; error?: undefined }
  | { data?: undefined; error: string } {
  if (!raw || typeof raw !== "object") return { error: NOT_READABLE };
  const scan = raw as Partial<RawScan>;
  const warnings = Array.isArray(scan.warnings)
    ? scan.warnings
        .map((w) => clean(w))
        .filter(Boolean)
        .slice(0, 5)
    : [];

  const amount = readAmount(scan.total_amount);
  const lines = readLines(scan.lines);
  if (scan.readable === false || (amount === undefined && lines.length === 0)) {
    return { error: NOT_READABLE };
  }

  const handwriting = Array.isArray(scan.handwriting)
    ? scan.handwriting
        .map((note) => clean(note, 60))
        // The label of the total in the purchase book is not a note.
        .filter(
          (note) => note && !/^(?:tong|cong|tong cong)\s*:?$/.test(fold(note)),
        )
        .slice(0, 5)
    : [];
  const printed = readAmount(scan.printed_total);
  if (handwriting.length > 0) {
    warnings.push(
      `Có ghi chú viết tay: ${handwriting.map((note) => `"${note}"`).join(", ")}. Kiểm tra số tiền và cách thanh toán.`,
    );
  }
  // The deposit may already be recorded as an income or expense of its own.
  if (handwriting.some((note) => /\bcoc\b/.test(fold(note)))) {
    warnings.push(
      "Hóa đơn có ghi tiền cọc. Nếu tiền cọc đã được ghi sổ trước đó, hãy sửa số tiền còn lại phần chưa ghi để không bị tính hai lần.",
    );
  }
  if (printed !== undefined && amount !== undefined && printed !== amount) {
    warnings.push(
      `Hóa đơn in ${formatVND(printed)}, đã điền số thực trả ${formatVND(amount)}.`,
    );
    // Handwriting is the hardest part to read: check it against itself.
    const expected = afterDiscount(handwriting, printed);
    if (
      expected !== undefined &&
      Math.abs(expected - amount) > printed * 0.01
    ) {
      warnings.push(
        `Số thực trả không khớp giảm giá viết tay (tính ra khoảng ${formatVND(Math.round(expected))}). Xem lại ảnh.`,
      );
    }
    // A discount written by hand has no printed line: add it, so that the
    // lines add up to what was really paid.
    if (
      handwriting.length > 0 &&
      printed > amount &&
      linesTotal(lines) === printed
    ) {
      lines.push({
        kind: "discount",
        description: "Giảm giá (ghi tay trên hóa đơn)",
        quantity: 1,
        unit_price: printed - amount,
      });
    }
  }

  const date = readDate(scan.document_date, today);
  if (clean(scan.document_date) && !date) {
    warnings.push("Ngày trên chứng từ không hợp lệ; đã để ngày hôm nay.");
  }

  const seller = clean(scan.seller_name, 120);
  const buyer = clean(scan.buyer_name, 120);
  const number = clean(scan.document_number, 40);
  const summary = clean(scan.summary, 160);

  const method = catalogs.paymentMethods.find(
    (m) => m.id === matchOption(catalogs.paymentMethods, scan.payment_method),
  );
  const result: ScanResult = {
    kind,
    document_number: number || undefined,
    date: date ?? today,
    amount,
    payment_method_id: method?.id,
    account_id: method?.default_account_id ?? undefined,
    warnings,
  };

  if (kind === "expense") {
    result.category_id = matchOption(catalogs.expenseCategories, scan.category);
    result.department_id = matchOption(catalogs.departments, scan.department);
    result.supplier_name = seller || undefined;
    result.description =
      [capitalize(summary || seller), number ? `HĐ ${number}` : ""]
        .filter(Boolean)
        .join(" · ") || undefined;
    if (lines.length > 0) {
      result.items = lines.map((line) => ({
        name: line.description,
        quantity: line.quantity,
        unit: line.unit ?? "",
        unit_price:
          line.kind === "discount" ? -line.unit_price : line.unit_price,
      }));
    }
  } else {
    result.category_id = matchOption(catalogs.incomeCategories, scan.category);
    const restaurantId = matchOption(catalogs.incomeCategories, RESTAURANT);
    const describe = (text: string) =>
      [text, buyer, number ? `CT ${number}` : ""].filter(Boolean).join(" · ") ||
      undefined;
    const roomId = matchOption(catalogs.incomeCategories, ROOM);
    const room = readRoom(scan.room);
    // The room comes first, so that it stands out in the list of incomes.
    const withRoom = (text: string, source: string | undefined) =>
      [room && roomId && source === roomId ? room : "", capitalize(text)]
        .filter(Boolean)
        .join(" · ");

    const total = amount ?? linesTotal(lines);
    const parts = groupBySource(lines, catalogs.incomeCategories, total);
    if (parts.length === 1) {
      result.category_id ??= parts[0].category_id;
    }
    if (parts.length <= 1) {
      const source = parts[0]?.category_id ?? result.category_id;
      result.description = describe(
        restaurantId && source === restaurantId
          ? restaurantDescription(lines)
          : withRoom(summary, source),
      );
    } else {
      result.description = describe(withRoom(summary, result.category_id));
      if (
        linesTotal(lines) === total &&
        parts.every((part) => part.amount > 0)
      ) {
        result.parts = parts.map((part) => ({
          ...part,
          description:
            describe(
              restaurantId && part.category_id === restaurantId
                ? restaurantDescription(
                    lines.filter(
                      (line) =>
                        matchOption(
                          catalogs.incomeCategories,
                          line.category,
                        ) === restaurantId,
                    ),
                  )
                : withRoom(part.description.slice(0, 160), part.category_id),
            ) ?? "",
        }));
        warnings.push(
          `Hóa đơn có ${parts.length} nguồn thu, đã tách thành ${parts.length} khoản.`,
        );
        if (lines.some((line) => line.kind === "discount")) {
          warnings.push("Giảm giá được chia theo tỷ lệ cho các khoản.");
        }
      } else {
        warnings.push(
          "Hóa đơn có nhiều nguồn thu nhưng chưa tách được vì các dòng không khớp tổng tiền. Hãy tách bằng tay.",
        );
      }
    }
  }

  // The lines are a check on the total the model read.
  if (lines.length > 0 && amount !== undefined) {
    const sum = linesTotal(lines);
    if (sum !== amount) {
      warnings.push(
        `Tổng các dòng (${formatVND(sum)}) khác tổng tiền trên chứng từ (${formatVND(amount)}). Kiểm tra lại.`,
      );
    }
  }
  if (result.amount === undefined) {
    result.amount = readAmount(linesTotal(lines));
  }

  result.warnings = [...new Set(warnings)];
  return { data: result };
}

// ---------------------------------------------------------------- Form defaults

/** Drops the fields a scan did not find, so they keep the form's own defaults. */
function compact<T extends Record<string, unknown>>(values: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
}

/**
 * The fund goes with the payment method that was read, even when it has none:
 * a transfer must not keep the cash fund the form starts with (FR-F18).
 */
const scannedAccount = (scan: ScanResult) =>
  scan.payment_method_id ? { account_id: scan.account_id } : {};

/** Expense form defaults from a scan. */
export function expenseFieldsFromScan(scan: ScanResult) {
  return {
    ...compact({
      expense_date: scan.date,
      amount: scan.amount,
      description: scan.description,
      supplier_name: scan.supplier_name,
      items: scan.items,
      category_id: scan.category_id,
      department_id: scan.department_id,
      payment_method_id: scan.payment_method_id,
    }),
    ...scannedAccount(scan),
  };
}

/** Income form defaults from a scan. */
export function incomeFieldsFromScan(scan: ScanResult) {
  return {
    ...compact({
      income_date: scan.date,
      amount: scan.amount,
      description: scan.description,
      category_id: scan.category_id,
      payment_method_id: scan.payment_method_id,
    }),
    ...scannedAccount(scan),
    // Always set, so a second scan clears the split of the first one.
    parts: scan.parts,
  };
}
