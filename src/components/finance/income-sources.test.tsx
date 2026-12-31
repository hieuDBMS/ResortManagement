import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { InBook } from "@/components/finance/book";
import { IncomeSources } from "@/components/finance/income-sources";

const saveIncomeSource = vi.fn();
vi.mock("@/app/(manager)/finance/actions", () => ({
  saveIncomeSource: (...args: unknown[]) => saveIncomeSource(...args),
}));

const onClose = vi.fn();
const show = () =>
  render(
    <InBook book="fish">
      <IncomeSources
        incomeCategories={[
          { id: "room", name: "Tiền phòng" },
          { id: "rice", name: "Bán lúa" },
        ]}
        hiddenIncomeCategories={[{ id: "spa", name: "Spa" }]}
        onClose={onClose}
      />
    </InBook>,
  );
const row = (name: string) => screen.getByText(name).closest("li")!;

beforeEach(() => {
  onClose.mockReset();
  saveIncomeSource.mockReset();
  saveIncomeSource.mockResolvedValue({ ok: true, id: "x", message: "Đã lưu." });
});

describe("IncomeSources (FR-F24)", () => {
  it("offers what is not on the list yet", async () => {
    show();
    const offers = within(screen.getByRole("group", { name: "Gợi ý" }));
    expect(offers.getAllByRole("button").map((b) => b.textContent)).toEqual([
      "Bán cá",
      "Bán tôm",
    ]);
    fireEvent.click(offers.getByRole("button", { name: "Bán tôm" }));
    await waitFor(() =>
      expect(saveIncomeSource).toHaveBeenCalledWith({
        book: "fish",
        name: "Bán tôm",
        is_active: true,
      }),
    );
  });

  it("changes a name in its row, but not one that rules rely on", async () => {
    show();
    expect(
      within(row("Tiền phòng")).queryByRole("button", { name: /Đổi tên/ }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Đổi tên Bán lúa" }));
    const name = screen.getByLabelText("Tên nguồn thu");
    fireEvent.change(name, { target: { value: "Bán lúa ST25" } });
    fireEvent.submit(name.closest("form")!);
    await waitFor(() => expect(name).not.toBeInTheDocument());
    expect(saveIncomeSource).toHaveBeenCalledWith({
      book: "fish",
      id: "rice",
      name: "Bán lúa ST25",
      is_active: true,
    });
    expect(screen.getByRole("status")).toHaveTextContent("Đã lưu.");
  });

  it("keeps the row open when the name was refused", async () => {
    saveIncomeSource.mockResolvedValue({ message: "Hãy chọn tên khác." });
    show();
    fireEvent.click(screen.getByRole("button", { name: "Đổi tên Bán lúa" }));
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Hãy chọn tên khác.",
    );
    expect(screen.getByLabelText("Tên nguồn thu")).toBeInTheDocument();
    // What was refused does not stay behind.
    fireEvent.click(screen.getByRole("button", { name: "Không đổi tên nữa" }));
    expect(screen.queryByText("Hãy chọn tên khác.")).not.toBeInTheDocument();
  });

  it("hides one and brings it back", async () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Ẩn Tiền phòng" }));
    await waitFor(() =>
      expect(saveIncomeSource).toHaveBeenLastCalledWith({
        book: "fish",
        id: "room",
        name: "Tiền phòng",
        is_active: false,
      }),
    );
    const back = screen.getByRole("button", { name: "Dùng lại Spa" });
    await waitFor(() => expect(back).toBeEnabled());
    fireEvent.click(back);
    await waitFor(() =>
      expect(saveIncomeSource).toHaveBeenLastCalledWith({
        book: "fish",
        id: "spa",
        name: "Spa",
        is_active: true,
      }),
    );
  });
});
