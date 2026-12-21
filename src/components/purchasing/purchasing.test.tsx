import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { RequestDetail } from "@/components/purchasing/request-detail";
import { RequestEditor } from "@/components/purchasing/request-editor";
import { RequestsView } from "@/components/purchasing/requests-view";
import { readStoredDraft } from "@/lib/purchasing/draft";
import type { ProductInfo } from "@/lib/purchasing/product-page";
import { REQUEST } from "@/test/purchasing-fixtures";

const saveRequest = vi.fn();
const decideRequest = vi.fn();
vi.mock("@/app/(manager)/purchasing/actions", () => ({
  saveRequest: (data: FormData) => saveRequest(data),
  decideRequest: (...args: unknown[]) => decideRequest(...args),
  deleteRequest: vi.fn(),
}));
const fetchLinks = vi.fn();
vi.mock("@/lib/purchasing/link-client", () => ({
  LINKS_PER_CALL: 5,
  fetchLinks: (urls: string[]) => fetchLinks(urls),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const CATALOGS = { departments: [] };
const onDone = vi.fn();
const onSaved = vi.fn();
const openEditor = (request?: typeof REQUEST) =>
  render(
    <RequestEditor
      catalogs={CATALOGS}
      defaults={{ request, onSaved }}
      onClose={vi.fn()}
      onDone={onDone}
    />,
  );
const paste = (text: string) => {
  fireEvent.change(screen.getByLabelText("Dán link hoặc danh sách cần mua"), {
    target: { value: text },
  });
  fireEvent.click(screen.getByRole("button", { name: "Điền tự động" }));
};
const field = (label: string, at = 0) =>
  screen.getAllByLabelText<HTMLInputElement>(label)[at];
const sent = () =>
  JSON.parse(String((saveRequest.mock.calls[0][0] as FormData).get("request")));
const info = (name: string, unit_price: number | null): ProductInfo => ({
  name,
  unit_price,
  image_url: null,
});

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
  saveRequest.mockResolvedValue({ ok: true, id: "x", message: "Đã gửi" });
  decideRequest.mockResolvedValue({ ok: true, message: "Xong rồi" });
});

describe("filling in a request from pasted text (FR-P02)", () => {
  it("reads the page of a link without overwriting what was typed", async () => {
    let answer: (found: ProductInfo[]) => void = () => {};
    fetchLinks.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    openEditor();
    paste("10 cái khăn tắm https://shop.vn/a\nhttps://shop.vn/b");

    expect(fetchLinks).toHaveBeenCalledWith([
      "https://shop.vn/a",
      "https://shop.vn/b",
    ]);
    expect(
      screen.getByRole("button", { name: "Đang đọc link..." }),
    ).toBeDisabled();
    fireEvent.change(field("Đơn giá", 1), { target: { value: "7000" } });
    await act(async () =>
      answer([info("Tên của shop", 85_000), info("Gối nằm", 99_000)]),
    );

    expect(field("Món 1").value).toBe("Khăn tắm");
    expect(field("Đơn giá").value).toBe("85.000");
    expect(field("Món 2").value).toBe("Gối nằm");
    expect(field("Đơn giá", 1).value).toBe("7.000");

    fireEvent.click(screen.getByRole("button", { name: "Gửi đề xuất" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith("x"));
    expect(sent().items).toMatchObject([
      { name: "Khăn tắm", quantity: "10", unit: "cái", unit_price: 85_000 },
      { name: "Gối nằm", unit_price: 7_000 },
    ]);
  });

  it("says when a page gives no price, or was not reached", async () => {
    fetchLinks
      .mockResolvedValueOnce([info("Khăn", null)])
      .mockResolvedValueOnce(null);
    openEditor();
    await act(async () => paste("https://shopee.vn/a"));
    expect(screen.getByText(/Không lấy được giá/)).toBeInTheDocument();
    await act(async () => paste("https://shop.vn/b"));
    expect(screen.getByText(/Chưa đọc được link/)).toBeInTheDocument();
  });

  it("drops the answer for a link that was changed meanwhile", async () => {
    const answers: Array<(found: ProductInfo[]) => void> = [];
    fetchLinks.mockImplementation(
      () => new Promise((resolve) => answers.push(resolve)),
    );
    openEditor();
    paste("https://shop.vn/a");
    fireEvent.change(field("Link sản phẩm"), {
      target: { value: "https://shop.vn/b" },
    });
    fireEvent.blur(field("Link sản phẩm"));
    await act(async () => answers[0]([info("Cũ", 1000)]));
    expect(field("Món 1").value).toBe("");
    await act(async () => answers[1]([info("Mới", 2000)]));
    expect(field("Món 1").value).toBe("Mới");
  });

  it("offers an unsent list again", async () => {
    const { unmount } = openEditor();
    paste("Khăn mặt");
    await waitFor(() => expect(readStoredDraft()?.items).toHaveLength(1));
    unmount();
    openEditor();
    fireEvent.click(screen.getByRole("button", { name: "Dùng lại" }));
    expect(field("Món 1").value).toBe("Khăn mặt");
  });

  it("sends the version of a request that is changed", async () => {
    openEditor(REQUEST);
    fireEvent.click(screen.getByRole("button", { name: "Lưu và gửi duyệt" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(sent()).toMatchObject({ id: REQUEST.id, version: 4 });
    expect(fetchLinks).not.toHaveBeenCalled();
  });
});

describe("deciding (FR-P03)", () => {
  const open = (isManager: boolean, patch: Partial<typeof REQUEST> = {}) =>
    render(
      <RequestDetail
        request={{ ...REQUEST, ...patch }}
        catalogs={CATALOGS}
        user={{ id: "somebody", isManager }}
      />,
    );

  it("takes one tap to approve what is on screen", async () => {
    open(true);
    fireEvent.click(screen.getByRole("button", { name: "Duyệt" }));
    await screen.findByText("Xong rồi");
    expect(decideRequest).toHaveBeenCalledWith(REQUEST.id, 4, "approved");
  });

  it("asks why when rejecting", async () => {
    open(true);
    fireEvent.click(screen.getByRole("button", { name: "Từ chối" }));
    const confirm = screen.getByRole("button", { name: "Từ chối đề xuất" });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Lý do từ chối"), {
      target: { value: "Đắt" },
    });
    fireEvent.click(confirm);
    await screen.findByText("Xong rồi");
    expect(decideRequest).toHaveBeenCalledWith(
      REQUEST.id,
      4,
      "rejected",
      "Đắt",
    );
  });

  it("offers staff nothing to decide or change on another's request", () => {
    open(false);
    for (const name of ["Duyệt", "Từ chối", "Sửa", "Xóa"]) {
      expect(screen.queryByRole("button", { name })).toBeNull();
    }
    expect(
      screen.getByRole("link", { name: /Xem tại shop.vn/ }),
    ).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByText(/Chưa gồm 1 món chưa có giá/)).toBeInTheDocument();
  });

  it("shows who decided, and lets a manager take it back", () => {
    open(true, {
      status: "approved",
      decided_at: "2026-12-21T03:00:00Z",
      decided_by_name: "Sếp",
    });
    expect(screen.getByText(/bởi Sếp, 21\/12\/2026 10:00/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Bỏ duyệt" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Sửa" })).toBeNull();
  });
});

it("opens the list on what waits, and finds without accents", () => {
  const other = { ...REQUEST, id: "2", title: "Mua gối", items: [] };
  render(
    <RequestsView
      rows={[REQUEST, { ...other, status: "approved" }]}
      catalogs={CATALOGS}
    />,
  );
  expect(screen.getByText("Mua khăn cho phòng mới")).toBeInTheDocument();
  expect(screen.queryByText("Mua gối")).toBeNull();
  fireEvent.change(screen.getByLabelText("Tìm đề xuất"), {
    target: { value: "goi" },
  });
  expect(screen.getByRole("tab", { name: "Đã duyệt (1)" })).toBeInTheDocument();
  expect(
    screen.getByRole("tab", { name: "Chờ duyệt (0)" }),
  ).toBeInTheDocument();
});
