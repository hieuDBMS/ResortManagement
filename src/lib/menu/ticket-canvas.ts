"use client";

import {
  PAPER_DOTS,
  rasterJob,
  toBits,
  type PaperWidth,
} from "@/lib/menu/escpos";
import type { TicketLine } from "@/lib/menu/ticket";

/**
 * Draws the ticket's lines on a canvas as wide as the paper and turns it into a print
 * job. The phone's own fonts draw every language the guest may write in.
 */

const FONT =
  "system-ui, -apple-system, 'Segoe UI', Roboto, 'Noto Sans', sans-serif";
/** Height of the letters per size, for 203 dpi (8 dots a millimetre). */
const PX: Record<TicketLine["size"], number> = {
  xl: 56,
  lg: 32,
  md: 26,
  sm: 22,
};
const MARGIN = 8;
const INDENT = 24;
/** Between the words and an amount at the right edge. */
const GAP = 16;
/** Height a rule takes, with the paper above and below it. */
const RULE_SPACE = 18;

/** Splits a text into lines that fit the width, at spaces when it can. */
function wrap(
  context: CanvasRenderingContext2D,
  text: string,
  width: number,
): string[] {
  const out: string[] = [];
  let current = "";
  // Words for languages with spaces; letters for Chinese, Japanese, Thai, Khmer.
  const parts = text.match(/\S+\s*|\s+/g) ?? [text];
  for (const part of parts) {
    const candidate = current + part;
    if (context.measureText(candidate.trimEnd()).width <= width) {
      current = candidate;
      continue;
    }
    if (current) out.push(current.trimEnd());
    current = "";
    for (const letter of Array.from(part)) {
      if (context.measureText(current + letter).width > width && current) {
        out.push(current);
        current = "";
      }
      current += letter;
    }
  }
  if (current.trim()) out.push(current.trimEnd());
  return out;
}

export function drawTicket(
  lines: TicketLine[],
  paper: PaperWidth,
): HTMLCanvasElement {
  const width = PAPER_DOTS[paper];
  const canvas = document.createElement("canvas");
  canvas.width = width;
  const context = canvas.getContext("2d")!;
  // Thin strokes fade on thermal paper: the plain text is a little heavier than 400.
  const fontOf = (line: TicketLine) =>
    `${line.bold ? 700 : 500} ${PX[line.size]}px ${FONT}`;
  const rowHeight = (line: TicketLine) => Math.round(PX[line.size] * 1.3);

  // First the size: the canvas is cleared when its height changes.
  const laid = lines.map((line) => {
    context.font = fontOf(line);
    const left = MARGIN + (line.indent ? INDENT : 0);
    // An amount keeps its column: the words beside it wrap short of it.
    const right = line.right ? context.measureText(line.right).width : 0;
    const room = width - left - MARGIN - (right ? right + GAP : 0);
    return { line, left, right, rows: wrap(context, line.text, room) };
  });
  const height =
    laid.reduce(
      (sum, { line, rows }) =>
        sum + (line.rule ? RULE_SPACE : 0) + rows.length * rowHeight(line),
      0,
    ) +
    MARGIN * 2;
  canvas.height = height;

  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  context.fillStyle = "#000";
  context.textBaseline = "top";
  let y = MARGIN;
  for (const { line, left, right, rows } of laid) {
    if (line.rule) {
      const middle = y + RULE_SPACE / 2 - 1;
      if (line.dashed) {
        for (let x = MARGIN; x < width - MARGIN; x += 12) {
          context.fillRect(x, middle, Math.min(7, width - MARGIN - x), 2);
        }
      } else {
        context.fillRect(MARGIN, middle, width - MARGIN * 2, 3);
      }
      y += RULE_SPACE;
    }
    context.font = fontOf(line);
    // The amount sits on the last row of its words, as on a printed bill.
    if (line.right) {
      const last = y + (rows.length - 1) * rowHeight(line);
      context.fillText(line.right, width - MARGIN - right, last);
    }
    for (const row of rows) {
      const measured = context.measureText(row).width;
      const x =
        line.align === "center"
          ? (width - measured) / 2
          : line.align === "right"
            ? width - MARGIN - measured
            : left;
      context.fillText(row, x, y);
      y += rowHeight(line);
    }
  }
  return canvas;
}

/** The bytes for the printer. */
export function ticketJob(
  lines: TicketLine[],
  paper: PaperWidth,
): Uint8Array<ArrayBuffer> {
  const canvas = drawTicket(lines, paper);
  const { data } = canvas
    .getContext("2d")!
    .getImageData(0, 0, canvas.width, canvas.height);
  return rasterJob(toBits(data, canvas.width, canvas.height), canvas.height);
}
