import "@testing-library/jest-dom/vitest";

import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// With `globals: false`, Testing Library cannot register its own cleanup, so
// unmount what each test rendered before the next one starts.
afterEach(() => {
  cleanup();
});
