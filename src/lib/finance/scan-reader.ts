import "server-only";

import Anthropic from "@anthropic-ai/sdk";

import {
  scanPrompt,
  scanSchema,
  type ScanKind,
  type ScanMediaType,
} from "@/lib/finance/scan";
import type { FinanceCatalogs } from "@/lib/finance/types";

/**
 * Sends one receipt photo or PDF to Claude and returns its structured answer
 * (FR-F08). Server only: the API key never reaches the browser.
 */

export const SCAN_MODEL = "claude-opus-5-5";

export type ReadResult =
  { data: unknown; error?: undefined } | { data?: undefined; error: string };

export const SCAN_NOT_CONFIGURED =
  "Chức năng đọc hóa đơn chưa được cấu hình (thiếu ANTHROPIC_API_KEY trên máy chủ). Hãy nhập tay.";
const SCAN_BUSY =
  "Dịch vụ đọc hóa đơn đang quá tải. Thử lại sau ít phút hoặc nhập tay.";
const SCAN_FAILED = "Không đọc được hóa đơn lúc này. Thử lại hoặc nhập tay.";

let client: Anthropic | null = null;

/** One client per server process; it resolves credentials from the environment. */
function anthropic(): Anthropic {
  client ??= new Anthropic({ timeout: 90_000, maxRetries: 2 });
  return client;
}

export async function readReceipt({
  kind,
  mediaType,
  base64,
  catalogs,
  today,
}: {
  kind: ScanKind;
  mediaType: ScanMediaType;
  base64: string;
  catalogs: FinanceCatalogs;
  today: string;
}): Promise<ReadResult> {
  const file: Anthropic.Beta.BetaContentBlockParam =
    mediaType === "application/pdf"
      ? {
          type: "document",
          source: { type: "base64", media_type: mediaType, data: base64 },
        }
      : {
          type: "image",
          source: { type: "base64", media_type: mediaType, data: base64 },
        };

  try {
    const response = await anthropic().beta.messages.create({
      model: SCAN_MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: scanPrompt(kind, today),
      output_config: {
        effort: "low",
        format: { type: "json_schema", schema: scanSchema(kind, catalogs) },
      },
      messages: [
        {
          role: "user",
          content: [
            file,
            {
              type: "text",
              text: "Đọc chứng từ này và trả về JSON theo schema.",
            },
          ],
        },
      ],
    });

    if (
      response.stop_reason === "refusal" ||
      response.stop_reason === "max_tokens"
    ) {
      return { error: SCAN_FAILED };
    }
    const text = response.content
      .map((block) => (block.type === "text" ? block.text : ""))
      .join("");
    try {
      return { data: JSON.parse(text) };
    } catch {
      return { error: SCAN_FAILED };
    }
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) {
      return { error: SCAN_NOT_CONFIGURED };
    }
    if (
      error instanceof Anthropic.RateLimitError ||
      (error instanceof Anthropic.APIError && error.status === 529)
    ) {
      return { error: SCAN_BUSY };
    }
    if (error instanceof Anthropic.APIError) {
      // Includes connection errors and timeouts (APIConnectionError).
      console.error("readReceipt:", error.status, error.message);
      return { error: SCAN_FAILED };
    }
    if (error instanceof Anthropic.AnthropicError) {
      // Raised before any request is sent: no credentials on the server.
      return { error: SCAN_NOT_CONFIGURED };
    }
    throw error;
  }
}
