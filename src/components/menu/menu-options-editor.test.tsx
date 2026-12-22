import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { MenuOptionsEditor } from "@/components/menu/menu-options-editor";
import { readOptions, type MenuOptionGroup } from "@/lib/menu/options";
import type { MenuItem } from "@/lib/menu/types";

const SPICE: MenuOptionGroup = {
  id: "spice",
  name: { vi: "Độ cay", en: "Spice level" },
  min: 0,
  max: 1,
  choices: [
    { id: "less", name: { vi: "Ít cay", en: "Less spicy" }, price: 0 },
    { id: "none", name: { vi: "Không cay", en: "Not spicy" }, price: 0 },
  ],
};

const sent = (container: HTMLElement) =>
  JSON.parse(
    (container.querySelector("input[name=options]") as HTMLInputElement).value,
  ) as MenuOptionGroup[];

describe("MenuOptionsEditor (FR-Q16)", () => {
  it("builds a required group with a priced choice, as the database takes it", () => {
    const { container } = render(
      <MenuOptionsEditor defaultValue={[]} otherItems={[]} />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Thêm nhóm tùy chọn/ }));
    fireEvent.change(screen.getByLabelText("Tên nhóm"), {
      target: { value: "Cỡ phần" },
    });
    fireEvent.change(screen.getByLabelText("Lựa chọn 1"), {
      target: { value: "Vừa" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Thêm lựa chọn/ }));
    fireEvent.change(screen.getByLabelText("Lựa chọn 2"), {
      target: { value: "Lớn" },
    });
    fireEvent.change(screen.getByLabelText(/Giá thêm của lựa chọn 2/), {
      target: { value: "15.000" },
    });
    fireEvent.click(screen.getByLabelText("Bắt buộc chọn"));

    const [group] = sent(container);
    expect(group).toMatchObject({
      name: { vi: "Cỡ phần" },
      min: 1,
      max: 1,
      choices: [
        { name: { vi: "Vừa" }, price: 0 },
        { name: { vi: "Lớn" }, price: 15_000 },
      ],
    });
    expect(readOptions(sent(container))).not.toBeNull();
    expect(screen.getByLabelText(/Giá thêm của lựa chọn 2/)).toHaveValue(
      "15.000",
    );
  });

  it("lets several be chosen, up to a number, and keeps the rule valid", () => {
    const { container } = render(
      <MenuOptionsEditor defaultValue={[SPICE]} otherItems={[]} />,
    );
    fireEvent.click(screen.getByRole("radio", { name: "Chọn nhiều" }));
    expect(sent(container)[0]).toMatchObject({ min: 0, max: 2 });
    // One at most is "Chọn 1": the number does not go under 2.
    fireEvent.change(screen.getByRole("spinbutton"), {
      target: { value: "1" },
    });
    expect(sent(container)[0].max).toBe(2);
    // Taking a choice away never leaves "up to 2" of one.
    fireEvent.click(screen.getByRole("button", { name: "Bỏ lựa chọn 2" }));
    expect(sent(container)[0]).toMatchObject({ max: 1 });
    expect(readOptions(sent(container))).not.toBeNull();
  });

  it("drops the translations of a renamed group, to translate it again", () => {
    const { container } = render(
      <MenuOptionsEditor defaultValue={[SPICE]} otherItems={[]} />,
    );
    expect(sent(container)[0].name.en).toBe("Spice level");
    fireEvent.change(screen.getByLabelText("Tên nhóm"), {
      target: { value: "Mức cay" },
    });
    expect(sent(container)[0].name).toEqual({ vi: "Mức cay" });
    // The choices keep theirs.
    expect(sent(container)[0].choices[0].name.en).toBe("Less spicy");
  });

  it("copies the choices of another dish, and orders and removes groups", () => {
    const other = { id: "x", name: { vi: "Cam ép" }, options: [SPICE] };
    const { container } = render(
      <MenuOptionsEditor
        defaultValue={[]}
        otherItems={[other as unknown as MenuItem]}
      />,
    );
    fireEvent.change(screen.getByRole("combobox"), {
      target: { value: "x" },
    });
    expect(sent(container)).toEqual([SPICE]);
    fireEvent.click(screen.getByRole("button", { name: /Thêm nhóm tùy chọn/ }));
    fireEvent.click(screen.getAllByRole("button", { name: "Đưa nhóm lên" })[1]);
    expect(sent(container)[1].id).toBe("spice");
    fireEvent.click(screen.getAllByRole("button", { name: "Xóa nhóm" })[1]);
    expect(sent(container)).toHaveLength(1);
  });
});
