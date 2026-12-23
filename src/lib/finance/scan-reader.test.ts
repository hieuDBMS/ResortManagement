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
    fetchMock.mockResolvedValue(
      reply('{"receipts":[{"file":1,"total_amount":5}]}'),
    );
    expect(await readReceipts(args())).toEqual({
      data: [[{ file: 1, total_amount: 5 }]],
    });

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
    fetchMock.mockResolvedValue(reply('{"receipts":[]}'));
    await readReceipts(args());
    expect(sentBody().model).toBe("gemini-4-hydrogen");
  });

  it("keeps the default model for incomes (FR-F19)", async () => {
    fetchMock.mockResolvedValue(reply('{"receipts":[]}'));
    await readReceipts({ ...args(), kind: "income" });
    expect(sentBody().model).toBe(DEFAULT_SCAN_MODEL);
  });

  it("sends a PDF as a document", async () => {
    fetchMock.mockResolvedValue(reply('{"receipts":[]}'));
    await readReceipts(args("application/pdf"));
    expect(sentBody().input[0].type).toBe("document");
  });

  it("treats an unfinished answer or bad JSON as a failed read", async () => {
    for (const response of [
      reply("{}", "incomplete"),
      reply('{"readable":'),
      reply("{}"),
      reply(""),
    ]) {
      fetchMock.mockResolvedValueOnce(response);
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
    for (const response of [
      new Response('{"reason":"API_KEY_INVALID"}', { status: 400 }),
      new Response("", { status: 403 }),
    ]) {
      fetchMock.mockResolvedValueOnce(response);
      expect(await readReceipts(args())).toEqual({
        error: SCAN_NOT_CONFIGURED,
        stop: true,
      });
    }
  });

  it("reads several receipts with one request (FR-F13)", async () => {
    const file = { mediaType: "image/jpeg" as const, base64: "QUJD" };
    const group = { ...args(), files: [file, file] };
    fetchMock.mockResolvedValueOnce(
      reply('{"receipts":[{"file":1},{"file":2}]}'),
    );
    expect(await readReceipts(group)).toEqual({
      data: [[{ file: 1 }], [{ file: 2 }]],
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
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
      fetchMock.mockResolvedValueOnce(reply(JSON.stringify({ receipts })));
      expect(await readReceipts(group)).toMatchObject({ stop: false });
    }
  });

  it("returns every receipt of a photo, kept with its file (FR-F14)", async () => {
    const [a, b, c] = [
      { file: 1, document_number: "170007" },
      { file: 1, document_number: "170008" },
      { file: 2, document_number: "170011" },
    ];
    fetchMock.mockResolvedValueOnce(
      reply(JSON.stringify({ receipts: [a, b] })),
    );
    expect(await readReceipts(args())).toEqual({ data: [[a, b]] });

    const file = { mediaType: "image/jpeg" as const, base64: "QUJD" };
    fetchMock.mockResolvedValueOnce(
      reply(JSON.stringify({ receipts: [a, c, b] })),
    );
    expect(await readReceipts({ ...args(), files: [file, file] })).toEqual({
      data: [[a, b], [c]],
    });
  });

  it("asks each model only once when refused for quota, and says which limit", async () => {
    for (const [body, message] of [
      ['{"quotaId":"GenerateRequestsPerDayPerProject"}', /hôm nay/],
      ['{"quotaId":"GenerateRequestsPerMinutePerProject"}', /một phút/],
    ] as const) {
      fetchMock.mockReset();
      fetchMock.mockImplementation(
        async () => new Response(body, { status: 429 }),
      );
      const result = await readReceipts(args());
      expect(result).toMatchObject({ stop: true });
      expect(result.error).toMatch(message);
      const models = fetchMock.mock.calls.map(
        ([, init]) => JSON.parse(init.body).model,
      );
      expect(models).toEqual([FAST_MODEL, DEFAULT_SCAN_MODEL]);
    }
  });

  it("tries again when Gemini is overloaded, then gives up", async () => {
    vi.useFakeTimers();
    try {
      fetchMock.mockResolvedValueOnce(new Response("", { status: 503 }));
      fetchMock.mockResolvedValueOnce(reply('{"receipts":[]}'));
      const recovered = readReceipts(args());
      await vi.runAllTimersAsync();
      expect(await recovered).toEqual({ data: [[]] });

      fetchMock.mockReset();
      fetchMock.mockImplementation(
        async () => new Response("", { status: 503 }),
      );
      const refused = readReceipts(args());
      await vi.runAllTimersAsync();
      expect(await refused).toMatchObject({ stop: true });
      expect((await refused).error).toMatch(/quá tải/);
      expect(fetchMock).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it("asks the other model at once when the main one is overloaded (FR-F19)", async () => {
    fetchMock.mockResolvedValueOnce(new Response("", { status: 503 }));
    fetchMock.mockResolvedValueOnce(reply('{"receipts":[{"file":1}]}'));
    expect(await readReceipts(args())).toEqual({ data: [[{ file: 1 }]] });
    const models = fetchMock.mock.calls.map(
      ([, init]) => JSON.parse(init.body).model,
    );
    expect(models).toEqual([FAST_MODEL, DEFAULT_SCAN_MODEL]);
  });

  it("takes the first answer when the main model is silent (FR-F19)", async () => {
    vi.useFakeTimers();
    try {
      for (const helperReads of [true, false]) {
        fetchMock.mockReset();
        let answerMain: (response: Response) => void = () => {};
        fetchMock.mockReturnValueOnce(
          new Promise<Response>((resolve) => (answerMain = resolve)),
        );
        fetchMock.mockResolvedValueOnce(
          helperReads
            ? reply('{"receipts":[{"file":1}]}')
            : new Response("", { status: 429 }),
        );
        const read = readReceipts(args());
        await vi.advanceTimersByTimeAsync(3_400);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        await vi.advanceTimersByTimeAsync(200);
        expect(fetchMock).toHaveBeenCalledTimes(2);
        // A helper without quota does not end the wait for the main model.
        if (!helperReads) answerMain(reply('{"receipts":[{"file":1}]}'));
        expect(await read).toEqual({ data: [[{ file: 1 }]] });
        expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true);
        expect(fetchMock).toHaveBeenCalledTimes(2);
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it("gives up after a while when no model ever answers (FR-F20)", async () => {
    vi.useFakeTimers();
    try {
      fetchMock.mockImplementation(() => new Promise(() => {}));
      const read = readReceipts(args());
      await vi.advanceTimersByTimeAsync(42_000);
      expect(await read).toMatchObject({ stop: true });
      expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not repeat a request that timed out", async () => {
    fetchMock.mockRejectedValueOnce(
      new DOMException("timed out", "TimeoutError"),
    );
    expect((await readReceipts(args())).error).toMatch(/quá tải/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reports other request and network errors as a failed read", async () => {
    fetchMock.mockResolvedValueOnce(new Response("", { status: 404 }));
    expect((await readReceipts(args())).error).toMatch(/Không đọc được/);
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect((await readReceipts(args())).error).toMatch(/Không đọc được/);
  });
});
