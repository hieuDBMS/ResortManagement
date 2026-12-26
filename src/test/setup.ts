import "@testing-library/jest-dom/vitest";

import { cleanup, configure } from "@testing-library/react";
import { afterEach } from "vitest";

// A busy computer needs more than the usual second to show a form that loads on demand.
configure({ asyncUtilTimeout: 3000 });

// With `globals: false`, Testing Library cannot register its own cleanup, so
// unmount what each test rendered before the next one starts.
afterEach(() => {
  cleanup();
});
