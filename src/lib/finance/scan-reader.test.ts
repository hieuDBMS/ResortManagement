import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const create = vi.fn();
vi.mock("@anthropic-ai/sdk", async (importOriginal) => {
  const real = await importOriginal<typeof import("@anthropic-ai/sdk")>();
  class FakeAnthropic {
    static AnthropicError = real.default.AnthropicError;
    static APIError = real.default.APIError;
    static AuthenticationError = real.default.AuthenticationError;
    static RateLimitError = real.default.RateLimitError;
    beta = { messages: { create } };
  }
  return { default: FakeAnthropic };
});

const { readReceipt, SCAN_MODEL, SCAN_NOT_CONFIGURED } =
  await import("@/lib/finance/scan-reader");
const { default: RealAnthropic } =
  await vi.importActual<typeof import("@anthropic-ai/sdk")>(
    "@anthropic-ai/sdk",
  );

const catalogs = {
  incomeCategories: [],
  expenseCategories: [{ id: "e", name: "Thực phẩm" }],
  departments: [],
  paymentMethods: [],
  accounts: [],
  approvalThreshold: 5_000_000,
};

const args = (mediaType: "image/jpeg" | "application/pdf" = "image/jpeg") => ({
  kind: "expense" as const,
  mediaType,
  base64: "QUJD",
  catalogs,
  today: "2026-12-17",
});

const reply = (text: string, stop_reason = "end_turn") => ({
  stop_reason,
  content: [{ type: "text", text }],
});

beforeEach(() => create.mockReset());

describe("readReceipt", () => {
  it("sends the photo with a JSON schema and returns the parsed answer", async () => {
    create.mockResolvedValue(reply('{"readable":true,"total_amount":5}'));
    expect(await readReceipt(args())).toEqual({
      data: { readable: true, total_amount: 5 },
    });

    const request = create.mock.calls[0][0];
    expect(request.model).toBe(SCAN_MODEL);
    expect(request.output_config.format.type).toBe("json_schema");
    expect(
      request.output_config.format.schema.properties.category.enum,
    ).toContain("Thực phẩm");
    expect(request.messages[0].content[0]).toEqual({
      type: "image",
      source: { type: "base64", media_type: "image/jpeg", data: "QUJD" },
    });
    expect(request.system).toContain("2026-12-17");
    expect(request).not.toHaveProperty("thinking");
    expect(request).not.toHaveProperty("temperature");
  });

  it("sends a PDF as a document block", async () => {
    create.mockResolvedValue(reply("{}"));
    await readReceipt(args("application/pdf"));
    expect(create.mock.calls[0][0].messages[0].content[0].type).toBe(
      "document",
    );
  });

  it("treats a refusal, a cut-off answer or bad JSON as a failed read", async () => {
    for (const response of [
      reply("{}", "refusal"),
      reply('{"readable":', "max_tokens"),
      reply("not json"),
    ]) {
      create.mockResolvedValueOnce(response);
      const result = await readReceipt(args());
      expect(result.error).toMatch(/Không đọc được/);
    }
  });

  it("explains a missing or wrong API key", async () => {
    create.mockRejectedValueOnce(
      new RealAnthropic.AuthenticationError(
        401,
        undefined,
        "bad key",
        new Headers(),
      ),
    );
    expect(await readReceipt(args())).toEqual({ error: SCAN_NOT_CONFIGURED });

    create.mockRejectedValueOnce(
      new RealAnthropic.AnthropicError("no credentials"),
    );
    expect(await readReceipt(args())).toEqual({ error: SCAN_NOT_CONFIGURED });
  });

  it("asks to retry later when rate limited or overloaded", async () => {
    create.mockRejectedValueOnce(
      new RealAnthropic.RateLimitError(
        429,
        undefined,
        "slow down",
        new Headers(),
      ),
    );
    expect((await readReceipt(args())).error).toMatch(/quá tải/);
    create.mockRejectedValueOnce(
      RealAnthropic.APIError.generate(
        529,
        undefined,
        "overloaded",
        new Headers(),
      ),
    );
    expect((await readReceipt(args())).error).toMatch(/quá tải/);
  });

  it("rethrows errors that are not from the API client", async () => {
    create.mockRejectedValueOnce(new TypeError("bug"));
    await expect(readReceipt(args())).rejects.toThrow("bug");
  });
});
