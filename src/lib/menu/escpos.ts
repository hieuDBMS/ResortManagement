/**
 * ESC/POS for a thermal printer (FR-Q08). The ticket is sent as a picture, not as
 * text: cheap printers have no Vietnamese, Korean or Chinese letters, but every one
 * prints black dots. No browser API here, so it is tested on its own.
 */

/** Dots across the paper: 58 mm printers have 384, 80 mm ones 576. */
export const PAPER_DOTS = { 58: 384, 80: 576 } as const;
export type PaperWidth = keyof typeof PAPER_DOTS;

const ESC = 0x1b;
const GS = 0x1d;

/** Rows per raster command: some printers take no more at once. */
const BAND_ROWS = 128;

/**
 * Black and white from RGBA pixels, eight dots to a byte, the first dot in the top bit.
 * Transparent counts as white paper.
 */
export function toBits(
  rgba: ArrayLike<number>,
  width: number,
  height: number,
  threshold = 160,
): { bytes: Uint8Array; rowBytes: number } {
  const rowBytes = Math.ceil(width / 8);
  const bytes = new Uint8Array(rowBytes * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const alpha = rgba[i + 3] / 255;
      // Luminance over white paper.
      const light =
        (0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]) * alpha +
        255 * (1 - alpha);
      if (light < threshold) {
        bytes[y * rowBytes + (x >> 3)] |= 0x80 >> (x & 7);
      }
    }
  }
  return { bytes, rowBytes };
}

/**
 * A whole print job: reset, the picture in bands (GS v 0), paper out and a cut. A
 * printer without a cutter ignores the cut.
 */
export function rasterJob(
  bits: { bytes: Uint8Array; rowBytes: number },
  height: number,
): Uint8Array<ArrayBuffer> {
  const parts: number[][] = [[ESC, 0x40]];
  for (let top = 0; top < height; top += BAND_ROWS) {
    const rows = Math.min(BAND_ROWS, height - top);
    parts.push([
      GS,
      0x76,
      0x30,
      0,
      bits.rowBytes & 0xff,
      bits.rowBytes >> 8,
      rows & 0xff,
      rows >> 8,
    ]);
    parts.push(
      Array.from(
        bits.bytes.subarray(top * bits.rowBytes, (top + rows) * bits.rowBytes),
      ),
    );
  }
  // Four lines of paper past the cutter, then a partial cut.
  parts.push([ESC, 0x64, 4, GS, 0x56, 0x42, 0]);
  return Uint8Array.from(parts.flat());
}

/** Pieces small enough for one Bluetooth write. */
export function* pieces(data: Uint8Array<ArrayBuffer>, size: number) {
  for (let start = 0; start < data.length; start += size) {
    yield data.subarray(start, start + size);
  }
}

// ------------------------------------------------------------ Fast text mode

/** Letters across the paper in the printer's own font. */
export const PAPER_COLUMNS: Record<PaperWidth, number> = { 58: 32, 80: 48 };

const SYMBOLS: Record<string, string> = {
  "→": "->",
  "✎": "*",
  "₫": "d",
  "·": "-",
  "“": '"',
  "”": '"',
  "…": "...",
};

/**
 * Plain letters the printer's own font has: Vietnamese without its marks ("Phở bò" →
 * "Pho bo"), and "?" for other scripts. The Vietnamese translation of a guest's note
 * is on the ticket too, so the kitchen still reads it.
 */
export function plainText(text: string): string {
  return Array.from(text, (letter) => SYMBOLS[letter] ?? letter)
    .join("")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7e]/g, "?");
}

type TextLine = {
  text: string;
  size: "xl" | "lg" | "md" | "sm";
  bold?: boolean;
  align?: "left" | "center" | "right";
  rule?: boolean;
  dashed?: boolean;
  right?: string;
  indent?: boolean;
};

/** Letters a row takes at the line's size: double width halves them. */
const columnsOf = (line: TextLine, paper: PaperWidth) =>
  line.size === "xl" ? PAPER_COLUMNS[paper] / 2 : PAPER_COLUMNS[paper];

/**
 * "2 x 65.000          130.000": the words at the left, the amount at the right edge.
 * Words too long for both go on their own row, the amount on the next.
 */
export function withRight(left: string, right: string, columns: number) {
  if (left.length + 1 + right.length <= columns) {
    return (
      left + " ".repeat(columns - left.length - right.length) + right + "\n"
    );
  }
  return `${left}\n${" ".repeat(Math.max(0, columns - right.length))}${right}\n`;
}

/**
 * The ticket as text (FR-Q13): some 300 bytes instead of 25 KB, so a Bluetooth printer
 * prints it in well under a second. For busy hours: no Vietnamese marks.
 */
export function textJob(
  lines: TextLine[],
  paper: PaperWidth,
): Uint8Array<ArrayBuffer> {
  const bytes: number[] = [ESC, 0x40];
  const ascii = (text: string) => {
    for (const letter of text) bytes.push(letter.charCodeAt(0));
  };
  for (const line of lines) {
    if (line.rule) {
      bytes.push(ESC, 0x61, 0, GS, 0x21, 0, ESC, 0x45, 0);
      ascii((line.dashed ? "-" : "=").repeat(PAPER_COLUMNS[paper]) + "\n");
    }
    const align = line.align === "center" ? 1 : line.align === "right" ? 2 : 0;
    // Double width and height for the place, double height for the dishes.
    const size = line.size === "xl" ? 0x11 : line.size === "lg" ? 0x01 : 0;
    const text = (line.indent ? "  " : "") + plainText(line.text);
    if (line.right) {
      bytes.push(ESC, 0x61, 0, GS, 0x21, size, ESC, 0x45, line.bold ? 1 : 0);
      ascii(withRight(text, plainText(line.right), columnsOf(line, paper)));
      continue;
    }
    bytes.push(ESC, 0x61, align, GS, 0x21, size, ESC, 0x45, line.bold ? 1 : 0);
    ascii(text + "\n");
  }
  bytes.push(ESC, 0x45, 0, GS, 0x21, 0, ESC, 0x61, 0);
  bytes.push(ESC, 0x64, 4, GS, 0x56, 0x42, 0);
  return Uint8Array.from(bytes);
}
