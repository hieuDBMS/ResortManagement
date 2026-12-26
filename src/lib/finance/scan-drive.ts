import "server-only";

import { after } from "next/server";

import { managerClient } from "@/lib/auth";
import {
  deleteScan,
  driveReady,
  leftScans,
  openScanUpload,
  takeScan,
  warmDrive,
} from "@/lib/drive/drive";
import { todayInResort } from "@/lib/finance/period";
import { SCAN_GROUP, SCAN_MAX_BYTES } from "@/lib/finance/scan";

/**
 * Photos to be read travel over the owner's Google Drive (FR-F28, ADR 0028): the browser puts
 * them there by itself, this takes them from there unchanged, and they are deleted at once.
 */

const said = (error: unknown) =>
  console.error("scan-drive:", error instanceof Error ? error.message : error);

const HOUR_MS = 3_600_000;
let swept = 0;

/** Deletes what a closed app left behind; now and then is enough. */
async function sweep() {
  if (Date.now() - swept < HOUR_MS) return;
  swept = Date.now();
  const left = await leftScans(new Date(swept - HOUR_MS));
  await Promise.all(left.map((id) => deleteScan(id).catch(said)));
}

/**
 * Addresses where the browser puts the next photos. None when Drive is not connected or does
 * not answer: the photos then come to our server, as they did before.
 */
export async function scanAddresses(
  count: unknown,
  origin: string | null,
): Promise<string[]> {
  if (!driveReady()) return [];
  if (typeof count !== "number" || !Number.isInteger(count)) return [];
  if (count < 1 || count > SCAN_GROUP) return [];
  warmDrive();
  if (!(await managerClient())) return [];
  after(() => sweep().catch(said));
  const month = todayInResort().slice(0, 7);
  try {
    // One after the other the first time: together they could make the folder twice.
    const first = await openScanUpload(month, origin);
    const rest = Array.from({ length: count - 1 }, () =>
      openScanUpload(month, origin),
    );
    return [first, ...(await Promise.all(rest))];
  } catch (error) {
    said(error);
    return [];
  }
}

export type SentScan = { id: string; type: string };

/** The photos as they were sent, or null when one of them cannot be had. */
export async function takeScans(sent: SentScan[]): Promise<File[] | null> {
  try {
    const taken = await Promise.all(
      // One byte more than allowed, so that a file that is too large is noticed as such.
      sent.map(({ id }) => takeScan(id, SCAN_MAX_BYTES + 1)),
    );
    after(() =>
      Promise.all(
        sent.map(({ id }, i) => taken[i] && deleteScan(id).catch(said)),
      ),
    );
    const files = taken.map((photo, i) => {
      if (!photo) return null;
      // Half a photo must never be read as a whole one.
      if (photo.bytes.length !== Math.min(photo.size, SCAN_MAX_BYTES + 1)) {
        return null;
      }
      return new File([photo.bytes], "photo", { type: sent[i].type });
    });
    return files.every((file) => file !== null) ? files : null;
  } catch (error) {
    said(error);
    return null;
  }
}
