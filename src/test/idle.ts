import { vi } from "vitest";

/** A device with nothing else to do: what waits for an idle moment runs at once (useWhenIdle). */
export function idleAtOnce() {
  vi.stubGlobal("requestIdleCallback", (task: () => void) => {
    task();
    return 1;
  });
  vi.stubGlobal("cancelIdleCallback", () => undefined);
}
