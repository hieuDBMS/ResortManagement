import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import { AttendanceView } from "@/components/attendance/attendance-view";
import type { AttendanceSheet } from "@/lib/attendance/types";
import { codeId, day, id, sheetOf } from "@/test/attendance-fixtures";

const saveMarks = vi.fn();
vi.mock("@/app/(manager)/attendance/actions", () => ({
  saveMarks: (...args: unknown[]) => saveMarks(...args),
  closeMonth: vi.fn(),
  reopenMonth: vi.fn(),
  addCode: vi.fn(),
  addHoliday: vi.fn(),
  deleteHoliday: vi.fn(),
  setCodeInUse: vi.fn(),
}));
let search = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(search),
}));

const show = (sheet: AttendanceSheet = sheetOf()) =>
  render(<AttendanceView sheet={sheet} canEdit />);
const cell = (person: string, on: number) =>
  screen.getByRole("gridcell", { name: new RegExp(`^${person}, ngày ${on}:`) });

beforeEach(() => {
  search = "";
  saveMarks.mockReset();
  sessionStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
});

it("marks everybody who is left with one button, then saves", async () => {
  saveMarks.mockResolvedValue({ ok: true, message: "Đã lưu 2 ngày công." });
  show();
  // Minh has Monday off.
  fireEvent.click(screen.getByRole("button", { name: /1 X, 1 OFF/ }));
  expect(screen.getByText("2 ô chưa lưu")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText("Đã lưu 2 ngày công.")).toBeInTheDocument();
  expect(saveMarks).toHaveBeenCalledWith("2026-12", [
    expect.objectContaining({ work_date: "2026-12-21", code_id: codeId("X") }),
    expect.objectContaining({ employee_id: id(2), code_id: codeId("OFF") }),
  ]);
});

it("fills in a day off for somebody paid by the day (FR-H18)", () => {
  const pay = {
    salary: null,
    daily_wage: 240_000,
    days_off: null,
    from_month: "2026-12-01",
  };
  show(sheetOf({ payroll: { rules: null, pay: { [id(1)]: pay } } }));
  const lan = screen.getByText(/NV001/);
  expect(lan).toHaveTextContent("tính lương theo ngày");
  // Lan would be there on a Monday; a full day nobody saw would be money for nothing.
  expect(
    screen.getByRole("button", { name: "Điền 2 người còn lại (2 OFF)" }),
  ).toBeEnabled();
});

it("marks one person with a tap; the same tap again clears", () => {
  show();
  const lan = within(screen.getByRole("group", { name: "Chấm công Lan" }));
  fireEvent.click(lan.getByRole("button", { name: /^P:/ }));
  expect(lan.getByRole("button", { name: /^P:/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  fireEvent.click(lan.getByRole("button", { name: /^P:/ }));
  expect(screen.queryByText(/ô chưa lưu/)).not.toBeInTheDocument();
});

it("keeps the marks when saving fails", async () => {
  saveMarks.mockRejectedValue(new Error("network"));
  show();
  fireEvent.click(screen.getByRole("button", { name: /Điền 2 người/ }));
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText(/Mất kết nối/)).toBeInTheDocument();
  expect(screen.getByText("2 ô chưa lưu")).toBeInTheDocument();
});

it("asks which version to keep when somebody else changed a day", async () => {
  const { rerender } = show();
  const lan = within(screen.getByRole("group", { name: "Chấm công Lan" }));
  fireEvent.click(lan.getByRole("button", { name: /^P:/ }));
  rerender(
    <AttendanceView
      canEdit
      sheet={sheetOf({ days: { [id(1)]: { 21: day("X", 5) } } })}
    />,
  );
  expect(screen.getByText(/Người khác đã sửa 1 ô/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Lưu" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Lấy bản của họ" }));
  expect(screen.queryByText(/ô chưa lưu/)).not.toBeInTheDocument();
});

it("works like a spreadsheet: typing, selecting, pasting, undoing", async () => {
  search = "view=month";
  show();
  const grid = screen.getByRole("grid");
  fireEvent.pointerDown(cell("Lan", 1), { button: 0, pointerType: "mouse" });
  fireEvent.keyDown(grid, { key: "x" });
  const input = screen.getByRole("textbox", { name: "Ký hiệu" });
  fireEvent.change(input, { target: { value: "x+2" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(cell("Lan", 1)).toHaveTextContent("X+2");

  // Enter went down to Minh; two days, then a symbol from the toolbar.
  fireEvent.keyDown(grid, { key: "ArrowRight", shiftKey: true });
  fireEvent.click(
    within(screen.getByRole("toolbar")).getByRole("button", { name: /^O:/ }),
  );
  expect(cell("Minh", 2)).toHaveTextContent("O");
  fireEvent.keyDown(grid, { key: "z", ctrlKey: true });
  expect(cell("Minh", 2)).toHaveTextContent("");

  fireEvent.pointerDown(cell("Lan", 3), { button: 0, pointerType: "mouse" });
  const paste = (text: string) =>
    fireEvent.paste(grid, { clipboardData: { getData: () => text } });
  paste("X\tP\r\nKP\tX/2\r\n");
  expect(cell("Minh", 4)).toHaveTextContent("X/2");
  // One cell that cannot be read: nothing is pasted.
  paste("P\t???");
  expect(cell("Lan", 3)).toHaveTextContent("X");
  expect(screen.getByText(/Không có ký hiệu “\?\?\?”/)).toBeInTheDocument();
});

it("does not mark a closed month", () => {
  search = "view=month";
  show(
    sheetOf({
      closed_at: "2027-01-01T01:00:00Z",
      closed_by_name: "Hoa",
      days: { [id(1)]: { 1: day("X", 1) } },
    }),
  );
  fireEvent.pointerDown(cell("Lan", 1), { button: 0, pointerType: "mouse" });
  fireEvent.keyDown(screen.getByRole("grid"), { key: "Delete" });
  expect(cell("Lan", 1)).toHaveTextContent("X");
  expect(screen.queryByRole("toolbar")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Mở lại tháng" })).toBeVisible();
});

it("offers the marks again after a reload", async () => {
  const first = show();
  fireEvent.click(screen.getByRole("button", { name: /Điền 2 người/ }));
  first.unmount();
  show();
  await waitFor(() =>
    expect(screen.getByText("2 ô chưa lưu")).toBeInTheDocument(),
  );
});

it.each(["day", "month"])(
  "shows a director the %s without anything to change (FR-A09)",
  (view) => {
    search = `view=${view}`;
    render(<AttendanceView sheet={sheetOf()} canEdit={false} />);
    for (const name of [/Điền/, /Chốt công/, /^Lưu/, /^P:/]) {
      expect(screen.queryByRole("button", { name })).toBeNull();
    }
    if (view === "month") {
      expect(screen.getByRole("grid")).toHaveAttribute("aria-readonly", "true");
      expect(screen.getByRole("button", { name: "Xuất Excel" })).toBeEnabled();
    }
    fireEvent.click(screen.getByRole("button", { name: "Ký hiệu, ngày lễ" }));
    expect(screen.queryByRole("button", { name: /^(Thêm|Ẩn|Xóa)/ })).toBeNull();
  },
);
