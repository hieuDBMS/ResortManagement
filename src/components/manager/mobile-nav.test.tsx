import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { MobileTabs } from "@/components/manager/mobile-nav";

let pathname = "/dashboard";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
vi.mock("next/link", () => ({
  default: ({ prefetch, ...props }: { prefetch?: unknown }) => {
    void prefetch;
    return <a {...props} />;
  },
  useLinkStatus: () => ({ pending: false }),
}));

const tabs = () => screen.getAllByRole("link").map((link) => link.textContent);

beforeEach(() => {
  pathname = "/dashboard";
});

describe("bottom bar of a phone (FR-M05)", () => {
  it("leads to the money screens, with the open one marked", () => {
    pathname = "/finance/expenses";
    render(<MobileTabs />);
    expect(tabs()).toEqual(["Tổng quan", "Báo cáo", "Thu", "Chi"]);
    expect(screen.getByRole("link", { current: "page" })).toHaveTextContent(
      "Chi",
    );
  });

  it("leads who may not read money to screens that they can use", () => {
    pathname = "/purchasing/5b0c";
    render(<MobileTabs finance={false} />);
    expect(tabs()).toEqual(["Tổng quan", "Đề xuất", "Tồn kho", "Phiếu kho"]);
    expect(screen.getByRole("link", { current: "page" })).toHaveTextContent(
      "Đề xuất",
    );
  });
});
