import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_SCAN_MODEL, FAST_MODEL } from "@/lib/finance/gemini";
import { readReceipts, SCAN_NOT_CONFIGURED } from "@/lib/finance/scan-reader";

vi.mock("server-only", () => ({}));

const fetchMock = vi.fn();

const catalogs = {
  hiddenIncomeCategories: [],
  incomeCategories: [],
  expenseCategories: [{ id: "e", name: "Thực phẩm" }],
  departments: [],
  paymentMethods: [],
  accounts: [],
};

const args = (mediaType: "image/jpeg" | "application/pdf" = "image/jpeg") => ({
  kind: "expense" as const,
  files: [{ mediaType, base64: "QUJD" }],
  catalogs,
  today: "2026-12-17",
});

const reply = (text: string, status = "completed") =>
  Response.json({
    status,
    steps: [
      { type: "thought", content: [{ type: "text", text: "thinking" }] },
      { type: "model_output", content: [{ type: "text", text }] },
    ],
  });

const sentBody = () => JSON.parse(fetchMock.mock.calls[0][1].body);
const models = () =>
  fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body).model);

/** What each model says to every request; both are asked at once (FR-F28). */
type Answer = (signal: AbortSignal) => Response | Promise<Response>;
const says = (fast: Answer, other: Answer = fast) =>
  fetchMock.mockImplementation(async (_url, init) =>
    (JSON.parse(init.body).model === FAST_MODEL ? fast : other)(init.signal),
  );
const silent = () => new Promise<Response>(() => {});
const after = (ms: number, text: string) => () =>
  new Promise<Response>((resolve) =>
    setTimeout(() => resolve(reply(text)), ms),
  );
const refuses =
  (status: number, body = "") =>
  () =>
    new Response(body, { status });

/** Adds up: 2 × 100 + 3 × 50 = 350. */
const SURE = {
  file: 1,
  total_amount: 350,
  lines: ["Hẹ|2|kg|100|200", "Cà|3|kg|50|150"],
};
const receipts = (...list: object[]) => JSON.stringify({ receipts: list });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  vi.stubEnv("GEMINI_MODEL", "");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("readReceipts", () => {
  it("sends the photo with a JSON schema and returns the parsed answer", async () => {
    says(
      () => reply('{"receipts":[{"file":1,"total_amount":5}]}'),
      () => reply('{"receipts":[{"file":1,"total_amount":6}]}'),
    );
    expect(await readReceipts(args())).toEqual({
      data: [[{ file: 1, total_amount: 5 }]],
      second: [[{ file: 1, total_amount: 6 }]],
    });
    expect(models()).toEqual([FAST_MODEL, DEFAULT_SCAN_MODEL]);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).not.toContain("test-key");
    expect(init.headers["x-goog-api-key"]).toBe("test-key");
    const body = sentBody();
    expect(body.model).toBe(FAST_MODEL);
    expect(body.store).toBe(false);
    expect(body.input[0]).toEqual({
      type: "image",
      mime_type: "image/jpeg",
      data: "QUJD",
    });
    expect(body.response_format.mime_type).toBe("application/json");
    expect(
      body.response_format.schema.properties.receipts.items.properties.category
        .enum,
    ).toContain("Thực phẩm");
    expect(body.system_instruction).toContain("2026-12-17");
  });

  it("uses the model named in GEMINI_MODEL", async () => {
    vi.stubEnv("GEMINI_MODEL", "gemini-4-hydrogen");
    says(() => reply('{"receipts":[]}'));
    await readReceipts(args());
    expect(sentBody().model).toBe("gemini-4-hydrogen");
  });

  it("keeps the default model for incomes (FR-F19)", async () => {
    says(() => reply('{"receipts":[]}'));
    await readReceipts({ ...args(), kind: "income" });
    expect(sentBody().model).toBe(DEFAULT_SCAN_MODEL);
  });

  it("sends a PDF as a document", async () => {
    says(() => reply('{"receipts":[]}'));
    await readReceipts(args("application/pdf"));
    expect(sentBody().input[0].type).toBe("document");
  });

  it("treats an unfinished answer or bad JSON as a failed read", async () => {
    for (const answer of [
      () => reply("{}", "incomplete"),
      () => reply('{"readable":'),
      () => reply("{}"),
      () => reply(""),
    ]) {
      says(answer);
      expect((await readReceipts(args())).error).toMatch(/Không đọc được/);
    }
  });

  it("does not call the API without a key", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    expect(await readReceipts(args())).toEqual({
      error: SCAN_NOT_CONFIGURED,
      stop: true,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("explains a wrong API key, which Google answers with 400", async () => {
    for (const answer of [
      refuses(400, '{"reason":"API_KEY_INVALID"}'),
      refuses(403),
    ]) {
      says(answer);
      expect(await readReceipts(args())).toEqual({
        error: SCAN_NOT_CONFIGURED,
        stop: true,
      });
    }
  });

  it("reads several receipts with one request to each model (FR-F13)", async () => {
    const file = { mediaType: "image/jpeg" as const, base64: "QUJD" };
    const group = { ...args(), files: [file, file] };
    says(() => reply('{"receipts":[{"file":1},{"file":2}]}'));
    expect(await readReceipts(group)).toMatchObject({
      data: [[{ file: 1 }], [{ file: 2 }]],
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const { input, system_instruction } = sentBody();
    expect(
      input.filter((part: { type: string }) => part.type === "image"),
    ).toHaveLength(2);
    expect(system_instruction).toContain("Có 2 tệp");

    // An answer that cannot be matched to the files is not guessed at.
    for (const receipts of [
      [{ file: 1 }],
      [{ file: 1 }, { file: 3 }],
      [{ file: 1 }, { file: 2 }, {}],
      [{ file: 1 }, { file: 2 }, null],
    ]) {
      says(() => reply(JSON.stringify({ receipts })));
      expect(await readReceipts(group)).toMatchObject({ stop: false });
    }
  });

  it("returns every receipt of a photo, kept with its file (FR-F14)", async () => {
    const [a, b, c] = [
      { file: 1, document_number: "170007" },
      { file: 1, document_number: "170008" },
      { file: 2, document_number: "170011" },
    ];
    says(() => reply(receipts(a, b)));
    expect(await readReceipts(args())).toMatchObject({ data: [[a, b]] });

    const file = { mediaType: "image/jpeg" as const, base64: "QUJD" };
    says(() => reply(receipts(a, c, b)));
    expect(
      await readReceipts({ ...args(), files: [file, file] }),
    ).toMatchObject({
      data: [[a, b], [c]],
    });
  });

  it("asks each model only once when refused for quota, and says which limit", async () => {
    for (const [body, message] of [
      ['{"quotaId":"GenerateRequestsPerDayPerProject"}', /hôm nay/],
      ['{"quotaId":"GenerateRequestsPerMinutePerProject"}', /một phút/],
    ] as const) {
      fetchMock.mockReset();
      says(refuses(429, body));
      const result = await readReceipts(args());
      expect(result).toMatchObject({ stop: true });
      expect(result.error).toMatch(message);
      expect(models()).toEqual([FAST_MODEL, DEFAULT_SCAN_MODEL]);
    }
  });

  describe("two models at once (FR-F19, FR-F28)", () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());

    const settled = async (read: Promise<unknown>) => {
      let done = false;
      void read.then(() => (done = true));
      await vi.advanceTimersByTimeAsync(0);
      return done;
    };

    it("tries the main one again when both are overloaded, then gives up", async () => {
      let refused = 0;
      says(
        () =>
          refused++ === 0
            ? new Response("", { status: 503 })
            : reply(receipts(SURE)),
        refuses(503),
      );
      const recovered = readReceipts(args());
      await vi.runAllTimersAsync();
      expect(await recovered).toEqual({ data: [[SURE]], second: undefined });

      fetchMock.mockReset();
      says(refuses(503));
      const failed = readReceipts(args());
      await vi.runAllTimersAsync();
      expect(await failed).toMatchObject({ stop: true });
      expect((await failed).error).toMatch(/quá tải/);
      expect(models()).toEqual([FAST_MODEL, DEFAULT_SCAN_MODEL, FAST_MODEL]);
    });

    it("does without a model that refuses", async () => {
      for (const [fast, other] of [
        [refuses(503), after(4_000, receipts(SURE))],
        [refuses(404), after(4_000, receipts(SURE))],
        [after(4_000, receipts(SURE)), refuses(429)],
      ]) {
        fetchMock.mockReset();
        says(fast, other);
        const read = readReceipts(args());
        await vi.advanceTimersByTimeAsync(4_000);
        expect(await read).toEqual({ data: [[SURE]], second: undefined });
        expect(fetchMock).toHaveBeenCalledTimes(2);
      }
    });

    it("waits a little for the second one, longer when figures do not add up", async () => {
      const doubtful = { ...SURE, total_amount: 380 };
      for (const [receipt, ms] of [
        [SURE, 3_000],
        [doubtful, 9_000],
      ] as const) {
        for (const answers of [
          [after(2_000, receipts(receipt)), silent],
          [silent, after(2_000, receipts(receipt))],
        ]) {
          fetchMock.mockReset();
          says(answers[0], answers[1]);
          const read = readReceipts(args());
          await vi.advanceTimersByTimeAsync(2_000 + ms - 100);
          expect(await settled(read)).toBe(false);
          await vi.advanceTimersByTimeAsync(100);
          expect(await read).toEqual({ data: [[receipt]] });
          // The slow one is not waited for any longer.
          expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true);
        }
      }
    });

    it("gives the main model's reading first, whoever was quicker", async () => {
      const other = { ...SURE, document_number: "2" };
      says(after(3_000, receipts(SURE)), after(1_000, receipts(other)));
      const read = readReceipts(args());
      await vi.advanceTimersByTimeAsync(3_000);
      expect(await read).toEqual({ data: [[SURE]], second: [[other]] });
    });

    it("gives up after a while when no model ever answers (FR-F20)", async () => {
      says(silent);
      const read = readReceipts(args());
      await vi.advanceTimersByTimeAsync(42_000);
      expect(await read).toMatchObject({ stop: true });
      expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true);
    });

    it("stops both when the reading is no longer wanted", async () => {
      says(silent);
      const wanted = new AbortController();
      const read = readReceipts({ ...args(), signal: wanted.signal });
      wanted.abort();
      expect((await read).error).toMatch(/Không đọc được/);
      for (const [, init] of fetchMock.mock.calls) {
        expect(init.signal.aborted).toBe(true);
      }
    });

    it("does not repeat a request that timed out", async () => {
      says(() => {
        throw new DOMException("timed out", "TimeoutError");
      });
      expect((await readReceipts(args())).error).toMatch(/quá tải/);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
  });

  it("reports other request and network errors as a failed read", async () => {
    says(refuses(404));
    expect((await readReceipts(args())).error).toMatch(/Không đọc được/);
    says(() => {
      throw new TypeError("fetch failed");
    });
    expect((await readReceipts(args())).error).toMatch(/Không đọc được/);
  });
});
