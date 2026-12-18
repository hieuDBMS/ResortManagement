import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SidebarNav } from "@/components/manager/sidebar-nav";

let pathname = "/dashboard";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
vi.mock("next/link", () => ({
  default: ({ prefetch, ...props }: { prefetch?: unknown }) => {
    void prefetch;
    return <a {...props} onClickCapture={(event) => event.preventDefault()} />;
  },
  useLinkStatus: () => ({ pending: false }),
}));

beforeEach(() => {
  pathname = "/dashboard";
});

describe("phone menu on a slow network (NFR-10)", () => {
  it("stays open with its spinner until the new screen is there", () => {
    const close = vi.fn();
    const { rerender } = render(<SidebarNav onNavigate={close} />);
    fireEvent.click(screen.getByRole("link", { name: "Khoản chi" }));
    expect(close).not.toHaveBeenCalled();
    pathname = "/finance/expenses";
    rerender(<SidebarNav onNavigate={close} />);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("closes at once on the screen that is already open", () => {
    const close = vi.fn();
    render(<SidebarNav onNavigate={close} />);
    fireEvent.click(screen.getByRole("link", { name: "Tổng quan" }));
    expect(close).toHaveBeenCalledTimes(1);
  });
});
