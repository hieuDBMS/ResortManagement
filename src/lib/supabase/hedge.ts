/**
 * How long a read may take before a second copy is sent. A normal answer
 * takes 100–150 ms; a lost network packet costs 300 ms to several seconds.
 */
export const HEDGE_AFTER_MS = 250;

/**
 * Longest wait for a read, both copies included (NFR-10). Without a limit a
 * dead connection holds a screen on its placeholders for minutes; with it, the
 * part says what happened and offers "Thử lại".
 */
export const READ_LIMIT_MS = 10_000;

/**
 * Wraps `send` so that a stalled read does not hold up the screen (ADR 0008):
 * a GET without a full answer after HEDGE_AFTER_MS is sent once more, on
 * another connection, and the first answer wins. Only GET: sending a write
 * twice could save it twice. For the same reason a write has no time limit here.
 */
export function hedged(send: typeof fetch): typeof fetch {
  return async (input, init) => {
    const method =
      init?.method ?? (input instanceof Request ? input.method : "GET");
    if (method.toUpperCase() !== "GET") return send(input, init);

    const giveUp = new AbortController();
    const limit = setTimeout(
      // AbortError: supabase-js sends other failures again, up to three times.
      () => giveUp.abort(new DOMException("Read took too long", "AbortError")),
      READ_LIMIT_MS,
    );
    // Not cleared after an answer: it also ends the slower copy. It must not
    // keep a script alive, though.
    (limit as { unref?: () => void }).unref?.();
    const signal = init?.signal
      ? AbortSignal.any([init.signal, giveUp.signal])
      : giveUp.signal;
    const tooLate = new Promise<never>((_, reject) =>
      giveUp.signal.addEventListener("abort", () =>
        reject(giveUp.signal.reason),
      ),
    );

    // Reading the body here covers a stall halfway through the answer. It also
    // lets the slower copy finish, which keeps its connection open for reuse.
    const attempt = async () => {
      const response = await send(input, { ...init, signal });
      const body = await response.arrayBuffer();
      return new Response(body.byteLength > 0 ? body : null, {
        status: response.status,
        statusText: response.statusText,
        headers: new Headers([...response.headers]),
      });
    };

    const first = attempt();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stalled = new Promise<"stalled">((resolve) => {
      timer = setTimeout(() => resolve("stalled"), HEDGE_AFTER_MS);
    });
    try {
      const winner = await Promise.race([first, stalled, tooLate]);
      if (winner !== "stalled") return winner;
    } finally {
      clearTimeout(timer);
    }

    const second = attempt();
    try {
      return await Promise.race([Promise.any([first, second]), tooLate]);
    } catch {
      if (giveUp.signal.aborted) throw giveUp.signal.reason;
      // Both failed: report the first error, not an AggregateError.
      return first;
    }
  };
}
