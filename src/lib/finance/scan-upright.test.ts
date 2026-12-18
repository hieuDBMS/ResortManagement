// @vitest-environment node
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_SCAN_MODEL, FAST_MODEL } from "@/lib/finance/gemini";
import { uprightFiles } from "@/lib/finance/scan-upright";

vi.mock("server-only", () => ({}));

const fetchMock = vi.fn();

const place = (upright: string) =>
  Response.json({
    status: "completed",
    steps: [
      {
        type: "model_output",
        content: [{ type: "text", text: JSON.stringify({ upright }) }],
      },
    ],
  });

/** A photo 40 wide and 20 high whose left half is black. */
async function photo() {
  const black = { width: 20, height: 20, channels: 3, background: "#000" };
  const image = await sharp({
    create: { width: 40, height: 20, channels: 3, background: "#fff" },
  })
    .composite([
      { input: { create: { ...black, channels: 3 } }, left: 0, top: 0 },
    ])
    .jpeg()
    .toBuffer();
  return { mediaType: "image/jpeg" as const, base64: image.toString("base64") };
}

async function look(base64: string) {
  const image = sharp(Buffer.from(base64, "base64"));
  const { data, info } = await image
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, topLeft: data[0] };
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("uprightFiles (FR-F19)", () => {
  it("turns a sideways photo upright, asking once per photo", async () => {
    const one = await photo();
    const turned = async (where: string) => {
      fetchMock.mockReset();
      fetchMock.mockResolvedValueOnce(place(where));
      const [file] = await uprightFiles([one]);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      return file;
    };
    expect(await turned("top-left")).toBe(one);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.model).toBe(FAST_MODEL);
    expect(body.store).toBe(false);
    // Clockwise: the black left half goes to the top.
    const right = await look((await turned("top-right")).base64);
    expect(right).toMatchObject({ width: 20, height: 40 });
    expect(right.topLeft).toBeLessThan(60);
    // 270°: it goes to the bottom.
    const left = await look((await turned("bottom-right")).base64);
    expect(left).toMatchObject({ width: 20, height: 40 });
    expect(left.topLeft).toBeGreaterThan(200);
  });

  it("asks the second model when the first one refuses", async () => {
    fetchMock.mockResolvedValueOnce(new Response("", { status: 503 }));
    fetchMock.mockResolvedValueOnce(place("bottom-left"));
    const one = await photo();
    expect((await uprightFiles([one]))[0]).not.toBe(one);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).model).toBe(
      DEFAULT_SCAN_MODEL,
    );
  });

  it("reads the photo as it is when the direction is not found", async () => {
    const one = await photo();
    fetchMock.mockImplementation(async () => place("middle"));
    expect((await uprightFiles([one]))[0]).toBe(one);
    fetchMock.mockRejectedValue(new DOMException("", "TimeoutError"));
    expect((await uprightFiles([one]))[0]).toBe(one);
  });

  it("asks nothing for a PDF or without a key", async () => {
    const pdf = [{ mediaType: "application/pdf" as const, base64: "QUJD" }];
    expect(await uprightFiles(pdf)).toEqual(pdf);
    vi.stubEnv("GEMINI_API_KEY", "");
    const files = [await photo()];
    expect(await uprightFiles(files)).toBe(files);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
