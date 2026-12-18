import "server-only";

import sharp from "sharp";

import {
  askGemini,
  DEFAULT_SCAN_MODEL,
  FAST_MODEL,
  geminiKey,
} from "@/lib/finance/gemini";
import type { ReceiptFile } from "@/lib/finance/scan-reader";

/**
 * Turns sideways photos upright before they are read (FR-F19). The same
 * handwriting that is misread sideways is read correctly upright (ADR 0004).
 */

/** Side of each small copy on the sheet. */
const TILE = 512;
const GAP = 20;

/** Longer than this and the photo is read as it is. */
const TIMEOUT_MS = 8_000;

/** For everything done to one photo here. */
const LIMIT_MS = 10_000;

/** With no answer after this long, the second model is asked as well. */
const STALL_MS = 2_000;

/** Place on the sheet of the copy turned clockwise by 0, 90, 180, 270°. */
const PLACES = ["top-left", "top-right", "bottom-left", "bottom-right"];

/** One picture with four small copies of the photo, each turned differently. */
async function turnedSheet(photo: Buffer): Promise<string> {
  const small = await sharp(photo)
    .resize({ width: TILE, height: TILE, fit: "inside" })
    .toBuffer();
  const copies = await Promise.all(
    PLACES.map(async (_, i) => ({
      input: await sharp(small)
        .rotate(i * 90)
        .toBuffer(),
      left: (i % 2) * (TILE + GAP),
      top: Math.floor(i / 2) * (TILE + GAP),
    })),
  );
  const side = 2 * TILE + GAP;
  const sheet = await sharp({
    create: { width: side, height: side, channels: 3, background: "#fff" },
  })
    .composite(copies)
    .jpeg({ quality: 80 })
    .toBuffer();
  return sheet.toString("base64");
}

/** Degrees to turn the photo clockwise, according to one model. */
async function askTurn(
  sheet: string,
  model: string,
  apiKey: string,
  signal: AbortSignal,
): Promise<number> {
  const answer = await askGemini({
    apiKey,
    model,
    input: [
      { type: "image", mime_type: "image/jpeg", data: sheet },
      {
        type: "text",
        text: "One photo is shown four times, turned four ways. In exactly one copy the text is upright and reads left to right. Where is that copy?",
      },
    ],
    schema: {
      type: "object",
      required: ["upright"],
      properties: { upright: { type: "string", enum: PLACES } },
    },
    signal,
  });
  if (answer.text === undefined) throw new Error(`HTTP ${answer.status}`);
  const { upright } = JSON.parse(answer.text) as { upright?: string };
  const place = PLACES.indexOf(upright ?? "");
  if (place < 0) throw new Error("unexpected answer");
  return place * 90;
}

/**
 * Asked for each photo on its own: with several in one request the answers
 * were often wrong. A slow or refused request goes to the second model too.
 */
async function findTurn(photo: Buffer, apiKey: string): Promise<number> {
  const sheet = await turnedSheet(photo);
  const answered = new AbortController();
  const signal = AbortSignal.any([
    answered.signal,
    AbortSignal.timeout(TIMEOUT_MS),
  ]);
  const first = askTurn(sheet, FAST_MODEL, apiKey, signal);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const second = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, STALL_MS);
    first.catch(() => resolve());
  }).then(() => askTurn(sheet, DEFAULT_SCAN_MODEL, apiKey, signal));
  try {
    return await Promise.any([first, second]);
  } finally {
    clearTimeout(timer);
    answered.abort();
  }
}

/** The photo turned upright, or the same file when it already is. */
async function uprightPhoto(
  file: ReceiptFile,
  apiKey: string,
): Promise<ReceiptFile> {
  // Without an angle, rotate() applies the camera's orientation tag.
  const photo = await sharp(Buffer.from(file.base64, "base64"))
    .rotate()
    .toBuffer();
  const turn = await findTurn(photo, apiKey);
  if (turn === 0) return file;
  const turned = await sharp(photo)
    .rotate(turn)
    .jpeg({ quality: 88 })
    .toBuffer();
  return { mediaType: "image/jpeg", base64: turned.toString("base64") };
}

/**
 * The same files with sideways photos turned upright. PDFs stay as they are,
 * and so does a photo whose direction cannot be found: reading goes on.
 */
export async function uprightFiles(
  files: ReceiptFile[],
): Promise<ReceiptFile[]> {
  const apiKey = geminiKey();
  if (!apiKey) return files;
  return Promise.all(
    files.map(async (file): Promise<ReceiptFile> => {
      if (file.mediaType === "application/pdf") return file;
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        // Covers the image work too, which has no time limit of its own.
        const late = new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("too slow")), LIMIT_MS);
        });
        return await Promise.race([uprightPhoto(file, apiKey), late]);
      } catch (error) {
        const reason = (error as Partial<Error> | null)?.message;
        console.error("uprightFiles:", reason);
        return file;
      } finally {
        clearTimeout(timer);
      }
    }),
  );
}
