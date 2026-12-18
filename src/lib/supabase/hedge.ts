/**
 * How long a read may take before a second copy is sent. A normal answer
 * takes 100–150 ms; a lost network packet costs 300 ms to several seconds.
 */
export const HEDGE_AFTER_MS = 250;

/**
 * Wraps `send` so that a stalled read does not hold up the screen (ADR 0008):
 * a GET without a full answer after HEDGE_AFTER_MS is sent once more, on
 * another connection, and the first answer wins. Only GET: sending a write
 * twice could save it twice.
 */
export function hedged(send: typeof fetch): typeof fetch {
  return async (input, init) => {
    const method =
      init?.method ?? (input instanceof Request ? input.method : "GET");
    if (method.toUpperCase() !== "GET") return send(input, init);

    // Reading the body here covers a stall halfway through the answer. It also
    // lets the slower copy finish, which keeps its connection open for reuse.
    const attempt = async () => {
      const response = await send(input, init);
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
      const winner = await Promise.race([first, stalled]);
      if (winner !== "stalled") return winner;
    } finally {
      clearTimeout(timer);
    }

    const second = attempt();
    try {
      return await Promise.any([first, second]);
    } catch {
      // Both failed: report the first error, not an AggregateError.
      return first;
    }
  };
}
