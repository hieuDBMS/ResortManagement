import { cleanUrl, MAX_PRICE } from "@/lib/purchasing/forms";
import { nameFromUrl } from "@/lib/purchasing/product-page";
import { searchText } from "@/lib/search";

/**
 * Turns pasted text into lines of a purchase request (FR-P02): product links, a
 * list as people write it in a message, or cells copied from Excel. Fixed rules
 * and no AI model: it is instant and always gives the same answer, and the person
 * sees and corrects every line before sending it.
 */

export type PastedLine = {
  name: string;
  quantity: number;
  unit: string;
  unit_price: number | null;
  url: string | null;
  note: string;
};

const UNITS =
  "cái|chiếc|chai|lon|gói|hộp|kg|ký|kí|lít|cuộn|bộ|đôi|cặp|thùng|bao|túi|tấm|cây|bình|can|mét|quyển|cuốn|ram|két|bịch|tờ|viên|con|quả|trái|lọ|tuýp|hũ|vỉ|xấp|bó|khay|ổ|block|set";
const UNIT = new RegExp(`^(?:${UNITS})$`, "i");
const NUMBER = String.raw`\d+(?:[.,]\d+)*`;
/** Not in the middle of a word or number; \b does not know "đ". */
const END = String.raw`(?![\p{L}\p{N}])`;
const START = String.raw`(?<![\p{L}\p{N}.,])`;

const GROUPED = /^\d{1,3}(?:[.,]\d{3})+$/;

/** "1.500" and "1,500" → 1500, "1,5" and "1.5" → 1.5 */
function toNumber(text: string): number | null {
  if (GROUPED.test(text)) return Number(text.replace(/[.,]/g, ""));
  const value = Number(text.replace(",", "."));
  return Number.isFinite(value) ? value : null;
}

const SCALE: Record<string, number> = {
  k: 1000,
  nghìn: 1000,
  ngàn: 1000,
  tr: 1_000_000,
  triệu: 1_000_000,
};

const CURRENCY = "vnđ|vnd|đồng|đ|₫|k|nghìn|ngàn|triệu|tr";
const PRICE = new RegExp(
  `${START}(${NUMBER})\\s*(${CURRENCY})${END}(?:\\s*/\\s*(${UNITS})${END})?`,
  "iu",
);
/** "85.000" says that it is money, unless a unit follows. */
const BARE_PRICE = new RegExp(
  `${START}(\\d{1,3}(?:[.,]\\d{3})+)(?!\\s*(?:${UNITS})${END})${END}(?:\\s*/\\s*(${UNITS})${END})?`,
  "iu",
);
/** "Nồi cơm 2 cái 850000": five digits or more at the end of a line, in whole hundreds. */
const PLAIN_PRICE = new RegExp(
  `${START}(\\d{3,7}00)(?:\\s*/\\s*(${UNITS}))?\\s*$`,
  "iu",
);

const asPrice = (value: number | null) => {
  if (value === null) return null;
  const price = Math.round(value);
  return price >= 0 && price <= MAX_PRICE ? price : null;
};

const asQuantity = (text: string) => {
  const value = toNumber(text);
  const rounded = value === null ? 0 : Math.round(value * 100) / 100;
  return rounded > 0 && rounded <= 100_000 ? rounded : null;
};

/** "85.000 ₫", "85k", "85000" as a price in VND. */
export function readMoney(text: string): number | null {
  const match = text
    .trim()
    .match(new RegExp(`^₫?\\s*(${NUMBER})\\s*(${CURRENCY})?$`, "iu"));
  if (!match) return null;
  const value = toNumber(match[1]);
  return asPrice(
    value === null ? null : value * (SCALE[match[2]?.toLowerCase()] ?? 1),
  );
}

const URLS =
  /(?:https?:\/\/|(?<![\p{L}\p{N}@./-])(?:[a-z\d-]+\.)+(?:vn|com|net|org|shop|store|asia)\/)[^\s<>"'“”]+/giu;

function takeUrls(text: string) {
  const urls: string[] = [];
  const rest = text.replace(URLS, (found) => {
    const url = cleanUrl(found.replace(/[),.;:!?\]]+$/, ""));
    if (!url) return found;
    urls.push(url);
    return " ";
  });
  return { urls, rest };
}

const tidy = (text: string) =>
  text
    .replace(/\(\s*\)|\[\s*\]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s\-–—:,;|/=₫@*•+.]+|[\s\-–—:,;|/=₫@*•+]+$/g, "")
    .trim();

/** Patterns for "how many", the clearest first. Groups: number, unit. */
const QUANTITIES = [
  `(?<![\\p{L}\\p{N}])(?:sl|số lượng)\\s*[:=]?\\s*(${NUMBER})\\s*(${UNITS})?${END}`,
  // "x10", but not "70 x 140".
  `(?<!\\d\\s*)(?<![\\p{L}\\p{N}])[x×]\\s*(${NUMBER})\\s*(${UNITS})?${END}`,
  // "10 x Khăn" and, once its price is taken out, "Khăn 10 cái x".
  `^(${NUMBER})\\s*(${UNITS})?\\s*[x×]\\s+(?=\\p{L})`,
  `${START}(${NUMBER})\\s*(${UNITS})?\\s*[x×]\\s*$`,
  // "10 cái khăn", "10 khăn".
  `^(${NUMBER})\\s+(${UNITS})${END}`,
  `^(${NUMBER})(${UNITS})${END}`,
  `^(${NUMBER})\\s+()(?=\\p{L}{2})`,
  // The last "24 chai" of the line.
  `${START}(${NUMBER})\\s*(${UNITS})${END}(?!.*${START}${NUMBER}\\s*(?:${UNITS})${END})`,
  // "Khăn tắm: 10", "Khăn tắm - 10"
  `(?:\\s[-–]|:)\\s*(${NUMBER})()\\s*$`,
].map((pattern) => new RegExp(pattern, "iu"));

/** One line of a message, without its links. */
function readText(line: string): Omit<PastedLine, "url" | "note"> {
  let rest = line
    .replace(/^\s*(?:[-–•*+▪●✓]|\d{1,3}[.)])\s+/u, "")
    // The total of the line follows from the rest.
    .replace(/=\s*[\d.,]+\s*(?:vnđ|vnd|đồng|đ|₫|k|tr)?\s*$/iu, "")
    .trim();

  let unit = "";
  let unit_price: number | null = null;
  const priced = rest.match(PRICE);
  const found = priced ?? rest.match(BARE_PRICE) ?? rest.match(PLAIN_PRICE);
  if (found) {
    unit_price = readMoney(priced ? `${priced[1]}${priced[2]}` : found[1]);
    unit = (priced ? priced[3] : found[2])?.toLowerCase() ?? "";
    rest = rest
      .replace(found[0], " ")
      .replace(/(?:đơn giá|giá)\s*[:=]?\s*(?=$|[\s,;)-])/iu, " ")
      .replace(/\s+/g, " ")
      .replace(/[\s\-–:,;|=₫@]+$/g, "")
      .trim();
  }

  let quantity = 1;
  for (const pattern of QUANTITIES) {
    const match = rest.match(pattern);
    const value = match ? asQuantity(match[1]) : null;
    if (!match || value === null) continue;
    const left = tidy(rest.replace(match[0], " "));
    if (!left) continue;
    quantity = value;
    unit = match[2]?.toLowerCase() || unit;
    rest = left;
    break;
  }
  const name = tidy(rest).slice(0, 200);
  return {
    name: name.charAt(0).toUpperCase() + name.slice(1),
    quantity,
    unit,
    unit_price,
  };
}

type Column = "name" | "quantity" | "unit" | "unit_price" | "url" | "note";

const HEADERS: Array<[Column | "skip", RegExp]> = [
  ["skip", /^(stt|tt|no\.?|thanh tien|tong( tien| cong)?)$/],
  ["unit", /^(don vi( tinh)?|dvt|unit)$/],
  ["quantity", /^(so luong|sl|qty|quantity)\b/],
  ["unit_price", /^(don gia|gia|price)\b/],
  ["url", /^(link|url|duong dan|lien ket)\b/],
  ["note", /^(ghi chu|muc dich|ly do|note)\b/],
  [
    "name",
    /^(ten|mat hang|san pham|hang hoa|vat tu|noi dung|dien giai|name)\b/,
  ],
];

/** The columns of a title row, or null when the row is not one. */
function readHeader(cells: string[]): Array<Column | "skip" | null> | null {
  const columns = cells.map((cell) => {
    const text = searchText(cell);
    return HEADERS.find(([, pattern]) => pattern.test(text))?.[0] ?? null;
  });
  return columns.filter((column) => column !== null).length >= 2 &&
    columns.includes("name")
    ? columns
    : null;
}

/** A row without titles above it: what each cell looks like. */
function guessRow(cells: string[]): PastedLine {
  const line: PastedLine = blank();
  const numbers: string[] = [];
  const texts: string[] = [];
  cells.forEach((cell) => {
    const url = takeUrls(cell);
    if (url.urls.length > 0 && !tidy(url.rest)) line.url ??= url.urls[0];
    else if (UNIT.test(cell)) line.unit ||= cell.toLowerCase();
    else if (readMoney(cell) !== null) {
      // A number before the name is the number of the row.
      if (texts.length > 0) numbers.push(cell);
    } else if (cell) texts.push(cell);
  });
  line.name = (texts[0] ?? "").slice(0, 200);
  line.note = texts.slice(1).join(", ").slice(0, 300);
  const [first, second] = numbers;
  const quantity = first === undefined ? null : asQuantity(first);
  if (second === undefined && (readMoney(first ?? "") ?? 0) >= 1000) {
    line.unit_price = readMoney(first);
  } else {
    line.quantity = quantity ?? 1;
    line.unit_price = second === undefined ? null : readMoney(second);
  }
  return line;
}

const blank = (): PastedLine => ({
  name: "",
  quantity: 1,
  unit: "",
  unit_price: null,
  url: null,
  note: "",
});

function readRow(
  cells: string[],
  header: Array<Column | "skip" | null> | null,
): PastedLine | null {
  let line = blank();
  if (header) {
    const cell = (column: Column) => cells[header.indexOf(column)] ?? "";
    line = {
      name: cell("name").slice(0, 200),
      quantity: asQuantity(cell("quantity")) ?? 1,
      unit: cell("unit").toLowerCase().slice(0, 20),
      unit_price: readMoney(cell("unit_price")),
      url: takeUrls(cell("url")).urls[0] ?? null,
      note: cell("note").slice(0, 300),
    };
    line.url ??= takeUrls(line.name).urls[0] ?? null;
    if (line.url && cleanUrl(line.name)) line.name = "";
  } else line = guessRow(cells);
  if (/^(tong|tong cong|cong|thanh tien)\b/.test(searchText(line.name))) {
    return null;
  }
  return line.name || line.url ? line : null;
}

/**
 * Whether a link on the next line shows the product just named. Its address
 * decides when it has words in it. A short link says nothing, so it only goes
 * with a name that does not end a list of names: a link on the wrong line would
 * have the wrong thing approved, a line too many is seen and deleted.
 */
function belongsTo(url: string, name: string, endsList: boolean): boolean {
  const slug = nameFromUrl(url);
  if (!slug) return !endsList;
  const words = (text: string) =>
    searchText(text).match(/(?<![a-z\d])[a-z]{2,}(?![a-z\d])/g) ?? [];
  const inSlug = new Set(words(slug));
  return words(name).some((word) => inSlug.has(word));
}

/** Every line of the text that names or links to something to buy. */
export function readPasted(text: string): PastedLine[] {
  const lines: PastedLine[] = [];
  let header: Array<Column | "skip" | null> | null = null;
  /** A name whose link may follow on the next line. */
  let waiting: PastedLine | null = null;
  /** The line before that name was a name without a link too. */
  let endsList = false;

  for (const raw of text.normalize("NFC").split(/\r\n|\r|\n/)) {
    if (!raw.trim()) {
      waiting = null;
      continue;
    }
    if (raw.includes("\t")) {
      waiting = null;
      const cells = raw.split("\t").map((cell) => cell.trim());
      const titles = readHeader(cells);
      if (titles) {
        header = titles;
        continue;
      }
      const line = readRow(cells, header);
      if (line) lines.push(line);
      continue;
    }

    const { urls, rest } = takeUrls(raw);
    // "Mua giúp em:" is a heading.
    if (urls.length === 0 && /:\s*$/.test(raw)) {
      waiting = null;
      continue;
    }
    const words = readText(rest);
    // "Link:" in front of an address is not a name.
    const named =
      /[\p{L}\p{N}]{2}/u.test(words.name) &&
      !(urls.length > 0 && /^(link|url|xem|mua tại|tại)$/iu.test(words.name));
    if (named) {
      const line = { ...words, url: urls.shift() ?? null, note: "" };
      lines.push(line);
      endsList = waiting !== null;
      waiting = line.url ? null : line;
    } else if (urls.length > 0) {
      if (waiting && belongsTo(urls[0], waiting.name, endsList)) {
        waiting.url = urls.shift()!;
      }
      waiting = null;
    }
    for (const url of urls) lines.push({ ...blank(), url });
  }
  return lines;
}

/** The rows of an Excel sheet as the text that copying them would give. */
export const sheetText = (rows: unknown[][]): string =>
  rows
    .map((row) =>
      row
        .map((cell) => {
          if (cell === null || cell === undefined) return "";
          if (cell instanceof Date) return cell.toISOString().slice(0, 10);
          // Two decimals, or 1.125 would read as one thousand.
          if (typeof cell === "number")
            return String(Math.round(cell * 100) / 100);
          return String(cell).replace(/\s+/g, " ").trim();
        })
        .join("\t"),
    )
    .join("\n");
