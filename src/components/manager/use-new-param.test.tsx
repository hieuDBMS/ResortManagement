import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useNewParam } from "@/components/manager/use-new-param";

const at = vi.hoisted(() => ({ path: "/fish/ponds", search: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => at.path,
  useSearchParams: () => new URLSearchParams(at.search),
}));

const load = vi.fn();
function Screen({ onNew }: { onNew: (what: string) => void }) {
  useNewParam(onNew, load);
  return null;
}
function goTo(path: string, search: string) {
  Object.assign(at, { path, search });
  window.history.replaceState(null, "", `${path}?${search}`);
}

beforeEach(() => {
  load.mockClear();
  goTo("/fish/ponds", "");
});

describe("useNewParam", () => {
  it("opens the form that the address asks for, once, and clears the address", () => {
    goTo("/fish/ponds", "new=1&month=2026-12");
    const onNew = vi.fn();
    const { rerender } = render(<Screen onNew={onNew} />);
    rerender(<Screen onNew={onNew} />);
    expect(onNew).toHaveBeenCalledExactlyOnceWith("1");
    expect(load).toHaveBeenCalledWith("1");
    expect(window.location.search).toBe("?month=2026-12");
  });

  it("leaves the word for another screen alone while it is being left", () => {
    const onNew = vi.fn();
    const { rerender } = render(<Screen onNew={onNew} />);
    goTo("/fish/ponds/1", "new=feed");
    rerender(<Screen onNew={onNew} />);
    expect(onNew).not.toHaveBeenCalled();
    expect(window.location.search).toBe("?new=feed");
    // Back on its own address it listens again.
    goTo("/fish/ponds", "new=1");
    rerender(<Screen onNew={onNew} />);
    expect(onNew).toHaveBeenCalledWith("1");
  });
});
