import "server-only";

/** One call to the Gemini Interactions API (ADR 0004). Server only. */

const API_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";

/** Reads incomes unless GEMINI_MODEL names another model. */
export const DEFAULT_SCAN_MODEL = "gemini-3.5-flash-lite";

/**
 * Finds which way up a photo is, and reads expenses (FR-F19). Each model has
 * a quota of its own, so each also stands in for the other.
 */
export const FAST_MODEL = "gemini-3.1-flash-lite";

export const geminiKey = () => process.env.GEMINI_API_KEY?.trim();

export type GeminiInput =
  | { type: "text"; text: string }
  | { type: "image" | "document"; mime_type: string; data: string };

/** The parts of an Interactions API response used here. */
type Interaction = {
  status?: string;
  steps?: Array<{
    type?: string;
    content?: Array<{ type?: string; text?: string }>;
  }>;
};

/** The model's answer, without its thinking steps. */
function outputText(interaction: Interaction): string {
  return (interaction.steps ?? [])
    .filter((step) => step.type === "model_output")
    .flatMap((step) => step.content ?? [])
    .map((part) => (part.type === "text" ? (part.text ?? "") : ""))
    .join("");
}

/**
 * The answer as text (empty when it was cut off or blocked), or the HTTP
 * error. Throws on a timeout or network failure.
 */
export async function askGemini({
  apiKey,
  model,
  instruction,
  input,
  schema,
  signal,
}: {
  apiKey: string;
  model: string;
  instruction?: string;
  input: GeminiInput[];
  schema: object;
  signal: AbortSignal;
}): Promise<
  | { text: string; status?: undefined }
  | { text?: undefined; status: number; detail: string }
> {
  const response = await fetch(API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      model,
      store: false, // do not keep the receipt as a stored interaction
      ...(instruction ? { system_instruction: instruction } : {}),
      input,
      response_format: { type: "text", mime_type: "application/json", schema },
    }),
    signal,
  });
  if (!response.ok) {
    return { status: response.status, detail: await response.text() };
  }
  const interaction = (await response.json()) as Interaction;
  return {
    text: interaction.status === "completed" ? outputText(interaction) : "",
  };
}
