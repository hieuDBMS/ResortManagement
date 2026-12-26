// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SCAN_MAX_BYTES } from "@/lib/finance/scan";
import { fakeClient, type FakeClient } from "@/test/fake-supabase";

let server: FakeClient;
let later: Array<Promise<unknown>>;
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: () => server }));
vi.mock("next/server", () => ({
  after: (work: () => unknown) => void later.push(Promise.resolve(work())),
}));
const drive = {
  driveReady: vi.fn(),
  warmDrive: vi.fn(),
  openScanUpload: vi.fn(),
  takeScan: vi.fn(),
  leftScans: vi.fn(),
  deleteScan: vi.fn(),
};
vi.mock("@/lib/drive/drive", () => drive);

/** A fresh copy: it remembers when it last looked for photos left behind. */
async function scans() {
  vi.resetModules();
  return import("@/lib/finance/scan-drive");
}

beforeEach(() => {
  server = fakeClient({ isManager: true });
  later = [];
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  drive.driveReady.mockReturnValue(true);
  drive.leftScans.mockResolvedValue([]);
  drive.deleteScan.mockResolvedValue(undefined);
  let next = 0;
  drive.openScanUpload.mockImplementation(async () => `up-${++next}`);
});

describe("scanAddresses (FR-F28)", () => {
  it("gives a manager one address per photo", async () => {
    const { scanAddresses } = await scans();
    expect(await scanAddresses(3, "https://a")).toEqual([
      "up-1",
      "up-2",
      "up-3",
    ]);
    expect(drive.openScanUpload.mock.calls[0][1]).toBe("https://a");
  });

  it("gives nobody else one, and nothing for an odd request", async () => {
    const { scanAddresses } = await scans();
    for (const count of [0, 4, 1.5, "1", undefined]) {
      expect(await scanAddresses(count, null)).toEqual([]);
    }
    server = fakeClient({ isManager: false });
    expect(await scanAddresses(1, null)).toEqual([]);
    expect(drive.openScanUpload).not.toHaveBeenCalled();
  });

  it("gives none when Drive is not connected or does not answer", async () => {
    const { scanAddresses } = await scans();
    drive.openScanUpload.mockRejectedValue(new Error("full"));
    expect(await scanAddresses(2, null)).toEqual([]);
    drive.driveReady.mockReturnValue(false);
    expect(await scanAddresses(2, null)).toEqual([]);
  });

  it("deletes what was left behind, now and then", async () => {
    drive.leftScans.mockResolvedValue(["old-1", "old-2"]);
    drive.deleteScan.mockRejectedValueOnce(new Error("gone"));
    const { scanAddresses } = await scans();
    await scanAddresses(1, null);
    await scanAddresses(1, null);
    await Promise.all(later);
    expect(drive.leftScans).toHaveBeenCalledTimes(1);
    expect(drive.deleteScan.mock.calls).toEqual([["old-1"], ["old-2"]]);
  });
});

describe("takeScans (FR-F28)", () => {
  const sent = (...ids: string[]) =>
    ids.map((id) => ({ id, type: "image/png" }));
  const photo = (length: number, size = length) => ({
    bytes: new Uint8Array(length).fill(7),
    size,
  });

  it("gives the photos as they are and deletes them afterwards", async () => {
    drive.takeScan
      .mockResolvedValueOnce(photo(3))
      .mockResolvedValueOnce(photo(5));
    const { takeScans } = await scans();
    const files = await takeScans(sent("a", "b"));
    expect(files?.map(({ size, type }) => [size, type])).toEqual([
      [3, "image/png"],
      [5, "image/png"],
    ]);
    expect(new Uint8Array(await files![0].arrayBuffer())).toEqual(
      new Uint8Array([7, 7, 7]),
    );
    await Promise.all(later);
    expect(drive.deleteScan.mock.calls).toEqual([["a"], ["b"]]);
  });

  it("never gives half a photo, or a photo less", async () => {
    const { takeScans } = await scans();
    drive.takeScan.mockResolvedValueOnce(photo(3, 9));
    expect(await takeScans(sent("a"))).toBeNull();
    drive.takeScan.mockResolvedValueOnce(photo(3)).mockResolvedValueOnce(null);
    expect(await takeScans(sent("a", "b"))).toBeNull();
    drive.takeScan.mockRejectedValueOnce(new Error("down"));
    expect(await takeScans(sent("a"))).toBeNull();
    // Only what was one of these photos is deleted.
    await Promise.all(later);
    expect(drive.deleteScan.mock.calls).toEqual([["a"], ["a"]]);
  });

  it("lets a photo that is too large be told as such", async () => {
    drive.takeScan.mockResolvedValue(photo(SCAN_MAX_BYTES + 1, 9_000_000));
    const { takeScans } = await scans();
    const files = await takeScans(sent("a"));
    expect(files?.[0].size).toBe(SCAN_MAX_BYTES + 1);
    expect(drive.takeScan).toHaveBeenCalledWith("a", SCAN_MAX_BYTES + 1);
  });
});
