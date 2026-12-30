import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BillView } from "@/components/receipts/bill-view";
import { PictureOutbox } from "@/components/receipts/picture-outbox";
import { usePictures } from "@/components/receipts/use-pictures";
import type { PictureBook } from "@/lib/receipts/types";

const removePicture = vi.fn();
vi.mock("@/app/(manager)/finance/receipts/actions", () => ({
  removePicture: (...a: unknown[]) => removePicture(...a),
}));
vi.mock("@/lib/photo", () => ({ shrinkImage: async (file: File) => file }));

const PICTURE = { id: "p1", name: "bill.jpg", mime_type: "image/jpeg" };
/** What was sent stays known while the page is open: each test has its own record. */
const billOf = (id: string) => ({ id, title: "PC-1 · Nước đá" });
let sent: Array<{ records: string[] }>;

function List({
  book,
  canEdit = true,
  id = "r1",
}: {
  book: PictureBook;
  canEdit?: boolean;
  id?: string;
}) {
  const bill = billOf(id);
  const pictures = usePictures("expense", book, canEdit);
  const { label, onSelect } = pictures.action(bill);
  return (
    <>
      {pictures.badge(bill)}
      <button onClick={onSelect}>{label}</button>
      {pictures.dialog}
    </>
  );
}

beforeEach(() => {
  sent = [];
  removePicture.mockReset().mockResolvedValue({ ok: true });
  URL.createObjectURL = vi.fn(() => "blob:picture");
  URL.revokeObjectURL = vi.fn();
  window.confirm = vi.fn(() => true);
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url === "https://up/1") return Response.json({ id: "drive-file-1" });
    if (url.endsWith("/start"))
      return Response.json({ upload: "https://up/1" });
    sent.push(JSON.parse(init.body as string));
    return Response.json({ ok: true });
  });
});

describe("photos of bills in a list (FR-F26)", () => {
  it("says how many a record has and shows them", async () => {
    render(<List book={{ ready: true, byRecord: { r1: [PICTURE] } }} />);
    fireEvent.click(
      screen.getByRole("button", { name: /Xem 1 ảnh hóa đơn: PC-1/ }),
    );
    expect(screen.getByRole("dialog")).toHaveTextContent("PC-1 · Nước đá");
    expect(screen.getByAltText("Ảnh hóa đơn 1")).toHaveAttribute(
      "src",
      "/finance/receipts/p1",
    );
  });

  it("adds a photo to a record that was typed in by hand", async () => {
    render(<List id="r7" book={{ ready: true, byRecord: {} }} />);
    expect(screen.queryByText(/1 ảnh/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Thêm ảnh hóa đơn"));
    fireEvent.change(screen.getByLabelText("Chọn ảnh hóa đơn"), {
      target: { files: [new File(["x"], "bill.png", { type: "image/png" })] },
    });
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].records).toEqual(["r7"]);
    expect(await screen.findByAltText("Ảnh hóa đơn 1")).toBeInTheDocument();
  });

  it("offers no photo to add until Drive is connected, and says why", async () => {
    render(<List book={{ ready: false, byRecord: {} }} />);
    fireEvent.click(screen.getByText("Thêm ảnh hóa đơn"));
    expect(screen.getByRole("dialog")).toHaveTextContent(
      "Chưa nối Google Drive",
    );
    expect(screen.queryByText("Chụp ảnh")).not.toBeInTheDocument();
  });

  it("says in the header what waits, and does not open again by itself", async () => {
    const answer = vi.fn(async () =>
      Response.json({ problem: "later", message: "Google Drive đã đầy." }),
    );
    vi.stubGlobal("fetch", answer);
    render(
      <>
        <PictureOutbox />
        <List id="r8" book={{ ready: true, byRecord: {} }} />
      </>,
    );
    const add = async (name: string) => {
      fireEvent.click(screen.getByText(/(Thêm|Xem) ảnh hóa đơn/));
      fireEvent.change(screen.getByLabelText("Chọn ảnh hóa đơn"), {
        target: { files: [new File(["x"], name, { type: "image/png" })] },
      });
      fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
      return screen.findByRole("button", { name: "1 ảnh hóa đơn chưa gửi" });
    };
    fireEvent.click(await add("a.png"));
    expect(screen.getByRole("dialog")).toHaveTextContent(
      "Google Drive đã đầy.",
    );

    answer.mockImplementation(async () => Response.json({ ok: true }));
    fireEvent.click(screen.getByRole("button", { name: "Gửi ngay" }));
    await waitFor(() =>
      expect(screen.queryByText("a.png")).not.toBeInTheDocument(),
    );

    answer.mockImplementation(async () =>
      Response.json({ problem: "later", message: "Google Drive đã đầy." }),
    );
    await add("b.png");
    expect(screen.queryByText("b.png")).not.toBeInTheDocument();
  });

  it("only lets managers add and remove", async () => {
    render(
      <List
        canEdit={false}
        book={{ ready: true, byRecord: { r1: [PICTURE] } }}
      />,
    );
    fireEvent.click(screen.getByText("Xem ảnh hóa đơn"));
    expect(screen.queryByText("Chụp ảnh")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Bỏ ảnh 1")).not.toBeInTheDocument();
  });
});

describe("the page of one bill", () => {
  const record = {
    id: "r2",
    owner: "income" as const,
    book: "resort" as const,
    date: "2026-12-24",
    number: "PT-1",
    text: "Bàn 5",
    amount: 1_250_000,
  };

  it("shows what it is, its photos and PDF files", () => {
    render(
      <BillView
        record={record}
        pictures={[
          { ...PICTURE, id: "p2" },
          { id: "p3", name: "hoa-don.pdf", mime_type: "application/pdf" },
        ]}
        ready
        canEdit={false}
      />,
    );
    expect(screen.getByText("Bàn 5")).toBeInTheDocument();
    expect(screen.getByText("1.250.000 ₫")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /hoa-don.pdf/ })).toHaveAttribute(
      "href",
      "/finance/receipts/p3",
    );
    expect(screen.getByRole("link", { name: /Mở danh sách/ })).toHaveAttribute(
      "href",
      "/finance/incomes?month=2026-12",
    );
  });

  it("goes back to the list of its own book (FR-F29)", () => {
    render(
      <BillView
        record={{ ...record, book: "fish" }}
        pictures={[]}
        ready
        canEdit={false}
      />,
    );
    expect(screen.getByRole("link", { name: /Mở danh sách/ })).toHaveAttribute(
      "href",
      "/fish/money/incomes?month=2026-12",
    );
  });

  it("takes a photo away after asking, and says when that failed", async () => {
    removePicture.mockResolvedValueOnce({ message: "Không được." });
    render(
      <BillView
        record={record}
        pictures={[{ ...PICTURE, id: "p4" }]}
        ready
        canEdit
      />,
    );
    fireEvent.click(screen.getByLabelText("Bỏ ảnh 1"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Không được.");
    await waitFor(() =>
      expect(screen.getByLabelText("Bỏ ảnh 1")).toBeEnabled(),
    );
    fireEvent.click(screen.getByLabelText("Bỏ ảnh 1"));
    await waitFor(() =>
      expect(screen.queryByAltText("Ảnh hóa đơn 1")).not.toBeInTheDocument(),
    );
    expect(removePicture).toHaveBeenLastCalledWith("income", "r2", "p4");
  });

  it("offers to try a photo again that did not open", () => {
    render(
      <BillView
        record={record}
        pictures={[{ ...PICTURE, id: "p5" }]}
        ready
        canEdit
      />,
    );
    fireEvent.error(screen.getByAltText("Ảnh hóa đơn 1"));
    expect(screen.getByText(/Chưa mở được ảnh/)).toBeInTheDocument();
  });
});
