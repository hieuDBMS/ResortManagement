import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { Field } from "@/components/staff-fields";

/** Two fields that must be filled in, as in the money forms. */
function Form({ onSave = () => {} }: { onSave?: () => void }) {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <Field id="text" label="Nội dung chi">
        <input id="text" required />
      </Field>
      <Field id="kind" label="Hạng mục (theo sổ)">
        <select id="kind" required defaultValue="">
          <option value="" disabled>
            Chọn
          </option>
          <option value="a">Thuốc</option>
        </select>
      </Field>
      <button type="submit">Lưu</button>
    </form>
  );
}

const save = () => fireEvent.click(screen.getByRole("button", { name: "Lưu" }));

describe("a field that must be filled in", () => {
  it("says under every empty one what is missing, and starts at the first", () => {
    const onSave = vi.fn();
    render(<Form onSave={onSave} />);
    expect(screen.queryByRole("alert")).toBeNull();
    save();
    expect(
      screen.getAllByRole("alert").map((message) => message.textContent),
    ).toEqual(["Nhập nội dung chi.", "Chọn hạng mục."]);
    expect(screen.getByLabelText("Nội dung chi")).toHaveFocus();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("stops saying it as soon as the field is filled in, then saves", () => {
    const onSave = vi.fn();
    render(<Form onSave={onSave} />);
    save();
    fireEvent.input(screen.getByLabelText("Nội dung chi"), {
      target: { value: "Rau" },
    });
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    fireEvent.change(screen.getByLabelText("Hạng mục (theo sổ)"), {
      target: { value: "a" },
    });
    expect(screen.queryByRole("alert")).toBeNull();
    save();
    expect(onSave).toHaveBeenCalledOnce();
  });

  it("keeps the browser's own bubble away, which speaks another language", () => {
    render(<Form />);
    const shown = fireEvent(
      screen.getByLabelText("Nội dung chi"),
      new Event("invalid", { cancelable: true }),
    );
    // Cancelled: the browser shows nothing.
    expect(shown).toBe(false);
  });

  it("knows an email that is none and a day too early", () => {
    render(
      <form>
        <Field id="email" label="Email">
          <input id="email" type="email" defaultValue="khong-phai" />
        </Field>
        <Field id="day" label="Ngày kết thúc">
          <input
            id="day"
            type="date"
            min="2026-12-07"
            defaultValue="2026-12-01"
          />
        </Field>
        <button type="submit">Lưu</button>
      </form>,
    );
    save();
    expect(
      screen.getAllByRole("alert").map((message) => message.textContent),
    ).toEqual([
      "Email chưa đúng, ví dụ ten@gmail.com.",
      "Sớm nhất là ngày 07/12/2026.",
    ]);
  });

  it("shows what the server said when nothing is missing", () => {
    render(
      <Field id="a" label="Số tiền" error="Nhập số tiền lớn hơn 0.">
        <input id="a" />
      </Field>,
    );
    expect(screen.getByText("Nhập số tiền lớn hơn 0.")).toHaveAttribute(
      "id",
      "a-error",
    );
  });
});
