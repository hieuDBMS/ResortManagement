import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { initialsOf } from "@/components/manager/account-button";
import { CommandMenu, findCommands } from "@/components/manager/command-menu";
import { MANAGER_NAV } from "@/lib/navigation";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

beforeEach(() => push.mockClear());

const titles = (query: string, role: Parameters<typeof findCommands>[1]) =>
  findCommands(query, role).map((command) => command.title);

describe("findCommands", () => {
  it("knows every screen of the menu", () => {
    const hrefs = findCommands("", "manager").map((command) => command.href);
    for (const { href } of MANAGER_NAV.flatMap((group) => group.items)) {
      expect(hrefs).toContain(href);
    }
  });

  it("finds a screen without accents, also by its group", () => {
    expect(titles("ton kho", "manager")).toContain("Tồn kho");
    expect(titles("mua hang", "manager")).toContain("Tồn kho");
  });

  it("still finds the resort by the names of its parts (FR-M12)", () => {
    expect(titles("nha hang", "manager")).toEqual(
      expect.arrayContaining([
        "Ghi khoản thu resort",
        "Thu chi resort",
        "Đơn gọi món",
        "Thực đơn",
      ]),
    );
    expect(titles("bao cao", "manager")).toContain("Thu chi resort");
    expect(titles("không có gì", "manager")).toEqual([]);
  });

  it("offers only what the role may do", () => {
    expect(titles("khoan chi", "manager")).toEqual(
      expect.arrayContaining([
        "Ghi khoản chi resort",
        "Ghi khoản chi tôm, cá",
        "Ghi khoản chi vườn",
        "Ghi khoản chi ruộng",
        "Ghi khoản chi gà vịt",
      ]),
    );
    expect(titles("nguon thu", "manager")).toContain("Thêm, sửa nguồn thu");
    expect(titles("", "director")).not.toContain("Ghi khoản thu gà vịt");
    expect(titles("", "director")).not.toContain("Thêm, sửa nguồn thu");
    expect(titles("", "director")).not.toContain("Tạo đề xuất mua hàng");
    expect(titles("", "housekeeping")).toContain("Tạo đề xuất mua hàng");
    expect(titles("", "housekeeping")).not.toContain("Lập phiếu nhập kho");
  });
});

describe("CommandMenu", () => {
  it("opens with Ctrl K and goes to what was found", () => {
    render(<CommandMenu role="manager" />);
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    const box = screen.getByRole("combobox", { name: /Tìm màn hình/ });
    fireEvent.change(box, { target: { value: "luong" } });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(push).toHaveBeenCalledWith("/attendance/payroll");
  });

  it("stays away from a form that is being filled in", () => {
    render(
      <>
        <div role="dialog" />
        <CommandMenu role="manager" />
      </>,
    );
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    expect(screen.queryByRole("combobox")).toBeNull();
  });
});

describe("initialsOf", () => {
  it("takes the last two words, the given name last", () => {
    expect(initialsOf("Nguyễn Minh Hiếu")).toBe("MH");
    expect(initialsOf("dunghoa")).toBe("D");
    expect(initialsOf("Lê Thị Ánh")).toBe("TÁ");
  });
});
