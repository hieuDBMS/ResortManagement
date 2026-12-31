import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CropScreen } from "@/components/ponds/crop-view";
import { LogbookPaper } from "@/components/ponds/logbook";
import { PondsView } from "@/components/ponds/ponds-view";
import { logbookOf } from "@/lib/ponds/log";
import type { Entry, LotSale } from "@/lib/ponds/types";
import { cropView, farmViews } from "@/lib/ponds/view";
import { cropBoard, kindTotal, POND, reading } from "@/test/pond-fixtures";

const { saveEntry, push, search } = vi.hoisted(() => ({
  saveEntry: vi.fn(),
  push: vi.fn(),
  search: { value: "" },
}));
vi.mock("@/app/(manager)/fish/ponds/actions", () => ({
  saveEntry: (form: FormData) => saveEntry(Object.fromEntries(form)),
  savePond: vi.fn(),
  startCrop: vi.fn(),
  saveStocking: vi.fn(),
  endCrop: vi.fn(),
  reopenCrop: vi.fn(),
  deleteCrop: vi.fn(),
  deleteEntry: vi.fn(),
  removePond: vi.fn(),
  reusePond: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/fish/ponds",
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(search.value),
}));

const TODAY = "2027-03-11";
const entries: Entry[] = [
  {
    id: "e2",
    kind: "feed",
    day: "2027-03-10",
    at: "07:30",
    item: "Cám viên 30%",
    amount: 12,
    unit: "kg",
    unit_price: 15_000,
    updated_at: "v2",
  },
  {
    id: "e1",
    kind: "loss",
    day: "2027-02-01",
    fish_count: 20,
    note: "Nổi đầu",
    updated_at: "v1",
  },
];
const board = cropBoard({
  totals: {
    feed: kindTotal({ kg: 200, money: 3_000_000 }),
    loss: kindTotal({ fish: 20 }),
  },
  days: [{ day: "2027-03-10", feed: 12, dead: 0 }],
  samples: [{ day: "2027-03-09", fish: 40, kg: 2.56 }],
  water: [
    reading("2027-03-10", "08:00:00", { ph: 6 }),
    reading(TODAY, "08:00:00", { ph: 7.8 }),
  ],
  latest: { ph: { value: 7.8, day: TODAY, at: "08:00:00" } },
});
const lot: LotSale = {
  id: "11111111-1111-4111-8111-111111111111",
  label: "Lái A · 11/03/2027",
  day: TODAY,
  kg: 1500,
  money: 45_000_000,
  pond: "ao 1",
};

function show({
  canWrite = true,
  values = board,
  hour = 9,
}: { canWrite?: boolean; values?: typeof board; hour?: number } = {}) {
  return render(
    <CropScreen
      view={cropView(values, POND, {
        today: TODAY,
        hour,
        isFirst: false,
        lots: [lot],
      })}
      entries={entries}
      lots={[lot]}
      freeLots={[lot]}
      isFirst={false}
      today={TODAY}
      canWrite={canWrite}
    />,
  );
}
/** The buttons that write: the log's filter has chips with the same names. */
const buttons = (name: string | RegExp) =>
  screen
    .queryAllByRole("button", { name })
    .filter((button) => !button.closest('[aria-label="Lọc nhật ký"]'));
const press = (name: string | RegExp) => {
  const [button, ...others] = buttons(name);
  expect(others).toEqual([]);
  fireEvent.click(button);
};
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label, { selector: "input" }), {
    target: { value },
  });
const sent = async () => {
  await waitFor(() => expect(saveEntry).toHaveBeenCalled());
  return saveEntry.mock.calls.at(-1)![0];
};

beforeEach(() => {
  saveEntry.mockReset().mockResolvedValue({ ok: true, message: "Đã ghi." });
  push.mockReset();
  search.value = "";
});

describe("a crop on the screen", () => {
  it("says at once whether a reading is good (FR-N05)", async () => {
    show();
    press("Đo nước");
    type("pH", "6,1");
    expect(screen.getByText("Quá thấp")).toBeInTheDocument();
    type("pH", "7.9");
    expect(screen.queryByText("Quá thấp")).not.toBeInTheDocument();
    press("Ghi nhật ký");
    expect(await sent()).toMatchObject({
      kind: "water",
      ph: "7.9",
      crop_id: board.crop.id,
      day: TODAY,
    });
    expect(await screen.findByText("Đã ghi.")).toBeInTheDocument();
  });

  it("offers the feed of last time and what is left for today (FR-N06)", async () => {
    show();
    press("Cho ăn");
    expect(screen.getByLabelText("Thức ăn")).toHaveValue("Cám viên 30%");
    expect(screen.getByLabelText("Giá 1 kg")).toHaveValue("15.000");
    press(/^Cả ngày/);
    press(/^Ghi nhật ký/);
    const form = await sent();
    expect(form).toMatchObject({ item: "Cám viên 30%", unit_price: "15000" });
    expect(Number(form.amount.replace(",", "."))).toBeGreaterThan(5);
  });

  it("opens the right job from a reminder, with the dose of this pond", async () => {
    show({
      values: {
        ...board,
        latest: { ph: { value: 6, day: TODAY, at: "08:00:00" } },
      },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /pH 6, nước bị phèn.*Cần làm ngay/ }),
    );
    expect(screen.getByLabelText("Việc đã làm")).toHaveValue(
      "Vôi nông nghiệp (CaCO₃)",
    );
    press(/^Ghi nhật ký/);
    expect(await sent()).toMatchObject({
      step: "lime-water",
      amount: "68",
      unit: "kg",
    });
  });

  it("works out the size while a sample is typed in (FR-N07)", () => {
    show();
    fireEvent.click(screen.getAllByRole("button", { name: "Cân mẫu" })[0]);
    type("Số con", "40");
    type("Cả mẻ nặng", "2,8");
    expect(screen.getByText("70 g")).toBeInTheDocument();
  });

  it("ties a sale to the lot of the weighing book that came from this pond (FR-N09)", async () => {
    search.value = "new=harvest";
    show();
    expect(screen.getByLabelText("Đợt cân")).toHaveValue(lot.id);
    expect(screen.getByText(/1\.500 kg, 45\.000\.000/)).toBeInTheDocument();
    press("Ghi nhật ký");
    const form = await sent();
    expect(form).toMatchObject({ kind: "harvest", lot_id: lot.id, day: TODAY });
    expect(form).not.toHaveProperty("amount");
  });

  it("edits an entry over the version that was on screen", async () => {
    show();
    fireEvent.pointerDown(
      screen.getByRole("button", { name: /^Thao tác: Cá chết 20 con/ }),
      { button: 0, ctrlKey: false },
    );
    fireEvent.click(await screen.findByRole("menuitem", { name: "Sửa" }));
    type("Số con chết", "25");
    press("Lưu thay đổi");
    expect(await sent()).toMatchObject({
      id: "e1",
      updated_at: "v1",
      fish_count: "25",
      note: "Nổi đầu",
    });
  });

  it("keeps what was typed and says why when it is refused", async () => {
    saveEntry.mockResolvedValue({ errors: { fish_count: "Nhập số con." } });
    show();
    press("Cá chết");
    fireEvent.change(screen.getByLabelText("Ghi chú"), {
      target: { value: "Lở loét" },
    });
    press("Ghi nhật ký");
    expect(await screen.findByText("Nhập số con.")).toBeInTheDocument();
    expect(screen.getByLabelText("Ghi chú")).toHaveValue("Lở loét");
  });

  it("lets a director read, and write nothing (FR-A09)", () => {
    search.value = "new=feed";
    show({ canWrite: false });
    expect(screen.getByText("Việc hôm nay")).toBeInTheDocument();
    for (const name of ["Cho ăn", "Ghi số đo", "Ghi nhật ký"]) {
      expect(buttons(name)).toEqual([]);
    }
    expect(
      screen.queryByRole("button", { name: /^Thao tác: Cá chết/ }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("the list of ponds", () => {
  const farm = farmViews(
    {
      ponds: [POND, { ...POND, id: "b", name: "Ao 2" }],
      crops: [
        { ...board, crop: { ...board.crop, sale_price: null } },
        cropBoard({
          crop: {
            id: "old",
            pond_id: "b",
            started_on: "2026-02-01",
            stocked_on: "2026-02-20",
            ended_on: "2026-09-10",
            seed_cost: 2_000_000,
          },
          harvests: [
            {
              id: "h",
              day: "2026-09-10",
              kg: 1000,
              price: 30_000,
              lot_id: null,
            },
          ],
          totals: { feed: kindTotal({ kg: 1500, money: 21_000_000 }) },
        }),
      ],
    },
    { today: TODAY, hour: 9, lots: [] },
  );

  it("links a job of today to its form, and compares the ended crops", () => {
    render(<PondsView {...farm} today={TODAY} canWrite />);
    expect(
      screen
        .getAllByRole("link", { name: /Cho ăn/ })
        .map((link) => link.getAttribute("href")),
    ).toEqual([`/fish/ponds/${board.crop.id}?new=feed`]);
    expect(
      screen.getByRole("button", { name: "Bắt đầu vụ mới" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Lãi")).toBeInTheDocument();
    expect(screen.getByText(/7\.000\.000/)).toBeInTheDocument();
  });

  it("asks for the first pond when there is none", () => {
    render(<PondsView ponds={[]} past={[]} today={TODAY} canWrite />);
    press("Thêm ao đầu tiên");
    expect(screen.getByLabelText("Mặt nước")).toBeInTheDocument();
  });

  it("offers a director no button", () => {
    render(<PondsView {...farm} today={TODAY} canWrite={false} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("the paper logbook (FR-N11)", () => {
  it("has the three parts of the resort's form, filled in", () => {
    render(
      <LogbookPaper
        view={cropView(board, POND, {
          today: TODAY,
          hour: 9,
          isFirst: false,
          lots: [],
        })}
        book={logbookOf(entries, board.crop)}
      />,
    );
    expect(
      screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent),
    ).toEqual([
      "I. Cải tạo, xử lý ao nuôi",
      "Thông số cơ bản",
      "II. Hoạt động nuôi",
      "III. Tổng kết ao nuôi",
    ]);
    expect(
      screen.getByRole("row", { name: /10\/03\/2027.*Cám viên 30%.*12 kg/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole("row", { name: /Tổng lượng thức ăn 200 kg/ }));
  });
});
