import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ExportDialog } from "@/components/finance/report/export-dialog";
import { rangeAt } from "@/lib/finance/range";

const TODAY = "2026-12-19";
const XLSX =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const request = vi.fn();
const saved: string[] = [];

beforeEach(() => {
  saved.length = 0;
  vi.stubGlobal("fetch", request);
  URL.createObjectURL = () => "blob:x";
  URL.revokeObjectURL = () => {};
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    saved.push(this.download);
  });
});
afterEach(() => {
  cleanup();
  request.mockReset();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const answer = (body: string, status: number, headers = {}) =>
  request.mockResolvedValue(new Response(body, { status, headers }));

const open = () => {
  render(
    <ExportDialog
      shown={rangeAt("month", TODAY)}
      compare="yoy"
      today={TODAY}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: /Excel/ }));
};
const pickTab = (name: string) =>
  fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0 });
const download = () =>
  fireEvent.click(screen.getByRole("button", { name: /Tải Excel|Thử lại/ }));

describe("ExportDialog", () => {
  it("downloads the quarter that was picked, with the comparison on screen", async () => {
    answer("file", 200, {
      "Content-Type": XLSX,
      "Content-Disposition": 'attachment; filename="bao-cao_2026-Q3.xlsx"',
    });
    open();
    pickTab("Quý");
    fireEvent.click(screen.getByRole("button", { name: "Quý 3" }));
    download();
    await screen.findByText(/Đã tải báo cáo Quý 3\/2026/);
    expect(request.mock.calls[0][0]).toBe(
      "/finance/reports/export?quarter=2026-Q3&compare=yoy",
    );
    expect(saved).toEqual(["bao-cao_2026-Q3.xlsx"]);
  });

  it("offers every month and every year", () => {
    open();
    expect(screen.getByRole("button", { name: "Tháng 1" })).toBeEnabled();
    pickTab("Năm");
    fireEvent.click(screen.getByRole("button", { name: "2025" }));
    expect(
      screen.getByRole("button", { name: "Tải Excel Năm 2025" }),
    ).toBeEnabled();
  });

  it("says what went wrong and saves no file", async () => {
    answer("Máy chủ dữ liệu quá chậm", 503);
    open();
    download();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Máy chủ dữ liệu quá chậm",
    );
    // Signed out: the answer is a page, not a file.
    answer("<html>", 200, { "Content-Type": "text/html" });
    download();
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Phiên đăng nhập đã hết",
      ),
    );
    expect(saved).toEqual([]);
  });
});
